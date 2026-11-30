import { describe, it, expect, beforeEach, vi } from 'vitest';
import browser from 'webextension-polyfill';
import {
  checkAuthStatus,
  getAuthToken,
  clearAuth,
  storeData,
  getData,
  removeData,
  getUserProfile,
  getCalendars,
  setDefaultCalendar,
  getDefaultCalendar,
  getExtensionVersion
} from '../../src/utils/browserApi';
import { clearMockStorage } from '../setup';

describe('browserApi', () => {
  beforeEach(() => {
    clearMockStorage();
    vi.clearAllMocks();
  });

  describe('getExtensionVersion', () => {
    it('should return the version from the manifest', () => {
      expect(getExtensionVersion()).toBe('9.8.7');
    });
  });

  describe('checkAuthStatus', () => {
    it('should return true when authenticated', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: true,
        data: true
      });

      const result = await checkAuthStatus();

      expect(result).toBe(true);
      expect(browser.runtime.sendMessage).toHaveBeenCalledWith({
        type: 'CHECK_AUTH_STATUS'
      });
    });

    it('should return false when not authenticated', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: true,
        data: false
      });

      const result = await checkAuthStatus();

      expect(result).toBe(false);
    });

    it('should return false on error', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: false,
        error: 'Auth check failed'
      });

      const result = await checkAuthStatus();

      expect(result).toBe(false);
    });
  });

  describe('getAuthToken', () => {
    it('should return auth token on success', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: true,
        data: 'test_token_12345'
      });

      const token = await getAuthToken();

      expect(token).toBe('test_token_12345');
      expect(browser.runtime.sendMessage).toHaveBeenCalledWith({
        type: 'GET_AUTH_TOKEN'
      });
    });

    it('should throw error when token retrieval fails', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: false,
        error: 'Authentication failed'
      });

      await expect(getAuthToken()).rejects.toThrow('Authentication failed');
    });

    it('should throw default error message when no error provided', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: false
      });

      await expect(getAuthToken()).rejects.toThrow('Failed to get auth token');
    });
  });

  describe('clearAuth', () => {
    it('should clear authentication successfully', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: true
      });

      await clearAuth();

      expect(browser.runtime.sendMessage).toHaveBeenCalledWith({
        type: 'CLEAR_AUTH'
      });
    });

    it('should throw error when clear auth fails', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: false,
        error: 'Failed to clear credentials'
      });

      await expect(clearAuth()).rejects.toThrow('Failed to clear credentials');
    });

    it('should throw default error message when no error provided', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: false
      });

      await expect(clearAuth()).rejects.toThrow('Failed to clear auth');
    });
  });

  describe('storeData', () => {
    it('should store string data', async () => {
      await storeData('test_key', 'test_value');

      expect(browser.storage.local.set).toHaveBeenCalledWith({
        test_key: 'test_value'
      });
    });

    it('should store object data', async () => {
      const testData = { name: 'John', age: 30 };
      await storeData('user_data', testData);

      expect(browser.storage.local.set).toHaveBeenCalledWith({
        user_data: testData
      });
    });

    it('should store array data', async () => {
      const testArray = ['item1', 'item2', 'item3'];
      await storeData('items', testArray);

      expect(browser.storage.local.set).toHaveBeenCalledWith({
        items: testArray
      });
    });
  });

  describe('getData', () => {
    it('should retrieve stored data', async () => {
      const testData = { name: 'John' };
      vi.mocked(browser.storage.local.get).mockResolvedValue({
        test_key: testData
      });

      const result = await getData<typeof testData>('test_key');

      expect(result).toEqual(testData);
      expect(browser.storage.local.get).toHaveBeenCalledWith('test_key');
    });

    it('should return null for non-existent key', async () => {
      vi.mocked(browser.storage.local.get).mockResolvedValue({});

      const result = await getData<string>('non_existent');

      expect(result).toBeNull();
    });

    it('should handle undefined values as null', async () => {
      vi.mocked(browser.storage.local.get).mockResolvedValue({
        test_key: undefined
      });

      const result = await getData<string>('test_key');

      expect(result).toBeNull();
    });
  });

  describe('removeData', () => {
    it('should remove data by key', async () => {
      await removeData('test_key');

      expect(browser.storage.local.remove).toHaveBeenCalledWith('test_key');
    });
  });

  describe('getUserProfile', () => {
    it('should return user profile on success', async () => {
      const mockProfile = {
        id: 'user_123',
        email: 'test@example.com',
        name: 'Test User',
        picture: 'https://example.com/photo.jpg'
      };

      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: true,
        data: mockProfile
      });

      const profile = await getUserProfile();

      expect(profile).toEqual(mockProfile);
      expect(browser.runtime.sendMessage).toHaveBeenCalledWith({
        type: 'GET_USER_PROFILE'
      });
    });

    it('should throw error when profile fetch fails', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: false,
        error: 'Profile fetch failed'
      });

      await expect(getUserProfile()).rejects.toThrow('Profile fetch failed');
    });

    it('should throw default error message when no error provided', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: false
      });

      await expect(getUserProfile()).rejects.toThrow('Failed to get user profile');
    });
  });

  describe('getCalendars', () => {
    it('should return calendars list on success', async () => {
      const mockCalendars = [
        { id: 'primary', summary: 'Primary Calendar', primary: true },
        { id: 'test@example.com', summary: 'Test Calendar', primary: false }
      ];

      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: true,
        data: mockCalendars
      });

      const calendars = await getCalendars();

      expect(calendars).toEqual(mockCalendars);
      expect(browser.runtime.sendMessage).toHaveBeenCalledWith({
        type: 'GET_CALENDARS'
      });
    });

    it('should throw error when calendars fetch fails', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: false,
        error: 'Failed to fetch calendars'
      });

      await expect(getCalendars()).rejects.toThrow('Failed to fetch calendars');
    });

    it('should throw error when response is not an array', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: true,
        data: 'not an array'
      });

      await expect(getCalendars()).rejects.toThrow('Failed to get calendars');
    });

    it('should throw default error message when no error provided', async () => {
      vi.mocked(browser.runtime.sendMessage).mockResolvedValue({
        success: false
      });

      await expect(getCalendars()).rejects.toThrow('Failed to get calendars');
    });
  });

  describe('setDefaultCalendar', () => {
    it('should store default calendar ID', async () => {
      await setDefaultCalendar('primary');

      expect(browser.storage.local.set).toHaveBeenCalledWith({
        default_calendar: 'primary'
      });
    });

    it('should store custom calendar ID', async () => {
      await setDefaultCalendar('custom@example.com');

      expect(browser.storage.local.set).toHaveBeenCalledWith({
        default_calendar: 'custom@example.com'
      });
    });
  });

  describe('getDefaultCalendar', () => {
    it('should return stored default calendar ID', async () => {
      vi.mocked(browser.storage.local.get).mockResolvedValue({
        default_calendar: 'primary'
      });

      const calendarId = await getDefaultCalendar();

      expect(calendarId).toBe('primary');
      expect(browser.storage.local.get).toHaveBeenCalledWith('default_calendar');
    });

    it('should return null when no default calendar is set', async () => {
      vi.mocked(browser.storage.local.get).mockResolvedValue({});

      const calendarId = await getDefaultCalendar();

      expect(calendarId).toBeNull();
    });
  });
});
