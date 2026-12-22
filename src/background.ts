import browser from 'webextension-polyfill';
import type { BackgroundMessage, BackgroundResponse, PendingImport, StoredAuth } from './types';
import type { Downloads, Manifest } from 'webextension-polyfill';
import { fetchCalendarFile, isCalendarDownload, isHttpUrl } from './utils/calendarFetch';
import { INTERCEPT_DOWNLOADS_KEY, PENDING_IMPORT_KEY } from './utils/browserApi';

// Background service worker (an event page in Firefox). Opens the main window,
// handles OAuth and Google API messages, and brings .ics files from links into
// the main window: from the right-click menu, and from downloads when that
// setting is on.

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

// ID of the "Import with Chronicler" item in the link context menu
const CONTEXT_MENU_ID = 'import-calendar-link';

// Links the menu item appears on: a path ending in .ics or .ical, with or
// without a query string. "*" as the scheme matches http and https.
const CALENDAR_LINK_PATTERNS = ['*://*/*.ics', '*://*/*.ics?*', '*://*/*.ical', '*://*/*.ical?*'];

console.log('Chronicler background service worker loaded');

/** Opens the main page in a popup window. Logs, rather than throws, on failure. */
async function openMainWindow(): Promise<void> {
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
}

/**
 * Creates the "Import with Chronicler" item for links to .ics files. It runs on
 * install and on every browser start: Firefox doesn't always keep menu items
 * across restarts, and removing them first stops Chrome from rejecting a
 * duplicate ID.
 */
async function setupContextMenu(): Promise<void> {
  try {
    await browser.contextMenus.removeAll();
    browser.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Import with Chronicler',
      contexts: ['link'],
      targetUrlPatterns: CALENDAR_LINK_PATTERNS
    });
  } catch (error) {
    console.error('Failed to create the context menu:', error);
  }
}

/**
 * Saves a file or error for the main window to pick up with takePendingImport.
 *
 * @returns false when it couldn't be saved, for example when the file is
 *   larger than Chrome's session storage quota.
 */
async function storePendingImport(pending: PendingImport): Promise<boolean> {
  try {
    await browser.storage.session.set({ [PENDING_IMPORT_KEY]: pending });
    return true;
  } catch (error) {
    console.error('Failed to store the calendar file:', error);
    return false;
  }
}

/**
 * Handles "Import with Chronicler" on a link: asks for access to the link's
 * site, fetches the file, and opens the main window with it, or with an error
 * message when any step fails.
 */
async function importFromLink(url: string): Promise<void> {
  let pending: PendingImport;

  try {
    if (!isHttpUrl(url)) {
      throw new Error('Chronicler can only import links that start with http or https.');
    }
    const { origin, hostname } = new URL(url);

    // This must be the first await: the browser only shows the prompt while
    // handling the menu click. A site already granted resolves without one.
    const granted = await browser.permissions.request({ origins: [`${origin}/*`] });
    if (!granted) {
      throw new Error(`Chronicler needs access to ${hostname} to import this link.`);
    }

    pending = { status: 'ready', ...(await fetchCalendarFile(url)) };
  } catch (error) {
    pending = {
      status: 'error',
      message: error instanceof Error ? error.message : 'Failed to import the link'
    };
  }

  if (!(await storePendingImport(pending)) && pending.status === 'ready') {
    await storePendingImport({
      status: 'error',
      message: 'This calendar file is too large to open from a link. Download it and drop it here instead.'
    });
  }

  await openMainWindow();
}

/** Returns whether the "Open .ics downloads in Chronicler" setting is on. */
async function isDownloadInterceptionOn(): Promise<boolean> {
  const result = await browser.storage.local.get(INTERCEPT_DOWNLOADS_KEY);
  return result[INTERCEPT_DOWNLOADS_KEY] === true;
}

/** A download as Chrome reports it, which adds the URL after redirects. */
type DownloadInfo = Downloads.DownloadItem & { finalUrl?: string };

