# dsh-notifier 当前交接快照

更新时间：2026-12-06。维护 fork：`LeonhardtHUST/dsh-notifier`；npm：`@leonhardthust/dsh-notifier`。上游署名与历史发布保持不变。

## 云端候选

- MP04 配置根 npm manifest 和 GitHub Actions 的 Dependabot 周更新。现有 PR CI 校验零强制运行时依赖、根 lockfile 缺席、发布元数据和入口语法。基线 2231 项测试通过；平台端配置识别、依赖告警和首个机器人 PR 仍待合并后核验。见 [工作记录](.agents/workstreams/unified-dependency-maintenance.md)。
- MP19 的内部 Provider v1 入口可聚合获授权的 owner 快照、增量和结算请求。历史快照与增量游标绑定可信授权版本，结算成功必须与具体操作回执匹配。定向 11 项，独立夹具 10 项，全量 2248 项。完整生产来源注册、原生身份和实际宿主联调仍待对应切片。见 [架构](docs/architecture.md) 和 [工作记录](.agents/workstreams/mp19-projection-integrity.md)。
- MP21 的原生控制面经同源浏览器 owner 路由处理跨会话 DE 票据，与 notifier 自有问题同页显示。插件缺席时隐藏来源；支持反馈时可提交原文或退回修改。子票不提供长期授权。2026-12-04 隔离 Chromium + 已安装 DSH rc.5 HTTP 分发器验证 320px、刷新焦点、草稿保留和重复结算竞争；新 Notifier 搭配仅支持会话范围的旧 DE 时提示回原会话的审批标签，不继续轮询全局列表；同时复验新 DE 结算路径。隔离全量 2250/2250。未修改现用宿主；Provider v1 生产注册、原生审批及问卷统一源仍待完成。

## 任务状态 type:state

- `0.16.0` 已发布（2026-12-06）：tag `v0.16.0`（annotated，tag 对象 `d155b01` → 提交 `bc95cc5`），[GitHub Release](https://github.com/LeonhardtHUST/dsh-notifier/releases/tag/v0.16.0)，npm latest `0.16.0`（340 文件，SHA-512 与工作流 publish 日志一致）。OIDC 首发成功并带 provenance（logIndex 4280982013），仅发布后即时 registry 校验因 npm 处理延迟失败；注册表就绪后重跑该 job 通过，未重复发布。版本线包含决策引擎审批首页、Provider v1 聚合、审批列表并发与过期修复、原生提问截流修复；上一版 `0.15.1`（tag `v0.15.1` → `8961617`）保持原样，未重打 tag。
- 宿主要求已从精确 `0.2.2-rc.3` 迁到精确 `0.2.2-rc.5`（本机安装的 Desktop 版本，Cordis 4.1.0）。未改动 `src/`、`client.js`，未增加运行时依赖、监听端口或鉴权方式。
- 仓库收敛为单一主线：`main` 是唯一长期分支，`dev` 与全部 `codex/*` 分支已在本地和 `origin` 删除。分歧历史保留为 tag `archive/v0.13.1-release`、`archive/core-distillation-v015`、`archive/thewolfwalker-patch-2`。

| 项目 | 0.16.0 基线 |
| --- | --- |
| 测试 | `npm test` **2274 tests**（2274 通过，0 失败，0 跳过；隔离 `DSH_HOME`） |
| 宿主冒烟 | `node test/host/harness.smoke.mjs` 对 rc.5 **19/19** |

## 本轮改动 type:progress

- 原生提问桥「不可达也截流」修复（随 `0.16.0` 发布，2026-12-06）：接管判定从「存在入站交互实例」改为**真实投递证据**。闸 A（`questions.canReachAnyTarget()`）在没有 per-chat 目标或全部目标都被真实投递证伪时直接透传 `next()`，不建 `aq:` 行；闸 B（`askQuestions` 的 `onDelivery` 回告，推送结束或等待先结束两个时点）在零成功投递时立刻把提问交还 GUI 并终结该行。推送成功时首达采纳与「超时永不代答」不变。证据见 [工作记录](.agents/workstreams/native-question-reachability.md)；未做真机 provider 验证（配置的 Telegram chat 对 bot 不可见）。
- 声明面：`package.json` 的 `engines.dsh`、`@deepseek-ai/dsh-session` peer、`dshWorkshop.compatibility.dshVersions` 同步为 `0.2.2-rc.5`；版本升到 `0.16.0`，admin UI 角标与两个 README 元数据行同步。
- `docs/compatibility-matrix.md`：rc.5 升为 verified 行，rc.3 降为未复验行；22 条宿主 seam 按 rc.5 源码逐条重写证据与行号；升级指南 rc.3→rc.5 区间两条均判定与本插件无关；机器可读块与守卫脚本对齐。
- 用户文档与安装/诊断提示词中的宿主版本声明全部改为 rc.5（README、guide、AI_INSTALL、DIAGNOSTICS、TROUBLESHOOTING、KNOWLEDGE_BASE、OPERATIONS、PLUGINS）。带日期的历史证据保留 rc.3 原文。
- 分支纪律：`AGENTS.md`、`docs/VERSIONING.md`、`docs/FORK_RELEASE.md`、`docs/RELAY_BOOTSTRAP_PROMPT.md`、`docs/ROADMAP.md`、`docs/OPERATIONS.md` 改为单 main 模型；`.github/workflows/ci.yml` 的 push 触发去掉 `dev`。
- `scripts/upstream-sync.mjs` 的同步目标改为 `main`（`TARGET_BRANCH`），PR 正文和告警文案同步；`test/upstream-sync.test.mjs`、`test/v013-invariants.test.mjs` 的期望值跟着改。

## 验证与限制 type:dead-end

- 宿主冒烟先在**旧 manifest** 上复现了阻断：rc.5 宿主把 `engines.dsh: 0.2.2-rc.3` 判为不兼容，整行进入 `skippedBundles` 而不报错。改到 rc.5 后同一 profile 正常装配；未使用任何宿主版本豁免。冒烟结论包含 web 路由 401、headless 真实 webhook POST、Cordis 事件上下文 9/9。
- 一旦工作树正在被并行写入（例如另一个 agent 原子改写 `AGENTS.md`），冒烟复制插件目录会撞到临时目录 `ENOENT`；重跑即可。冒烟应选在工作树空闲时执行。
- 未驱动浏览器，槽位渲染、主题与 `__ModuleLoader__` 真实执行仍未复验；未做真机 provider/device 投递验证。
- 机器上只有 rc.5 构建，没有 rc.4 包与 rc.5 升级指南小节，所以 rc.4→rc.5 只能按 rc.5 实物对照既有记录，无法逐行 diff；新增字段（`agent/created` 的 `source`/`signal`、审批返回非白名单归一 `unavailable`、`ask()` 拒绝委派调用方、`turn/end` 的 `forked`）已记入矩阵。

## 下一步 type:goal

- 在单独测试环境从 npm 安装 `0.16.0`，重启 Desktop 确认「通知与控制」入口、一次出站通知、一次远程命令，以及一次「目标不可达时桌面 survey 卡片仍在」的真机回归（当前只有 mock waterfall + 真实 router 证据）；真机证据仍单独记录。
- Linux GNOME/KDE 通知动作、Windows 通知点击与 macOS 纯文本回落仍是待补的真机缺口（见 `docs/memory/risks.md`）。
- 下次宿主 prerelease 前进时同步改 manifest 三处 + 矩阵行 + 守卫测试；单版本字面量是精确匹配，漏改只会被静默跳过。
