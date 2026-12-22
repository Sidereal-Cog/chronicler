# Chronicler

> By [Sidereal Cog](https://github.com/sidereal-cog)

A browser extension that imports calendar files into Google Calendar via drag-and-drop.

## Features

- **Drag & Drop Interface**: Simply drag an .ics file into the extension popup
- **Import from Links**: Right-click a link to an .ics file and choose Import with Chronicler, or turn on Open .ics downloads in Chronicler in Settings
- **Google Calendar Integration**: Automatically imports events to your Google Calendar
- **Progress Tracking**: Real-time progress updates during import
- **Error Handling**: Clear error messages and partial import support
- **Multi-Browser Support**: Works on Chrome, Brave, and Firefox

## Tech Stack

- **React 19** with TypeScript
- **Tailwind CSS** for styling
- **Vite** for building
- **webextension-polyfill** for cross-browser compatibility
- **ical.js** for parsing ICS files
- **Manifest V3** for modern extension API

## Setup

### Prerequisites

- Node.js 18+ installed
- Firefox 140+ if testing in Firefox
- npm or pnpm
- Google Cloud Project with Calendar API enabled
- OAuth 2.0 Client ID configured

### Google Cloud Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the Google Calendar API
4. Configure OAuth consent screen
5. Create **two** OAuth 2.0 Client IDs:

   **Development Client ID:**
   - Application type: Chrome Extension
   - Name: "Chronicler Dev"
   - Application ID: Your unpacked extension ID (get from chrome://extensions after loading)
   - Copy the Client ID → This is your `VITE_OAUTH_CLIENT_ID_DEV`

   **Production Client ID:**
   - Application type: Chrome Extension
   - Name: "Chronicler Prod"
   - Application ID: Your production extension ID (from Chrome Web Store or production unpacked)
   - Copy the Client ID → This is your `VITE_OAUTH_CLIENT_ID_PROD`

   **Note:** If you only have one environment, you can create just one Client ID and use it for both.

### Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd chronicler
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure OAuth Client ID - **Choose one approach:**

   **Option A: Direct in manifest (Recommended - simpler)**
   - Edit `manifest-chrome.json` and replace `YOUR_CLIENT_ID`:
     ```json
     "oauth2": {
       "client_id": "123456-abc.apps.googleusercontent.com",
       ...
     }
     ```
   - Safe to commit (Client ID is public)
   - Simpler setup
   - Works immediately

   **Option B: Environment variable (Recommended - for dev + prod)**
   - Copy `.env.example` to `.env`:
     ```bash
     cp .env.example .env
     ```
   - Edit `.env` and add **both** Client IDs:
     ```
     VITE_OAUTH_CLIENT_ID_DEV=your-dev-client-id.apps.googleusercontent.com
     VITE_OAUTH_CLIENT_ID_PROD=your-prod-client-id.apps.googleusercontent.com
     ```
   - Separate Client IDs for dev and production
   - Build automatically uses correct ID based on mode
   - `.env` is gitignored, won't be committed
   - Dev builds use `_DEV`, production builds use `_PROD`

   **Why two Client IDs?**
   - Unpacked extensions (dev) get a different extension ID than published extensions
   - Google OAuth requires Client IDs to be restricted to specific extension IDs
   - You need one Client ID for your dev extension ID, another for production

4. Build the extension:
   ```bash
   # For Chrome/Brave
   npm run build:chrome

   # For Firefox
   npm run build:firefox

   # For both
   npm run build
   ```

### Loading the Extension

#### Chrome/Brave

1. Open `chrome://extensions/` (or `brave://extensions/`)
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select the `dist/chrome` directory

#### Firefox

1. Open `about:debugging#/runtime/this-firefox`
2. Click "Load Temporary Add-on"
3. Select `dist/firefox/manifest.json`

## Development

### Dev Mode

Watch mode for development (rebuilds on file changes):

```bash
# Chrome/Brave
npm run dev

# Firefox
npm run dev:firefox
```

After making changes, refresh the extension in your browser.

### Project Structure

```
chronicler/
├── src/
│   ├── App.tsx                  # Main UI component
│   ├── background.ts            # Service worker/background script
│   ├── types.ts                 # TypeScript interfaces
│   ├── main.tsx                 # React entry point
│   ├── index.css                # Tailwind import and theme tokens
│   ├── components/
│   │   └── LoginScreen.tsx      # Sign-in screen
│   ├── pages/
│   │   ├── Options.tsx          # Options page
│   │   └── options-main.tsx     # Options entry point
│   └── utils/
│       ├── browserApi.ts        # Browser API wrappers
│       ├── icsParser.ts         # ICS file parser
│       ├── calendarFetch.ts     # Fetches .ics files from links
│       └── googleCalendar.ts    # Google Calendar API
├── tests/                       # Unit and component tests
├── public/
│   └── assets/                  # Icons and logo
├── scripts/
│   └── zip-release.js           # Release packaging
├── index.html                   # Main UI page
├── options.html                 # Options page
├── manifest-chrome.json         # Chrome manifest
├── manifest-firefox.json        # Firefox manifest
└── vite.config.ts               # Vite configuration
```

## Usage

1. Click the Chronicler extension icon in your browser
2. Drag and drop an .ics file onto the drop zone, or click to browse
3. The extension will parse the file and show the number of events found
4. Click the "Import" button
5. Authenticate with Google (first time only)
6. Wait for the import to complete

To import from a website instead, right-click a link to an .ics file and choose **Import with Chronicler**. Chronicler asks for access to that site the first time, then opens with the file loaded.

To have .ics downloads open in Chronicler automatically, turn on **Open .ics downloads in Chronicler** in Settings. Chronicler fetches the file, cancels the download, and opens the file. If it can't fetch the file, the download is saved as usual.

## Testing

Chronicler uses [Vitest](https://vitest.dev/) and [React Testing Library](https://testing-library.com/react) for testing.

### Running Tests

```bash
# Run tests in watch mode
npm test

# Run tests once (CI mode)
npm run test:run

# Run tests with UI
npm run test:ui

# Run tests with coverage
npm run test:coverage
```

### Test Structure

- **Unit Tests** (`tests/unit/`) - Test utility functions for ICS parsing, browser APIs, and Google Calendar integration
- **Component Tests** (`tests/components/`) - Test React components with user interactions
- **Setup** (`tests/setup.ts`) - Global test configuration and mocks for browser APIs

### Coverage Goals

- 80%+ coverage for critical paths (ICS parsing, import logic, OAuth flow)
- 100% coverage for utility functions
- 60%+ coverage for UI components

See [TESTING.md](.claude/TESTING.md) for test setup and patterns.

## Architecture

The extension follows the conventions in [CLAUDE.md](.claude/CLAUDE.md):

- **TypeScript Strict Mode**: Full type safety
- **Functional React**: Hooks only, no class components
- **Tailwind CSS**: Utility-first styling
- **Browser API Isolation**: Browser APIs wrapped in `utils/browserApi.ts`
- **Type Guards**: Proper message validation
- **Cross-Browser**: Uses `webextension-polyfill` for compatibility

## Permissions

The extension requires the following permissions:

- `storage`: Store authentication tokens
- `identity`: OAuth authentication with Google
- `https://www.googleapis.com/*`: Access Google Calendar API
- `contextMenus`: The Import with Chronicler item on links to .ics files

Optional permissions, asked for only when needed:

- Access to a single site: The first time you import a link from that site
- `downloads` and access to all sites: When you turn on Open .ics downloads in Chronicler, so the file can be fetched again before the download is cancelled. Turning the setting off removes both.

## Security

### Is the Client ID Safe to Commit?

**Yes.** The OAuth Client ID is safe to include in your repository because:

1. **It's a public identifier, not a secret**
   - Client ID = identifies your app (public)
   - Client Secret = authenticates your app (secret - extensions don't use this)

2. **Chrome extensions use a simplified OAuth flow**
   - No Client Secret required
   - Security comes from extension ID restrictions
   - Users must explicitly grant consent

3. **Anyone who installs your extension can see it anyway**
   - The manifest.json is visible in the extension files
   - It's meant to be public information

4. **Google's security protections**
   - Client ID is restricted to your specific extension ID
   - Only your extension can use that Client ID
   - Users approve scopes on OAuth consent screen
   - You can revoke access at any time in Google Cloud Console

### What IS Secret?

- **Never commit**: OAuth Client Secrets (not used in extensions)
- **Never commit**: API keys with write access
- **Never commit**: User tokens or credentials

The `.env` approach is optional for managing multiple environments, not required for security.

## Limitations

- Google Calendar API has rate limits
- Large .ics files (1000+ events) may take several minutes to import
- OAuth token expires after 1 hour (will re-authenticate automatically)
- Firefox requires the extension ID to be configured in manifest
- Firefox 140 or later is required
- Files from links are fetched again by the extension, so some can't be imported that way and download as usual instead: files a page creates itself (`blob:` links), downloads from a form, links that only work once, and `webcal://` links
- The right-click item only appears on links whose address ends in .ics or .ical
- In Firefox, a very small file can finish downloading before Chronicler cancels it. Chronicler still opens it, and the copy stays in Downloads

## Troubleshooting

### Authentication Issues

- Ensure your OAuth Client ID is correct in the manifest
- Add the extension ID to your Google Cloud OAuth consent screen
- Clear the stored token: Open the options page and select Sign out

### Build Errors

- Delete `node_modules` and reinstall: `rm -rf node_modules && npm install`
- Clear Vite cache: `rm -rf node_modules/.vite`
- Ensure TypeScript is up to date: `npm install -D typescript@latest`

### Extension Not Loading

- Check that the icons exist in `public/assets/`
- Verify the manifest file exists in the dist directory
- Check browser console for errors (F12)

## Contributing

Follow the coding standards in [CLAUDE.md](.claude/CLAUDE.md).

## License

The source code is licensed under the [MIT License](LICENSE).

Sidereal Cog brand assets, including the Sidereal Cog and Chronicler names, logos, and icons, are not covered by the MIT License. See [NOTICE](NOTICE).
