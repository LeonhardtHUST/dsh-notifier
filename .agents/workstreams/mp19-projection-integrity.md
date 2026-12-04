# Workstream: MP19 projection and receipt integrity

- Agent identity: `cloud_execution_lead | GPT-6.2 Sol high | Linux cloud workspace`
- Agent: `cloud_execution_lead` (integration), `projection` (owner), `review` (independent validation)
- Branch: `cloud/unified-20261204`
- Status: `done`
- Start/end: `2026-12-04 -> 2026-12-04`
- Scope: Address independent review findings on reused authorization projections and acceptance of uncorrelated owner acknowledgements.
- Plan: Bind projected state and cursors to trusted authorization versions, validate receipts before changing projection state, reproduce the original failures and verify corrected behavior.
- Owned files: `src/interaction/provider-v1.mjs`, `test/interaction.provider-v1.test.mjs`, this workstream, `docs/architecture.md`, `CHANGELOG.md`, `HANDOFF.md`.
- Do not touch: Production source registration, remote admissions, user-facing Home transport, release metadata, or mandatory dependencies.
- Validation: Provider suite 11/11, independent fixtures 10/10, `npm test` 2248/2248, `node scripts/verify-release.mjs`, `node scripts/gen-channel-matrix.mjs --check`, entry point and module syntax, and `git diff --check`.
- Adversarial review: Context rotation and failure, stale cursor, invalid or missing receipt data, acceptance of an unrelated operation, unstable input and ambiguous authorization availability. Same-version valid operations, existing owner checks and fresh parallel reads were verified.
- Handoff: `fix(interactions): 隔离权限投影并校验操作回执`. Production adapters must supply a trusted authorization version before relying on saved projections or cursors. Idempotency remains owner-scoped. A shared cross-owner operation ledger is a separate integration seam.
