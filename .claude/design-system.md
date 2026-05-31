# BlipOut Design System

**Aesthetic direction:** Warm Indian market energy. Friendly, tactile, purple-led — like a well-lit local shop that happens to be a great app. Not sterile SaaS. Not dark and moody. Light, rounded, alive.

---

## Brand Personality

| Attribute | Expression |
|---|---|
| Warmth | Off-white backgrounds (`#faf8ff`, `#f8f6f0`), soft shadows, rounded corners |
| Energy | Purple CTA (#4f46e5), animated state transitions via Framer Motion |
| Trust | Clean type hierarchy, consistent status chips, never hidden error states |
| Local | Space Grotesk for display (character), Plus Jakarta Sans for body (readable) |

---

## Color Tokens

### CSS Custom Properties (use these in JSX `style={}` or `var()`)

```css
--color-primary:  #4f46e5   /* indigo-600 — action colour, CTAs, links */
--color-bg:       #faf8ff   /* app background */
--color-surface:  #ffffff   /* cards, sheets, modals */
--color-text:     #131b2e   /* headings, primary text */
--color-muted:    #464555   /* secondary text, placeholders */
--color-border:   rgba(30,22,51,0.08)  /* dividers, card outlines */
```

### Tailwind Colour Palette

```
background  #f8f6f0    warm off-white page bg
primary     #060808    near-black (text headings in Tailwind context)
accent      #2b3939    deep teal-black (secondary CTA, footers)
secondary1  #fdd6fd    soft pink (tags, gentle highlights)
secondary2  #bce5ff    soft sky blue (info states, secondary tags)
```

### Semantic Usage

| Context | Colour |
|---|---|
| Primary button / CTA | `#4f46e5` (purple) — always |
| Success / ready states | `#22c55e` green-500 |
| Warning / pending | `#f59e0b` amber |
| Error / rejected | `#ef4444` red-500 |
| Info / neutral | `#3b82f6` blue-500 |
| Tag — category | `secondary1` (#fdd6fd) |
| Tag — info | `secondary2` (#bce5ff) |
| Disabled | `#d1d5db` gray-300, text `#9ca3af` |

**Never use:** raw green or beige for brand surfaces. These are legacy and actively being replaced.

---

## Typography

### Font Stack

| Role | Font | Tailwind class |
|---|---|---|
| Display / headings | Space Grotesk | `font-[var(--font-display)]` or `style={{ fontFamily: 'var(--font-display)' }}` |
| Body | Plus Jakarta Sans | `font-sans` |
| Mono / code | DM Mono | `font-mono` |

### Scale

```
Display:   2.25rem / 700 / Space Grotesk / --color-text
H1:        1.75rem / 700 / Space Grotesk
H2:        1.375rem / 600 / Space Grotesk
H3:        1.125rem / 600 / Plus Jakarta Sans
Body:      1rem / 400 / Plus Jakarta Sans / leading-relaxed
Small:     0.875rem / 400 / muted colour
Micro:     0.75rem / 500 / uppercase tracking-wide / muted
```

### Rules

- Body text minimum `1rem` (16px) — never smaller on mobile
- Form inputs always `font-size: 16px` (prevents iOS zoom)
- `font-smoothing: antialiased` already set globally
- Headings: Space Grotesk feels market-fresh; use it for all page titles and card headers
- Don't mix more than 2 weights per block of UI

---

## Spacing & Layout

```
Base unit:  0.25rem (4px)
Typical card padding:  1rem (mobile) / 1.5rem (desktop)
Section gap:  1.5rem – 2rem
Page max-width:  1200px (lg screens)
Mobile content:  full-width, 1rem horizontal padding
```

### Border Radius

```css
--radius-md:  0.5rem   /* inputs, small tags */
--radius-xl:  1rem     /* cards, sheets — tailwind xl */
--radius-2xl: 1.5rem   /* modals, hero cards — tailwind 2xl */
--radius-full: 9999px  /* pills, avatar bubbles */
```

---

## Shadows (cards, not borders)

```css
/* Subtle lift — product cards, store tiles */
box-shadow: 0 2px 8px rgba(30,22,51,0.06);

/* Medium lift — open sheets, dropdowns */
box-shadow: 0 8px 24px rgba(30,22,51,0.10);

/* Hero / dashboard card */
box-shadow: 0 14px 34px rgba(30,22,51,0.06);

/* Floating CTAs / FABs */
box-shadow: 0 4px 16px rgba(79,70,229,0.25);   /* purple tint */
```

Do **not** use heavy borders as the primary card separator. Use shadow instead.

---

## Components

### Buttons

```jsx
/* Primary CTA */
<button className="bg-[#4f46e5] text-white font-semibold rounded-xl px-6 py-3 min-h-[44px] hover:bg-[#4338ca] active:scale-[0.98] transition-all">
  Pay ₹X with Razorpay
</button>

/* Secondary / ghost */
<button className="border border-[rgba(30,22,51,0.12)] text-[#131b2e] font-medium rounded-xl px-6 py-3 min-h-[44px] hover:bg-[#f0eeff] transition-all">
  View Details
</button>

/* Destructive */
<button className="bg-red-50 text-red-600 font-medium rounded-xl px-6 py-3 min-h-[44px] hover:bg-red-100 transition-all">
  Cancel Order
</button>
```

All buttons: `min-height: 44px`, `active:scale-[0.98]`, `transition-all duration-150`.

### Cards

```jsx
<div className="bg-white rounded-2xl p-4 shadow-[0_2px_8px_rgba(30,22,51,0.06)]">
  {/* content */}
</div>
```

### Status Chips

```jsx
const chipStyles = {
  pending:     'bg-amber-50  text-amber-700  border border-amber-200',
  confirmed:   'bg-blue-50   text-blue-700   border border-blue-200',
  preparing:   'bg-purple-50 text-purple-700 border border-purple-200',
  ready:       'bg-green-50  text-green-700  border border-green-200',
  delivered:   'bg-emerald-50 text-emerald-700 border border-emerald-200',
  cancelled:   'bg-red-50    text-red-700    border border-red-200',
}

<span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${chipStyles[status]}`}>
  {label}
</span>
```

### Inputs

```jsx
<input
  className="w-full rounded-xl border border-[rgba(30,22,51,0.12)] bg-white px-4 py-3 text-base text-[#131b2e] placeholder:text-[#464555] focus:outline-none focus:ring-2 focus:ring-[#4f46e5]/30 focus:border-[#4f46e5] min-h-[44px] transition-all"
  style={{ fontSize: 16 }}
/>
```

### Image Placeholders

No emoji. Use branded text tiles:

```jsx
<div className="flex items-center justify-center rounded-xl bg-gradient-to-br from-[#f0eeff] to-[#e0d9ff] text-[#4f46e5] font-bold text-lg w-full h-full select-none">
  {storeName?.charAt(0)?.toUpperCase() ?? 'B'}
</div>
```

---

## Motion (Framer Motion)

Keep transitions **subtle and purposeful** — this is a utility app, not a portfolio site.

```jsx
/* Fade-in slide-up — cards, list items */
const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, ease: 'easeOut' }
}

