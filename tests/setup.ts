import { vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

// Mock storage for tests
const mockStorage: Record<string, unknown> = {};
// browser.storage.session, kept apart from local like the real areas
const mockSessionStorage: Record<string, unknown> = {};

// Mock webextension-polyfill
vi.mock('webextension-polyfill', () => ({
  default: {
    storage: {
      local: {
        get: vi.fn((keys: string | string[] | null) => {
          if (keys === null) {
            return Promise.resolve(mockStorage);
          }
          if (typeof keys === 'string') {
            return Promise.resolve({ [keys]: mockStorage[keys] });
          }
          const result: Record<string, unknown> = {};
          keys.forEach(key => {
            if (key in mockStorage) {
              result[key] = mockStorage[key];
            }
          });
          return Promise.resolve(result);
        }),
        set: vi.fn((items: Record<string, unknown>) => {
          Object.assign(mockStorage, items);
          return Promise.resolve();
        }),
        remove: vi.fn((keys: string | string[]) => {
          const keysArray = Array.isArray(keys) ? keys : [keys];
          keysArray.forEach(key => delete mockStorage[key]);
          return Promise.resolve();
        }),
        clear: vi.fn(() => {
          Object.keys(mockStorage).forEach(key => delete mockStorage[key]);
          return Promise.resolve();
        })
      },
      session: {
        get: vi.fn((key: string) => Promise.resolve(
          key in mockSessionStorage ? { [key]: mockSessionStorage[key] } : {}
        )),
        set: vi.fn((items: Record<string, unknown>) => {
          Object.assign(mockSessionStorage, items);
          return Promise.resolve();
        }),
        remove: vi.fn((key: string) => {
          delete mockSessionStorage[key];
          return Promise.resolve();
        })
      }
    },
    tabs: {
      query: vi.fn(() => Promise.resolve([{
        id: 1,
        url: 'https://example.com/test',
        active: true
      }])),
      get: vi.fn((tabId: number) => Promise.resolve({
        id: tabId,
        url: 'https://example.com/test',
        active: true
      })),
      onActivated: {
        addListener: vi.fn()
      },
      onUpdated: {
        addListener: vi.fn()
      }
    },
    runtime: {
      sendMessage: vi.fn(() => Promise.resolve()),
      onMessage: {
        addListener: vi.fn(),
        removeListener: vi.fn()
      },
      onInstalled: {
        addListener: vi.fn()
      },
      onStartup: {
        addListener: vi.fn()
      },
      openOptionsPage: vi.fn().mockResolvedValue(undefined),
      getManifest: vi.fn(() => ({ version: '9.8.7' })),
      getURL: vi.fn((path: string) => `chrome-extension://test/${path}`)
    },
    action: {
      onClicked: {
        addListener: vi.fn()
      }
    },
    windows: {
      create: vi.fn(() => Promise.resolve({}))
    },
    contextMenus: {
      removeAll: vi.fn(() => Promise.resolve()),
      create: vi.fn(() => 'import-calendar-link'),
      onClicked: {
        addListener: vi.fn()
      }
    },
    permissions: {
      request: vi.fn(() => Promise.resolve(true)),
      contains: vi.fn(() => Promise.resolve(true)),
      remove: vi.fn(() => Promise.resolve(true)),
      onAdded: {
        addListener: vi.fn()
      }
    },
    // Present as though the optional permission were granted. onDeterminingFilename
    // is Chrome's; delete it from the mock before importing the background
    // script to test the Firefox path.
    downloads: {
      cancel: vi.fn(() => Promise.resolve()),
      erase: vi.fn(() => Promise.resolve([])),
      onCreated: {
        addListener: vi.fn()
      },
      onDeterminingFilename: {
        addListener: vi.fn()
      }
    },
    sidePanel: {
      open: vi.fn(() => Promise.resolve()),
      setPanelBehavior: vi.fn(() => Promise.resolve())
    },
    sidebarAction: {
      toggle: vi.fn(() => Promise.resolve())
    },
    identity: {
      launchWebAuthFlow: vi.fn(() => Promise.resolve('mock_access_token')),
      getRedirectURL: vi.fn(() => 'https://extension-id.chromiumapp.org/'),
      removeCachedAuthToken: vi.fn(() => Promise.resolve())
    }
  }
}));

// Also mock chrome for backward compatibility (tests that directly use chrome.*)
global.chrome = {
  storage: {
    local: {
      get: vi.fn((keys: string | string[] | null) => {
        if (keys === null) {
          return Promise.resolve(mockStorage);
        }
        if (typeof keys === 'string') {
          return Promise.resolve({ [keys]: mockStorage[keys] });
        }
        const result: Record<string, unknown> = {};
        keys.forEach(key => {
          if (key in mockStorage) {
            result[key] = mockStorage[key];
          }
        });
        return Promise.resolve(result);
      }),
      set: vi.fn((items: Record<string, unknown>) => {
        Object.assign(mockStorage, items);
        return Promise.resolve();
      }),
      remove: vi.fn((keys: string | string[]) => {
        const keysArray = Array.isArray(keys) ? keys : [keys];
        keysArray.forEach(key => delete mockStorage[key]);
        return Promise.resolve();
      }),
      clear: vi.fn(() => {
        Object.keys(mockStorage).forEach(key => delete mockStorage[key]);
        return Promise.resolve();
      })
    }
  },
  tabs: {
    query: vi.fn((_queryInfo: unknown, callback?: (tabs: unknown[]) => void) => {
      const tabs = [{
        id: 1,
        url: 'https://example.com/test',
        active: true
      }];
      if (callback) {
        callback(tabs);
        return undefined;
      }
      return Promise.resolve(tabs);
    }),
    get: vi.fn((tabId: number) => Promise.resolve({
      id: tabId,
      url: 'https://example.com/test',
      active: true
    }))
  },
  runtime: {
    sendMessage: vi.fn(() => Promise.resolve()),
    onMessage: {
      addListener: vi.fn(),
      removeListener: vi.fn()
    }
  },
  sidePanel: {
    open: vi.fn(() => Promise.resolve())
  },
  identity: {
    launchWebAuthFlow: vi.fn(() => Promise.resolve('mock_access_token')),
    getRedirectURL: vi.fn(() => 'https://extension-id.chromiumapp.org/'),
    removeCachedAuthToken: vi.fn(() => Promise.resolve())
  }
} as unknown as typeof chrome;

// Mock global fetch for Google API calls
global.fetch = vi.fn((url: string | URL | Request) => {
  const urlStr = typeof url === 'string' ? url : url instanceof URL ? url.toString() : url.url;

  // Mock Google Calendar API responses
  if (urlStr.includes('googleapis.com/calendar/v3')) {
    if (urlStr.includes('/calendarList')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          items: [
            { id: 'primary', summary: 'Primary Calendar', primary: true },
            { id: 'test@example.com', summary: 'Test Calendar', primary: false }
          ]
        })
      } as Response);
    }
    if (urlStr.includes('/events')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ id: 'event_123', status: 'confirmed' })
      } as Response);
    }
  }

  // Mock Google OAuth2 userinfo API
  if (urlStr.includes('googleapis.com/oauth2/v2/userinfo')) {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        id: 'user_123',
        email: 'test@example.com',
        name: 'Test User',
        picture: 'https://example.com/photo.jpg'
      })
    } as Response);
  }

  // Default fallback
  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve({})
  } as Response);
}) as unknown as typeof fetch;

// Helper to clear mock storage, local and session, between tests
export const clearMockStorage = () => {
  Object.keys(mockStorage).forEach(key => delete mockStorage[key]);
  Object.keys(mockSessionStorage).forEach(key => delete mockSessionStorage[key]);
};

// Helper to set mock storage data
export const setMockStorage = (data: Record<string, unknown>) => {
  Object.assign(mockStorage, data);
};

// Helper to get current mock storage
export const getMockStorage = () => ({ ...mockStorage });

// Helpers to set and read browser.storage.session
export const setMockSessionStorage = (data: Record<string, unknown>) => {
  Object.assign(mockSessionStorage, data);
};

export const getMockSessionStorage = () => ({ ...mockSessionStorage });
