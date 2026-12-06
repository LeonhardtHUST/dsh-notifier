// v0.15.2 原生提问桥「目标不可达也截流」回归测试（真实 router + 真实桥，不用 fake 桥）。
//
// 缺陷（现场证据：state.json 连续出现 aq: 行 status=resolved/resolvedBy=null，而 Telegram
// getChat(chat_id) = 400 chat not found、getUpdates 0 条）：旧判定 canDeliver 只看
// 「有没有挂载的入站交互实例」，于是目标根本收不到时桥照样接管，推送全部失败后提问被
// 本侧消费，宿主桌面 survey 卡片随超时一起消失——用户既没在手机看到，也没在桌面看到。
//
// 修复的两道闸（都以真实投递证据为准，不看对象是否存在）：
//  闸 A questionsBridge.canReachAnyTarget()：无 per-chat 目标（未绑定 / 配对撤销）或全部
//      目标都被真实投递证伪 → 拦截前就不接管（不建 aq: 行）。
//  闸 B askQuestions 的 onDelivery 回告：接管后推送零成功 → 立即交还 GUI。
//      两个时点都回告：推送尝试结束、以及等待结束而推送仍无结论（在途/挂起）。
//
// 本文件同时是「改前必红」的证据：文件末尾的变异自测把两道闸分别改回旧行为，
// 证明前面三条断言确实能抓住缺陷（而不是恒绿的空断言）。另含三条审查结论的锁定用例：
// 失败证据 TTL 复位（不永久粘滞）、渠道级 delivered 不计入送达、Web-first 保持既有 race。

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createQuestionBridge } from '../src/questions/router.mjs'
import { createNativeQuestionBridge } from '../src/host/native-questions.mjs'
import { createControlEntry } from '../src/control/entry.mjs'
import { createInboundBus } from '../src/inbound/bus.mjs'
import { createTokenVault } from '../src/inbound/tokens.mjs'
import { createStore } from '../src/inbound/store.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** 有界轮询等待（同 questions.test.mjs 的 waitFor）：事件循环抖动不算「没发生」。 */
async function waitFor(predicate, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return true
    await sleep(5)
  }
  return predicate()
}

