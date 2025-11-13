# Sidereal Cog - Quick Reference

One-page cheat sheet for the most commonly needed brand values.

---

## Colors

| Color | Hex | Usage |
|-------|-----|-------|
| **Deep Navy** | `#1a1f3a` | Logo, headers, primary UI |
| **Stellar Blue** | `#4a9eff` | Links, buttons, accents |
| **Silver** | `#c0c8d8` | Secondary text, borders |
| **White** | `#ffffff` | Backgrounds, logo reverse |
| **Dark Void** | `#0a0e1a` | Dark mode background |
| **Midnight Blue** | `#0f1229` | Dark mode cards/panels |

---

## Typography

**Font:** Inter (or system sans-serif fallback)

| Size | CSS | Usage |
|------|-----|-------|
| 12px | `0.75rem` | Labels, captions |
| 14px | `0.875rem` | Small text |
| 16px | `1rem` | Body text (default) |
| 20px | `1.25rem` | Subheadings |
| 24px | `1.5rem` | Section headers |
| 32px | `2rem` | Page headers |
| 40px | `2.5rem` | Hero headlines |

**Weights:** 300 (light), 400 (regular), 500 (medium), 600 (semibold)

---

## Spacing

Use multiples of 4px:
- **4px** - xs (tight spacing)
- **8px** - sm (compact)
- **16px** - md (default)
- **24px** - lg (comfortable)
- **32px** - xl (spacious)
- **48px** - 2xl (sections)
- **64px** - 3xl (major sections)

---

## Border Radius

- **6px** - Small (buttons, chips)
- **8px** - Medium (cards, inputs)
- **12px** - Large (modals, panels)
- **50%** - Circular (avatars, icons)

---

## Shadows

```css
/* Small - subtle depth */
box-shadow: 0 1px 3px rgba(26, 31, 58, 0.12);

/* Medium - standard cards */
box-shadow: 0 4px 6px rgba(26, 31, 58, 0.15);

/* Large - modals, overlays */
box-shadow: 0 10px 25px rgba(26, 31, 58, 0.20);
```

---

## Common Components

### Button (Primary)
```css
background: #4a9eff;
color: #ffffff;
padding: 8px 16px;
border-radius: 6px;
font-weight: 500;
```

### Button (Secondary)
```css
background: transparent;
color: #4a9eff;
border: 1px solid #4a9eff;
padding: 8px 16px;
border-radius: 6px;
```

### Card
```css
background: #ffffff;
border: 1px solid #e5e7eb;
border-radius: 8px;
padding: 24px;
box-shadow: 0 1px 3px rgba(26, 31, 58, 0.12);
```

### Input
```css
border: 1px solid #d1d5db;
border-radius: 6px;
padding: 8px 16px;
font-size: 16px;

/* Focus state */
border-color: #4a9eff;
box-shadow: 0 0 0 3px rgba(74, 158, 255, 0.3);
```

---

## CSS Variables

Quick copy-paste for common values:

```css
/* Colors */
--sc-navy: #1a1f3a;
--sc-blue: #4a9eff;
--sc-silver: #c0c8d8;
--sc-white: #ffffff;

/* Spacing */
--sc-space-sm: 8px;
--sc-space-md: 16px;
--sc-space-lg: 24px;
--sc-space-xl: 32px;

/* Typography */
--sc-text-base: 1rem;
--sc-weight-regular: 400;
--sc-weight-medium: 500;

/* Borders */
--sc-radius-sm: 6px;
--sc-radius-md: 8px;
```

---

## Logo Usage

- **Minimum size:** 24px × 24px (digital)
- **Clear space:** One gear tooth height on all sides
- **Colors:** Navy on light backgrounds, white on dark backgrounds
- **Do not:** Distort, rotate, add effects, or change colors

---

## Voice Guidelines

✅ **Do:**
- Be direct and helpful
- Use active voice
- Keep it concise
- Use contractions naturally

❌ **Don't:**
- Use excessive exclamation points
- Be overly casual or cutesy
- Use jargon unnecessarily
- Over-explain simple concepts

**Example:**
- Good: "Extension installed successfully"
- Bad: "Woohoo! Your extension is ready to rock! 🎉"

---

**Full guidelines:** See `BRAND_GUIDELINES.md`
