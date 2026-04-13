# AGENT

This project is `BlipOut`.

## Working Rules

- Keep the investor-demo flows stable.
- Prefer real backend behavior when it is already available.
- Keep the demo sync bridge intact for fallback and cross-dashboard continuity.
- Do not reintroduce the old browser-side scripted AI as the live assistant path.
- Keep the UI warm, light-mode-first, mobile-safe, and easy to navigate.
- Update the markdown docs after meaningful architecture or feature changes.

## Current Reality

- Frontend: React + Vite + Tailwind + shadcn/ui + Framer Motion + Leaflet
- Backend: Express + Supabase Postgres service layer
- Auth: Kinde on the frontend, dev auth bypass for local backend demos
- Deployment:
  - frontend on GoDaddy
  - backend on Utho VPS

## Roles In Play

- customer
- store owner
- delivery partner

## Current Product Notes

- `Fresh Basket Market` is still the linked demo store used for cross-role walkthroughs.
- Customer dashboard now supports grouped multi-store cart behavior. The frontend groups items by store and places one backend order per store at checkout.
- Customer wallet, favorites, reviews, and assistant chat prefer backend endpoints first and keep local fallback where that helps demo resilience.
- Store-owner dashboard can now work with comments, proofs, disputes, staged order progression, inventory changes, flash tools, and backend-backed store settings.
- Delivery partner role now has its own dashboard and order flow.
- Customer and store-owner chat both use the backend AI route.
- Gemini is primary and Groq is fallback on the backend.
- Dark-mode experiments should not be treated as the main UX direction. The app is currently light-mode-first.
- Production deployment exists, but wallet/order behavior still needs continued stabilization on the live site.

## Guardrails

- Do not break `blipout-demo-sync` or the `demo-state.js` storage contract.
- Do not remove dev auth bypass from local development.
- Keep Leaflet interactions conservative; static or lower-motion behavior is preferred when in doubt.
- Keep order placement transactional on the backend.
- Use emoji/image fallback patterns instead of allowing broken media states.