function deferred() {
  let resolve, reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

/** 可编程 fake ctx：只有 ask()（即 waterfall seam）+ ctx.on 记录器。 */
function fakeWaterfallCtx() {
  const listeners = []
  return {
    userQuestions: { ask() {} },
    on(name, cb, opts) {
      const entry = { name, cb, opts, disposed: false }
      listeners.push(entry)
      return () => { entry.disposed = true }
    },
    listeners,
  }
}

const REQUEST = {
  questions: [{ id: 'q1', question: 'Deploy now?', options: [{ label: 'yes' }, { label: 'no' }] }],
}

/**
 * 真实装配台：真 createQuestionBridge（aq: 账本、推送、首达采纳全真）+ 真原生桥。
 * @param {object} [options]
 * @param {object[]} [options.targets] - notifyTargets() 返回的 per-chat 目标（空 = 未绑定/配对撤销）
 * @param {boolean} [options.card] - true = 卡片送达；false = 卡片发送失败（TG 400 的真实归一结果）
 * @param {boolean} [options.sendTextResult] - 编号话术 sendText 结果（false = 该目标不可达）
 * @param {number} [options.cardDelayMs] - 卡片发送时延（模拟在途/挂起的长尾请求）
 * @param {string[]} [options.notifyDelivered] - notifyAll 的 delivered（出站文案是否真送达）
 * @param {object} [options.config] - 覆盖 questions 配置
 * @param {boolean} [options.legacyGate] - 变异用：把 canDeliver 改回旧判定（实例存在即接管）
 */
function makeRig({
  targets = [{ chatId: '100', userId: '100' }],
  card = true,
  sendTextResult = false,
  cardDelayMs = 0,
  notifyDelivered = [],
  config = {},
  legacyGate = false,
  now = null,
} = {}) {
  const store = createStore(join(mkdtempSync(join(tmpdir(), 'dsh-notifier-nqd-')), 'state.json'))
  const vault = createTokenVault({ secret: 'test-secret' })
  const bus = createInboundBus({ allowUsers: ['100'], store, vault })
  const cards = []
  const texts = []
  const edits = []
  const notifier = {
    channels: ['telegram'],
    notifyAll: async () => ({
      ok: notifyDelivered.length > 0,
      delivered: [...notifyDelivered],
      skipped: [],
      failed: [],
    }),
  }
  const raw = {
    channel: 'telegram',
    accountId: 'TG_APP',
    notifyTargets: () => targets,
    async sendQuestionCard(payload) {
      if (cardDelayMs > 0) await sleep(cardDelayMs) // 长尾：请求在途、等待窗口先结束
      if (card !== true) return null // 真实适配器在 sendMessage 失败（400/网络）时归一为 null
      cards.push(payload)
      return { messageId: cards.length }
    },
    async editResolved(target, text) { edits.push({ target, text }) },
    async sendText(chatId, text) { texts.push({ chatId, text }); return sendTextResult },
  }
  const questionBridge = createQuestionBridge({
    bus,
    vault,
    store,
    notifier,
    control: createControlEntry(),
    interactive: () => [raw],
    // 测试用可控时钟（生产缺省 Date.now）：可达性失败证据带 TTL，需要用时钟推进验证复位。
    ...(now !== null ? { now } : {}),
    config: { timeoutMs: 3000, escalation: { enabled: false }, ...config },
  })
  const ctx = fakeWaterfallCtx()
  const nativeBridge = createNativeQuestionBridge({
    ctx,
    questionBridge,
    // 生产装配（src/index.mjs）: 实例表非空 && canReachAnyTarget()。
    // legacyGate=true = 变异用旧判定（实例存在即接管）。
    // 预检 API 缺失时回落旧判定：这正是改前生产装配的行为，也让「改前」跑法给出语义失败
    // （建了 aq: 行）而不是一个 TypeError。
    canDeliver: () => {
      if (legacyGate === true) return true
      if (typeof questionBridge.canReachAnyTarget !== 'function') return true
      return questionBridge.canReachAnyTarget() === true
    },
  })
  nativeBridge.attach()
  return { store, bus, vault, cards, texts, edits, questionBridge, nativeBridge, handler: ctx.listeners[0].cb }
}

/** 本轮 aq: 行快照（按创建序）。 */
function aqRows(store) {
  return store.keys('aq:').map((key) => ({ key, ...store.get(key) }))
}

// ---------- 要求 1：无任何可达目标 → 不截流、不建 aq: 行 ----------

test('原生提问不截流（闸 A）：没有任何 per-chat 目标（未绑定 / 配对已撤销）→ next() 恰好一次且不建 aq: 行', async () => {
  const rig = makeRig({ targets: [] })
  let nextCalls = 0
  const answer = await rig.handler(REQUEST, () => {
    nextCalls += 1
    return Promise.resolve({ answers: [{ id: 'q1', selected: ['no'] }] })
  })
  assert.deepEqual(answer, { answers: [{ id: 'q1', selected: ['no'] }] }, 'GUI 答案原样上交')
  assert.equal(nextCalls, 1, 'next() 恰好一次（GUI-only 行为与未装插件一致）')
  assert.deepEqual(rig.cards, [], '没有向不可达目标发卡')
  assert.deepEqual(aqRows(rig.store), [], '一次投递都不尝试，绝不留下 aq: 行')
  assert.equal(rig.questionBridge.canReachAnyTarget(), false, '无目标 = 不可达（预检 API）')
})

test('原生提问不截流（闸 A）：目标已被真实投递失败证伪 → 后续提问不再接管、不再新增 aq: 行', async () => {
  const rig = makeRig({ card: false, sendTextResult: false })
  // 首次：尚无证据 → 乐观接管（有 aq: 行），推送零成功 → 闸 B 交还 GUI 并终结该行
  const gui = deferred()
  const first = rig.handler(REQUEST, () => gui.promise)
  assert.equal(await waitFor(() => rig.texts.length > 0), true, '真实推送尝试应完成（卡片 null + 编号话术 false）')
  gui.resolve({ answers: [{ id: 'q1', selected: ['yes'] }] })
  assert.deepEqual(await first, { answers: [{ id: 'q1', selected: ['yes'] }] })
  assert.equal(aqRows(rig.store).length, 1, '首次尝试留痕（终态），不是静默丢弃')

  // 第二次：目标已被真实投递证伪 → 原样 next()，不建新行
  let nextCalls = 0
  const second = await rig.handler(REQUEST, () => {
    nextCalls += 1
    return Promise.resolve({ answers: [{ id: 'q1', selected: ['no'] }] })
  })
  assert.deepEqual(second, { answers: [{ id: 'q1', selected: ['no'] }] })
  assert.equal(nextCalls, 1)
  assert.equal(aqRows(rig.store).length, 1, '已证伪的目标不再新增 aq: 行')
  assert.equal(rig.questionBridge.canReachAnyTarget(), false, '真实投递失败成为预检证据')
})

test('原生提问不截流（闸 A）：失败证据 5 分钟后失效并允许重试一次，绝不永久粘滞', async () => {
  // 审查 P2：失败证据若永久有效，闸 A 就再也不会投递、也就再没机会写回成功证据——
  // 一次 429/网络抖动会让该 chat 直到进程重启都失去远程提问能力。
  let clock = 1_000_000
  const rig = makeRig({ card: false, sendTextResult: false, now: () => clock })
  const gui1 = deferred()
  const first = rig.handler(REQUEST, () => gui1.promise)
  assert.equal(await waitFor(() => rig.texts.length > 0), true, '首次尝试应真实投递')
  gui1.resolve({ answers: [{ id: 'q1', selected: ['no'] }] })
  await first
  assert.equal(rig.questionBridge.canReachAnyTarget(), false, '失败窗口内不再接管')

  // 时钟推进到 TTL 之后：回到「未知」→ 允许再乐观试一次（不是永久拉黑）
  clock += 5 * 60_000 + 1
  assert.equal(rig.questionBridge.canReachAnyTarget(), true, '失败证据过期后应允许重试')
  let nextCalls = 0
  const gui2 = deferred()
  const second = rig.handler(REQUEST, () => { nextCalls += 1; return gui2.promise })
  assert.equal(await waitFor(() => rig.texts.length > 1), true, '过期后应重新发起投递')
  gui2.resolve({ answers: [{ id: 'q1', selected: ['no'] }] })
  assert.deepEqual(await second, { answers: [{ id: 'q1', selected: ['no'] }] })
  assert.equal(nextCalls, 1, '接管后仍调用一次 next()（桌面卡片照常显示，双面并存）')
  assert.equal(aqRows(rig.store).length, 2, '过期后的这次提问重新接管并记账')
})

test('闸 B 只认 per-chat 证据：渠道级 notifyAll.delivered 不能证明有人能作答', async () => {
  // 安全断言：出站文案 delivered=['telegram'] 但卡片与 sendText 都失败 → 仍是零成功投递。
  const rig = makeRig({ card: false, sendTextResult: false, notifyDelivered: ['telegram'] })
  const gui = deferred()
  const pending = rig.handler(REQUEST, () => gui.promise)
  // 渠道级 delivered 让编号话术被跳过（coveredByOutbound）：没有任何 per-chat 证据，
  // 因此也不能据此把目标标成 failed（不推断），投递裁决只按「本次否有 per-chat 送达」。
  const early = await Promise.race([pending.then(() => 'settled'), sleep(150).then(() => 'pending')])
  assert.equal(early, 'pending', '渠道级 delivered 不算送达：必须交还 GUI')
  assert.equal(rig.questionBridge.canReachAnyTarget(), true, '也不把未知目标误标成不可达')
  gui.resolve({ answers: [{ id: 'q1', selected: ['yes'] }] })
  assert.deepEqual(await pending, { answers: [{ id: 'q1', selected: ['yes'] }] })
})

// ---------- 要求 2：推送全部失败 → 交还 GUI，绝不悬置宿主提问 ----------

test('推送全部失败（闸 B）：立即交还 GUI，宿主拿到桌面答案，aq: 行终态化而非悬置', async () => {
  // timeoutMs 设 1000：旧行为会在 1s 超时把「未作答」答案交上去，桌面答案永远轮不到。
  const rig = makeRig({ card: false, sendTextResult: false, notifyDelivered: [], config: { timeoutMs: 1000 } })
  const gui = deferred()
  const pending = rig.handler(REQUEST, () => gui.promise)
  // 推送真值先到：卡片 null（TG 400 归一）+ 编号话术 sendText false
  assert.equal(await waitFor(() => rig.texts.length > 0), true, '真实推送尝试应完成')
  const early = await Promise.race([pending.then(() => 'settled'), sleep(1200).then(() => 'pending')])
  assert.equal(early, 'pending', '零成功投递必须立即交还 GUI，绝不按超时把未作答答案交上去')
  gui.resolve({ answers: [{ id: 'q1', selected: ['no'] }] })
  assert.deepEqual(await pending, { answers: [{ id: 'q1', selected: ['no'] }] }, '宿主拿到桌面答案')
  assert.deepEqual(rig.questionBridge.adminPending(), [], '提问不得悬置在待决里')
  const rows = aqRows(rig.store)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].status, 'resolved', '账本行必须终态化')
  assert.equal(rows[0].decision, 'terminated', '交还 GUI 的终态是 terminated（不是 timeout/answered）')
})

