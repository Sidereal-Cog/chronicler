# Debug Issue Prompt Template

Use this template when debugging a problem.

## Issue Description

**What's not working:** [Describe the problem]

**Expected behavior:** [What should happen]

**Actual behavior:** [What actually happens]

**Browser:** Chrome / Firefox / Both

**When does it happen:** [Always / Sometimes / Specific conditions]

## Debugging Steps

1. **Check the console**
   - Extension popup console (right-click popup → Inspect)
   - Background worker console (chrome://extensions/ → service worker)
   - Page console (if content script)
   - Any errors or warnings?

2. **Check the manifest**
   - Are all required permissions present?
   - Are file paths correct?
   - Is the version correct?

3. **Check the build**
   - Is the code in `dist/` up to date?
   - Did the build complete successfully?
   - Any TypeScript errors?

4. **Check the state**
   - What's in browser.storage?
   - What's the React component state?
   - What's the OAuth token status?

5. **Check the network**
   - Are API calls being made?
   - What are the responses?
   - Any CORS errors?
   - Rate limiting?

## Common Issues

### OAuth Not Working
- [ ] Client ID configured correctly?
- [ ] Extension ID matches Google Console?
- [ ] Permissions in manifest?
- [ ] User granted consent?

### UI Not Updating
- [ ] State being updated correctly?
- [ ] useEffect dependencies correct?
- [ ] Cleanup functions present?
- [ ] Props being passed correctly?

### Build Errors
- [ ] node_modules up to date?
- [ ] TypeScript errors?
- [ ] Import paths correct?
- [ ] Missing dependencies?

### Extension Not Loading
- [ ] Manifest syntax valid?
- [ ] All files present in dist/?
- [ ] Icons generated?
- [ ] Background script compiled?

## Investigation Plan

1. [First thing to check]
2. [Second thing to check]
3. [Third thing to check]

## Hypothesis

[What do you think is causing the issue?]

## Fix Strategy

[How will you fix it once confirmed?]
