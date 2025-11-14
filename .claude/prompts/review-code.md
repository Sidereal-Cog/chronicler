# Code Review Prompt Template

Use this template for reviewing code changes.

## Review Request

**What changed:** [Brief description]

**Files changed:** [List of files]

**Purpose:** [Why these changes?]

## Review Checklist

### Code Quality

- [ ] **TypeScript Strict Mode**
  - No `any` types used
  - All functions have explicit return types
  - Type guards used for runtime checks

- [ ] **React Best Practices**
  - Functional components only
  - Hooks used correctly
  - useEffect has cleanup functions
  - Dependencies arrays correct
  - No unnecessary re-renders

- [ ] **Browser API Usage**
  - Uses `browser.*` from polyfill
  - Never uses `chrome.*` directly
  - Proper type assertions for unsupported APIs
  - Type guards for message validation

- [ ] **Styling**
  - Tailwind utilities only
  - No custom CSS
  - No inline styles (except dynamic calculations)
  - Consistent spacing (p-3, p-4, gap-2, gap-3)

### Code Organization

- [ ] **Separation of Concerns**
  - Browser APIs isolated in utils/browserApi.ts
  - Business logic separate from UI
  - Single responsibility per function

- [ ] **File Structure**
  - Files in correct locations
  - Imports organized
  - No circular dependencies

- [ ] **Naming**
  - Clear, descriptive names
  - Follows conventions
  - Consistent with existing code

### Functionality

- [ ] **Error Handling**
  - Try-catch where appropriate
  - User-friendly error messages
  - Errors logged to console
  - Graceful degradation

- [ ] **Loading States**
  - Loading indicators shown
  - Disabled during processing
  - Clear status messages

- [ ] **Edge Cases**
  - Empty states handled
  - Large inputs handled
  - Network failures handled
  - Invalid inputs validated

### Security

- [ ] **Data Validation**
  - User input validated
  - Type guards on messages
  - API responses validated

- [ ] **Permissions**
  - Only necessary permissions requested
  - Permissions documented in manifest

- [ ] **Secrets**
  - No secrets in code
  - OAuth Client ID properly configured
  - No tokens committed

### Browser Compatibility

- [ ] **Chrome/Brave**
  - Tested in Chrome
  - Works as expected
  - No console errors

- [ ] **Firefox**
  - Tested in Firefox
  - Works as expected
  - No console errors

- [ ] **Manifest**
  - Both manifests updated if needed
  - Permissions match functionality

### Documentation

- [ ] **Code Comments**
  - Complex logic explained
  - Why, not what
  - No redundant comments

- [ ] **README**
  - Updated if user-facing changes
  - New features documented
  - Breaking changes noted

- [ ] **Types**
  - New types documented
  - Complex types explained

## Issues Found

### Critical (Must Fix)
1. [Issue 1]
2. [Issue 2]

### Important (Should Fix)
1. [Issue 1]
2. [Issue 2]

### Minor (Nice to Fix)
1. [Issue 1]
2. [Issue 2]

### Suggestions
1. [Suggestion 1]
2. [Suggestion 2]

## Approval Status

- [ ] ✅ Approved - Ready to merge
- [ ] ⚠️ Approved with minor comments
- [ ] ❌ Changes requested - Must fix before merge

## Notes

[Any additional notes or context]
