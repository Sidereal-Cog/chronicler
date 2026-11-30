# Future Features

Known bugs and ideas for future work on Chronicler. Nothing here is scheduled.

## Bugs

Both were found by reading the code and haven't been reproduced.

### Cancel Import doesn't stop the import

- The progress callback (`src/App.tsx:211`) reads the value `cancelImport` had when the import started, so it never sees the change. Use a ref or an `AbortController`.
- The error it throws is caught per event in `importEventsToCalendar` (`src/utils/googleCalendar.ts`). The loop would continue and count an event that was imported as failed as well. Check for cancellation outside that `try`.

### An expired token during import doesn't trigger sign-in

`importEventsToCalendar` catches a 401 for each event and reports it as a failed event, so it never reaches the re-authentication code at `src/App.tsx:253`. Rethrow authentication errors.

## Testing

### Test ICS file generator

A script that creates `.ics` files for testing imports, so new test files don't have to be written by hand or by Claude.

- Include a starter set of test files
- Generate new files on demand, with events that don't always overlap those from earlier runs

### Cover `background.ts`

It has no tests (0% of lines, measured 2026-11-30). It handles sign-in, so the 80% goal for OAuth isn't met. Cover getting, checking, and clearing the token, the profile and calendar requests, and invalid messages.

### Re-enable the skipped `App.tsx` tests

`App.tsx` is at 32% of lines, against a goal of 60%. Three suites in `tests/components/App.test.tsx` (19 tests) are skipped. Their comments give the reasons and possible fixes:

- **Input validation**: errors overflow the stack in the test environment
- **File handling**: simulated drops don't carry the file
- **Import flow**: depends on file handling

Testing the file handler directly, or with `user.upload`, would avoid simulating drops. Include cancellation and an expired token, which are listed under Bugs.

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

## Branding

From the `cog:brand-auditor` audit on 2026-11-30, against the `cog:sc-brand-guidelines` skill. Contrast needs 4.5:1 for text and 3:1 for UI parts. The UI only has a light theme. Ratios marked with ~ depend on approximate hex values for Tailwind's default colors.

### High

1. **Primary buttons**: white text on `#4a9eff` is 2.75:1 (2.49:1 on hover). Use `#166aca` (5.32:1), with `#1257a5` on hover. `src/App.tsx:499,538`, `src/components/LoginScreen.tsx:61`, `src/pages/Options.tsx:138`
2. **Logout button**: white text on `#ef4444` is 3.76:1. Signing out isn't destructive, so use a secondary or minimal button. `src/pages/Options.tsx:195`

### Medium

3. **Focus ring and progress bar**: `#4a9eff` is 2.75:1 as a focus ring and ~2.22:1 as the progress fill. Use `#166aca`. `src/pages/Options.tsx:216`, `src/App.tsx:440`
4. **Calendar select border**: ~1.47:1. Use `#858fa4` (3.25:1). `src/pages/Options.tsx:216`
5. **Status icons and spinners**: success is 2.54:1, spinners are 2.75:1, and idle is ~2.60:1. Error passes but uses the base color. Use success `#047857`, error `#b91c1c`, blue `#166aca`, and idle `#5a6479`. `src/App.tsx:346,348,350,352,365`, `src/components/LoginScreen.tsx:32`
6. **Message boxes**: they use Tailwind's green, red, and yellow. Use the semantic text value on an 8% tint of its base color: success `#047857`, error `#b91c1c`, warning `#b45309`. The warning icon is ~2.84:1. `src/App.tsx:452,472,484`, `src/components/LoginScreen.tsx:47`, `src/pages/Options.tsx:130,166`
7. **Import All and Cancel buttons**: they're gray. Use the secondary and minimal button styles with `#166aca`. `src/App.tsx:505,511`
8. **Drop zone**: hover and drag colors use `#4a9eff`, and the helper text is ~4.23:1 while dragging. Use `#166aca` for the border and tint, and `#5a6479` for the text. `src/App.tsx:392-405`
9. **Destructive buttons**: Cancel Import uses Tailwind's red and Clear All Data is gray. Use `#dc2626` with white text. `src/App.tsx:525`, `src/pages/Options.tsx:237`
10. **Outdated text tokens**: light secondary should be `#5a6479` and tertiary `#687287`. Dark secondary should be `#969fb3` and tertiary `#828ca1`. Only light secondary is in use. `src/index.css:17,18,22,23`
11. **Unused Tailwind config**: `tailwind.config.js` is never loaded, because Tailwind 4 needs an `@config` directive. Its 6px small radius has no effect, so buttons and inputs render at 4px. Move the radius and shadow values into `@theme` in `src/index.css`, then delete the file.

### Low

12. **Version**: the Options page says `0.1.0-alpha.1`. Read it from the manifest. `src/pages/Options.tsx:250`
13. **Privacy copy**: "Your data stays private and is never stored" isn't accurate, since the access token and preferences are stored and events are sent to Google. Suggested: "Calendar access only. Events go directly to your Google Calendar." `src/components/LoginScreen.tsx:77`
14. **Wording**: use one term for each action instead of mixing "Sign in", "log in", and "Logout". `src/pages/Options.tsx:140,197,233`
15. **Symbols**: remove the check mark and warning symbols in the import summary, and the emoji in the root `README.md`. `src/App.tsx:460,462`
16. **Header icon hover**: the hover color matches the header, so it has no visible effect. `src/App.tsx:574,582`

### Judgment calls

- Headings, body text, and page backgrounds use Tailwind grays instead of brand colors. All checked values pass contrast.
- Header titles are white. The guidelines give `#c0c8d8` for headings on dark backgrounds, but don't cover a navy header on a light page.
- Header titles are 18px, which isn't in the type scale, and one heading is bold (700). `src/App.tsx:567`, `src/pages/Options.tsx:123,155`
- A few values aren't multiples of 4px: 2px spacing in the import summary, and the header logo's 7px margin and 33px height. `src/App.tsx:454,459,565`
- Cards use Tailwind's default shadow instead of the brand shadow.
- The drop zone's dashed border is ~1.47:1. It needs 3:1 if it counts as a UI part.
- Inter isn't bundled, so most users see a system font. The guidelines allow this.
- The drop zone can't be used with a keyboard. This is an accessibility issue rather than a brand rule. `src/App.tsx:383`

## Store Compliance

### Correct the Firefox data collection declaration

`manifest-firefox.json` sets `data_collection_permissions` to `none`, but the extension sends calendar data to Google. Mozilla's rule covers transmitted data, so `none` is probably wrong.

- Confirm which data types apply under Mozilla's current rules, and declare them
- Update the Data and Privacy section of `RELEASE.md` to match

## Licensing

Requirements are in the `cog:sc-brand-guidelines` skill.

### Add a NOTICE file

Add a `NOTICE` file that excludes brand assets from the MIT License, listing the files in `public/assets/`. Update the License section of the root `README.md` to link to both `LICENSE` and `NOTICE`.

### Include license files in builds

Neither `vite.config.ts` nor `scripts/zip-release.js` copies `LICENSE`, so it's missing from the builds and release archives. Include `LICENSE` and `NOTICE` in both browser builds so that they're also in the release archives.

### Update the copyright holder

`LICENSE` names Brian Crucitti. Change it to `Copyright (c) 2025 Sidereal Cog`, as in the other Sidereal Cog projects.
