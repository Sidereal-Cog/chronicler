import browser from 'webextension-polyfill';
import type { BackgroundMessage, BackgroundResponse, UserProfile, Calendar } from '../types';

// Browser API wrapper functions - isolates browser APIs from React components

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
