import browser from 'webextension-polyfill';
import type { BackgroundMessage, BackgroundResponse, StoredAuth } from './types';
import type { Manifest } from 'webextension-polyfill';

// Background service worker for handling OAuth and API requests

// Extended manifest type that includes Chrome's oauth2 field
interface ManifestWithOAuth2 extends Manifest.WebExtensionManifest {
  oauth2?: {
    client_id: string;
    scopes?: string[];
  };
}

// Storage keys for the sign-in token and when it expires (epoch ms)
const ACCESS_TOKEN_KEY = 'access_token';
const TOKEN_EXPIRES_AT_KEY = 'token_expires_at';

// A stored token is only reused if it has at least this long left, so it
// doesn't expire partway through a duplicate check or an import
const TOKEN_EXPIRY_MARGIN_MS = 60 * 1000;

console.log('Chronicler background service worker loaded');

// Handle installation
browser.runtime.onInstalled.addListener(() => {
  console.log('Chronicler extension installed');
});

// Handle extension icon clicks - open in new window
browser.action.onClicked.addListener(async () => {
  try {
    await browser.windows.create({
      url: browser.runtime.getURL('index.html'),
      type: 'popup',
      width: 450,
      height: 650,
      focused: true
    });
  } catch (error) {
    console.error('Failed to create window:', error);
  }
});

// Handle messages from popup
browser.runtime.onMessage.addListener((message: unknown): Promise<BackgroundResponse> | undefined => {
  // Type guard for message validation
  if (typeof message !== 'object' || message === null || !('type' in message)) {
    return Promise.resolve({
      success: false,
      error: 'Invalid message format'
    });
  }

  const msg = message as BackgroundMessage;

  switch (msg.type) {
    case 'GET_AUTH_TOKEN':
      return handleGetAuthToken();

    case 'CLEAR_AUTH':
      return handleClearAuth();

    case 'CHECK_AUTH_STATUS':
      return handleCheckAuthStatus();

    case 'IMPORT_EVENTS':
      return handleImportEvents(msg.payload);

    case 'GET_USER_PROFILE':
      return handleGetUserProfile();

    case 'GET_CALENDARS':
      return handleGetCalendars();

    default:
      return Promise.resolve({
        success: false,
        error: 'Unknown message type'
      });
  }
});

/**
 * Reads the stored sign-in token and its expiry time.
 *
 * @returns The token and expiry, or null if either is missing or has the wrong
 *   type. Tokens stored before expiry times were saved have no expiry, so they
 *   return null and are never reused.
 */
async function getStoredAuth(): Promise<StoredAuth | null> {
  const result = await browser.storage.local.get([ACCESS_TOKEN_KEY, TOKEN_EXPIRES_AT_KEY]);
  const accessToken: unknown = result[ACCESS_TOKEN_KEY];
  const expiresAt: unknown = result[TOKEN_EXPIRES_AT_KEY];

  if (typeof accessToken !== 'string' || !accessToken || typeof expiresAt !== 'number') {
    return null;
  }

  return { accessToken, expiresAt };
}

/**
 * Returns a Google access token, starting the sign-in flow only when needed.
 *
 * Reuses the stored token while it has more than TOKEN_EXPIRY_MARGIN_MS left.
 * Otherwise it opens Google's sign-in window and stores the new token and its
 * expiry time in browser.storage.local.
 */
