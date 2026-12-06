/**
 * Two independent client controllers against one stateful Decision Engine route.
 *
 * The single-controller suite mocks one fetch; this one proves the cross-client
 * story: a second window that arrives after the first already settled a ticket
 * must see a definite "already settled" result, lose only that row, and keep its
 * other drafts. It also drives the `expiresAt` pruning with a real timer.
 *
 * Each controller stands in for one browser window: separate JS context, separate
 * state, shared owner fixture — which is exactly what one page per tab looks like.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const consentPath = '/api/decision-engine/consent'
const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8').replace(
  "return {\n      inject: ['slots', 'connection', 'locale', 'layout', 'uiWorkspace'],",
  "return {\n      __test: { createController, HomeView, DeConsentSection, QuestionCard },\n      inject: ['slots', 'connection', 'locale', 'layout', 'uiWorkspace'],",
)
assert.match(source, /__test:/)

const ticket = (id, extra = {}) => ({
  id, sessionId: 'session-1', tool: 'bash', summary: 'Same call summary', explanation: 'Owner review reason',
  code: 'printf "first line\\n"', environment: { cwd: '/example/workspace' }, ...extra,
})

/** One stateful Decision Engine route shared by every window. */
function ownerRoute(initial = []) {
  const rows = new Map(initial.map(item => [item.id, item]))
  const decisions = new Map()
  const calls = []
  const json = (value, status = 200) => Response.json(value, { status })
  return {
    calls, decisions, rows,
    externalSettle(id, action) { rows.delete(id); decisions.set(id, action) },
    add(item) { rows.set(item.id, item) },
    async fetch(_path, init) {
      const request = new Request(new URL(consentPath, 'http://owner.fixture'), init)
      if (request.method === 'GET') {
        calls.push({ method: 'GET' })
        const pending = [...rows.values()].filter(item => item.expiresAt === undefined || item.expiresAt > Date.now())
        return json({ enabled: true, pending, actions: ['approve', 'reject', 'return'] })
      }
      const { id, action } = await request.json()
      calls.push({ method: 'POST', id, action })
      // Server-side first settle wins: the second post sees the row gone.
      if (!rows.delete(id)) return json({ error: 'unknown request or action' }, 404)
      decisions.set(id, action)
      return json({ ok: true, id, action })
    },
  }
}

function scheduler() {
  let id = 0
  const pending = new Map()
  return {
    pending,
    setTimeout(callback, delay) { pending.set(++id, { callback, delay }); return id },
    clearTimeout(key) { pending.delete(key) },
    /** Run every timeout the client scheduled for <= 60s, earliest first. */
    fireShort() {
      const due = [...pending].filter(([, timer]) => timer.delay <= 60_000).sort((a, b) => a[1].delay - b[1].delay)
      for (const [key, timer] of due) { pending.delete(key); timer.callback() }
      return due.length
    },
  }
}

function window(route, { timers, clock = scheduler(), now = { at: Date.now() } } = {}) {
  // A controllable clock: the client's `Date.now()` and its timers advance together,
  // so expiry is driven exactly instead of waited on.
  class FakeDate extends Date {
    constructor(...args) { if (args.length === 0) super(now.at); else super(...args) }
    static now() { return now.at }
  }
  let registration
  const React = {
    Component: class {},
    createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
    useEffect() {},
  }
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load(value) { registration = value } } },
    fetch: route.fetch,
    setInterval(callback, delay) { const id = timers.next(); timers.set(id, { callback, delay }); return id },
    clearInterval(id) { timers.delete(id) },
    setTimeout: clock.setTimeout.bind(clock), clearTimeout: clock.clearTimeout.bind(clock), AbortController, Date: FakeDate,
  }, { filename: 'client.js' })
  const bundle = registration.factory(name => {
    assert.equal(name, 'react')
    return React
  })
  const controller = bundle.__test.createController({
    connection: { rpc: { async call() { return { ok: true, value: { epoch: 'host-a', revision: 1, questions: [] } } } } },
  })
  return { controller, clock, now, state: () => controller.getSnapshot(), consent: () => controller.getSnapshot().deConsent }
}

