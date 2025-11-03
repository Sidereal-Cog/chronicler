---
description: Regenerate extension icons from SVG source
---

Regenerate the extension icons (16x16, 48x48, 128x128) from the SVG source file.

Execute: `node generate-icons.mjs`

This will:
1. Read `public/icon.svg`
2. Generate `public/icon-16.png`
3. Generate `public/icon-48.png`
4. Generate `public/icon-128.png`

The icons are automatically copied to the dist directory during build.

If you want to customize the icon, edit `public/icon.svg` and then run this command.