async function handleGetAuthToken(): Promise<BackgroundResponse> {
  try {
    const storedAuth = await getStoredAuth();
    if (storedAuth && storedAuth.expiresAt - Date.now() > TOKEN_EXPIRY_MARGIN_MS) {
      return {
        success: true,
        data: storedAuth.accessToken
      };
    }

    // Get manifest to read Client ID (injected by Vite build process)
    const manifest = browser.runtime.getManifest() as ManifestWithOAuth2;
    const clientId = manifest.oauth2?.client_id;

    if (!clientId) {
      return {
        success: false,
        error: 'OAuth client ID not configured in manifest'
      };
    }

    // Get redirect URI (browser-specific format)
    const redirectUri = browser.identity.getRedirectURL();

    // Construct OAuth URL
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('response_type', 'token'); // Use implicit flow for extensions
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', manifest.oauth2?.scopes?.join(' ') || 'https://www.googleapis.com/auth/calendar');

    // Launch web auth flow (works in both Chrome and Firefox)
    const responseUrl = await browser.identity.launchWebAuthFlow({
      url: authUrl.toString(),
      interactive: true
    });

    if (responseUrl) {
      // Parse access token from redirect URL fragment
      const urlObj = new URL(responseUrl);
      const params = new URLSearchParams(urlObj.hash.substring(1)); // Remove # and parse
      const accessToken = params.get('access_token');
      // Lifetime of the token in seconds, about an hour for Google
      const expiresIn = Number(params.get('expires_in'));

      if (accessToken) {
        // Store the token for later requests, with its expiry time when Google
        // sent a valid lifetime. Without one, any older expiry is removed so
        // the new token isn't reused.
        if (expiresIn > 0) {
          await browser.storage.local.set({
            [ACCESS_TOKEN_KEY]: accessToken,
            [TOKEN_EXPIRES_AT_KEY]: Date.now() + expiresIn * 1000
          });
        } else {
          await browser.storage.local.set({ [ACCESS_TOKEN_KEY]: accessToken });
          await browser.storage.local.remove(TOKEN_EXPIRES_AT_KEY);
        }

        return {
          success: true,
          data: accessToken
        };
      } else {
        return {
          success: false,
          error: 'No access token in response'
        };
      }
    } else {
      return {
        success: false,
        error: 'No response from auth flow'
      };
    }
  } catch (error) {
    console.error('Auth error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown auth error'
    };
  }
}

/**
 * Signs out by removing the stored token and its expiry time, so the next
 * GET_AUTH_TOKEN opens the sign-in window.
 */
async function handleClearAuth(): Promise<BackgroundResponse> {
  try {
    // With launchWebAuthFlow, we need to clear stored tokens
    await browser.storage.local.remove([ACCESS_TOKEN_KEY, TOKEN_EXPIRES_AT_KEY]);

    return {
      success: true
    };
  } catch (error) {
    console.error('Clear auth error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

async function handleCheckAuthStatus(): Promise<BackgroundResponse> {
  try {
    // Check if we have a stored access token
    const result = await browser.storage.local.get('access_token');
    const hasToken = !!result.access_token;

    return {
      success: true,
      data: hasToken
    };
  } catch (error) {
    // No token available - user needs to authenticate
    console.log('No auth token available:', error);
    return {
      success: true,
      data: false
    };
  }
}

async function handleImportEvents(payload: unknown): Promise<BackgroundResponse> {
  try {
    // This will be called from the popup with event data
    // The actual import logic will be in the utils/googleCalendar.ts
    return {
      success: true,
      data: payload
    };
  } catch (error) {
    console.error('Import error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown import error'
    };
  }
}

async function handleGetUserProfile(): Promise<BackgroundResponse> {
  try {
    // Get stored access token
    const result = await browser.storage.local.get('access_token');
    const accessToken = result.access_token;

    if (!accessToken) {
      return {
        success: false,
        error: 'Not authenticated'
      };
    }

    // Fetch user profile from Google OAuth2 API
    const response = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: {
        'Authorization': `Bearer ${accessToken}`
      }
    });

    if (!response.ok) {
      return {
        success: false,
        error: `Failed to fetch user profile: ${response.statusText}`
      };
    }

    const userProfile = await response.json();

    return {
      success: true,
      data: userProfile
    };
  } catch (error) {
    console.error('Get user profile error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

async function handleGetCalendars(): Promise<BackgroundResponse> {
  try {
    // Get stored access token
    const result = await browser.storage.local.get('access_token');
    const accessToken = result.access_token;

    if (!accessToken) {
      return {
        success: false,
        error: 'Not authenticated'
      };
    }

    // Fetch calendar list from Google Calendar API
    const response = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList', {
      headers: {
        'Authorization': `Bearer ${accessToken}`
      }
    });

    if (!response.ok) {
      return {
        success: false,
        error: `Failed to fetch calendars: ${response.statusText}`
      };
    }

    const data = await response.json();

    return {
      success: true,
      data: data.items || []
    };
  } catch (error) {
    console.error('Get calendars error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}
