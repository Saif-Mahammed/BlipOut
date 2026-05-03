# AGENT

This project is `BlipOut`.

## Working Rules

- Keep local development stable while prioritizing production-ready behavior.
- Prefer real backend behavior when it is already available.
- Do not reintroduce the old browser-side scripted AI as the live assistant path.
- Keep the UI warm, light-mode-first, mobile-safe, and easy to navigate.
- Update the markdown docs after meaningful architecture or feature changes.

## Current Reality

- Frontend: React + Vite + Tailwind + shadcn/ui + Framer Motion + Google Maps
- Backend: Express + VPS-hosted PostgreSQL service layer
- Auth: local email/password auth in the shipped runtime, plus dev auth bypass for local backendlocal-devs when intentionally enabled
- Deployment:
  - frontend on GoDaddy
  - backend on Utho VPS

## Roles In Play

- customer
- store owner
- delivery partner

## Current Product Notes

- `BlipOut Local Market` is still the main linked local-dev store used for cross-role local validation.
- Customer dashboard now supports grouped multi-store cart behavior. The frontend groups items by store and places one backend order per store at checkout.
- Customer wallet, favorites, reviews, and assistant chat prefer backend endpoints first and keep local fallback where that helps local-dev resilience.
- Store-owner dashboard can now work with comments, proofs, disputes, staged order progression, inventory changes, flash tools, and backend-backed store settings.
- Delivery partner role now has its own dashboard and order flow.
- Customer and store-owner chat both use the backend AI route.
- Gemini is primary and Groq is fallback on the backend.
- Dark-mode experiments should not be treated as the main UX direction. The app is currently light-mode-first.
- Production deployment exists, but wallet/order behavior still needs continued stabilization on the live site.

## Guardrails

- Do not remove dev auth bypass from local development.
- Keep Google Maps interactions conservative; static or lower-motion behavior is preferred when in doubt.
- Keep order placement transactional on the backend.
- Use emoji/image fallback patterns instead of allowing broken media states.

## Documentation Addendum `2026-04-21`

Use this as the latest additive note set:

- keep older product notes for historical context, but treat the live frontend as backend-first now
- do not reintroduce removed legacy local-dev modules into live customer/store-owner flows
- do not expose dev reset controls or fallback-success UI in normal production surfaces
- local dev bypass and backend seed/bootstrap behavior remain valid for local testing

## Platform Addendum `2026-04-21`

- backend control-plane hardening is now part of the current repo reality:
  - provider-based auth boundary
  - Redis-backed cache / rate-limit / queue primitives
  - request IDs, structured logs, health and readiness probes
  - graceful restart handling for VPS/service restarts
- the repo now contains two deployment-ready backend paths:
  - `infra/` for container/reverse-proxy deployment assets
  - `infra/vps/` for direct VPS bootstrap with systemd + Caddy + Redis
- direct/manual wallet credit paths should be treated as local-dev-only helpers, not production behavior

## Historical Notes Preserved

- keep the product flows stable
- keep the local fallback bridge intact for fallback and cross-dashboard continuity
- `BlipOut Local Market` was the linked local-dev store used for cross-role local validation
- do not break `local fallback event` or the `local fallback storage` storage contract when working on old local-dev-specific paths