test('推送全部失败（闸 B）：GUI 侧无 answerer（headless）时如实上抛，不伪造已作答', async () => {
  const rig = makeRig({ card: false, sendTextResult: false })
  const downstream = deferred()
  const pending = rig.handler(REQUEST, () => downstream.promise)
  assert.equal(await waitFor(() => rig.texts.length > 0), true, '真实推送尝试应完成')
  downstream.reject(new Error('no user-questions answerer accepted the request'))
  await assert.rejects(pending, /no user-questions answerer accepted the request/, '与「未装本插件」的宿主行为一致')
  assert.deepEqual(rig.questionBridge.adminPending(), [], '拒绝后同样不悬置')
})

test('推送在途挂起（时序兜底）：等待窗口先结束时零送达 → 同样交还 GUI，不等推送结论', async () => {
  // 现场相邻风险：发送挂起/长尾时等待先结束——若此时仍占着 race，桌面卡片照样消失。
  // 卡片 1500ms 才回来，等待窗口 1000ms：窗口结束时账本无任何送达证据。
  const rig = makeRig({ card: true, cardDelayMs: 1500, config: { timeoutMs: 1000 } })
  const gui = deferred()
  const pending = rig.handler(REQUEST, () => gui.promise)
  // 旧行为：窗口一到就把「未作答」答案交上去（桌面答案永远轮不到）。
  const early = await Promise.race([pending.then(() => 'settled'), sleep(1200).then(() => 'pending')])
  assert.equal(early, 'pending', '窗口结束 + 零送达后必须仍在等桌面答案（交还 GUI）')
  gui.resolve({ answers: [{ id: 'q1', selected: ['no'] }] })
  assert.deepEqual(await pending, { answers: [{ id: 'q1', selected: ['no'] }] }, '交还后宿主拿到桌面答案')
  assert.deepEqual(rig.questionBridge.adminPending(), [], '不悬置待决')
})

