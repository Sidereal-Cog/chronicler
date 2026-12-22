import browser from 'webextension-polyfill';
import type { Permissions } from 'webextension-polyfill';
import type { BackgroundMessage, BackgroundResponse, UserProfile, Calendar, PendingImport } from '../types';

// Browser API wrapper functions - isolates browser APIs from React components

/** browser.storage.session key for a calendar file sent from a link. */
export const PENDING_IMPORT_KEY = 'pending_import';

/** browser.storage.local key for the "Open .ics downloads in Chronicler" setting. */
export const INTERCEPT_DOWNLOADS_KEY = 'intercept_downloads';

/**
 * What catching downloads needs: the downloads API, and access to every site
 * so the file can be fetched again before the download is cancelled.
 */
const DOWNLOAD_INTERCEPTION_PERMISSIONS: Permissions.Permissions = {
  permissions: ['downloads'],
  origins: ['<all_urls>']
};

export const checkAuthStatus = async (): Promise<boolean> => {
  const response = await browser.runtime.sendMessage({
    type: 'CHECK_AUTH_STATUS'
  } as BackgroundMessage);

  const result = response as BackgroundResponse;

  if (result.success && typeof result.data === 'boolean') {
    return result.data;
  } else {
    return false;
  }
};

export const getAuthToken = async (): Promise<string> => {
  const response = await browser.runtime.sendMessage({
    type: 'GET_AUTH_TOKEN'
  } as BackgroundMessage);

  const result = response as BackgroundResponse;

  if (result.success && typeof result.data === 'string') {
    return result.data;
  } else {
    throw new Error(result.error || 'Failed to get auth token');
  }
};

export const clearAuth = async (): Promise<void> => {
  const response = await browser.runtime.sendMessage({
    type: 'CLEAR_AUTH'
  } as BackgroundMessage);

  const result = response as BackgroundResponse;

  if (!result.success) {
    throw new Error(result.error || 'Failed to clear auth');
  }
};

export const storeData = async <T>(key: string, value: T): Promise<void> => {
  await browser.storage.local.set({ [key]: value });
};

export const getData = async <T>(key: string): Promise<T | null> => {
  const result = await browser.storage.local.get(key);
  return (result[key] as T) || null;
};

export const removeData = async (key: string): Promise<void> => {
  await browser.storage.local.remove(key);
};

export const getUserProfile = async (): Promise<UserProfile> => {
  const response = await browser.runtime.sendMessage({
    type: 'GET_USER_PROFILE'
  } as BackgroundMessage);

  const result = response as BackgroundResponse;

  if (result.success && result.data) {
    return result.data as UserProfile;
  } else {
    throw new Error(result.error || 'Failed to get user profile');
  }
};

export const getCalendars = async (): Promise<Calendar[]> => {
  const response = await browser.runtime.sendMessage({
    type: 'GET_CALENDARS'
  } as BackgroundMessage);

  const result = response as BackgroundResponse;

  if (result.success && Array.isArray(result.data)) {
    return result.data as Calendar[];
  } else {
    throw new Error(result.error || 'Failed to get calendars');
  }
};

export const setDefaultCalendar = async (calendarId: string): Promise<void> => {
  await storeData('default_calendar', calendarId);
};

export const getExtensionVersion = (): string => {
  return browser.runtime.getManifest().version;
};

export const getDefaultCalendar = async (): Promise<string | null> => {
  return await getData<string>('default_calendar');
};

/** Type guard for a PendingImport read back from storage. */
const isPendingImport = (value: unknown): value is PendingImport => {
  if (typeof value !== 'object' || value === null || !('status' in value)) {
    return false;
  }
  if (value.status === 'ready') {
    return 'fileName' in value && typeof value.fileName === 'string'
      && 'content' in value && typeof value.content === 'string'
      && 'sourceHost' in value && typeof value.sourceHost === 'string';
  }
  return value.status === 'error' && 'message' in value && typeof value.message === 'string';
};

/**
 * Returns the calendar file the background script stored for this window, and
 * removes it so a reload or a second window doesn't load it again.
 *
 * @returns The stored file or error, or null when there's none or it's malformed.
 */
export const takePendingImport = async (): Promise<PendingImport | null> => {
  const result = await browser.storage.session.get(PENDING_IMPORT_KEY);
  const pending: unknown = result[PENDING_IMPORT_KEY];
  if (pending === undefined) {
    return null;
  }

  await browser.storage.session.remove(PENDING_IMPORT_KEY);
  return isPendingImport(pending) ? pending : null;
};

/**
 * Returns whether .ics downloads open in Chronicler: the setting is on and the
 * permissions it needs are still granted. The user can revoke them from the
 * browser's extension settings without visiting Options.
 */
export const getDownloadInterception = async (): Promise<boolean> => {
  const enabled = (await getData<boolean>(INTERCEPT_DOWNLOADS_KEY)) === true;
  return enabled && browser.permissions.contains(DOWNLOAD_INTERCEPTION_PERMISSIONS);
};

/**
 * Turns "Open .ics downloads in Chronicler" on or off.
 *
 * Turning it on asks for the downloads permission and access to all sites, and
 * saves the setting only if both are granted. Call it straight from a click
 * handler, with no await before it: browsers only show the permission prompt
 * in response to a user action.
 *
 * Turning it off removes both permissions again, so Chronicler doesn't keep
 * access to every site after the setting that needed it is gone. If that also
 * removes a site granted from the right-click menu, the menu asks again.
 *
 * @returns Whether the setting is now on.
 */
export const setDownloadInterception = async (enabled: boolean): Promise<boolean> => {
  if (!enabled) {
    await storeData(INTERCEPT_DOWNLOADS_KEY, false);
    await browser.permissions.remove(DOWNLOAD_INTERCEPTION_PERMISSIONS);
    return false;
  }

  const granted = await browser.permissions.request(DOWNLOAD_INTERCEPTION_PERMISSIONS);
  if (!granted) {
    return false;
  }
  await storeData(INTERCEPT_DOWNLOADS_KEY, true);
  return true;
};
