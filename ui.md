# UI

## Design Direction

- warm, premium, light-mode-first interface
- official BlipOut purple-first palette:
  - `#1E1633`
  - `#2A2147`
  - `#6C5CE7`
  - `#F5F6FA`
  - `#A0A4B8`
- softer cards and calmer surfaces over flashy UI noise
- mobile-first behavior with better tablet and wide-screen breathing room

## Current UI Characteristics

- customer, store-owner, and delivery-partner dashboards now share a more consistent product family look
- shared branding is shifting to the gem-orbit pin mark and purple-first visual language
- legacy green/beige hardcoded accents are being remapped to the new palette through shared CSS and dashboard theme tokens
- auth screens, route loader, callback screen, delivery-partner dashboard, cards, badges, and select menus now participate in that same palette system
- input focus states and the wider page shell now align with the BlipOut purple system instead of older warm/coral accents
- grouped cart UI keeps multi-store checkout understandable instead of cramming it into product modals
- customer order details now act like a real operations surface instead of a dead badge view
- store-owner order details now support comments, proofs, and dispute actions in the same flow
- the store-owner add-product modal is now a guided composer instead of a plain admin form
- feature modules are integrated as discovery surfaces, not detached experiments
- broken product imagery falls back safely instead of showing bad media states

## Responsive Direction

- mobile layout is prioritized
- wider screens use a centered max-width layout instead of stretching forever
- tablet and desktop nav are easier to reach
- overflow-heavy sections were tightened to reduce sideways scrolling and layout jitter

## Chat / Interaction Direction

- live assistant behavior is backend-driven
- chat is available in both customer and store-owner experiences
- the UI should remain practical and helpful, not gimmicky

## Intentional UX Choices

- light mode is the primary experience
- maps are kept calmer and safer instead of overly animated
- order flow should feel operational and trustworthy
- the live UI should stay focused on core commerce and logistics surfaces without legacy local-dev detours

## Status Dot Animation

- Live status dots across the app now use `.animate-status-ping` (custom 3s ease-in-out, 0.45 min opacity)
- This replaces the more aggressive Tailwind `animate-pulse` (which was too visually distracting)
- Only skeleton/loading placeholders still use `animate-pulse`

## Still Worth Polishing Later

- more spacing cleanup in long dashboard sections
- more consistent skeleton/loading treatment
- additional responsive QA across more real devices
- final live production polish after wallet/order fixes are verified on the deployed site

## Current UI Work In Progress

- customer and store-owner headers still need final logo/wordmark consistency
- customer shortcut/category cards need a cleaner production-ready visual treatment
- some feature modules still visibly carry old beige/green styling and should be fully converted to the purple/jewel palette
- the next UI pass should optimize for instant comprehension and easier navigation, especially for first-time or low-literacy users
- the customer summary cards, owner header lockup, and live deal cards have now been tightened further toward the production palette, but the customer home surface still needs one more unified cleanup pass
- the customer-side inline helper `Card` / `Button` / `Badge` variants in `UserDashboard.jsx` are now much closer to the shared brand palette instead of the old green/beige system
- `BazaarPulse`, `DukaanDiary`, and the delivery-partner header shell are now visually closer to the main BlipOut brand system
- the delivery-partner dashboard now behaves more like a production operations board with scoped work lanes, a detail dialog, proof actions, and rider notes instead of only static order cards
- the customer dashboard opening section is now more guided:
  - stronger hero card
  - clearer quick actions
  - simpler stat card styling
- typography has been upgraded toward a cleaner product feel with stronger display hierarchy and a more neutral body face
- visible emoji-style placeholders are actively being replaced with branded text/icon treatments in the core dashboards
- the rider experience now includes a direct assistant chat entry instead of only relying on notes and action buttons
- customer overlay-heavy flows are being protected from unnecessary background sync churn to reduce visible glitch/reload behavior
- the customer home feature modules are now moving from emoji-led cards to cleaner glyph/icon-led treatments
- CTA labels in those modules are being simplified toward plain product language instead of flashy local-dev wording
- the customer store-detail modal tabs, filter controls, and empty states are moving off the older brown/biege accent set toward the shared purple system
- the customer dashboard hero is now shorter and more action-focused instead of taking too much vertical space
- customer chat now has two clearer entry points:
  - a primary hero CTA
  - a floating dashboard chat button
- both customer and store-owner dashboards now expose live/offline sync state more clearly, with a manual refresh action to reduce the feeling of random background churn
- Store-owner header now uses the real uploaded BlipOut logo mark through the shared wordmark component instead of the older synthetic mark/fallback feel.
- Browser favicon now uses the uploaded BlipOut mark instead of the older inline `B` favicon.
- Store-owner shell now uses the purple-first background/sidebar treatment instead of the older beige-heavy shell.
- `DukaanDiary` has been simplified into a more readable `Street Status` style surface so the customer home is easier to scan.
- `Street Status` and `Wish It, Get It` are now being tightened so they follow content height more naturally and stop wasting space inside the customer home grid.
- `Street Status` now behaves more like a compact horizontal neighbourhood status rail instead of a tall block of stacked cards.
- The customer and owner dashboards both keep the chat entry more visible than before.
- Customer dashboard shell and top navigation now use the purple-first palette instead of the older beige/orange shell treatment.
- Customer home modules are now split into lighter cards with lazy loading so the page feels less cluttered and loads more gracefully.
- Store-owner stat cards and demand-tools card now match the current purple-first surface system more closely.

