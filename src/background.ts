import browser from 'webextension-polyfill';
import type { BackgroundMessage, BackgroundResponse } from './types';

// Background service worker for handling OAuth and API requests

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

async function handleGetAuthToken(): Promise<BackgroundResponse> {
  try {
    // Use launchWebAuthFlow for MV3 (more flexible than getAuthToken)
    if (typeof chrome !== 'undefined' && chrome.identity) {
      // Get manifest to read Client ID
      const manifest = chrome.runtime.getManifest();
      const clientId = manifest.oauth2?.client_id;

      if (!clientId) {
        return {
          success: false,
          error: 'OAuth client ID not configured in manifest'
        };
      }

      // Get redirect URI (extension's chromiumapp.org URL)
      const redirectUri = chrome.identity.getRedirectURL();

      // Construct OAuth URL
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('response_type', 'token'); // Use implicit flow for extensions
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('scope', manifest.oauth2?.scopes?.join(' ') || 'https://www.googleapis.com/auth/calendar');

      // Launch web auth flow
      const responseUrl = await chrome.identity.launchWebAuthFlow({
        url: authUrl.toString(),
        interactive: true
      });

      if (responseUrl) {
        // Parse access token from redirect URL fragment
        const urlObj = new URL(responseUrl);
        const params = new URLSearchParams(urlObj.hash.substring(1)); // Remove # and parse
        const accessToken = params.get('access_token');

        if (accessToken) {
          // Store token for future auth checks
          await browser.storage.local.set({ access_token: accessToken });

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
    } else {
      // Fallback for Firefox (not yet implemented)
      return {
        success: false,
        error: 'Identity API not available'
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

async function handleClearAuth(): Promise<BackgroundResponse> {
  try {
    // With launchWebAuthFlow, we need to clear stored tokens
    await browser.storage.local.remove('access_token');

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
