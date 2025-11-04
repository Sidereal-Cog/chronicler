# Chrome Extension Development Guide

This guide establishes conventions and best practices for building Chrome/Brave/Firefox extensions with a modern TypeScript + React stack.

## Tech Stack Standards

### Core Technologies

* **React 19** - UI framework with hooks only (no class components)
* **TypeScript** - Strict mode, full type safety throughout
* **Tailwind CSS** - Utility-first styling (no custom CSS files except dynamic calculations)
* **Vite** - Build tool and dev server
* **Chrome Extension Manifest V3** - Modern extension API
* **webextension-polyfill** - Cross-browser API compatibility

### Recommended Libraries

* **lucide-react** - Icon components (lightweight, tree-shakeable)
* **@types/chrome** - Chrome extension API types
* **@types/webextension-polyfill** - WebExtensions polyfill types

## Project Structure

```
extension-name/
├── src/
│   ├── App.tsx                  # Main UI component
│   ├── background.ts            # Service worker/background script
│   ├── content.ts               # Content script (if needed)
│   ├── types.ts                 # TypeScript interfaces
│   ├── utils/                   # Utility functions
│   ├── main.tsx                 # React entry point
│   └── index.css                # Tailwind imports
├── tests/
│   ├── setup.ts                 # Test configuration
│   ├── unit/                    # Unit tests
│   └── components/              # Component tests
├── public/
│   └── assets/                  # Icons, images
├── manifest-chrome.json         # Chrome manifest
├── manifest-firefox.json        # Firefox manifest (if supporting Firefox)
├── index.html                   # Extension UI entry point
├── vite.config.ts               # Vite configuration
├── tailwind.config.js           # Tailwind configuration
└── package.json                 # Dependencies
```

## Code Style & Standards

### TypeScript

* **Strict mode always** - Enable all strict checks
* **No `any` types** - Use proper types or `unknown` with type guards
* **Interface over type** - Use interfaces for object shapes
* **Explicit return types** - On all exported functions
* **Type imports** - Use `import type` for type-only imports

```typescript
// Good
export interface UserData {
  id: string;
  name: string;
  email: string;
}

export const processUser = (user: UserData): string => {
  return user.name;
};

// Bad
export const processUser = (user: any) => {
  return user.name;
};
```

### React

* **Functional components only** - No class components
* **Hooks exclusively** - useState, useEffect, useCallback, useMemo, useRef
* **Props interfaces** - Define prop types explicitly
* **Component file structure** - Imports → interfaces → component → export

```typescript
import { useState, useEffect } from 'react';

interface ButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export const Button = ({ label, onClick, disabled = false }: ButtonProps) => {
  return (
    <button onClick={onClick} disabled={disabled}>
      {label}
    </button>
  );
};
```

### Tailwind CSS

* **Utility classes only** - No custom CSS files
* **No inline styles** - Exception: dynamic calculations (e.g., heights)
* **Consistent spacing** - Use p-3/p-4 for padding, gap-2/gap-3 for gaps
* **Semantic color names** - Define theme colors in tailwind.config.js

```typescript
// Good
<div className="flex flex-col gap-3 p-4 bg-indigo-50 rounded-lg">

// Bad
<div style={{ padding: '16px', backgroundColor: '#eef2ff' }}>
```

## Multi-Browser Support

### Browser API Usage

**Always use webextension-polyfill** to normalize differences between Chrome and Firefox:

```typescript
import browser from 'webextension-polyfill';

// Good - works in both Chrome and Firefox
const tabs = await browser.tabs.query({ active: true });

// Bad - Chrome-only
const tabs = await chrome.tabs.query({ active: true });
```

### Type Assertions for Browser-Specific APIs

Some APIs aren't in the polyfill types yet (like Chrome's `sidePanel`):

```typescript
// Type assertion for Chrome-specific API
const hasSidePanel = typeof (browser as any).sidePanel !== 'undefined';

if (hasSidePanel) {
  await (browser as any).sidePanel.open({ windowId });
}
```

