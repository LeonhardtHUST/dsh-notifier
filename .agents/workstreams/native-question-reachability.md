# Workstream: native-question-reachability

- Agent identity: `engineering-lead | DeepSeek Harness (Team preset 工程研发协作) | Linux host, /root/Projects/GitHub/dsh-notifier`
- Agent: `lead`
- Branch: `main`
- Status: `done` (published as 0.16.0)
- Start/end: `2026-12-06 -> 2026-12-06`
- Scope: 修复宿主原生提问桥「目标不可达也截流」——能否接管以真实投递证据（per-chat 卡片回执 / 编号话术送达）为准，而不是「存在入站交互实例」。不改宿主 core、不用私有 seam，只走公开 `user-questions/request` waterfall。
- Plan: 1) 复现与定位（`src/index.mjs` 的 `canDeliver` 只看实例表；`src/host/native-questions.mjs` 的 `if (questions.length === 0 || canDeliver() !== true) return downstreamOnce()`）；2) 闸 A：`src/questions/router.mjs` 记录 per-target 投递证据并暴露 `canReachAnyTarget()`，装配点组合成新的 `canDeliver`；3) 闸 B：`askQuestions` 经 `execContext.onDelivery` 回告 `{attempted, delivered}`（推送尝试结束 + 等待结束推送仍无结论两个时点），桥在零成功时 abort 本侧并把下游答案交还宿主；4) 新增 `test/native-questions-delivery.test.mjs`（9 项，含 2 条变异自测）；5) 全量 `npm test`（隔离 `DSH_HOME`）。
- Owned files: `src/host/native-questions.mjs`, `src/index.mjs`, `src/questions/router.mjs`, `test/native-questions-delivery.test.mjs`, `CHANGELOG.md`, `docs/memory/risks.md`, `HANDOFF.md`, 本文件
- Do not touch: `~/.dsh/profiles/*/cordis.patch.yml`、宿主 core、其他 workstream 文件；已随 `0.16.0` 从 `main` 发布（npm latest / tag `v0.16.0` / GitHub Release 已回读确认）；未安装到任何 profile、未改使用方 `cordis.patch.yml`。
- Validation: `npm test`（`node --import ./test/_hermetic-network-guard.mjs --test --test-concurrency=4`，隔离 `DSH_HOME`）；`node --check` 三个改动文件；`node scripts/verify-release.mjs`、`node scripts/gen-channel-matrix.mjs --check`；聚焦 `test/native-questions*.test.mjs` 与 `test/questions*.test.mjs`（118/118）。
- Adversarial review: (1) 证据只认 per-chat——渠道级 `notifyAll.delivered` 不能证明某 chat 收到，也不能证明有人能作答，故不计入 delivered；(2) `sendQuestionCard` 返回 null 语义有四种（多选无卡片形态 / 群聊策略 / 无客户端 / 真失败），不作失败推断，失败证据只取 `sendText` 的布尔结果，避免误判把可达目标标死；(3) 冷启动无证据时乐观接管，否则每次重启后的首个提问都会被无证据地拒绝远程化（另一种功能退化）；(4) 发送挂起/长尾时等待先结束，故有「等待结束仍无推送结论」的时序兜底；(5) `remoteEnabled=false` 的 Web-first 与会话静音是「明确不推 IM」的策略，不回告、保持既有 race；(6) P2 不变：超时仍只产出「未作答」，裁决闸只决定谁持有提问。(7) 独立 review（team reviewer，只读）结论落地：P2「失败证据永久粘滞」→ 失败证据加 5 分钟 TTL + 证据键补 accountId（多 bot 账号不再互相覆盖）；P3「推送异常分支不看账本」与「时序兜底只读 pushedTo」→ 两者都改为读账本里增量落盘的 `pushedTo` + `hintTargets`；P3「渠道级 delivered 误计」经探针确认本就不计入，补回归测试锁定；P3「Web-first 保持既有 race」补测试锁定；P3「provider 路径无闸」在模块头注明范围。(8) 未采纳/残余：飞书群聊策略性 `sendText false` 仍会被记为失败，但有 TTL 兜底（群聊本不是合法提问面）；可达性证据仍是进程内存态；未做真机 provider 验证（配置的 Telegram chat 对 bot 不可见，`getChat` → 400 `chat not found`）。
- Handoff: 闸 A + 闸 B 落地。`test/native-questions-delivery.test.mjs` 12 项：改后 12/12 全绿，改前 5 通过 / 7 失败（语义失败：建了 `aq:` 行、按超时交未作答、悬置提问），两条变异自测把两道闸分别改回旧行为后必红；`npm test`（隔离 `DSH_HOME`）**2274/2274** 全过；`verify-release`、`gen-channel-matrix --check`、三个改动文件的 `node --check` 全过。随本文件同一次提交落地（提交主题 `fix(questions): 目标不可达时不再截流原生提问`），未推送、未发布、未升版本、未安装到任何 profile。
