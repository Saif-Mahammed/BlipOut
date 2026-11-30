# Verify BlipOut

Use this command when the user asks for verification or before preparing a production release.

1. Run `npm run lint`.
2. Run `npm test -- --runInBand`.
3. Run `npm run build`.
4. Report each result and any blocker. Do not deploy as part of verification.