### Message Listener Type Guards

Browser polyfill requires proper type guards for messages:

```typescript
interface MyMessage {
  type: 'ACTION_TYPE';
  payload: string;
}

browser.runtime.onMessage.addListener((message: unknown) => {
  if (typeof message === 'object' && message !== null && 'type' in message) {
    const msg = message as MyMessage;
    // Now safe to use msg.type and msg.payload
  }
});
```

### Build Configuration

Support both Chrome and Firefox with separate manifests and build outputs:

```json
// package.json scripts
{
  "scripts": {
    "dev": "vite build --watch --mode development",
    "dev:firefox": "vite build --watch --mode development-firefox",
    "build": "npm run build:chrome && npm run build:firefox",
    "build:chrome": "vite build --mode production",
    "build:firefox": "vite build --mode production-firefox"
  }
}
```

**Vite config example:**

```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const isFirefox = mode.includes('firefox');
  
  return {
    plugins: [react()],
    build: {
      outDir: `dist/${isFirefox ? 'firefox' : 'chrome'}`,
      rollupOptions: {
        input: {
          main: 'index.html',
          background: 'src/background.ts'
        }
      }
    }
  };
});
```

## Architecture Patterns

### Separation of Concerns

**Keep browser APIs isolated from React components:**

```typescript
// utils/browserApi.ts - Isolate browser API calls
import browser from 'webextension-polyfill';

export const getCurrentTab = async () => {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  return tabs[0];
};

// App.tsx - Use utility functions, not direct API calls
import { getCurrentTab } from './utils/browserApi';

export const App = () => {
  const [tab, setTab] = useState(null);
  
  useEffect(() => {
    getCurrentTab().then(setTab);
  }, []);
};
```

### Storage Patterns

**Use browser.storage.local, never localStorage/sessionStorage:**

```typescript
// Good - Browser extension storage
await browser.storage.local.set({ key: value });
const data = await browser.storage.local.get('key');

// Bad - Won't work properly in extensions
localStorage.setItem('key', value);
```

### Message Passing

**Background ↔ Content Script communication:**

```typescript
// background.ts
browser.runtime.onMessage.addListener((message: unknown) => {
  if (isValidMessage(message)) {
    // Handle message
    return Promise.resolve({ success: true });
  }
});

// content.ts or App.tsx
const response = await browser.runtime.sendMessage({
  type: 'ACTION',
  payload: data
});
```

## Testing Standards

### Test Structure

```
tests/
├── setup.ts              # Global mocks and configuration
├── unit/                 # Pure function tests
│   └── utils.test.ts
└── components/           # React component tests
    └── App.test.tsx
```

### Testing Stack

* **Vitest** - Fast test runner with native ESM
* **@testing-library/react** - Component testing
* **@testing-library/user-event** - User interaction simulation
* **happy-dom** - Lightweight DOM environment

### Mock Setup Pattern

**Set up mocks BEFORE imports:**

```typescript
import { describe, it, expect, vi } from 'vitest';

// 1. Mock BEFORE import
vi.mock('webextension-polyfill', () => ({
  default: {
    tabs: {
      query: vi.fn()
    }
  }
}));

// 2. Import AFTER mocks
const { myFunction } = await import('../../src/myModule');

// 3. Use in tests
it('should work', async () => {
  const element = await screen.findByText('Expected');
  expect(element).toBeInTheDocument();
});
```

### Browser API Mocking

```typescript
// tests/setup.ts
import { vi } from 'vitest';

// Mock webextension-polyfill
vi.mock('webextension-polyfill', () => ({
  default: {
    tabs: {
      query: vi.fn().mockResolvedValue([{ id: 1, url: 'https://example.com' }])
    },
    storage: {
      local: {
        get: vi.fn().mockResolvedValue({}),
        set: vi.fn().mockResolvedValue(undefined)
      }
    }
  }
}));

// Also mock chrome API for legacy compatibility
global.chrome = {
  tabs: {
    query: vi.fn((query, callback) => {
      const result = [{ id: 1, url: 'https://example.com' }];
      if (callback) {
        callback(result);
        return undefined;
      }
      return Promise.resolve(result);
    })
  }
} as any;
```

