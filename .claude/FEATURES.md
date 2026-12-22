# Future Features

Known bugs and ideas for future work on Chronicler. Nothing here is scheduled.

## Setup

### Set the OAuth client ID

There's no `.env` file, and both manifests have the placeholder client ID, so sign-in doesn't work in current builds. Create `.env` from `.env.example`, or set the ID in the manifests, then rebuild.

## Bugs

### The Options page has no sign-in button when the token has expired

Found by reading the code and hasn't been reproduced. `loadData` in `src/pages/Options.tsx` only shows the sign-in button when the error contains "Not authenticated" or "authentication" (line 48). With an expired token, the profile request fails with "Failed to fetch user profile: Unauthorized", which matches neither, so the page shows that error and no way to sign in except signing out first. Treat a 401 from the profile or calendar request as signed out, for example by having `handleGetUserProfile` and `handleGetCalendars` in `src/background.ts` return "Not authenticated" for a 401.

## Testing

### Vitest finds no tests from a lowercase drive path

On Windows, when the working directory starts with a lowercase `c:`, every file fails with "No test suite found". Running Vitest with `--root "C:/..."` fixes it. Find a fix that works with `npm test`, or add the workaround to `TESTING.md`.

### Test ICS file generator

A script that creates `.ics` files for testing imports, so new test files don't have to be written by hand or by Claude.

- Include a starter set of test files
- Generate new files on demand, with events that don't always overlap those from earlier runs

### Cover `background.ts`

It handles sign-in, so it has an 80% goal for OAuth. `tests/unit/background.test.ts` covers getting the token (reusing it until it expires, and storing its expiry) and clearing it. Still to cover: checking the token, the profile and calendar requests, and invalid messages. Then measure coverage.

### Re-enable the skipped `App.tsx` tests

`App.tsx` is at 73% of lines, against a goal of 60% (measured 2026-11-30). Three suites in `tests/components/App.test.tsx` (19 tests) are skipped. Their comments give the reasons and possible fixes:

- **Input validation**: errors overflow the stack in the test environment
- **File handling**: simulated drops don't carry the file
- **Import flow**: depends on file handling

For the suites that drop files, use `dropFiles` (see below). Testing the file handler directly, or with `user.upload`, would avoid simulating drops. The cancellation and expired token tests use `user.upload`.

### Replace the `simulateDrop` helper

The helper in `tests/components/App.test.tsx` dispatches synthetic `DragEvent`s that don't carry the file. Only the skipped suites use it (9 calls). The cause is happy-dom, which ignores `dataTransfer` in the `DragEvent` constructor.

Replace it with `dropFiles` from the `cog:browser-extension-testing` skill (`assets/helpers.ts`), which uses Testing Library's `fireEvent.drop`. A copy of `App.tsx` loaded a dropped `.ics` file and rejected a `.txt` file with it (tested 2026-11-30, outside this repo, with that skill's other mocks). The skipped suites themselves haven't been run with it. Then update the note in `TESTING.md`.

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
