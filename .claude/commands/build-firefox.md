---
description: Build the extension for Firefox only
---

Build the Chronicler extension for Firefox only.

Execute: `npm run build:firefox`

After building, the extension will be available in `dist/firefox/`

To load in browser:
1. Open about:debugging#/runtime/this-firefox
2. Click "Load Temporary Add-on"
3. Select `dist/firefox/manifest.json`

Note: Temporary add-ons are removed when Firefox closes.
