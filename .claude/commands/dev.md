---
description: Start development watch mode for Chrome
---

Start development mode with automatic rebuilding on file changes for Chrome/Brave.

Execute: `npm run dev`

This will:
1. Watch for file changes
2. Automatically rebuild on changes
3. Generate sourcemaps for debugging
4. Output to `dist/chrome/`

After starting, you need to manually reload the extension in chrome://extensions/ after each rebuild.

For Firefox dev mode, use `/dev-firefox` command instead.
