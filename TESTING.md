# Testing Guide

Chronicler uses Vitest and React Testing Library for automated testing.

## Installation

Test dependencies are already installed. If you need to reinstall:

```bash
npm install -D vitest @testing-library/react @testing-library/user-event @testing-library/jest-dom happy-dom @vitest/ui @vitest/coverage-v8
```

## Running Tests

```bash
# Run tests in watch mode
npm test

# Run tests once (CI mode)
npm run test:run

# Run tests with UI
npm run test:ui

# Run tests with coverage report
npm run test:coverage
```

## Test Structure

```
tests/
├── unit/                # Unit tests for utilities
│   ├── icsParser.test.ts
│   ├── browserApi.test.ts
│   └── googleCalendar.test.ts
├── components/          # Component tests
│   ├── App.test.tsx
│   ├── LoginScreen.test.tsx
│   └── Options.test.tsx
└── setup.ts            # Test configuration and mocks

src/                    # Production code (no test files)
```

## Writing Tests

### Unit Tests (Utility Functions)

Test pure functions in `icsParser.ts`, `browserApi.ts`, `googleCalendar.ts`, etc.

**Important**: When testing modules that use browser APIs or external dependencies, mock them BEFORE importing:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import browser from 'webextension-polyfill';

describe('yourFunction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should do something specific', async () => {
    vi.spyOn(browser.storage.local, 'get').mockResolvedValue({ key: 'value' });

    const { yourFunction } = await import('../../src/yourModule');
    const result = await yourFunction(input);

    expect(result).toBe(expectedOutput);
  });
});
```

### Component Tests

Test React components with user interactions using **promise-based patterns** to avoid async timing issues:

```typescript
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import YourComponent from '../../src/YourComponent';

// Helper to flush all promises
const flushPromises = () => act(async () => {
  await new Promise(resolve => setTimeout(resolve, 0));
});

it('should handle user interaction', async () => {
  const user = userEvent.setup();
  render(<YourComponent />);

  // Flush any mount effects
  await flushPromises();

  // Use findBy queries (returns promise) instead of getBy + waitFor
  const button = await screen.findByRole('button', { name: /click me/i });

  // Wrap async actions in act()
  await act(async () => {
    await user.click(button);
  });

  await flushPromises();

  // Use findBy to wait for element
  const result = await screen.findByText(/success/i);
  expect(result).toBeInTheDocument();
});
```

**Key patterns:**
- Use `findBy` queries (promise-based) instead of `getBy` + `waitFor`
- Flush promises with `flushPromises()` helper after renders
- Wrap user actions in `act()` for state updates
- Always await async operations

## Mocking

### Chrome APIs

Chrome/browser APIs are automatically mocked in `tests/setup.ts`. The setup includes:

- `browser.storage.local` - Storage operations
- `browser.runtime` - Message passing and extension APIs
- `browser.identity` - OAuth authentication
- `browser.tabs` - Tab management
- Global `fetch` - HTTP requests to Google APIs

Use the helpers for storage:

```typescript
import { setMockStorage, clearMockStorage } from '../setup';

beforeEach(() => {
  clearMockStorage();
});

it('should load from storage', async () => {
  setMockStorage({ 'key': 'value' });
  // Your test here
});
```

### Google APIs

The global `fetch` mock in `tests/setup.ts` handles Google Calendar API and OAuth2 API requests. To customize behavior in a specific test:

```typescript
import { vi } from 'vitest';

it('should handle API error', async () => {
  vi.mocked(global.fetch).mockResolvedValueOnce({
    ok: false,
    status: 403,
    statusText: 'Forbidden',
    json: () => Promise.resolve({ error: { message: 'Access denied' } })
  } as Response);

  // Your test here
});
```

## Test Coverage

Aim for:
- **80%+ coverage** for critical paths (ICS parsing, import logic, OAuth flow)
- **100% coverage** for utility functions (browserApi, googleCalendar)
- **60%+ coverage** for UI components

Check coverage with:

```bash
npm run test:coverage
```

Coverage report will be generated in `coverage/` directory.

## Common Patterns

### Testing Async Operations

```typescript
import { waitFor } from '@testing-library/react';

