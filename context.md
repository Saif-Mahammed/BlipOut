# Project Context

BlipOut is a hyperlocal commerce and logistics app designed to feel investor-demo-ready while still keeping the underlying flows grounded in real backend behavior where possible.

## Product Shape

The app now has three connected roles:

- customer
- store owner
- delivery partner

The intended story is:

1. customer discovers nearby stores, adds items, checks out through wallet
2. store owner receives, prepares, and fulfills the order
3. delivery partner claims and completes the delivery

## Important Current Truths

- `Fresh Basket Market` is still the linked demo store used across customer and store-owner workflows
- demo sync remains important for cross-dashboard continuity
- backend truth is preferred for wallet, orders, comments, disputes, proofs, favorites, reviews, and chat when available
- grouped multi-store cart is now supported on the frontend
- backend order creation still happens one store at a time
- the app is light-mode-first and should stay friendly, warm, and stable rather than experimental
- the live deployed environment is up, but wallet/order behavior is not yet considered fully stable

## Chat / AI

- the old browser-side scripted assistant is not the live chat engine anymore
- live assistant behavior now goes through the backend AI route
- Gemini is the primary provider
- Groq is fallback

## Stability Priorities

- avoid reload loops
- avoid aggressive polling churn
- avoid broken image states
- keep overlays and maps from fighting each other
- keep customer/store-owner sync readable and predictable

## Current Direction

This phase has prioritized:

- smoother cross-role order flow
- stronger wallet/order visibility
- practical mobile responsiveness
- deployable production behavior
- documentation that matches the actual codebase
