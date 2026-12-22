# Future Features

Known bugs and ideas for future work on Chronicler. Nothing here is scheduled.

## Setup

### Set the OAuth client ID

There's no `.env` file, and both manifests have the placeholder client ID, so sign-in doesn't work in current builds. Create `.env` from `.env.example`, or set the ID in the manifests, then rebuild.

## Bugs

### The Options page has no sign-in button when the token has expired

Found by reading the code and hasn't been reproduced. `loadData` in `src/pages/Options.tsx` only shows the sign-in button when the error contains "Not authenticated" or "authentication" (line 48). With an expired token, the profile request fails with "Failed to fetch user profile: Unauthorized", which matches neither, so the page shows that error and no way to sign in except signing out first. Treat a 401 from the profile or calendar request as signed out, for example by having `handleGetUserProfile` and `handleGetCalendars` in `src/background.ts` return "Not authenticated" for a 401.

### Uppercase file extensions are rejected

`handleFile` and `handleDrop` in `src/App.tsx` check the extension with a case-sensitive `endsWith('.ics')` or `endsWith('.ical')`, so a file named `CALENDAR.ICS` is rejected as an invalid file type. Compare the lowercased name instead, and add a test for it in the Input validation suite.

## Testing

### Vitest finds no tests from a lowercase drive path

On Windows, when the working directory starts with a lowercase `c:`, every file fails with "No test suite found". Running Vitest with `--root "C:/..."` fixes it. Find a fix that works with `npm test`, or add the workaround to `TESTING.md`.

### Test ICS file generator

A script that creates `.ics` files for testing imports, so new test files don't have to be written by hand or by Claude.

- Include a starter set of test files
- Generate new files on demand, with events that don't always overlap those from earlier runs

### Options loading test updates state outside act()

"should show loading state initially" in `tests/components/Options.test.tsx` ends before the page finishes loading, so React warns that an update to Options wasn't wrapped in `act(...)`. The test passes. Flush promises at the end of the test, or wait for the loaded page.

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