await waitFor(() => {
  expect(screen.getByText('Loaded')).toBeInTheDocument();
});
```

### Testing Form Inputs

```typescript
const user = userEvent.setup();
const input = screen.getByPlaceholderText(/enter text/i);

await user.type(input, 'my text');
await user.keyboard('{Enter}');
```

### Testing File Upload

```typescript
const user = userEvent.setup();
const fileInput = screen.getByLabelText(/upload file/i);
const file = new File(['content'], 'test.ics', { type: 'text/calendar' });

await act(async () => {
  await user.upload(fileInput, file);
});
```

### Testing Browser Storage

```typescript
import { setMockStorage } from '../setup';

setMockStorage({
  'default_calendar': 'primary'
});

// Your test here
```

### Testing Drag and Drop

```typescript
const simulateDrop = async (element: HTMLElement, file: File) => {
  const dataTransfer = {
    files: [file],
    types: ['Files']
  };

  await act(async () => {
    element.dispatchEvent(
      new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dataTransfer as any })
    );
  });

  await act(async () => {
    element.dispatchEvent(
      new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dataTransfer as any })
    );
  });
};
```

## Example Tests

### Unit Test Example (icsParser.test.ts)

```typescript
import { describe, it, expect } from 'vitest';
import { parseICSContent } from '../../src/utils/icsParser';

describe('icsParser', () => {
  it('should parse all-day event', () => {
    const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
UID:allday-event@example.com
DTSTART;VALUE=DATE:20240115
DTEND;VALUE=DATE:20240116
SUMMARY:All Day Event
END:VEVENT
END:VCALENDAR`;

    const result = parseICSContent(icsContent, 'test.ics');

    expect(result.totalEvents).toBe(1);
    expect(result.events[0].summary).toBe('All Day Event');
    expect(result.events[0].start.date).toBe('2024-01-15');
    expect(result.events[0].end.date).toBe('2024-01-16');
  });
});
```

### Component Test Example (LoginScreen.test.tsx)

```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoginScreen } from '../../src/components/LoginScreen';
import * as browserApi from '../../src/utils/browserApi';

const flushPromises = () => act(async () => {
  await new Promise(resolve => setTimeout(resolve, 0));
});

describe('LoginScreen', () => {
  const mockOnLoginSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should handle successful login', async () => {
    const user = userEvent.setup();
    vi.spyOn(browserApi, 'getAuthToken').mockResolvedValue('test_token');

    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} />);
    await flushPromises();

    const loginButton = screen.getByRole('button', { name: /Sign in with Google/i });

    await act(async () => {
      await user.click(loginButton);
    });

    await flushPromises();

    expect(browserApi.getAuthToken).toHaveBeenCalled();
    expect(mockOnLoginSuccess).toHaveBeenCalled();
  });
});
```

## Best Practices

1. **Test user behavior, not implementation** - Focus on what the user sees and does
2. **Use semantic queries** - `getByRole`, `getByLabelText` over `getByTestId`
3. **Mock browser APIs** - Use the global mocks in `tests/setup.ts`
4. **Always clear mocks in beforeEach** - Prevents test pollution
5. **Use waitFor for async updates** - Component state changes need time
6. **Test error cases** - Don't just test the happy path
7. **Keep tests focused** - One concept per test
8. **Use flushPromises** - After renders and async operations
9. **Prefer findBy queries** - They wait for elements automatically
10. **Test accessibility** - Use semantic roles and ARIA labels

## Debugging Tests

### Run a single test file

```bash
npm test -- icsParser.test.ts
```

### Run a single test

```bash
npm test -- -t "should parse all-day event"
```

### Use the Vitest UI

```bash
npm run test:ui
```

### Debug with console.log

```typescript
import { screen } from '@testing-library/react';

screen.debug(); // Prints current DOM
console.log(screen.getByRole('button').outerHTML); // Specific element
```

## Troubleshooting

### "Element not found" errors

- Use `findBy` queries instead of `getBy` for async content
- Add `await flushPromises()` after renders
- Use `waitFor` for elements that appear after async operations

### "Not wrapped in act()" warnings

- Wrap user interactions in `act()`
- Use `await flushPromises()` after state updates

### Mock not working

- Ensure mocks are cleared in `beforeEach`
- Check mock is set up before component renders
- Use `vi.mocked()` for TypeScript type safety
