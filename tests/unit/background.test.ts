// Tests for the background script: message validation, sign-in token handling
// (reusing a stored token until it nearly expires, and clearing it on
// sign-out), the profile and calendar requests, opening the main window from
// the toolbar icon, the "Import with Chronicler" menu item, and catching .ics
// downloads in Chrome. The Firefox download path is in background.firefox.test.ts.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import browser from 'webextension-polyfill';
import type { Downloads, Menus } from 'webextension-polyfill';
import type { BackgroundResponse } from '../../src/types';
import { clearMockStorage, getMockSessionStorage, setMockStorage } from '../setup';

type MessageListener = (message: unknown) => Promise<BackgroundResponse> | undefined;
type ClickListener = () => Promise<void>;
type MenuClickListener = (info: Partial<Menus.OnClickData>) => void;
type DeterminingFilenameListener = (item: Downloads.DownloadItem, suggest: () => void) => boolean;

const CALENDAR = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n';

/** A successful fetch response holding a calendar file. */
const calendarResponse = (): Response => ({
  ok: true,
  status: 200,
  url: '',
  headers: new Headers(),
  text: () => Promise.resolve(CALENDAR)
} as unknown as Response);

/** A download of https://example.com/invite.ics, with any fields replaced. */
const download = (fields: Partial<Downloads.DownloadItem> & { finalUrl?: string } = {}): Downloads.DownloadItem => ({
  id: 7,
  url: 'https://example.com/invite.ics',
  filename: '',
  incognito: false,
  ...fields
} as Downloads.DownloadItem);

/** Chrome's onDeterminingFilename in the mock, which the polyfill types leave out. */
const determiningFilenameMock = (): { addListener: ReturnType<typeof vi.fn> } =>
  (browser.downloads as unknown as { onDeterminingFilename: { addListener: ReturnType<typeof vi.fn> } })
    .onDeterminingFilename;

// Fixed clock so stored expiry times can be checked exactly
const NOW = new Date('2026-01-01T12:00:00Z').getTime();
const REDIRECT_URL = 'https://extension-id.chromiumapp.org/';

