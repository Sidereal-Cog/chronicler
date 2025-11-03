# Chrome Extension Quick Reference

Fast lookup for common patterns, gotchas, and troubleshooting.

## Quick Checklist

Before committing code, verify:
- [ ] Using `browser.*` from webextension-polyfill, not `chrome.*`
- [ ] All TypeScript types defined (no `any`)
- [ ] Functional React components with hooks only
- [ ] Tailwind utilities for styling (no custom CSS)
- [ ] Browser APIs isolated from React components
- [ ] Cleanup functions in useEffect hooks
- [ ] Tests passing (`npm test`)
- [ ] Both browsers tested if multi-browser (Chrome + Firefox)

## Common Patterns

### Browser API Call
```typescript
import browser from 'webextension-polyfill';
const tabs = await browser.tabs.query({ active: true, currentWindow: true });
```

### Storage
```typescript
// Write
await browser.storage.local.set({ key: value });

// Read
const result = await browser.storage.local.get('key');
const value = result.key;
```

### Message Passing
```typescript
// Send
const response = await browser.runtime.sendMessage({ type: 'ACTION', data });

// Receive
browser.runtime.onMessage.addListener((message: unknown) => {
  if (typeof message === 'object' && message !== null && 'type' in message) {
    // Type guard passed, safe to use
  }
});
```

### React + useEffect Cleanup
```typescript
useEffect(() => {
  const listener = (msg: unknown) => { /* handle */ };
  browser.runtime.onMessage.addListener(listener);
  
  return () => browser.runtime.onMessage.removeListener(listener);
}, []);
```

### Auto-resize Textarea
```typescript
const ref = useRef<HTMLTextAreaElement>(null);

useEffect(() => {
  if (ref.current) {
    ref.current.style.height = 'auto';
    ref.current.style.height = `${ref.current.scrollHeight}px`;
  }
}, [value]);

<textarea ref={ref} value={value} onChange={...} />
```

### Dynamic Import
```typescript
// For large libraries or conditional features
const handleAction = async () => {
  const { heavyFunction } = await import('./heavy');
  await heavyFunction();
};
```

## Common Gotchas

### ❌ Don't Use
```typescript
chrome.tabs.query(...)           // Use browser.tabs.query
localStorage.setItem(...)        // Use browser.storage.local
<div style={{ color: 'red' }}>  // Use Tailwind classes
class MyComponent extends React  // Use functional components
const data: any = ...            // Use proper types
```

### ✅ Do Use
```typescript
browser.tabs.query(...)
await browser.storage.local.set(...)
<div className="text-red-500">
const MyComponent = () => { ... }
const data: MyData = ...
```

## Troubleshooting

### "Module not found" in tests
**Cause**: Mocks set up after imports  
**Fix**: Use `vi.mock()` before `await import()`

### "chrome is not defined"
**Cause**: Using chrome.* instead of browser.*  
**Fix**: Import and use `browser` from 'webextension-polyfill'

### Service worker not updating
**Cause**: Extension not refreshed  
**Fix**: Click refresh icon in chrome://extensions/

### Content script errors not showing
**Cause**: Looking in wrong console  
**Fix**: Open DevTools on the actual webpage, not extension

### Textarea not auto-sizing
**Cause**: Inline onChange handler or no useEffect  
**Fix**: Use ref + useEffect pattern (see above)

### React "act()" warnings in tests
**Cause**: State updates not wrapped  
**Fix**: Use `await screen.findBy...` queries, wrap updates in `act()`

### Extension doesn't work in Firefox
**Cause**: Missing browser_specific_settings or wrong manifest  
**Fix**: Add gecko.id in manifest-firefox.json

### TypeScript error on browser API
**Cause**: Browser-specific API not in polyfill types  
**Fix**: Use type assertion: `(browser as any).sidePanel`

### Storage not persisting
**Cause**: Using localStorage instead of browser.storage  
**Fix**: Switch to `browser.storage.local`

## File Structure Template

```
my-extension/
├── src/
│   ├── App.tsx              # Main UI
│   ├── background.ts        # Service worker
│   ├── types.ts             # TypeScript types
│   ├── utils/
│   │   └── browserApi.ts    # Browser API wrappers
│   ├── main.tsx             # React entry
│   └── index.css            # Tailwind imports only
├── tests/
│   ├── setup.ts             # Global mocks
│   ├── unit/
│   └── components/
├── manifest-chrome.json
├── manifest-firefox.json    # If multi-browser
├── index.html
└── vite.config.ts
```

## Testing Quick Start

```typescript
// tests/setup.ts
import { vi } from 'vitest';

vi.mock('webextension-polyfill', () => ({
  default: {
    tabs: { query: vi.fn() },
    storage: { 
      local: {
        get: vi.fn().mockResolvedValue({}),
        set: vi.fn()
      }
    }
  }
}));

// tests/unit/myModule.test.ts
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../src/dependency', () => ({ ... }));

const { myFunction } = await import('../../src/myModule');

describe('myFunction', () => {
  it('should work', async () => {
    const result = await myFunction();
    expect(result).toBe(expected);
  });
});
```

## Multi-Browser Build

```json
// package.json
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

```typescript
// vite.config.ts
export default defineConfig(({ mode }) => ({
  build: {
    outDir: `dist/${mode.includes('firefox') ? 'firefox' : 'chrome'}`
  }
}));
```

## Manifest Essentials

### Chrome
```json
{
  "manifest_version": 3,
  "permissions": ["storage", "tabs"],
  "background": {
    "service_worker": "service-worker.js",
    "type": "module"
  },
  "action": { "default_popup": "index.html" }
}
```

### Firefox Additions
```json
{
  "browser_specific_settings": {
    "gecko": {
      "id": "extension@example.com"
    }
  }
}
```

## Color Palette Standard

Use semantic names in tailwind.config.js:

```javascript
theme: {
  extend: {
    colors: {
      primary: colors.indigo,
      accent: colors.purple,
      // Define your palette here
    }
  }
}
```

Then in components: `bg-primary-500`, `text-accent-600`, etc.

## When to Use What

| Scenario | Solution |
|----------|----------|
| Store data | `browser.storage.local` |
| Background work | Service worker (background.ts) |
| Modify webpage | Content script |
| Show UI | Popup, side panel, or options page |
| Icons | lucide-react |
| Styling | Tailwind utilities |
| Complex state | useState + useEffect |
| Side effects | useEffect with cleanup |
| Expensive compute | useMemo |
| Callback stability | useCallback |
| DOM reference | useRef |

## Performance Checklist

- [ ] Large libraries dynamically imported
- [ ] Storage writes debounced (not on every keystroke)
- [ ] Images optimized and properly sized
- [ ] Unused code tree-shaken
- [ ] Bundle size checked (`npm run build` then check dist/)
- [ ] No memory leaks (cleanup functions present)

## Final Pre-Release Check

1. Update version in package.json
2. Update version in both manifests
3. Run `npm run build`
4. Test Chrome build thoroughly
5. Test Firefox build (if supported)
6. Check bundle size
7. Review permissions requested
8. Update README if needed
9. Create release zip: `cd dist/chrome && zip -r ../../release.zip *`

Keep this guide open while developing for quick pattern lookups!
