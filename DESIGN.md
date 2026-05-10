# DESIGN.md

This document describes the current BlipOut UI design system, screen patterns, and interaction behavior. It is focused on visible product design: layout, surfaces, motion, transitions, controls, responsive behavior, and the way the app should feel while people use it.

## Design Identity

BlipOut is a light-mode-first hyperlocal commerce product. The interface should feel warm, trustworthy, operational, and premium without becoming flashy or visually noisy.

The active brand direction is purple-first with soft neutral surfaces:

- Deep text / shell: `#1E1633`
- Secondary deep purple: `#2A2147`
- Primary action purple: `#6C5CE7`
- App background: `#F5F6FA`
- Muted text: `#6F7291`, `#A0A4B8`
- Success: clean green accents for completed / available / approved states
- Warning: amber accents for pending / attention states
- Error: rose/red accents for failed / rejected / blocked states

Older beige, green, and orange surfaces still appear in deeper dashboard areas, but new work should continue moving the product toward the shared purple-first system.

## Typography

The product uses a modern rounded sans-serif direction. Current runtime typography is centered on Plus Jakarta Sans / Inter-style product UI with DM Mono available for prices, IDs, and numeric operational values.

Typography should stay practical:

- Large display type belongs only on homepage/auth hero moments and top dashboard headers.
- Dashboard cards use compact headings and strong numeric hierarchy.
- Dense operational panels should use smaller, readable text with clear line height.
- Letter spacing is only used for small uppercase labels and should not be negative.

## Global Layout

The app uses a responsive single-page application layout with role-specific dashboards.

Shared layout principles:

- Light background with white or near-white operational surfaces.
- Rounded cards and panels, usually with modest radius and soft shadows.
- Mobile-first stacking, then tablet/desktop grid expansion.
- Dashboard shells prioritize fast scanning over decorative storytelling.
- Main content is constrained enough to avoid stretched, unreadable wide-screen layouts.
- Important controls stay close to their related data.

## Navigation

Navigation is role-specific:

- Customers get discovery, cart, orders, wallet, saved places, notifications, and assistant access.
- Store owners get dashboard, orders, inventory, settings, analytics-style sections, and assistant access.
- Delivery partners get pickup queues, assigned delivery workflow, completed history, proof actions, and assistant/help surfaces.
- Admin and backend panels are operational control surfaces, visually simpler and denser than the consumer app.

Navigation transitions should feel steady:

- Tab changes scroll the page to the top.
- Sidebar navigation collapses on mobile.
- Active states should be obvious through purple backgrounds, borders, or text weight.
- Mobile overlays should not fight with background polling or cause visible jitter.

## Core Surfaces

### Homepage

The homepage is a commercial landing page for customers, store owners, small vendors, and delivery partners. It should communicate BlipOut as a real local commerce platform without fake metrics or fake testimonials.

Design traits:

- Warm Indian commercial feel.
- Clear role CTAs.
- Real product capabilities over decorative claims.
- Policy, terms, community, and role entry points are visible.

### Auth

Auth screens use a shared branded shell.

Design traits:

- Compact mobile-safe forms.
- Immediate first paint without hidden animation dependency.
- Cookie banner stays compact and avoids covering the form.
- Terms and Privacy acceptance uses modal reading states where required.

### Customer Dashboard

The customer dashboard is discovery-first.

Primary surfaces:

- Search for products and stores.
- Nearby store map when location is available.
- Location recovery state when location is unavailable.
- Nearby store previews.
- Compact essentials rail for cart, orders, wallet, saved places, notifications, and assistant.
- Grouped cart sheet with one checkout group per store.
- Order details with timeline, comments, disputes, and proof visibility.
- Wallet top-up and transaction history.

Design traits:

- Customer home should be useful on the first screen.
- Store/product discovery should be easy to scan.
- Cart grouping must clearly show that checkout creates one backend order per store group.
- Assistant entry should be available but not dominate the page.
- Broken product imagery must fall back to stable branded placeholders.

### Store Owner Dashboard

The store-owner dashboard is an operations board.

Primary surfaces:

- Overview stats for revenue, active orders, wallet balance, and available products.
- Launch checklist.
- Pending and active order lanes.
- Inventory list and product editing.
- Guided add-product composer with AI draft help, voice input, camera/photo support, local-language naming, price, unit, GST, stock, and image fields.
- Store visibility controls.
- Store status update composer with preview.
- Payout setup.
- Store settings.
- Order comments, delivery proofs, and disputes.
- Backend assistant chat.

