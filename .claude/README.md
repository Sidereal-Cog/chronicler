# .claude Directory

This directory contains project-specific configuration and instructions for Claude Code (Anthropic's official CLI).

## Directory Structure

```
.claude/
├── README.md              # This file
├── instructions.md        # Main instructions for Claude
├── context.md             # Project context and decisions
├── preferences.json       # Behavior and style preferences
├── commands/              # Custom slash commands
│   ├── build.md
│   ├── build-chrome.md
│   ├── build-firefox.md
│   ├── dev.md
│   ├── dev-firefox.md
│   ├── generate-icons.md
│   ├── lint.md
│   └── test-extension.md
└── prompts/               # Reusable prompt templates
    ├── add-feature.md
    ├── debug-issue.md
    ├── refactor-code.md
    └── review-code.md
```

## Core Files

### `instructions.md`
Main instructions for how Claude should work on this project:
- Code style and conventions
- Important behaviors (don't auto-implement after questions)
- Build and development commands
- Git workflow
- References to other documentation

### `context.md`
Project context and architectural decisions:
- What is Chronicler
- Tech stack and why
- Architecture decisions and rationale
- Known limitations
- Future considerations
- Q&A log

### `preferences.json`
Machine-readable preferences for Claude's behavior:
- Code style rules
- TypeScript/React patterns
- Git settings
- Todo list preferences
- Documentation preferences

## Custom Slash Commands

Use these commands in conversation with Claude:

- `/build` - Build for both Chrome and Firefox
- `/build-chrome` - Build Chrome version only
- `/build-firefox` - Build Firefox version only
- `/dev` - Start Chrome development mode
- `/dev-firefox` - Start Firefox development mode
- `/generate-icons` - Regenerate extension icons
- `/lint` - Run ESLint
- `/test-extension` - Show testing instructions

## Prompt Templates

Reusable templates for common tasks:

### `/prompts/add-feature.md`
Use when adding a new feature:
- Planning questions
- Implementation checklist
- Testing considerations

### `/prompts/debug-issue.md`
Use when debugging a problem:
- Issue description template
- Debugging steps
- Common issues checklist

### `/prompts/refactor-code.md`
Use when refactoring code:
- Refactoring goal definition
- Risk assessment
- Migration planning

### `/prompts/review-code.md`
Use when reviewing code changes:
- Comprehensive review checklist
- Quality, security, compatibility
- Approval workflow

## Usage Examples

### Using a slash command
```
You: /build
Claude: [Executes npm run build and reports results]
```

### Referencing a prompt template
```
You: I want to add a feature to preview events before import.
     Use the add-feature template.
Claude: [Asks planning questions from template before implementing]
```

### Checking preferences
```
You: What are the code style preferences for this project?
Claude: [References preferences.json and instructions.md]
```

## Updating This Directory

### When to Update

**instructions.md:**
- New coding conventions adopted
- New build commands added
- Git workflow changes
- New references to add

**context.md:**
- Architectural decisions made
- New dependencies added
- Questions answered that should be documented
- Future considerations identified

**preferences.json:**
- Behavior preferences change
- Code style rules change
- Git settings change

**commands/:**
- New npm scripts added
- New workflow commands needed
- Existing commands change

**prompts/:**
- New reusable workflows identified
- Existing templates need improvement

### How to Update

1. Edit the relevant file(s)
2. Test that Claude can read and follow the updates
3. Commit with clear message about what changed
4. Consider updating this README if structure changes

## Best Practices

1. **Keep instructions.md concise** - Link to other docs instead of duplicating
2. **Document decisions in context.md** - Especially "why" not just "what"
3. **Update preferences.json when behavior changes** - Keep it in sync with instructions
4. **Make commands action-oriented** - Each command should do one clear thing
5. **Make prompts reusable** - Templates should work for similar situations

## Related Documentation

- `ai_instructions/CHROME_EXTENSION_GUIDE.md` - Complete Chrome extension guide
- `ai_instructions/QUICK_REFERENCE.md` - Quick patterns and troubleshooting
- `README.md` - User-facing project documentation

## Questions?

If Claude isn't following these instructions correctly, check:
1. Are the instructions clear and unambiguous?
2. Do they conflict with each other?
3. Is preferences.json in sync with instructions.md?
4. Are references to other files correct?