describe('background', () => {
  let onMessage: MessageListener;
  let onIconClick: ClickListener;
  let onInstalled: () => void;
  let onStartup: () => void;
  let onMenuClick: MenuClickListener;
  let onPermissionsAdded: () => void;
  let onDeterminingFilename: DeterminingFilenameListener;
  const sendMessage = (type: string, payload?: unknown): Promise<BackgroundResponse> | undefined =>
    onMessage({ type, payload });

  beforeAll(async () => {
    // The background script registers its listeners when it's imported
    await import('../../src/background');
    onMessage = vi.mocked(browser.runtime.onMessage.addListener).mock.calls[0][0] as MessageListener;
    onIconClick = vi.mocked(browser.action.onClicked.addListener).mock.calls[0][0] as ClickListener;
    onInstalled = vi.mocked(browser.runtime.onInstalled.addListener).mock.calls[0][0] as () => void;
    onStartup = vi.mocked(browser.runtime.onStartup.addListener).mock.calls[0][0] as () => void;
    onMenuClick = vi.mocked(browser.contextMenus.onClicked.addListener).mock.calls[0][0] as MenuClickListener;
    onPermissionsAdded = vi.mocked(browser.permissions.onAdded.addListener).mock.calls[0][0] as () => void;
    onDeterminingFilename = determiningFilenameMock().addListener.mock.calls[0][0] as DeterminingFilenameListener;
  });

  beforeEach(() => {
    clearMockStorage();
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.mocked(browser.runtime.getManifest).mockReturnValue({
      manifest_version: 3,
      name: 'Chronicler',
      version: '9.8.7',
      oauth2: { client_id: 'test-client-id', scopes: ['https://www.googleapis.com/auth/calendar'] }
    } as ReturnType<typeof browser.runtime.getManifest>);
    vi.mocked(browser.identity.launchWebAuthFlow).mockResolvedValue(
      `${REDIRECT_URL}#access_token=new_token&expires_in=3599`
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('message validation', () => {
    it.each([
      ['null', null],
      ['a string', 'GET_AUTH_TOKEN'],
      ['an object without a type', {}]
    ])('should reject %s', async (_, message) => {
      expect(await onMessage(message)).toEqual({ success: false, error: 'Invalid message format' });
    });

    it('should reject an unknown message type', async () => {
      expect(await sendMessage('NOPE')).toEqual({ success: false, error: 'Unknown message type' });
    });
  });

  describe('GET_AUTH_TOKEN', () => {
    it('should return a stored token without signing in when it has time left', async () => {
      await browser.storage.local.set({ access_token: 'stored_token', token_expires_at: NOW + 30 * 60 * 1000 });

      expect(await sendMessage('GET_AUTH_TOKEN')).toEqual({ success: true, data: 'stored_token' });
      expect(browser.identity.launchWebAuthFlow).not.toHaveBeenCalled();
    });

    it.each([
      ['has expired', { access_token: 'stored_token', token_expires_at: NOW - 1000 }],
      ['expires within a minute', { access_token: 'stored_token', token_expires_at: NOW + 30 * 1000 }],
      ['has no expiry time', { access_token: 'stored_token' }],
      ['is missing', {}]
    ])('should sign in when the stored token %s', async (_, stored) => {
      await browser.storage.local.set(stored);

      expect(await sendMessage('GET_AUTH_TOKEN')).toEqual({ success: true, data: 'new_token' });
      expect(browser.identity.launchWebAuthFlow).toHaveBeenCalledTimes(1);
    });

    it('should store the new token with its expiry time', async () => {
      await sendMessage('GET_AUTH_TOKEN');

      expect(await browser.storage.local.get(['access_token', 'token_expires_at'])).toEqual({
        access_token: 'new_token',
        token_expires_at: NOW + 3599 * 1000
      });
    });

    it('should not store an expiry time when the response has no lifetime', async () => {
      await browser.storage.local.set({ access_token: 'old_token', token_expires_at: NOW - 1000 });
      vi.mocked(browser.identity.launchWebAuthFlow).mockResolvedValue(`${REDIRECT_URL}#access_token=new_token`);

      await sendMessage('GET_AUTH_TOKEN');

      expect(await browser.storage.local.get(['access_token', 'token_expires_at'])).toEqual({
        access_token: 'new_token'
      });
    });

    it('should return an error when the response has no token', async () => {
      vi.mocked(browser.identity.launchWebAuthFlow).mockResolvedValue(`${REDIRECT_URL}#error=access_denied`);

      expect(await sendMessage('GET_AUTH_TOKEN')).toEqual({ success: false, error: 'No access token in response' });
    });

    it('should return an error when the manifest has no client ID', async () => {
      vi.mocked(browser.runtime.getManifest).mockReturnValue({
        manifest_version: 3,
        name: 'Chronicler',
        version: '9.8.7'
      });

      expect(await sendMessage('GET_AUTH_TOKEN')).toEqual({
        success: false,
        error: 'OAuth client ID not configured in manifest'
      });
      expect(browser.identity.launchWebAuthFlow).not.toHaveBeenCalled();
    });

    it('should return an error when the sign-in flow returns nothing', async () => {
      // The polyfill types say a string, but the flow can end without a URL
      vi.mocked(browser.identity.launchWebAuthFlow).mockResolvedValue(undefined as unknown as string);

      expect(await sendMessage('GET_AUTH_TOKEN')).toEqual({ success: false, error: 'No response from auth flow' });
    });

    it('should return the error when the sign-in flow fails', async () => {
      vi.mocked(browser.identity.launchWebAuthFlow).mockRejectedValue(new Error('The user did not approve access.'));

      expect(await sendMessage('GET_AUTH_TOKEN')).toEqual({
        success: false,
        error: 'The user did not approve access.'
      });
    });

    it('should request the calendar scope when the manifest lists none', async () => {
      vi.mocked(browser.runtime.getManifest).mockReturnValue({
        manifest_version: 3,
        name: 'Chronicler',
        version: '9.8.7',
        oauth2: { client_id: 'test-client-id' }
      } as ReturnType<typeof browser.runtime.getManifest>);

      await sendMessage('GET_AUTH_TOKEN');

      const { url } = vi.mocked(browser.identity.launchWebAuthFlow).mock.calls[0][0];
      const params = new URL(url).searchParams;
      expect(params.get('scope')).toBe('https://www.googleapis.com/auth/calendar');
      expect(params.get('client_id')).toBe('test-client-id');
      expect(params.get('redirect_uri')).toBe(REDIRECT_URL);
      expect(params.get('response_type')).toBe('token');
    });
  });

  describe('CLEAR_AUTH', () => {
    it('should remove the stored token and its expiry time', async () => {
      await browser.storage.local.set({ access_token: 'stored_token', token_expires_at: NOW + 60 * 60 * 1000 });

      expect(await sendMessage('CLEAR_AUTH')).toEqual({ success: true });
      expect(await browser.storage.local.get(['access_token', 'token_expires_at'])).toEqual({});
    });

    it('should return the error when storage fails', async () => {
      vi.mocked(browser.storage.local.remove).mockRejectedValueOnce(new Error('Storage unavailable'));

      expect(await sendMessage('CLEAR_AUTH')).toEqual({ success: false, error: 'Storage unavailable' });
    });
  });

  describe('CHECK_AUTH_STATUS', () => {
    it('should report signed in when a token is stored', async () => {
      await browser.storage.local.set({ access_token: 'stored_token' });

      expect(await sendMessage('CHECK_AUTH_STATUS')).toEqual({ success: true, data: true });
    });

    it('should report signed out when no token is stored', async () => {
      expect(await sendMessage('CHECK_AUTH_STATUS')).toEqual({ success: true, data: false });
    });

    it('should report signed out when storage fails', async () => {
      vi.mocked(browser.storage.local.get).mockRejectedValueOnce(new Error('Storage unavailable'));

      expect(await sendMessage('CHECK_AUTH_STATUS')).toEqual({ success: true, data: false });
    });
  });

  describe('IMPORT_EVENTS', () => {
    it('should return the payload it was sent', async () => {
      const payload = { events: [{ summary: 'Event' }] };

      expect(await sendMessage('IMPORT_EVENTS', payload)).toEqual({ success: true, data: payload });
    });
  });

  // The profile and calendar requests share their error handling
  describe.each([
    {
      type: 'GET_USER_PROFILE',
      url: 'https://www.googleapis.com/oauth2/v2/userinfo',
      body: { id: 'user_123', email: 'test@example.com' },
      data: { id: 'user_123', email: 'test@example.com' },
      failure: 'Failed to fetch user profile'
    },
    {
      type: 'GET_CALENDARS',
      url: 'https://www.googleapis.com/calendar/v3/users/me/calendarList',
      body: { items: [{ id: 'primary', summary: 'Primary' }] },
      data: [{ id: 'primary', summary: 'Primary' }],
      failure: 'Failed to fetch calendars'
    }
  ])('$type', ({ type, url, body, data, failure }) => {
    it('should return an error when signed out', async () => {
      expect(await sendMessage(type)).toEqual({ success: false, error: 'Not authenticated' });
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('should return the data from Google', async () => {
      await browser.storage.local.set({ access_token: 'stored_token' });
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(body)
      } as Response);

      expect(await sendMessage(type)).toEqual({ success: true, data });
      expect(global.fetch).toHaveBeenCalledWith(url, {
        headers: { 'Authorization': 'Bearer stored_token' }
      });
    });

    it('should return the status text when Google rejects the request', async () => {
      await browser.storage.local.set({ access_token: 'stored_token' });
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({})
      } as Response);

      expect(await sendMessage(type)).toEqual({ success: false, error: `${failure}: Unauthorized` });
    });

    it('should return the error when the request fails', async () => {
      await browser.storage.local.set({ access_token: 'stored_token' });
      vi.mocked(global.fetch).mockRejectedValueOnce(new Error('Failed to fetch'));

      expect(await sendMessage(type)).toEqual({ success: false, error: 'Failed to fetch' });
    });
  });

  describe('GET_CALENDARS without items', () => {
    it('should return an empty list', async () => {
      await browser.storage.local.set({ access_token: 'stored_token' });
      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({})
      } as Response);

      expect(await sendMessage('GET_CALENDARS')).toEqual({ success: true, data: [] });
    });
  });

  describe('toolbar icon', () => {
    it('should open the main page in a popup window', async () => {
      await onIconClick();

      expect(browser.runtime.getURL).toHaveBeenCalledWith('index.html');
      expect(browser.windows.create).toHaveBeenCalledWith({
        url: 'chrome-extension://test/index.html',
        type: 'popup',
        width: 450,
        height: 650,
        focused: true
      });
    });

    it('should log an error when the window cannot be opened', async () => {
      const error = new Error('No window');
      vi.mocked(browser.windows.create).mockRejectedValueOnce(error);

      await onIconClick();

      expect(console.error).toHaveBeenCalledWith('Failed to create window:', error);
    });
  });

  describe('context menu', () => {
    it.each([
      ['on install', () => onInstalled()],
      ['on browser start', () => onStartup()]
    ])('should create the menu item %s', async (_, trigger) => {
      trigger();

      await vi.waitFor(() => expect(browser.contextMenus.create).toHaveBeenCalledWith({
        id: 'import-calendar-link',
        title: 'Import with Chronicler',
        contexts: ['link'],
        targetUrlPatterns: ['*://*/*.ics', '*://*/*.ics?*', '*://*/*.ical', '*://*/*.ical?*']
      }));
      expect(browser.contextMenus.removeAll).toHaveBeenCalled();
    });

    it('should ask for the site, fetch the link, and open it in the main window', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce(calendarResponse());

      onMenuClick({ menuItemId: 'import-calendar-link', linkUrl: 'https://example.com/cal/invite.ics' });

      await vi.waitFor(() => expect(browser.windows.create).toHaveBeenCalled());
      expect(browser.permissions.request).toHaveBeenCalledWith({ origins: ['https://example.com/*'] });
      expect(getMockSessionStorage()).toEqual({
        pending_import: { status: 'ready', fileName: 'invite.ics', content: CALENDAR, sourceHost: 'example.com' }
      });
    });

    it('should ignore other menu items', () => {
      onMenuClick({ menuItemId: 'something-else', linkUrl: 'https://example.com/invite.ics' });

      expect(browser.permissions.request).not.toHaveBeenCalled();
    });

    it('should show an error without fetching when access is refused', async () => {
      vi.mocked(browser.permissions.request).mockResolvedValueOnce(false);

      onMenuClick({ menuItemId: 'import-calendar-link', linkUrl: 'https://example.com/invite.ics' });

      await vi.waitFor(() => expect(browser.windows.create).toHaveBeenCalled());
      expect(global.fetch).not.toHaveBeenCalled();
      expect(getMockSessionStorage()).toEqual({
        pending_import: { status: 'error', message: 'Chronicler needs access to example.com to import this link.' }
      });
    });

    it('should show the error when the fetch fails', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce({ ...calendarResponse(), ok: false, status: 500 } as Response);

      onMenuClick({ menuItemId: 'import-calendar-link', linkUrl: 'https://example.com/invite.ics' });

      await vi.waitFor(() => expect(browser.windows.create).toHaveBeenCalled());
      expect(getMockSessionStorage()).toEqual({
        pending_import: { status: 'error', message: 'example.com returned an error (500) for this calendar file.' }
      });
    });

    it('should show an error when the file is too large to store', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce(calendarResponse());
      vi.mocked(browser.storage.session.set).mockRejectedValueOnce(new Error('QUOTA_BYTES quota exceeded'));

      onMenuClick({ menuItemId: 'import-calendar-link', linkUrl: 'https://example.com/invite.ics' });

      await vi.waitFor(() => expect(browser.windows.create).toHaveBeenCalled());
      expect(getMockSessionStorage()).toEqual({
        pending_import: {
          status: 'error',
          message: 'This calendar file is too large to open from a link. Download it and drop it here instead.'
        }
      });
    });
  });

  describe('downloads in Chrome', () => {
    /** Runs the listener and waits for it to call suggest(). */
    const determine = async (item: Downloads.DownloadItem): Promise<boolean> => {
      const suggest = vi.fn();
      const returned = onDeterminingFilename(item, suggest);
      await vi.waitFor(() => expect(suggest).toHaveBeenCalledTimes(1));
      return returned;
    };

    beforeEach(() => {
      setMockStorage({ intercept_downloads: true });
    });

    it('should fetch the file, cancel the download, and open the main window', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce(calendarResponse());

      // true tells Chrome that suggest() is called later
      expect(await determine(download())).toBe(true);
      expect(browser.downloads.cancel).toHaveBeenCalledWith(7);
      expect(browser.downloads.erase).toHaveBeenCalledWith({ id: 7 });
      expect(browser.windows.create).toHaveBeenCalled();
      expect(getMockSessionStorage()).toEqual({
        pending_import: { status: 'ready', fileName: 'invite.ics', content: CALENDAR, sourceHost: 'example.com' }
      });
    });

    it('should fetch the URL after redirects', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce(calendarResponse());

      await determine(download({ url: 'https://example.com/r/1', finalUrl: 'https://cdn.example.com/invite.ics' }));

      expect(global.fetch).toHaveBeenCalledWith('https://cdn.example.com/invite.ics', { credentials: 'include' });
    });

    it('should leave the download alone when the setting is off', async () => {
      setMockStorage({ intercept_downloads: false });

      await determine(download());

      expect(global.fetch).not.toHaveBeenCalled();
      expect(browser.downloads.cancel).not.toHaveBeenCalled();
    });

    it('should leave the download alone when the fetch fails', async () => {
      vi.mocked(global.fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));

      await determine(download());

      expect(browser.downloads.cancel).not.toHaveBeenCalled();
      expect(browser.windows.create).not.toHaveBeenCalled();
      expect(getMockSessionStorage()).toEqual({});
    });

    it('should leave the download alone when the file cannot be stored', async () => {
      vi.mocked(global.fetch).mockResolvedValueOnce(calendarResponse());
      vi.mocked(browser.storage.session.set).mockRejectedValueOnce(new Error('QUOTA_BYTES quota exceeded'));

      await determine(download());

      expect(browser.downloads.cancel).not.toHaveBeenCalled();
      expect(browser.windows.create).not.toHaveBeenCalled();
    });

    it.each([
      ['not a calendar file', download({ url: 'https://example.com/report.pdf', mime: 'application/pdf' })],
      ['a blob: URL', download({ url: 'blob:https://example.com/1234', mime: 'text/calendar' })],
      ['incognito', download({ incognito: true })],
      ['started by an extension', download({ byExtensionId: 'other-extension' })]
    ])('should skip a download that is %s', async (_, item) => {
      await determine(item);

      expect(global.fetch).not.toHaveBeenCalled();
      expect(browser.downloads.cancel).not.toHaveBeenCalled();
    });

    it('should not add the listeners again when a permission is granted', () => {
      onPermissionsAdded();

      expect(determiningFilenameMock().addListener).not.toHaveBeenCalled();
      expect(browser.downloads.onCreated.addListener).not.toHaveBeenCalled();
    });
  });
});