test('Web-first（remoteEnabled=false）保持既有 race：不推 IM 不等于投递失败，不交还 GUI', async () => {
  // remoteEnabled=false 是显式「只走 Web 面」策略：没有可判定的投递真值，闸 B 不回告。
  const rig = makeRig({ card: true, config: { remoteEnabled: false, timeoutMs: 1000 } })
  const gui = deferred() // 桌面作答晚于本侧超时
  const pending = rig.handler(REQUEST, () => gui.promise)
  const answer = await Promise.race([pending, sleep(3000).then(() => 'HUNG')])
  assert.deepEqual(answer, { answers: [{ id: 'q1', selected: [] }] }, '保持超时返回未作答（P2），交还逻辑不介入')
  gui.resolve({ answers: [{ id: 'q1', selected: ['no'] }] })
})

// ---------- 要求 3：推送成功 → 既有 race 行为不变 ----------

test('推送成功：既有 race 不变——手机先答则首达采纳，卡片终态化（P1/P5）', async () => {
  const rig = makeRig({ card: true })
  const gui = deferred() // 桌面永不作答
  const pending = rig.handler(REQUEST, () => gui.promise)
  assert.equal(await waitFor(() => rig.cards.length > 0), true, '卡片应送达')
  const card = rig.cards[0]
  const verdict = rig.questionBridge.decide({
    qKey: card.qKey,
    optIdx: 0,
    token: card.token,
    via: 'telegram:button',
    userId: '100',
    chatId: '100',
  })
  assert.equal(verdict.ok, true, '合法卡片点击应被采纳')
  assert.deepEqual(await pending, { answers: [{ id: 'q1', selected: ['yes'] }] })
  assert.equal(await waitFor(() => rig.edits.length > 0), true, '裁决后卡片改终态（P5）')
})

