# Workstream: native Decision Engine approvals

- Agent identity: `projection | GPT-6.2 Sol high | Linux cloud workspace`
- Agent: `projection`
- Branch: `cloud/unified-20261204`
- Status: `done`
- Start/end: `2026-12-04 -> 2026-12-04`
- Scope: MP21 native Home integration for approvals served by the same DSH instance.
- Plan: Reuse existing DSH Home UI and DE exact Fetch route, gate feedback by advertised capabilities, preserve drafts during refresh, and verify readback when submit outcomes are unclear.
- Owned files: `client.js`, `test/client.de-consent.test.mjs`; lead integrated architecture, changelog, and handoff.
- Do not touch: remote pairing, pushed-to bindings, session-notification delivery, or release versions.
- Validation: 44 native client tests, 2244 full tests, release guard, matrix and syntax. Chromium fixture verified 320px geometry, keyboard focus, exact multiline feedback and owner/non-owner handling.
- Adversarial review: Out-of-order reads and submits, mismatched acknowledgements, revoked access, missing DE, degraded reads, and legacy actions were covered.
- Handoff: `feat(ui): 在通知首页集中处理决策引擎审批` integrates the existing owner endpoint. Complete production Provider v1 source registration, live host admission and desktop testing remain in their own integration work packages.
