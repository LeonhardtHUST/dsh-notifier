# Workstream: unified dependency maintenance

- Agent identity: `cloud_execution_lead | GPT-6.2 Sol high | Linux cloud workspace`
- Agent: `cloud_execution_lead`
- Branch: `cloud/unified-20261204`
- Status: `done`
- Start/end: `2026-12-04 -> 2026-12-04`
- Scope: MP04 notifier manifest and Actions dependency-update setup at baseline `bd77f34`.
- Plan: Verify manifest and workflow boundaries, configure the schedules, verify the clean test baseline and release guards.
- Owned files: `.github/dependabot.yml`, `.github/workflows/ci.yml`, this workstream, and `HANDOFF.md`.
- Do not touch: version metadata, root npm lockfile, native or remote authorization paths.
- Validation: `npm test` 2231 passing, `node scripts/verify-release.mjs`, `node scripts/gen-channel-matrix.mjs --check`, `node --check src/index.mjs`, local YAML/scope check.
- Adversarial review: Check that update PRs take the existing read-only workflow, CI fails if a root lockfile leaks in, optional and peer packages keep their manifest roles, and release metadata stays aligned.
- Handoff: Local commit `ci(deps): 配置通知插件依赖更新与校验`; check GitHub dependency graph, settings, bot discovery, and PR CI after authorized remote integration.
