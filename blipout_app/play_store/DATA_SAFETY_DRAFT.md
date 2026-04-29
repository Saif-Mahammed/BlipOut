# Data Safety Draft

Use this as a drafting aid for Play Console. Final answers must match the actual production backend and website behavior.

## Data Collected

Likely collected:

- Name
- Email address
- Phone number, if used by account/order flows
- Address/location for delivery or service availability
- Order history
- Payment references handled through Razorpay
- Photos/images uploaded as delivery proofs, product/session evidence, support, or dispute material
- App interactions and diagnostics
- Push notification token for Android notifications
- Support/dispute messages

## Data Shared

BlipOut should declare sharing only where required to operate the service:

- Razorpay for payment processing
- Google Maps for maps/location services
- Supabase/Postgres backend infrastructure
- Firebase Cloud Messaging for Android push notifications
- AI providers only if the assistant feature sends user messages to Gemini/Groq

## Security

Declare:

- Data is encrypted in transit.
- Users can request deletion by contacting `privacy@blipout.com`.

## Ads

If BlipOut does not serve ads or use ad tracking:

```text
No ads
No advertising ID use
```

## Push Notifications

Firebase Cloud Messaging is used only to deliver notifications such as:

- order updates
- delivery updates
- wallet/payment status updates
- account/service notifications

Do not claim Firebase is used for database/auth/analytics unless that is later added intentionally.