/** Chrome's downloads.onDeterminingFilename, which the polyfill types leave out. */
interface DeterminingFilenameEvent {
  addListener(callback: (item: DownloadInfo, suggest: () => void) => boolean): void;
}

/**
 * Returns the downloads API, or undefined until the optional downloads
 * permission is granted. The polyfill types always include it.
 */
function getDownloadsApi(): Downloads.Static | undefined {
  return (browser as unknown as { downloads?: Downloads.Static }).downloads;
}

/** Returns Chrome's onDeterminingFilename event, or undefined in Firefox. */
function getOnDeterminingFilename(downloads: Downloads.Static): DeterminingFilenameEvent | undefined {
  return (downloads as unknown as { onDeterminingFilename?: DeterminingFilenameEvent }).onDeterminingFilename;
}

/**
 * Decides whether to take a download and, if so, fetches the file, cancels the
 * download, and opens the main window with the file.
 *
 * The file is fetched before the download is cancelled. If anything fails, the
 * download is left alone, so the user never loses a file.
 *
 * Skipped downloads:
 *   - the setting is off
 *   - not a calendar file
 *   - not http(s), such as blob: and data: URLs, which an extension can't fetch
 *   - incognito
 *   - started by an extension, including any that manage downloads
 *
 * @returns Whether the download was taken. Never rejects.
 */
async function interceptDownload(item: DownloadInfo): Promise<boolean> {
  const downloads = getDownloadsApi();
  const url = item.finalUrl || item.url;

  if (!downloads || item.incognito || item.byExtensionId !== undefined
    || !isHttpUrl(url) || !isCalendarDownload(item)) {
    return false;
  }

  try {
    if (!(await isDownloadInterceptionOn())) {
      return false;
    }

    const file = await fetchCalendarFile(url);
    if (!(await storePendingImport({ status: 'ready', ...file }))) {
      return false;
    }

    try {
      await downloads.cancel(item.id);
      await downloads.erase({ id: item.id });
    } catch (error) {
      // In Firefox a small file can finish before it's cancelled. Keep it, and
      // open it in Chronicler anyway.
      console.log('Calendar download finished before it could be cancelled:', error);
    }

    await openMainWindow();
    return true;
  } catch (error) {
    console.log('Leaving the calendar download as it is:', error);
    return false;
  }
}

// Set when the download listeners are added, so they're never added twice
let downloadListenersAdded = false;

/**
 * Listens for downloads once the optional downloads permission is granted.
 *
 * Chrome's onDeterminingFilename holds the download until suggest() is called,
 * so the file can be fetched before deciding. Firefox has no such event, so
 * onCreated handles the download while it's already running.
 */
function addDownloadListeners(): void {
  const downloads = getDownloadsApi();
  if (!downloads || downloadListenersAdded) {
    return;
  }
  downloadListenersAdded = true;

  const onDeterminingFilename = getOnDeterminingFilename(downloads);
  if (onDeterminingFilename) {
    onDeterminingFilename.addListener((item, suggest) => {
      // With no arguments, suggest() keeps the browser's own file name. It's
      // called even for a cancelled download, which Chrome otherwise waits on.
      void interceptDownload(item).finally(() => suggest());
      // Tells Chrome that suggest() will be called later
      return true;
    });
  } else {
    downloads.onCreated.addListener((item: DownloadInfo) => {
      void interceptDownload(item);
    });
  }
}

// Handle installation and browser start
browser.runtime.onInstalled.addListener(() => {
  console.log('Chronicler extension installed');
  void setupContextMenu();
});

browser.runtime.onStartup.addListener(() => {
  void setupContextMenu();
});

// Handle extension icon clicks - open in new window
browser.action.onClicked.addListener(openMainWindow);

// Handle "Import with Chronicler" on a link
browser.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === CONTEXT_MENU_ID && info.linkUrl) {
    void importFromLink(info.linkUrl);
  }
});

// Listeners must be added at the top level, while the service worker starts,
// for Chrome to wake it for a download. When the permission is granted later,
// they're added then instead.
addDownloadListeners();
browser.permissions.onAdded.addListener(() => {
  addDownloadListeners();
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
