# Add Feature Prompt Template

Use this template when adding a new feature to the extension.

## Feature Request

**Feature Name:** [Name of the feature]

**Description:** [What does this feature do?]

**User Story:** [As a user, I want to... so that...]

## Planning Questions

Before implementing, answer these:

1. **Does this change the manifest permissions?**
   - If yes, what new permissions are needed?
   - How will this be communicated to users?

2. **Does this affect the UI?**
   - Where in the UI will this appear?
   - What's the user flow?
   - Any new icons or assets needed?

3. **Does this need new API calls?**
   - What API endpoints?
   - Rate limits to consider?
   - Error handling needed?

4. **Does this need new state management?**
   - What state needs to be tracked?
   - Where should it be stored (React state vs browser.storage)?
   - What's the data lifetime?

5. **Does this affect both browsers?**
   - Any Chrome-specific or Firefox-specific considerations?
   - Will both manifests need updates?

6. **Does this need new types?**
   - What TypeScript interfaces are needed?
   - Any changes to existing types?

## Implementation Checklist

- [ ] Update `src/types.ts` with new interfaces
- [ ] Create/update utility functions in `src/utils/`
- [ ] Update UI components in `src/App.tsx` or create new components
- [ ] Update background script if needed
- [ ] Update manifest(s) if permissions changed
- [ ] Update README if user-facing changes
- [ ] Test in Chrome
- [ ] Test in Firefox
- [ ] Commit with descriptive message

## Testing Considerations

- [ ] Happy path works
- [ ] Error cases handled
- [ ] Loading states shown
- [ ] Works offline (if applicable)
- [ ] Rate limits respected
- [ ] Data validated before sending