Design traits:

- The first screen should answer: "Am I live, what needs action, and what changed?"
- Operational actions should be direct buttons, switches, tabs, sheets, or dialogs.
- Checklist cards must be clickable setup actions, not dead status indicators.
- Store open/close state must reflect backend truth and survive refresh/sync.
- Settings should save through backend-backed mutations and say clearly when the backend is unavailable.

### Delivery Partner Dashboard

The delivery partner dashboard is a field workflow.

Primary surfaces:

- Available pickups.
- Assigned deliveries.
- Completed history.
- Delivery details.
- Proof upload.
- Rider notes.
- Status progression from claim to completion.

Design traits:

- The rider should always know the next action.
- Proof upload and completion states must be explicit.
- Maps and route visuals should stay calm and low-motion.
- The UI should be usable outdoors on mobile.

### Admin / Customer Care / Developer Panels

Backend panels are denser control-plane tools.

Design traits:

- Tables, filters, stat cards, and action clusters.
- Simple responsive layouts.
- Clear status pills.
- Low decoration.
- Operational safety over visual flourish.

## Cards And Panels

Cards are used for repeated items, operational groups, dialogs, sheets, and compact tools.

Card rules:

- Avoid cards inside cards unless the nested unit is a real repeated item or modal content.
- Use subtle borders and soft shadows.
- Keep heading sizes proportional to the panel.
- Make disabled, loading, empty, warning, and success states explicit.
- Keep text from overflowing buttons, badges, and compact controls.

## Buttons And Controls

Control language should be familiar and direct:

- Buttons for clear commands.
- Switches for binary settings like store visibility.
- Tabs for view switching.
- Selects for bounded option sets.
- Sliders or numeric inputs for ranges like delivery radius.
- Icon buttons where a familiar icon exists.
- Dialogs/sheets for detail flows and focused forms.

Primary actions use BlipOut purple. Destructive actions use rose/red. Secondary actions use outline or neutral surfaces.

## Motion And Transitions

Motion should support comprehension, not call attention to itself.

Current transition patterns:

- Dashboard cards use subtle hover lift and shadow changes.
- Buttons and tabs use quick color transitions.
- Switch knobs animate horizontally when toggled.
- Sheets and dialogs use library-provided open/close motion.
- Route and tab changes should feel immediate and stable.
- Status dots use `.animate-status-ping`, a slower 3s ease-in-out animation with reduced opacity.
- Skeleton/loading placeholders may use pulse animation.

Motion rules:

- Avoid aggressive pulsing for live statuses.
- Avoid map animation during dashboard transitions.
- Avoid layout shifts when labels, counts, or dynamic states update.
- Keep hover effects small enough that dense dashboards do not feel jumpy.
- Do not use decorative floating blobs, orbs, or bokeh backgrounds.

## Loading States

Loading states should preserve layout:

- Use skeleton blocks that approximate the final content size.
- Keep dashboard stats, order rows, and inventory rows from collapsing while data loads.
- Show backend sync state in plain language: connecting, live, offline, or last updated.
- Prefer manual refresh affordances when background polling may feel unclear.

## Empty States

Empty states should tell the user what can happen next.

Examples:

- No pending orders: explain that new backend orders will appear here.
- No inventory: offer Add Product.
- No location: ask the customer to share location or search manually.
- No reservations: explain reservations will appear after customers request them.

Empty states should be compact inside dashboards and should not look like marketing sections.

## Error And Offline States

Errors should be direct and recoverable:

- Backend unavailable states should not imply data was saved.
- Production checkout must not silently become a local-only success.
- Store-owner order actions should reject non-backend orders instead of pretending the live order changed.
- Open/close store failures should rollback the optimistic UI state.
- Image errors should use safe fallbacks.

## Maps

Maps use the Google Maps wrapper through shared map primitives.

Map rules:

- Keep maps low-motion.
- Disable unnecessary default UI.
- Avoid overlapping map controls with app controls.
- Use map labels and markers for clarity, not decoration.
- Keep map surfaces stable during route/tab changes.

## Imagery

Product imagery should show real inspectable product/store state where available.

Fallback rules:

- Product sessions without valid `image_url` should render stable SVG-wrapped text/glyph placeholders.
- Do not replace missing images with broken `<img>` tags.
- Customer-facing images should not look like dark, blurred stock placeholders.
- Store/product photos should support URL and data-image paths where validators allow it.

## Chat

Assistant chat is backend-driven.

