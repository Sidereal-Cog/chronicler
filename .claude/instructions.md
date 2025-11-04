# Claude Instructions for Chronicler Project

## Project Overview

Chronicler is a browser extension (Chrome, Brave, Firefox) that imports .ics calendar files into Google Calendar via drag-and-drop.

## Code Style & Conventions

This project follows strict conventions outlined in:
- [.claude/guides/chrome-extension-guide.md](.claude/guides/chrome-extension-guide.md) - Complete development guide
- [.claude/guides/quick-reference.md](.claude/guides/quick-reference.md) - Quick patterns and troubleshooting

For detailed information, see the comprehensive guides in [.claude/guides/](.claude/guides/)

### Key Requirements

**Always follow these rules:**

1. **TypeScript Strict Mode**
   - No `any` types
   - Explicit return types on exported functions
   - Use `unknown` with type guards instead of `any`

2. **React Patterns**
   - Functional components only (no class components)
   - Hooks exclusively: `useState`, `useEffect`, `useCallback`, `useMemo`, `useRef`
   - Always include cleanup functions in `useEffect`

3. **Browser APIs**
   - Use `browser.*` from `webextension-polyfill`, never `chrome.*` directly
   - Isolate browser API calls in `src/utils/browserApi.ts`
   - Use proper type guards for messages

4. **Styling**
   - Tailwind CSS utilities only
   - No custom CSS files
   - No inline styles except for dynamic calculations
   - Consistent spacing: `p-3`/`p-4` for padding, `gap-2`/`gap-3` for gaps

5. **File Operations**
   - Always read files before editing or writing
   - Use Edit tool for existing files
   - Only create new files when absolutely necessary
   - No emoji unless explicitly requested

## Important Behaviors

### DO NOT Auto-Implement After Questions

**Critical:** When the user asks a question, answer it and wait for instructions. Do not:
- Create files
- Modify code
- Commit changes
- Push to git

Unless explicitly asked to implement something.

### DO Use TodoWrite for Multi-Step Tasks

For complex tasks with 3+ steps:
- Create todos at the start
- Update status as you work (one in_progress at a time)
- Mark completed immediately after finishing each task

For simple, single-step tasks: skip the todo list.

### DO Ask Before Making Architectural Decisions

If there are multiple valid approaches:
- Use AskUserQuestion tool
- Present options with trade-offs
- Wait for user decision
- Then implement

## Build & Development

### Common Commands

```bash
# Development (watch mode)
npm run dev              # Chrome
npm run dev:firefox      # Firefox

# Production builds
npm run build:chrome     # Chrome only
npm run build:firefox    # Firefox only
npm run build            # Both

# Utilities
node generate-icons.mjs  # Regenerate icons
npm run lint             # Run ESLint
```

### Testing Extension

**Chrome/Brave:**
1. Go to `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select `dist/chrome`

**Firefox:**
1. Go to `about:debugging#/runtime/this-firefox`
2. Click "Load Temporary Add-on"
3. Select `dist/firefox/manifest.json`

## Git Workflow

1. Work on branch: `claude/vite-react-calendar-extension-011CUk23a2e7u35jAK9CPE7B`
2. Commit with clear, descriptive messages
3. Push when changes are complete
4. Use `git add -A` before committing

## OAuth Client ID

- Client ID is safe to commit (it's public)
- Can be added directly to manifests OR via `.env`
- See README Security section for details

## File Structure

```
chronicler/
├── src/
│   ├── App.tsx              # Main UI (drag-drop)
│   ├── background.ts        # Service worker (OAuth)
│   ├── types.ts             # TypeScript interfaces
│   └── utils/
│       ├── browserApi.ts    # Browser API wrappers
│       ├── icsParser.ts     # ICS file parsing
│       └── googleCalendar.ts # Calendar API
├── manifest-chrome.json
├── manifest-firefox.json
└── .claude/                 # Configuration & guides
    ├── guides/              # Comprehensive reference docs
    ├── commands/            # Slash commands
    └── prompts/             # Task templates
```

## When in Doubt

1. Check [.claude/guides/chrome-extension-guide.md](.claude/guides/chrome-extension-guide.md) first
2. Reference [.claude/guides/quick-reference.md](.claude/guides/quick-reference.md) for patterns
3. Ask the user before making significant changes
4. Prioritize simplicity over cleverness
