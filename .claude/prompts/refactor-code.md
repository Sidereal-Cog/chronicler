# Refactor Code Prompt Template

Use this template when refactoring existing code.

## Refactoring Goal

**What needs refactoring:** [File/function/component name]

**Why refactor:** [What problem are we solving?]
- Performance issue?
- Code duplication?
- Hard to understand?
- Hard to test?
- Violates conventions?

**Success criteria:** [How will we know it's better?]

## Current State Analysis

### Current Code Location
- File: [path/to/file.ts]
- Lines: [start-end]
- Dependencies: [what it imports]
- Dependents: [what imports it]

### Current Problems
1. [Problem 1]
2. [Problem 2]
3. [Problem 3]

### Current Tests
- [ ] Has tests
- [ ] Needs new tests
- [ ] Tests need updating

## Proposed Changes

### New Structure
```
[Describe the new structure]
- New file(s)?
- New function(s)?
- Changed interface(s)?
```

### Breaking Changes
- [ ] Changes public API
- [ ] Changes TypeScript types
- [ ] Changes component props
- [ ] Changes storage format

If yes to any, list them:
1. [Change 1]
2. [Change 2]

### Migration Path
- [ ] No migration needed (internal change only)
- [ ] Migration needed

If migration needed:
1. [Step 1]
2. [Step 2]

## Refactoring Checklist

### Before Starting
- [ ] Read current code thoroughly
- [ ] Understand all use cases
- [ ] Check for dependencies
- [ ] Plan new structure
- [ ] Get user approval if architectural change

### During Refactoring
- [ ] Follow TypeScript conventions
- [ ] Follow React conventions (if applicable)
- [ ] Maintain or improve type safety
- [ ] Keep changes focused (don't mix concerns)
- [ ] Update imports in dependent files

### After Refactoring
- [ ] Code still compiles
- [ ] Extension still works
- [ ] No TypeScript errors
- [ ] No console errors
- [ ] Test in both browsers
- [ ] Update documentation if needed
- [ ] Commit with clear message

## Risk Assessment

**Risk Level:** Low / Medium / High

**Risks:**
1. [Risk 1]
2. [Risk 2]

**Mitigation:**
1. [How to mitigate risk 1]
2. [How to mitigate risk 2]

## Alternatives Considered

1. **Alternative 1:** [Description]
   - Pros: [...]
   - Cons: [...]
   - Why not chosen: [...]

2. **Alternative 2:** [Description]
   - Pros: [...]
   - Cons: [...]
   - Why not chosen: [...]
