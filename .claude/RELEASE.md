# Releasing Chronicler

To prepare a release, run `/cog:prepare-release <version>` from the [Sidereal Cog plugin marketplace](https://github.com/Sidereal-Cog/sc-claude-plugins). This file holds the facts specific to Chronicler.

## Project

- **Stable branch**: `master`
- **Packages**: `releases/chronicler-chrome-<version>.zip` and `releases/chronicler-firefox-<version>.zip`

## Store Listing

- **Name**: Chronicler
- **AMO slug**: `chronicler`
- **AMO categories**: Productivity, Tools
- **License**: MIT License. Note that brand assets are excluded (see `NOTICE`).

## Permission Justifications

- `storage` and `identity`: justify both in the submission. `identity` is used for Google OAuth sign-in.
- `https://www.googleapis.com/*`: required for the Google Calendar API

## Data and Privacy

- **Stored locally**: the Google access token and the default calendar, in `browser.storage.local`
- **Sent to Google**: imported events, including any attendee and organizer names and emails, and the access token with each request. Events are only sent when the user starts an import.
- **Read from Google**: the user's name, email, and picture (shown on the options page), the calendar list, and existing events (to find duplicates)
- **Not sent anywhere else**
- **Firefox declaration**: `personallyIdentifyingInfo` (names and emails in events) and `authenticationInfo` (the access token). Both are required, because imports don't work without them.
- **Firefox 140 minimum**: Firefox handles data consent itself from 140. Supporting older versions would need a consent screen.
- **Privacy policy**: AMO needs one, since data is collected

## Reviewer Notes

- Explain the Google Calendar API integration
- Mention that sign-in is required, and provide test credentials

## Build From Source

Built with Vite and TypeScript. Dependencies are in `package.json` and locked in `package-lock.json`.

1. Create `.env` with the production OAuth client ID (see `.env.example`). The build writes it into the manifest.
2. `npm ci`
3. `npm run build:firefox` (output in `dist/firefox/`)

State the Node and npm versions used for the release build in the AMO reviewer notes, and give reviewers the `VITE_OAUTH_CLIENT_ID_PROD` value so they can reproduce the build.

## Extra Release Checks

- Before building, confirm `.env` sets `VITE_OAUTH_CLIENT_ID_PROD`. Without it, the build only warns and leaves a placeholder in the manifest.
