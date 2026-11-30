# Future Features

Known bugs and ideas for future work on Chronicler. Nothing here is scheduled.

## Setup

### Set the OAuth client ID

There's no `.env` file, and both manifests have the placeholder client ID, so sign-in doesn't work in current builds. Create `.env` from `.env.example`, or set the ID in the manifests, then rebuild.

## Bugs

Both were found by reading the code and haven't been reproduced.

### Sign-in runs more often than needed

`handleGetAuthToken` (`src/background.ts:76`) starts Google's sign-in flow every time and never uses the stored token. Importing a file calls it twice, for the duplicate check and for the import (`src/App.tsx:147,183`). Return the stored token when there is one. The re-authentication in `src/App.tsx:236` clears the token first, so it would still get a new one.

### A stale error shows after signing in again

When re-authentication fails during an import, "Authentication failed. Please try signing in again." (`src/App.tsx:270`) is set just before the sign-in screen replaces the main screen. The user doesn't see it until after they sign in, when it no longer applies. Show it on the sign-in screen, and clear it in `handleLoginSuccess`.

## Testing

### Vitest finds no tests from a lowercase drive path

On Windows, when the working directory starts with a lowercase `c:`, every file fails with "No test suite found". Running Vitest with `--root "C:/..."` fixes it. Find a fix that works with `npm test`, or add the workaround to `TESTING.md`.

### Test ICS file generator

A script that creates `.ics` files for testing imports, so new test files don't have to be written by hand or by Claude.

- Include a starter set of test files
- Generate new files on demand, with events that don't always overlap those from earlier runs

### Cover `background.ts`

It has no tests (0% of lines, measured 2026-11-30). It handles sign-in, so the 80% goal for OAuth isn't met. Cover getting, checking, and clearing the token, the profile and calendar requests, and invalid messages.

### Re-enable the skipped `App.tsx` tests

`App.tsx` is at 73% of lines, against a goal of 60% (measured 2026-11-30). Three suites in `tests/components/App.test.tsx` (19 tests) are skipped. Their comments give the reasons and possible fixes:

- **Input validation**: errors overflow the stack in the test environment
- **File handling**: simulated drops don't carry the file
- **Import flow**: depends on file handling

Testing the file handler directly, or with `user.upload`, would avoid simulating drops. The cancellation and expired token tests use `user.upload`.

### Fix or remove the `simulateDrop` helper

The helper in `tests/components/App.test.tsx` dispatches synthetic `DragEvent`s that don't carry the file. Only the skipped suites use it (9 calls). Either make the drop carry the file, or replace the calls when those suites are re-enabled and remove the helper. Then update the note in `TESTING.md`.

### End-to-end tests

Cover sign-in, import, and cancel in a real browser.

## Features

- Preview events before importing, and choose which to import
- Import several files at once
- Export from Google Calendar to ICS
- Resume an import after a crash
- Batch API requests, which are currently sequential

## Store Compliance

### Choose an AMO slug

The slug in `RELEASE.md`, `chronicler`, belongs to another add-on (checked 2026-11-30). Choose one that's available and update `RELEASE.md`.
