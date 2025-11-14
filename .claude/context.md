# Chronicler Project Context

## What is Chronicler?

A browser extension that allows users to import .ics calendar files into Google Calendar via a simple drag-and-drop interface.

## Project Status

**Version:** 0.1.0-alpha.1
**Phase:** Initial development
**Supported Browsers:** Chrome, Brave, Firefox

## Tech Stack

### Core
- **React 19** - UI framework
- **TypeScript 5.9** - Strict mode enabled
- **Vite 7** - Build tool
- **Tailwind CSS 4** - Styling

### Browser Extension
- **Manifest V3** - Modern extension API
- **webextension-polyfill 0.12** - Cross-browser compatibility

### Libraries
- **ical.js 2.2** - Parse ICS calendar files
- **lucide-react 0.552** - Icon components

### APIs
- **Chrome Identity API** - OAuth2 authentication
- **Google Calendar API** - Import events

**For comprehensive tech stack details and patterns, see:**
- [.claude/guides/chrome-extension-guide.md](.claude/guides/chrome-extension-guide.md) - Complete development standards
- [.claude/guides/quick-reference.md](.claude/guides/quick-reference.md) - Common patterns and troubleshooting

## Architecture Decisions

### Why Manifest V3?
- Future-proof (Manifest V2 deprecated)
- Better security model
- Service workers instead of background pages

### Why webextension-polyfill?
- Write once, run on Chrome and Firefox
- Promise-based API (easier than callbacks)
- Better TypeScript support

### Why Tailwind CSS v4?
- Utility-first approach (no custom CSS files)
- Smaller bundle size than v3
- Consistent design system

### Why ical.js?
- Most mature ICS parsing library
- Handles complex recurrence rules
- Good timezone support

## Project Structure Philosophy

### Separation of Concerns
- **Browser APIs** → Isolated in `utils/browserApi.ts`
- **Business Logic** → Separate utility files
- **UI Components** → Pure React components
- **Type Definitions** → Centralized in `types.ts`

### Single Responsibility
- Each file has one clear purpose
- Functions are small and focused
- Components handle UI, utils handle logic

### Type Safety First
- Strict TypeScript throughout
- No `any` types allowed
- Type guards for runtime validation

## Known Limitations

### Technical
- Google Calendar API has rate limits
- OAuth tokens expire after 1 hour
- Large ICS files (1000+ events) take time
- Firefox requires extension ID in manifest

### Browser Support
- **Chrome 109+** - Full support
- **Brave** - Same as Chrome
- **Firefox 109+** - Full support
- **Safari** - Not supported (different extension model)
- **Edge** - Should work (Chromium-based) but untested

## Security Model

### What's Public
- OAuth Client ID (restricted by extension ID)
- Extension source code (visible in browser)
- Manifest permissions

### What's Private
- User OAuth tokens (stored in browser.storage)
- Calendar data (never stored, only transmitted)
- User's Google account

### Authentication Flow
1. User clicks "Import"
2. Extension requests OAuth token via Chrome Identity API
3. Google shows consent screen to user
4. User approves, token returned to extension
5. Token used for Calendar API calls
6. Token cached in browser.storage (auto-refresh)

## Development Workflow

### Local Development
1. Make changes to source files
2. Run `npm run dev` (watch mode)
3. Reload extension in browser
4. Test changes

### Build Process
1. TypeScript compilation (`tsc -b`)
2. Vite bundles React app
3. Background script bundled separately
4. Manifest copied to dist
5. Icons copied to dist
6. OAuth Client ID injected (if using .env)

### Multi-Browser Builds
- Separate dist directories: `dist/chrome/` and `dist/firefox/`
- Different manifests for each browser
- Same source code for both

## Future Considerations

### Potential Features
- Preview events before import
- Select which events to import
- Choose target calendar (not just "primary")
- Batch multiple ICS files
- Export from Google Calendar to ICS

### Technical Debt
- Add unit tests for utils
- Add integration tests for API calls
- Add E2E tests for UI flows
- Better error recovery
- Offline support

### Performance Optimizations
- Batch API requests (currently sequential)
- Cancel in-progress imports
- Progress persistence (resume after crash)
- Worker threads for large file parsing

## Dependencies to Watch

### Breaking Changes Expected
- **Tailwind CSS 4** - Still in preview, may have breaking changes
- **React 19** - Just released, ecosystem catching up

### Security Updates Required
- Keep `webextension-polyfill` updated
- Monitor Chrome extension API changes
- Watch for Google Calendar API deprecations

## Questions & Decisions Log

### Why not use Google Picker API?
- Picker API doesn't support ICS files directly
- Would require server-side component
- Extension should work purely client-side

### Why not store events locally?
- Privacy: Don't want to store user calendar data
- Sync: Would need to handle conflicts
- Complexity: Google Calendar already handles this

### Why separate manifest files?
- Firefox requires `browser_specific_settings.gecko.id`
- Chrome has `oauth2` field, Firefox doesn't support it
- Allows browser-specific optimizations later

### Why not use Redux/Zustand?
- Simple state management needs
- React hooks sufficient for current scope
- Can add if complexity grows
