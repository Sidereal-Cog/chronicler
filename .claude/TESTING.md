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

- `tests/unit/` - `browserApi`, `googleCalendar`, and `icsParser`
- `tests/components/` - `App`, `LoginScreen`, and `Options`
- `tests/setup.ts` - Global mocks

Three suites in `App.test.tsx` (input validation, file handling, and import flow; 19 tests) are skipped.

## Coverage Goals

- 80% or more for critical paths: ICS parsing, import, and OAuth
- 100% for utility functions
- 60% or more for UI components

## Global Mocks

`tests/setup.ts` mocks `webextension-polyfill`, `chrome`, and `fetch`.

**Storage** is kept in memory. Clear it between tests:

```typescript
import { setMockStorage, clearMockStorage, getMockStorage } from '../setup';

beforeEach(() => {
  clearMockStorage();
});

setMockStorage({ default_calendar: 'primary' });
```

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
- Wrap state changes in `act()`, and flush promises after rendering:

```typescript
const flushPromises = () => act(async () => {
  await new Promise(resolve => setTimeout(resolve, 0));
});
```

Don't rely on the `simulateDrop` helper in `App.test.tsx`. Synthetic drops don't carry the file in the test environment, and only the skipped suites use it.
