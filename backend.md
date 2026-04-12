# Backend

Backend stack:
- Express API in `/Users/saifm/Developer/MayaBazzar/server`
- Supabase Postgres schema and migrations in `/Users/saifm/Developer/MayaBazzar/supabase`
- Profile, wallet, order, dispute, engagement, config, and reporting services exist

Current backend-facing work:
- `GET /api/v1/profile/me` returns the current normalized session profile
- `GET /api/v1/profile/bootstrap` now returns the local demo profile, addresses, wallet summary, and owned stores
- `PATCH /api/v1/profile/me` now updates profile name, email, and phone
- Dev auth bypass remains active for local testing through `x-dev-*` headers
- In local demo mode, `devRole` query parameters are treated as authoritative so customer and store-owner screens do not get stuck behind stale browser auth state
- Local backend startup now seeds a demo customer, store owner, wallet balance, `Fresh Basket Market`, and core products when dev auth bypass is enabled
- Customer wallet checkout is being shifted onto the real local backend order and wallet endpoints
- Store-owner dashboard now queries live local backend orders for the owned demo store and refreshes on an interval during demos
- The frontend still keeps some synchronized local state for favorites, reviews, and broader UI continuity while the backend integration is being expanded
- Fresh Basket settings and inventory edits are currently mirrored through shared demo state so both dashboards stay aligned during the investor flow, even before full backend product CRUD is finished

Deployment note:
- The React frontend can be uploaded to GoDaddy shared hosting as static files
- The Express backend is a separate runtime and is not deployable to plain GoDaddy shared hosting the same way unless the hosting plan supports Node apps
- If only the frontend is uploaded, local demo flows will still render, but backend API features require a deployed Node runtime and a production `VITE_API_URL`
