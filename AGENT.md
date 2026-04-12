# AGENT

This project is `BlipOut`, previously `MayaBazzar`.

Current build rules:
- Keep the demo data in place.
- Prioritize smoothness, responsiveness, and investor-demo stability.
- Prefer working demo flows over half-connected fake controls.
- Keep homepage, customer dashboard, and store-owner dashboard in the same warm premium design direction.
- Update this file and the related project docs after meaningful changes.

Current implementation notes:
- Frontend: React + Vite + Tailwind + shadcn/ui + Framer Motion.
- Backend: Express + Supabase Postgres-backed service layer.
- Auth: Kinde SPA app for frontend session flow, local dev auth bypass for backend development.
- Demo sync: key investor-demo flows are stored in localStorage-backed demo state and synchronized between dashboards.
- Investor demo store link: the store-owner dashboard is now intentionally linked to `Fresh Basket Market` so a wallet order placed there appears in the store-owner dashboard.
- Customer dashboard stability: the floating assistant/chat UI has been removed from active rendering to reduce dashboard glitches and modal conflicts.
- Profile editing: customer profile can now be edited in-dashboard, saved locally for demo use, and also attempts backend sync through `PATCH /api/v1/profile/me`.
- Store-owner sync: demo wallet orders now appear in the store-owner dashboard and move through accept / reject / complete states.
- Store-owner visibility: captured wallet money for the linked demo store is surfaced immediately in the owner dashboard, even while the order is still pending.
- Local backend seeding: when dev auth bypass is enabled, the backend now seeds a customer, store owner, wallet balance, `Fresh Basket Market`, and matching products for local investor demos.
- Dashboard sync direction: customer wallet checkout now prefers the real local backend flow, and the store-owner dashboard polls the backend for owned-store orders.
- Fresh Basket sync: store-owner settings and inventory now persist into shared demo state so customer-facing Fresh Basket details can reflect owner-side changes.
- Product authoring: owner-side product add/edit now supports both image URLs and emoji fallbacks for safer customer-side rendering.
- Map safety: dashboard maps now run in safer static mode to avoid Leaflet zoom-transition crashes during demos.
- Deployment: the static frontend build includes `.htaccess` for SPA routing on GoDaddy shared hosting.
