# Functionality

## Core Working Flows

### Customer

- browse nearby stores and products
- search and filter store discovery
- use grouped multi-store cart
- place wallet-backed orders
- top up wallet through the backend when online
- view wallet activity/history
- view scheduled and completed orders
- open detailed order dialogs
- read status timelines
- comment on orders
- raise disputes
- view delivery proofs when available
- save favorites
- submit store reviews
- use backend-powered assistant chat

### Store Owner

- view dashboard overview
- view incoming, active, and past orders
- move orders through staged status flow
- manage inventory
- see low-stock alerts
- edit store settings
- reply in order threads
- upload pickup/package/handover proofs
- act on disputes
- use assistant chat
- create demo-facing flash deals and drops through `StoreOwnerFlashTools`

### Delivery Partner

- log in through a dedicated delivery-partner path
- view available pickups
- claim deliveries
- start trips
- mark deliveries as delivered
- view completed delivery history

## Sync / Demo Behavior

- `Fresh Basket Market` remains the linked demo store
- owner-side store settings and inventory can reflect on the customer side
- customer wallet orders for linked demo flows can appear on the owner side
- demo sync still exists for resilience even when backend endpoints are available

## Customer Experience Additions

- grouped cart sheet with per-store grouping and subtotal visibility
- wallet top-up quick tiles
- wallet activity panel
- stepped order status UI
- near-you shelf in discovery
- ETA chips on store cards
- category pill filters
- contextual empty states in key tabs
- haptic/audio feedback for status changes where supported

## Investor Demo Modules

- `BazaarPulse`
- `ParachuteDrops`
- `ShaamKiChai`
- `DukaanDiary`
- `WishItGetIt`
- `ThelaTracker`
- `StoreOwnerFlashTools`

## Backend-Connected Surfaces

- wallet summary
- wallet top-up
- order placement
- order listing
- profile fetch/update
- store settings updates
- product fetch/update
- favorites
- reviews
- order comments
- disputes
- proof uploads
- AI chat

## Current Verification

- `npm run build` passes
- `npm run lint` passes with warnings only

## Known Live Gaps

As of `2026-04-13 11:52 IST`:

- deployed wallet behavior still needs debugging
- deployed order behavior still needs another stabilization pass
- the docs should be treated as codebase truth first, and live production truth second until the next fix/deploy cycle is complete