/* Stagger list */
const listContainer = {
  animate: { transition: { staggerChildren: 0.05 } }
}

/* Scale tap — interactive tiles */
whileTap={{ scale: 0.97 }}
whileHover={{ scale: 1.01 }}

/* Sheet / modal enter */
const sheetEnter = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] } },
  exit:    { opacity: 0, y: 20, transition: { duration: 0.15 } }
}
```

**Rules:**
- Duration < 300ms for UI feedback, < 500ms for page transitions
- No bouncy spring physics on utility flows (orders, payments)
- Disable/reduce motion if `prefers-reduced-motion` — wrap with `useReducedMotion()` from framer-motion
- Google Maps overlays: no motion fights — fade only, no translate while map is visible

---

## Role-Specific UI Patterns

### Customer

- **Discovery-first:** store tiles in a grid, large product images, location context always visible
- **Cart sheet:** slides up from bottom, sticky total + Razorpay CTA at the bottom, scrollable item list
- **Wallet badge:** compact pill near top, never dominates
- **Product cards:** image-heavy, price prominent, add-to-cart one tap
- Layout: mobile-first grid → comfortable 2-col on tablet

### Store Owner

- **Operational density:** order list with status chips, timestamps, action buttons per row
- **Inventory table:** compact rows, edit-in-place inputs, low-stock highlighted amber
- **Status progression:** linear step indicators, not tabs
- Layout: list-dominant, full-width on mobile, sidebar possible on wide screen

### Delivery Partner

- **Large touch targets:** everything min-44px, ideally 56px for primary actions
- **One action per screen focus:** pickup → en route → delivered — no clutter
- **Map-centric:** map takes top 50-60% of viewport; order details below
- Colour: strong green for "active delivery" state

---

## Dos and Don'ts

| ✅ Do | ❌ Don't |
|---|---|
| Use `#4f46e5` purple for all primary CTAs | Use green or beige as brand colour |
| Warm off-white backgrounds (`#faf8ff`, `#f8f6f0`) | Plain white `#ffffff` as page bg |
| Space Grotesk for headings | Generic system fonts for headings |
| Box-shadow for card depth | Heavy 1-2px borders as card separator |
| Branded text-letter placeholders for images | Emoji as UI elements |
| `min-h-[44px]` on all interactive elements | Touch targets under 44px |
| Framer Motion subtle fade/slide | Bouncy spring animations on utility flows |
| shadcn/ui primitives for dialog, popover, toast | Custom re-implementations of those |
| Light mode only | Dark mode experiments |
| Parameterized Razorpay init on demand | Eager global Razorpay script load |

---

## Quick Colour Reference Card

```
Purple (action)    #4f46e5   →  hover: #4338ca   →  bg tint: #f0eeff
Near-black (text)  #131b2e
Muted text         #464555
App background     #faf8ff
Card surface       #ffffff
Soft pink tag      #fdd6fd
Soft blue tag      #bce5ff
Border             rgba(30,22,51,0.08)
```

---

*Last updated: 2026-05-16. Update this file when design tokens or patterns change.*
