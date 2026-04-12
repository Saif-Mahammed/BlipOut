# Functionality

Current demo-ready functionality:
- Customer can browse nearby stores and products
- Product modal now supports wallet-based demo ordering
- Demo wallet balance is visible and starts at `₹1000`
- Local backend demo bootstrap now also seeds that `₹1000` wallet balance in Postgres for the customer flow
- New demo wallet orders are written into customer scheduled orders
- Customer wallet checkout now attempts the real local backend order flow first and refreshes wallet/order state from the API
- New demo wallet orders placed at `Fresh Basket Market` are synced into the store-owner dashboard
- Store-owner dashboard now surfaces captured wallet money immediately, even while the synced order is still pending
- Store-owner dashboard now polls the local backend so linked orders can appear without a manual refresh during the demo
- Store-owner accept / reject / complete actions now sync back into customer demo order records
- Fresh Basket owner-side settings now reflect into the customer-facing store card/details view
- Fresh Basket owner-side inventory now reflects into the customer-facing product catalog for that store
- Owner-added products now support image URLs plus emoji fallbacks for safer customer-side cards
- Store reviews can be added from the store details view
- Favorite stores can be saved from the store details view
- Profile edits on the customer dashboard now save locally and attempt backend profile sync
- Store settings save locally for the store-owner dashboard
- Notifications are now favored over the heavy floating assistant so the customer dashboard stays smoother
- Store-owner order cards and order details now show money values as rupee amounts instead of placeholder unit labels for synced demo wallet orders

Current stability fixes:
- Missing icon runtime issues were fixed
- Broken product/store image fallbacks were patched
- Leaflet map stacking was lowered under overlays
- Leaflet zoom-transition crashes were reduced by moving dashboard maps into a safer static interaction mode
- Heavy customer assistant UI was removed from active rendering to improve smoothness
- Profile and notifications side panels were lowered beneath full-screen dialogs to avoid map/modal overlap bugs
- Store-owner order filters now use a cleaner dropdown layer so selects do not visually clash with order rows