## Documentation Addendum `2026-04-21`

Latest UI/UX launch notes:

- customer and owner live surfaces should no longer visually imply legacy local-dev behavior
- wallet labels and order/dispute messaging now aim to read like a real commerce product
- mobile responsiveness remains a launch requirement, especially for:
  - auth screens
  - grouped cart
  - wallet sheets
  - owner operations panels
  - rider task flow
- remaining UI risk before full launch:
  - the owner dashboard still needs bundle-size reduction and another long-page responsive QA pass

## Launch UX Addendum `2026-04-21`

- production customer payment flows should no longer imply that wallet/manual fallback succeeded when the backend payment path failed
- wallet top-up messaging should reflect the real environment:
  - local dev may use direct backend top-up helpers
  - production/VPS environments should route credits through verified payment flows
- operational health/readiness work is backend-facing, but it supports a cleaner, more trustworthy UX by reducing silent failure and restart-related instability

## Historical Notes Preserved

- earlier UI direction explicitly allowed local-dev modules to support the product story without overwhelming the commerce UX
- older polishing notes specifically called out:
  - `SmallVendorTracker` needing calmer, more production-ready treatment
  - `StoreOwnerFlashTools` reading like an product widget
  - `BazaarPulse`, `DukaanDiary`, `SmallVendorTracker`, and the rider shell moving toward one visual family
## UI Addendum `2026-04-28`

- Inter is now the global font via `index.html`, `src/index.css`, and Tailwind config.
- Dark mode Tailwind variants were removed from `src/`.
- Added PWA manifest and GoDaddy SPA `.htaccess` under `public/`.
- Added `src/components/GoogleMap.jsx` for Google Maps rendering and used it in store owner onboarding.
- Homepage was replaced with the requested warm Indian commercial landing page and footer policy/T&C links.
- Dashboard map surfaces no longer import the old map package. They render through `src/components/MapPrimitives.jsx`, backed by the Google Maps wrapper.
- Toast state now lives in `src/components/toast-context.js`, keeping `Toast.jsx` component-only for clean Fast Refresh linting.
- Vite now uses manual chunks for vendor/maps/charts/motion/UI dependencies, keeping production builds warning-free.

## UI Addendum `2026-04-29`

- Customer dashboard first screen is now search/map-first while preserving cart, orders, wallet, saved places, notifications, and assistant access.
- Nearby-store discovery now has a visible home map when location is available and a clear Share Location empty state when it is not.
- Customer essentials are compact action rows instead of large competing panels, improving mobile scan speed without removing functionality.
- Assistant chat now opens as a constrained responsive floating panel so it does not dominate the dashboard.
- Razorpay checkout is loaded on demand from the payment flows instead of eagerly from `index.html`, reducing first-load work and avoiding checkout-static console noise before payment starts.
- Admin panel has clearer live refresh affordances, priority lanes for pending stores, active orders, disputes, and delivery partners, plus a responsive database control tab.
- Admin remains the head control center and now surfaces lanes into the backend-only customer-care and developer portals.
- Customer care and developer portal UIs are self-contained backend panels with responsive layouts, separate credentials, and no customer-frontend navigation entry.

## UI Addendum `2026-05-03`

- Customer onboarding now starts GPS lookup immediately, shows a visible "Finding your location..." state, and reveals manual search after a short fallback window.
- The shared map wrapper now uses Google Maps options consistently, including disabled default UI, zoom controls, POI label hiding, transit hiding, `MarkerF`, and `InfoWindow` labels through existing map primitives.
- Global typography now uses Plus Jakarta Sans with DM Mono available for numeric/price surfaces, and the admin panel font stack matches.
- Store-owner activation and Small vendor access surfaces now show the first-working-month free launch offer treatment.
- Signup now requires modal-based Terms and Privacy acceptance, with the accept button disabled until the reader reaches the bottom of each document.

## UI Addendum `2026-05-07`

- Homepage proof sections now avoid fake metrics and fake testimonials. The page explains backend-first checkout, Razorpay verification, admin operations, support workflows, and controlled rider access instead.
- The phone preview no longer displays invented nearby store names, distances, or ratings; it uses generic backend capability labels.
- Delivery partner homepage CTAs now route to login, not signup.
- Signup role selection excludes delivery partners and includes a note that rider credentials are issued by BlipOut operations.

## UI Addendum `2026-05-09`

- Auth shell first paint no longer depends on hidden animation start states, reducing the risk of blank login/signup screens in constrained browsers.
- The cookie consent banner is more compact on mobile and remains immediately visible without covering as much of the auth form.
- Dashboard list images now prefer lazy loading and async decoding for lower scroll/render cost.
