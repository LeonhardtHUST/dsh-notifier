# Workstream: MP19 Provider v1 projection

- Agent identity: `/root/cloud_execution_lead/projection | Codex | cloud workspace`
- Agent: `projection`
- Branch: `cloud/unified-20261204`
- Status: `done`
- Start/end: `2026-12-04 -> 2026-12-04`
- Scope: Implement the internal global Provider v1 adapter and prove source isolation and lifecycle with protocol fixtures.
- Plan: Validate stable source identities, scope and authenticated context. Aggregate owner snapshots and ordered deltas with revision and epoch guards. Route reads and decisions to the registered owner. Exercise mixed coverage, gaps, stale responses, revocation and owner retries before running the full suite.
- Owned files: `src/interaction/provider-v1.mjs`, `test/interaction.provider-v1.test.mjs`, the Provider v1 section of `docs/architecture.md`, and this record.
- Do not touch: `src/index.mjs`, `CHANGELOG.md`, `HANDOFF.md`, Git state, and other workstream records. Integration and Git are owned by the execution lead.
- Validation: `node --import ./test/_hermetic-network-guard.mjs --test test/interaction.provider-v1.test.mjs` 7/7. `npm test` 2238/2238, 0 skipped. `node scripts/verify-release.mjs`, `node scripts/gen-channel-matrix.mjs --check`, JavaScript syntax checks and `git diff --check` passed.
- Adversarial review: Checked spoofed request identities, unauthorized scope and item access, cross-principal cursors, shared source request IDs, stale reads across scopes, old host and provider epochs, malformed paginated snapshots, delta gaps, owner timeouts, and duplicate or conflicting operations. The final revision bounds owner waits, clears denied item projections and cursors, and invalidates sibling registrations on host epoch changes. Owner-side revision checking and operation receipts are exercised through the fixture.
- Handoff: Initial branch baseline `bd77f34`. In-process registry available through `src/index.mjs` via the execution lead's export. Architecture and memory navigation checked with the project `neat-freak` checklist. The internal factory advanced without adding a runtime dependency, public plugin API, configuration option or transport route. MP02 canonical vector parity, MP18/MP20 live source attachment, host authentication and real settlement remain integration work. Commit and branch integration belong to the execution lead.
