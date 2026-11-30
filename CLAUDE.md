# BlipOut assistant instructions

Read [`AGENTS.md`](AGENTS.md) before working in this repository. It is the canonical guide for product architecture, security, payments, deployment, and coding conventions.

For frontend work, also read [`.claude/design-system.md`](.claude/design-system.md) and use the frontend-design skill before editing components. For database changes, use the `blipout-db` skill. For production operations, use the `blipout-deploy` skill and [`VPS.md`](VPS.md).

Preserve existing user changes. Do not assume a VPS hostname or credentials; use only the currently configured SSH target. The production API is `https://api.blipout.tech`.
