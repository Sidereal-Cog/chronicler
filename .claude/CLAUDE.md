# Claude Instructions for Chronicler

Chronicler is a Manifest V3 browser extension (Chrome, Brave, Firefox) that imports .ics calendar files into Google Calendar via drag-and-drop, or from links. It uses React 19, TypeScript, Tailwind CSS 4, Vite, ical.js, and webextension-polyfill.

## Other Docs

- `FEATURES.md` - Known bugs and future work
- `RELEASE.md` - Release facts specific to Chronicler
- `TESTING.md` - Test setup and patterns

## Skills

Use the `cog` plugin skills for shared guidance:

- `cog:sc-brand-guidelines` - Colors, typography, copy, logos, and licensing
- `cog:browser-extension-cross-browser-compatibility` - Chrome and Firefox differences
- `cog:browser-extension-message-passing` - Messages between extension contexts
- `cog:typescript-browser-api-type-assertions` - APIs missing from the polyfill types
- `cog:react-hooks-cleanup-pattern` - `useEffect` cleanup
- `cog:browser-extension-release` - Releases, which only run from `/cog:prepare-release`

## Behavior

- **Never commit or push.** The user does both manually.
- **Don't implement after a question.** Answer it, then wait. Only create or change files when explicitly asked to.
- **Ask before architectural decisions.** If there are multiple valid approaches, present the options and trade-offs with AskUserQuestion, and wait for a choice.
- **Use todos for work with 3 or more steps.** Keep one in progress at a time, and mark each complete as soon as it's done.
- Read files before changing them. Prefer editing existing files, and only create new ones when necessary.
- No emoji unless requested.
- Prioritize simplicity over cleverness.

## Code Style

1. **TypeScript** - Strict mode. No `any`: use `unknown` with type guards. Explicit return types on exported functions.
2. **React** - Functional components and hooks only. Always include cleanup functions in `useEffect`.
3. **Browser APIs** - Use `browser.*` from `webextension-polyfill`, never `chrome.*`. Isolate calls in `src/utils/browserApi.ts`. Use type guards for messages. Use `browser.storage.local`, never `localStorage`.
4. **Styling** - Tailwind utilities only. No custom CSS files, except the `@theme` tokens and base styles in `src/index.css`. No inline styles except for dynamic calculations. Consistent spacing: `p-3`/`p-4` for padding, `gap-2`/`gap-3` for gaps.

## Commands

```bash
npm run dev              # Watch mode, Chrome
npm run dev:firefox      # Watch mode, Firefox
npm run build            # Both browsers
npm run build:chrome     # Chrome only
npm run build:firefox    # Firefox only
npm run lint             # ESLint
npm test                 # Tests, watch mode
npm run test:run         # Tests, once
npm run package          # Build and create release zips
```

To load a build:

- **Chrome/Brave**: `chrome://extensions/`, enable Developer mode, Load unpacked, select `dist/chrome`
- **Firefox**: `about:debugging#/runtime/this-firefox`, Load Temporary Add-on, select `dist/firefox/manifest.json`

## Structure

```
src/
  App.tsx                     Main UI: drop zone, duplicate check, import
  main.tsx                    Main UI entry point
  background.ts               Opens the main window; OAuth and Google API messages; .ics links and downloads
  types.ts                    Shared interfaces
  index.css                   Tailwind import, @theme tokens, base styles
  components/LoginScreen.tsx  Sign-in screen
  pages/Options.tsx           Options page
  pages/options-main.tsx      Options entry point
  utils/browserApi.ts         Browser API wrappers
  utils/icsParser.ts          ICS parsing
  utils/calendarFetch.ts      Fetches .ics files from links; recognizes calendar downloads
  utils/googleCalendar.ts     Calendar API, retries, duplicate detection
tests/                        See TESTING.md
public/assets/                Icons and logo
manifest-chrome.json, manifest-firefox.json
```

## Architecture Notes

- **Sign-in**: `browser.identity.launchWebAuthFlow` with the OAuth implicit flow, on both browsers. The access token is kept in `browser.storage.local`. There is no refresh token.
- **OAuth client ID**: public, so it's safe to commit. Set it in the manifests or `.env`. The build replaces the manifest placeholder from `.env`. See the Security section of the root `README.md`.
- **Limits**: 10 MB and 1,000 events per file, checked in `src/App.tsx`. `src/utils/calendarFetch.ts` also checks the 10 MB limit before reading a file from a link.
- **Files from links**: an extension can't read a downloaded file, so the background script fetches the URL again, stores the file in `browser.storage.session` under `pending_import`, and opens the main window. `App.tsx` takes it once signed in and passes it to `handleFile`. Two routes:
  - The "Import with Chronicler" link menu item asks for access to that one site (`optional_host_permissions`).
  - "Open .ics downloads in Chronicler" in Options is off by default. Turning it on asks for the optional `downloads` permission and `<all_urls>`, so the file can be fetched before the download is cancelled. A download that can't be fetched is left alone. Chrome uses `downloads.onDeterminingFilename`, which holds the download; Firefox uses `downloads.onCreated`.
- **Retries**: network errors and rate limits are retried with exponential backoff in `src/utils/googleCalendar.ts`.
- **Separate manifests**: Firefox needs `browser_specific_settings` and background scripts instead of a service worker.
- **No Google Picker API**: it doesn't support ICS files and needs a server. The extension stays client-side.
- **No local event storage**: for privacy, and because Google Calendar already handles it.
- **No state library**: React hooks are enough for the current scope.
