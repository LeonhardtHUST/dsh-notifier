# Provider v1：决策引擎契约镜像

- 配对变更：`DSH-UNIFIED-20261204/MP02/provider-v1`。
- 权威生产方契约：Decision Engine 独立集成提交 `c06b11fcee566a5d6c9bf54497b3636c5d7b32f6`，协议主版本 `1`。
- [合成 golden 镜像](../../test/fixtures/contracts/provider-v1.json) 是权威提交对应 fixture 的逐字节副本，SHA-256 `8979e217e1529884688766e813b4cb94674854fcb26d2547aef3919b06e9bb14`。权威说明文本 SHA-256 `d0241284f0064ec9e66cf1a44604c7acbdb1ff6b54e71f090fac7f8cc2c7a611`。

| 交互 | Notifier 兼容范围 |
|---|---|
| describe/list | 整数主版本 `1`、真实 owner 实例与两个 epoch；仅聚合同一水位的分页，按被授权范围读取，快照不完整时不能升格为完整。 |
| get/subscribe | 当前运行 identity/epochs；游标由聚合器绑定授权版本与快照，差量连续且无法证明覆盖时重读。 |
| resolve | 提交原 key、epochs、期望 revision、operationId、action 和原始 data；身份来自可信上下文，精确回执由 owner 返回。回执不是工具执行成功。 |
| getReceipt | DE 拟定的原 epoch＋操作＋摘要回查；本仓内部 registry **未导出**。不得用当前 get 伪装历史回查，或因为重读就重发反馈或批准。 |

[测试](../../test/interaction.provider-v1.test.mjs)在本仓独立、离线运行：校验镜像指纹，用现有 registry 和合成 owner 验证分页、当前票据、差量与回执相关性。不要求本机同时存在 DE checkout，不引入运行时依赖。更新镜像先固定上游契约/fixture 提交，再确认 SHA-256 和本仓正反回归；未来消费不认识的能力应禁用该入口而非推断支持。

DE 约定同一 attempt 的终态不可改写，即使 revision 增长。可信服务端适配器注册 DE 来源时须显式传入 `register(owner, { immutableTerminal: true })`；不可从 provider 名称、wire 字段或客户端请求推导该策略。已观察的终态冲突不能进入快照、增量或直接读取，返回相冲突条目的结算回执也不视为成功。其他未启用该选项的来源保持旧兼容规则。聚合器只检查有界缓存内可比较的版本，权威终态仍由 owner 保证。

这是契约镜像和合成联测，不注册生产来源，不实现原生权限、持久结算或历史恢复，也不代表完成 G1。