test('推送成功但超时：返回未作答，绝不代答（P2 不变）', async () => {
  // router 的 timeoutMs 下限是 1000ms——用最短合法值，避免把测试拖成 5 分钟。
  const rig = makeRig({ card: true, config: { timeoutMs: 1000 } })
  const gui = deferred() // 桌面永不作答
  // 有界竞争：修复后本侧 1s 超时即返回未作答；修复前（旧判定不接管）会永远等 GUI，
  // 这里用 'HUNG' 把「挂死」变成可读的失败而不是把测试文件一起挂住。
  const answer = await Promise.race([rig.handler(REQUEST, () => gui.promise), sleep(4000).then(() => 'HUNG')])
  assert.deepEqual(answer, { answers: [{ id: 'q1', selected: [] }] }, '超时只产出「未作答」，不编造选项')
})

// ---------- 变异自测：把两道闸改回旧判定，前面几条必须失败 ----------

test('变异自测 1：canDeliver 改回「实例存在即接管」→ 闸 A 的两条断言必红（缺陷原样复现）', async () => {
  // （a）无任何目标：旧判定照样接管 → 建 aq: 行（要求 1 的「不建行」断言在此必红）
  const rig = makeRig({ targets: [], legacyGate: true })
  const gui = deferred()
  const pending = rig.handler(REQUEST, () => gui.promise)
  assert.equal(await waitFor(() => aqRows(rig.store).length > 0), true, '旧判定会在无目标时也建 aq: 行（正是被修复的缺陷）')
  gui.resolve({ answers: [{ id: 'q1', selected: ['no'] }] })
  await pending
  assert.equal(aqRows(rig.store).length, 1, '旧判定下 aq: 行存在 → 「不建行」断言失败')
})

test('变异自测 2：去掉 onDelivery 投递回告（=旧 router/旧桥）→ 闸 B 的「交还 GUI」必红', async () => {
  // 旧行为：本侧等到超时先交未作答答案，桌面答案永远轮不到（现场症状：卡片消失、只能打字）
  const fakeBridge = {
    askQuestions: async () => ({ ok: true, answered: false, results: [{ question: 'q', answered: false }] }),
    adminPending: () => [],
    adminSettle: () => ({ ok: true, handled: false }),
  }
  const ctx = fakeWaterfallCtx()
  const legacyBridge = createNativeQuestionBridge({ ctx, questionBridge: fakeBridge, canDeliver: () => true })
  legacyBridge.attach()
  const gui = deferred()
  const answer = await ctx.listeners[0].cb(REQUEST, () => gui.promise)
  assert.deepEqual(answer, { answers: [{ id: 'q1', selected: [] }] }, '旧行为：本侧未作答答案先到，桌面答案被吞')
  gui.resolve({ answers: [{ id: 'q1', selected: ['no'] }] })
  // 上面这条断言就是修复前的表现；闸 B 生效后同一场景返回的是 GUI 答案（见要求 2）。
})
