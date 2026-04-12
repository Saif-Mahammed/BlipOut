# UI

Design direction:
- Premium warm neutral palette
- Cream, charcoal, terracotta/coral accents
- Plus Jakarta Sans based UI system
- Softer panels, lower visual noise, fewer candy accents

What has been aligned:
- Homepage palette and dashboard palette are now closer
- Customer dashboard summary cards use warmer surfaces
- Store-owner dashboard uses the same warmer operational palette
- Leaflet map z-index was lowered so side panels and modals overlay correctly
- Fresh Basket store details on the customer side can now visually change when the owner updates store settings
- Owner-created products now render with either a real thumbnail or a styled emoji fallback, which keeps the catalog visually stable during demos
- Floating assistant UI was removed from the customer dashboard to reduce glitches
- Cooler blue/pink accent remnants were reduced further toward warm neutrals
- Store-owner dropdown/select surfaces now use the same warm paper treatment and no longer feel visually transparent or fragile
- Store-owner wallet receipts are now highlighted in the top stats area and orders header so the demo payment flow reads clearly

Still worth refining later:
- More code-splitting for the huge dashboard files
- Deeper pass on leftover one-off older colors in long dashboard sections
- More consistent table/card spacing in the store-owner dashboard
