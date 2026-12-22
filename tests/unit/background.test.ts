// Tests for the sign-in token handling in the background script: reusing a
// stored token until it nearly expires, and clearing it on sign-out.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import browser from 'webextension-polyfill';
import type { BackgroundResponse } from '../../src/types';
import { clearMockStorage } from '../setup';

type MessageListener = (message: unknown) => Promise<BackgroundResponse> | undefined;

// Fixed clock so stored expiry times can be checked exactly
const NOW = new Date('2026-01-01T12:00:00Z').getTime();
const REDIRECT_URL = 'https://extension-id.chromiumapp.org/';

describe('background', () => {
  let sendMessage: (type: string) => Promise<BackgroundResponse> | undefined;

  beforeAll(async () => {
    // The background script registers its listeners when it's imported
    await import('../../src/background');
    const listener = vi.mocked(browser.runtime.onMessage.addListener).mock.calls[0][0] as MessageListener;
    sendMessage = (type) => listener({ type });
  });

  beforeEach(() => {
    clearMockStorage();
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.spyOn(console, 'error').mockImplementation(() => {});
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
  });

  describe('CLEAR_AUTH', () => {
    it('should remove the stored token and its expiry time', async () => {
      await browser.storage.local.set({ access_token: 'stored_token', token_expires_at: NOW + 60 * 60 * 1000 });

      expect(await sendMessage('CLEAR_AUTH')).toEqual({ success: true });
      expect(await browser.storage.local.get(['access_token', 'token_expires_at'])).toEqual({});
    });
  });
});
