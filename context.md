# Project Context

BlipOut is a hyperlocal logistics and convenience platform for nearby-store discovery, coordinated ordering, wallet-assisted checkout, delivery operations, and dispute-aware local commerce.

Important context from this build phase:
- The user wants the app to remain demo-friendly and visually polished.
- Demo data should remain available.
- Customer and store-owner experiences must feel connected.
- Wallet demo starts with `₹1000`.
- The linked investor demo store is `Fresh Basket Market`.
- Customer and store-owner roles are intentionally separated for demo safety.
- Wallet money captured from a customer order at `Fresh Basket Market` should be visible immediately in the store-owner dashboard, even before the order is completed.
- The local backend is now the intended source of truth for the investor wallet/order demo flow, with browser demo state acting as fallback/supporting UI state.
- The customer dashboard should stay smooth; the heavy live assistant was removed from active rendering to avoid dashboard glitches.
- Fresh Basket remains the linked demo store, and its owner-side settings/inventory edits now need to reflect on the customer side as part of the investor walkthrough.
- Owner-added products can now carry either a real image URL or an emoji fallback so customer cards do not break when media is missing.
- GoDaddy static deployment support is included via `public/.htaccess`.
- This chat phase prioritized smoothness, demo reliability, and last-mile investor walkthrough behavior over adding more experimental UI.
