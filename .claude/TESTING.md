# Testing

Chronicler uses Vitest, React Testing Library, and happy-dom.

```bash
npm test                          # Watch mode
npm run test:run                  # Once
npm run test:ui                   # Vitest UI
npm run test:coverage             # Coverage report, in coverage/
npm test -- icsParser.test.ts     # One file
npm test -- -t "name of test"     # One test
```

## Layout

- `tests/unit/` - `background`, `browserApi`, `calendarFetch`, `googleCalendar`, and `icsParser`. `background.firefox.test.ts` covers the Firefox download path: the background script picks its download listener when it's imported, so that file deletes `downloads.onDeterminingFilename` from the mock first.
- `tests/components/` - `App`, `LoginScreen`, and `Options`
- `tests/setup.ts` - Global mocks

## Coverage Goals

- 80% or more for critical paths: ICS parsing, import, and OAuth
- 100% for utility functions
- 60% or more for UI components

## Global Mocks

`tests/setup.ts` mocks `webextension-polyfill`, `chrome`, and `fetch`.

**Storage** is kept in memory, with `local` and `session` kept apart. `clearMockStorage` clears both. Clear it between tests:

```typescript
import { setMockStorage, clearMockStorage, getMockStorage } from '../setup';

beforeEach(() => {
  clearMockStorage();
});

setMockStorage({ default_calendar: 'primary' });
setMockSessionStorage({ pending_import: { status: 'error', message: 'Failed' } });
```

**Optional permissions** are granted by default: `permissions.request` and `permissions.contains` resolve `true`, and `browser.downloads` exists.

**Google APIs** return successful responses by default. To override one:

```typescript
vi.mocked(global.fetch).mockResolvedValueOnce({
  ok: false,
  status: 403,
  statusText: 'Forbidden',
  json: () => Promise.resolve({ error: { message: 'Access denied' } })
} as Response);
```

## Patterns

- Call `vi.clearAllMocks()` in `beforeEach`.
- Set up mocks before importing the module under test. Use `await import()` when the order matters.
- Use `vi.spyOn()` to override a single browser API or `browserApi` function.
- Use `findBy` queries instead of `getBy` with `waitFor`.
- Flush promises after rendering:

```typescript
const flushPromises = () => act(async () => {
  await new Promise(resolve => setTimeout(resolve, 0));
});
```

- Don't wrap user-event calls in `act()`. user-event already does, and nesting them prints "The current testing environment is not configured to support act(...)".
- With fake timers, attach a `rejects` assertion before advancing the timers, so the rejection is never unhandled. Retried requests back off for 1, 2, then 4 seconds.

## Loading Files in `App.test.tsx`

- `uploadFile(user, file)` selects a file with the hidden file input. To select a file the input's `accept` would block, such as a `.txt`, create the user with `userEvent.setup({ applyAccept: false })`.
- `dropFiles(element, ...files)` drops files on the drop zone with `fireEvent`. Don't build a `new DragEvent()`: happy-dom ignores its `dataTransfer`, so the file never arrives.
- `mockParse(count, fileName)` makes the parser return that many events, and `renderSignedIn()` renders the main screen.
