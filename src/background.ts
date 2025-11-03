import browser from 'webextension-polyfill';
import type { BackgroundMessage, BackgroundResponse } from './types';

// Background service worker for handling OAuth and API requests

console.log('Chronicler background service worker loaded');

// Handle installation
browser.runtime.onInstalled.addListener(() => {
  console.log('Chronicler extension installed');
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

    case 'IMPORT_EVENTS':
      return handleImportEvents(msg.payload);

    default:
      return Promise.resolve({
        success: false,
        error: 'Unknown message type'
      });
  }
});

async function handleGetAuthToken(): Promise<BackgroundResponse> {
  try {
    // Use Chrome identity API to get OAuth token
    // Type assertion needed as identity API is not in polyfill types yet
    const browserWithIdentity = browser as typeof browser & {
      identity: {
        getAuthToken: (details: { interactive: boolean }) => Promise<string>;
      };
    };

    const token = await browserWithIdentity.identity.getAuthToken({ interactive: true });

    if (token) {
      return {
        success: true,
        data: token
      };
    } else {
      return {
        success: false,
        error: 'Failed to obtain auth token'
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
    // Type assertion needed as identity API is not in polyfill types yet
    const browserWithIdentity = browser as typeof browser & {
      identity: {
        getAuthToken: (details: { interactive: boolean }) => Promise<string>;
        removeCachedAuthToken: (details: { token: string }) => Promise<void>;
      };
    };

    // Get current token
    const token = await browserWithIdentity.identity.getAuthToken({ interactive: false });

    if (token) {
      // Remove cached token
      await browserWithIdentity.identity.removeCachedAuthToken({ token });
    }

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