Design traits:

- Customer and store-owner chat entries should be easy to find.
- Chat panels should be constrained and responsive.
- Chat should feel helpful and practical: pricing, stock, order, delivery, and support guidance.
- Do not reintroduce browser-side scripted AI as the live assistant path.

## Responsive Behavior

Mobile is the priority.

Requirements:

- Dashboards stack cleanly under narrow widths.
- Sidebars collapse on mobile.
- Sheets/dialogs fit viewport height.
- Tables should become scrollable or simplify into card/list patterns.
- Buttons should remain tappable.
- Text must not overlap or clip inside badges, buttons, cards, or controls.
- Hero-scale text should not appear inside compact panels.

## Store Owner Launch Checklist

The launch checklist is a setup workflow, not just progress decoration.

Checklist items:

- Store photo uploaded or approved.
- At least five products in inventory.
- Store phone number present.
- Store open for customers.

Each item should be clickable:

- Photo opens upload.
- Products opens inventory/add product.
- Phone opens settings and focuses the phone input.
- Visibility opens the settings surface with the store visibility switch.

Progress updates should be based on backend-backed state wherever possible.

## Store Visibility

Store visibility is a backend-backed operational switch.

Design behavior:

- The dashboard shows whether the store is open or hidden.
- Toggling open/close calls the backend.
- The UI updates optimistically but rolls back on failure.
- While saving, the switch is disabled.
- When opening a store, visibility dates should be maintained or refreshed by the backend.
- Customer discovery may still depend on approval/photo/configuration rules, so copy should avoid overpromising when review gates are pending.

## Design Quality Bar

Before calling a UI pass done:

- `npm run lint` should pass.
- `npm run build` should pass.
- Changed UI should be rendered in browser when feasible.
- Check for blank screens, framework overlays, console errors, overlap, clipping, unreadable text, and broken images.
- Exercise at least one changed interaction.
- Check mobile behavior for any substantial layout change.

## Current Direction

The next design work should continue tightening:

- purple-first palette consistency
- reduced dashboard visual clutter
- mobile readability
- owner operations clarity
- customer discovery simplicity
- backend-truthful success/error messaging
- lower dashboard bundle size through code-splitting where practical

## Theme System

BlipOut uses the Stitch-exported Vivid Precision palette for light mode and Aetheric Dark for dark mode.

Light mode:

- Background: `#f8f9fd`
- Primary action: `#5341cd` / brand accent `#6c5ce7`
- Text: `#191c1f`
- Muted text: `#474554`
- Surface cards: `#ffffff`, `#f2f3f7`, `#edeef2`
- Secondary: `#63597a`
- Tertiary: `#545775`

Dark mode:

- Background: `#14121b`
- Lowest surface: `#0f0d16`
- Card surfaces: `#1c1a24`, `#211e28`, `#2b2933`
- Text: `#e6e0ee`
- Muted text: `#c8c4d7`
- Primary action: `#c6bfff` with brand container `#6c5ce7`
- Borders: `#474554` / translucent `#c8c4d7`

Theme behavior:

- System preference is the default.
- Users can switch between System, Light, and Dark.
- The selected preference is persisted with `blipout_theme`.
- The app shell applies the correct class before React mounts to avoid a light/dark flash.
- Browser theme-color follows the resolved theme.

Iconography:

- New global chrome should use Font Awesome Free icons when icons are needed.
- Existing icon systems do not need to be removed only to chase consistency.
- Do not replace functional map/product fallbacks with decorative icon-only states.

Transitions:

- Normal UI transitions should stay under 200ms using `cubic-bezier(0.4, 0, 0.2, 1)` or equivalent ease-out motion.
- Theme switching should avoid long crossfades; the change should feel instant and stable.
- Respect reduced-motion settings.

## Addendum `2026-05-10`

- Customer maps now treat live small-vendor broadcasts as first-class nearby commerce markers alongside stores.
- Store markers use `S` labels and small-vendor broadcast markers use `V` labels so the map remains readable without heavy custom marker rendering.
- Customer home shows live small-vendor cards below the map with distance, catalog count, and a direct stop-request action.
- Map gestures should stay cooperative rather than greedy so scrolling the dashboard does not feel trapped by the map.
- Seller payment creation should be based on backend order-preview totals. Client-supplied seller transfer amounts are not trusted for store-order Razorpay Route checkout.
- Small-vendor broadcast state is backend-readable after refresh so a live vendor does not appear offline just because the dashboard reloaded.
