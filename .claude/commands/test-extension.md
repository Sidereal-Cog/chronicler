---
description: Instructions for testing the extension in browsers
---

# Testing the Extension

## Chrome/Brave

1. Build the extension:
   ```bash
   npm run build:chrome
   ```

2. Open chrome://extensions/ (or brave://extensions/)

3. Enable "Developer mode" (toggle in top-right)

4. Click "Load unpacked"

5. Select the `dist/chrome` directory

6. The extension icon should appear in your toolbar

7. Click the icon to test the drag-and-drop interface

8. To reload after changes:
   - Click the reload icon on the extension card
   - Or remove and re-add the extension

## Firefox

1. Build the extension:
   ```bash
   npm run build:firefox
   ```

2. Open about:debugging#/runtime/this-firefox

3. Click "Load Temporary Add-on"

4. Navigate to `dist/firefox/` and select `manifest.json`

5. The extension will be loaded (removed when Firefox closes)

6. Click the extension icon to test

7. To reload after changes:
   - Click "Reload" button in about:debugging
   - Or remove and re-add the extension

## Testing OAuth

⚠️ **Important:** You need to configure your OAuth Client ID first!

1. Get Client ID from Google Cloud Console
2. Add to `manifest-chrome.json` or `.env`
3. Rebuild the extension
4. Reload in browser
5. Click "Import" button to test OAuth flow

## Common Issues

- **Extension doesn't load:** Check console for manifest errors
- **OAuth fails:** Verify Client ID and extension ID match in Google Console
- **Icons missing:** Run `node generate-icons.mjs`
- **Build errors:** Delete `node_modules` and `npm install`