## Common Patterns

### Auto-scaling Textareas

```typescript
import { useRef, useEffect } from 'react';

const TextareaAutosize = ({ value, onChange }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [value]);
  
  return (
    <textarea
      ref={textareaRef}
      value={value}
      onChange={onChange}
      className="w-full resize-none"
    />
  );
};
```

### Cleanup in useEffect

**Always return cleanup functions for listeners:**

```typescript
useEffect(() => {
  const listener = (message: unknown) => {
    // Handle message
  };
  
  browser.runtime.onMessage.addListener(listener);
  
  // Cleanup on unmount
  return () => {
    browser.runtime.onMessage.removeListener(listener);
  };
}, []);
```

## Things to Avoid

* **Don't use localStorage/sessionStorage** - Use browser.storage.local
* **Don't use chrome.* directly** - Use browser.* from webextension-polyfill
* **Don't add unnecessary dependencies** - Keep the bundle small
* **Don't use class components** - Functional components only
* **Don't use custom CSS files** - Tailwind utilities only
* **Don't use `any` types** - Proper types or `unknown` with guards
* **Don't forget cleanup functions** - Always clean up listeners
* **Don't mix concerns** - Keep browser APIs separate from React components

## Manifest Guidelines

### Manifest V3 Structure

```json
{
  "manifest_version": 3,
  "name": "Extension Name",
  "version": "1.0.0",
  "description": "Short description",
  
  "permissions": [
    "storage",
    "tabs"
  ],
  
  "action": {
    "default_popup": "index.html",
    "default_icon": "assets/icon.png"
  },
  
  "background": {
    "service_worker": "service-worker.js",
    "type": "module"
  },
  
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content.js"]
    }
  ]
}
```

### Chrome vs Firefox Differences

**Chrome (manifest-chrome.json):**
```json
{
  "side_panel": {
    "default_path": "index.html"
  },
  "options_page": "options.html"
}
```

**Firefox (manifest-firefox.json):**
```json
{
  "sidebar_action": {
    "default_panel": "index.html"
  },
  "options_ui": {
    "page": "options.html"
  },
  "browser_specific_settings": {
    "gecko": {
      "id": "extension@example.com"
    }
  }
}
```

## Development Workflow

### Build Process

1. Development: `npm run dev` (watch mode)
2. Make changes
3. Refresh extension in `chrome://extensions/`
4. Test in browser
5. Check service worker console for errors

### Testing Firefox

1. Build Firefox version: `npm run build:firefox`
2. Navigate to `about:debugging#/runtime/this-firefox`
3. Click "Load Temporary Add-on"
4. Select `dist/firefox/manifest.json`
5. Note: Temporary add-ons are removed when Firefox closes

### Debugging

* **Service worker errors**: Click "service worker (inactive)" in chrome://extensions/
* **Content script errors**: Open browser DevTools console on the page
* **Popup/sidebar errors**: Right-click extension → Inspect

## Performance Tips

* **Dynamic imports** - For large libraries: `const { heavy } = await import('./heavy')`
* **Lazy loading** - Don't load everything upfront
* **Debounce storage writes** - Don't write on every keystroke
* **Minimize bundle size** - Tree-shake unused code

## Security Considerations

* **Content Security Policy** - Follow Manifest V3 CSP requirements
* **Sanitize user input** - Always validate and sanitize
* **Minimal permissions** - Only request what you need
* **Host permissions** - Be specific, avoid `<all_urls>` if possible

This guide prioritizes maintainability, type safety, and cross-browser compatibility.