function timerTable() {
  let id = 0
  const map = new Map()
  return { next: () => ++id, set: (key, value) => map.set(key, value), delete: key => map.delete(key), map }
}

const tick = () => new Promise(done => setImmediate(done))

test('a second window that settles an already-settled ticket loses only that row', async t => {
  const route = ownerRoute([ticket('id-a'), ticket('id-b')])
  const timersA = timerTable()
  const timersB = timerTable()
  const a = window(route, { timers: timersA })
  const b = window(route, { timers: timersB })
  t.after(() => { a.controller.dispose(); b.controller.dispose() })

  await a.controller.mountDeConsent()
  await b.controller.mountDeConsent()
  await tick()
  assert.equal(a.consent().pending.length, 2)
  assert.equal(b.consent().pending.length, 2)

  // Window B drafts feedback on both rows: the settled row loses only its own draft.
  b.controller.writeDeDraft('id-a', 'draft for the row being settled elsewhere')
  b.controller.writeDeDraft('id-b', 'draft for the untouched row')
  assert.equal(await a.controller.settleDeConsent('id-a', 'approve'), true)
  assert.deepEqual(route.decisions.get('id-a'), 'approve')

  // Window B posts the same ticket afterwards: the route answers the fixed 404.
  assert.equal(await b.controller.settleDeConsent('id-a', 'reject'), false)
  await tick()
  const state = b.consent()
  assert.equal(state.pending.some(item => item.id === 'id-a'), false, 'settled row is gone from the list')
  assert.equal(state.feedback, 'settled', 'the second window gets a definite result, not a generic error')
  assert.equal(state.drafts['id-a'], undefined, 'the settled row loses its draft')
  assert.equal(state.drafts['id-b'], 'draft for the untouched row', 'the untouched row keeps its draft')
  assert.equal(b.consent().uncertain.includes('id-a'), false)
  // Nothing else changed for B.
  assert.equal(b.consent().pending.some(item => item.id === 'id-b'), true)
  assert.equal(route.calls.filter(call => call.method === 'POST' && call.id === 'id-a').length, 2,
    'both windows posted once; the route rejected the stale one')
  assert.equal(route.decisions.get('id-a'), 'approve', 'the first decision stands')
})

test('an expired ticket is pruned on time in both windows without clearing other drafts', async t => {
  const clockNow = { at: Date.now() }
  const route = ownerRoute([ticket('id-exp', { expiresAt: clockNow.at + 5_000 }), ticket('id-live')])
  const a = window(route, { timers: timerTable(), now: clockNow })
  const b = window(route, { timers: timerTable(), now: clockNow })
  t.after(() => { a.controller.dispose(); b.controller.dispose() })

  await a.controller.mountDeConsent()
  await b.controller.mountDeConsent()
  await tick()
  assert.equal(a.consent().pending.length, 2)
  assert.equal(b.consent().pending.length, 2)
  b.controller.writeDeDraft('id-live', 'keep me')

  // Advance the shared clock past the expiry, then run exactly the timers scheduled.
  clockNow.at += 6_000
  assert.ok(a.clock.fireShort() > 0, 'window a scheduled an expiry timer')
  assert.ok(b.clock.fireShort() > 0, 'window b scheduled an expiry timer')
  await tick()
  for (const [name, win] of [['a', a], ['b', b]]) {
    const state = win.consent()
    assert.equal(state.pending.some(item => item.id === 'id-exp'), false, `${name}: expired row pruned`)
    assert.equal(state.pending.some(item => item.id === 'id-live'), true, `${name}: live row kept`)
  }
  assert.equal(b.consent().drafts['id-live'], 'keep me', 'the other draft survives pruning')
})
