---
description: Start development watch mode for Firefox
---

Start development mode with automatic rebuilding on file changes for Firefox.

Execute: `npm run dev:firefox`

This will:
1. Watch for file changes
2. Automatically rebuild on changes
3. Generate sourcemaps for debugging
4. Output to `dist/firefox/`

After starting, you need to manually reload the extension in about:debugging after each rebuild.

For Chrome dev mode, use `/dev` command instead.
