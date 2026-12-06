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

const ticket = (id, sessionId) => ({
  id, sessionId, tool: 'bash', summary: 'Same call summary', explanation: 'Owner review reason',
  code: 'printf "first line\\n"\nprintf "second line\\n"', environment: { cwd: '/example/workspace' },
})

function deferred() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

function fixture(tickets = []) {
  const rows = new Map(tickets.map(item => [item.id, item]))
  const calls = []
  const decisions = new Map()
  const json = (value, status = 200) => Response.json(value, { status })
  const owner = {
    calls, decisions,
    read: null,
    beforePost: null,
    afterPost: null,
    actions: undefined,
    epoch: 'host-a',
    async fetch(path, init) {
      assert.equal(path, consentPath, 'the global list never supplies a session or actor filter')
      const request = new Request(new URL(path, 'http://owner.fixture'), init)
      assert.equal(request.credentials, 'same-origin')
      assert.equal(request.redirect, 'error')
      assert.equal(request.cache, 'no-store')
      assert.equal(request.headers.has('authorization'), false)
      assert.equal(request.headers.has('cookie'), false)
      const method = request.method
      if (method === 'GET') {
        calls.push({ method, signal: init.signal })
        const response = json({ enabled: true, pending: [...rows.values()], actions: owner.actions })
        return owner.read ? owner.read(response) : response
      }
      assert.equal(method, 'POST')
      assert.equal(request.headers.get('content-type'), 'application/json')
      const { id, action, feedback, ...rest } = await request.json()
      assert.deepEqual(rest, {})
      calls.push({ method, id, action, feedback })
      await owner.beforePost?.(id, action)
      if (!rows.delete(id)) return json({ error: 'unknown request or action' }, 404)
      decisions.set(id, action)
      const receipt = json({ ok: true, id, action })
      return owner.afterPost ? owner.afterPost(id, action, receipt) : receipt
    },
    externalDecision(id, action) {
      assert.equal(rows.delete(id), true)
      decisions.set(id, action)
    },
    add(item) { rows.set(item.id, item) },
  }
  return owner
}

function setup(testContext, owner) {
  let registration
  const timers = new Map()
  let timerId = 0
  const React = {
    Component: class {},
    createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
    useEffect() {},
  }
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load(value) { registration = value } } },
    fetch: owner.fetch,
    setInterval(callback, delay) { timers.set(++timerId, { callback, delay }); return timerId },
    clearInterval(id) { timers.delete(id) },
    setTimeout, clearTimeout, AbortController,
  }, { filename: 'client.js' })
  const bundle = registration.factory(name => {
    assert.equal(name, 'react')
    return React
  })
  const question = { ref: 'notifier-question' }
  const controller = bundle.__test.createController({
    connection: { rpc: { async call(_channel, endpoint) {
      assert.equal(endpoint, 'surface.home')
      return { ok: true, value: { epoch: owner.epoch, revision: 1, questions: [question] } }
    } } },
  })
  testContext.after(() => controller.dispose())
  const state = () => controller.getSnapshot()
  return { controller, state, consent: () => state().deConsent, ui: bundle.__test, question, timers }
}

function collect(root, predicate) {
  const out = []
  const visit = value => {
    if (Array.isArray(value)) { value.forEach(visit); return }
    if (!value || typeof value !== 'object') return
    if (predicate(value)) out.push(value)
    visit(value.children)
  }
  visit(root)
  return out
}

function flatten(root) {
  if (typeof root === 'string') return root
  if (Array.isArray(root)) return root.map(flatten).join('')
  return root ? flatten(root.children) : ''
}

const tick = () => new Promise(done => setImmediate(done))
const ids = snapshot => Array.from(snapshot.pending, item => item.id)

test('Native Home shows global DE approvals with stable ticket keys alongside notifier questions', async t => {
  const owner = fixture([ticket('id-a', 'session-a'), ticket('id-b', 'session-b')])
  const { controller, state, consent, ui } = setup(t, owner)
  controller.mountDeConsent()
  await controller.loadHome()
  await controller.refreshDeConsent()
  assert.deepEqual(ids(consent()), ['id-a', 'id-b'])
  assert.equal(consent().phase, 'ready')
  assert.ok(Number.isFinite(consent().lastSuccessAt))

  const props = { ctx: {}, controller, state: state(), t: key => key }
  const home = ui.HomeView(props)
  assert.equal(collect(home, node => node.type === ui.QuestionCard).length, 1)
  assert.equal(collect(home, node => node.type === ui.DeConsentSection).length, 1)
  const section = ui.DeConsentSection({ source: consent(), ...props })
  const cards = collect(section, node => node.type === 'article')
  assert.deepEqual(cards.map(card => card.props.key), ['id-a', 'id-b'])
  assert.match(flatten(cards[0]), /session-a.*Owner review reason.*\/example\/workspace.*first line/s)
  assert.match(flatten(section), /deLastSync/)
  assert.equal(section.props.action.props['aria-label'], 'deRefresh')
  assert.equal(collect(section, node => node.type === 'textarea').length, 0)
  assert.match(flatten(section), /deAlways/)
  assert.equal(await controller.settleDeConsent('id-b', 'return'), false)
  assert.equal(await controller.settleDeConsent('id-b', 'approve'), true)
  assert.deepEqual([...owner.decisions], [['id-b', 'approve']])
  assert.deepEqual(ids(consent()), ['id-a'])
  assert.equal(consent().feedback, 'recorded')
  assert.equal(owner.calls.at(-1).method, 'GET')
})

test('Native Home never offers or submits a standing approval for a child ticket', async t => {
  const rootTicket = ticket('id-root', 'root')
  const childTicket = { ...ticket('id-child', 'child'), rootSessionId: 'root' }
  const owner = fixture([rootTicket, childTicket])
  owner.actions = ['approve', 'reject', 'always', 'return']
  const { controller, consent, ui } = setup(t, owner)
  await controller.refreshDeConsent()
  const section = ui.DeConsentSection({ source: consent(), controller, t: key => key })
  const cards = collect(section, node => node.type === 'article')
  const actions = card => collect(card, node => ['deAlways', 'deApprove', 'deReject'].includes(flatten(node.children)) && typeof node.props.onClick === 'function')
    .map(node => flatten(node.children))
  assert.deepEqual(actions(cards[0]), ['deReject', 'deAlways', 'deApprove'])
  assert.deepEqual(actions(cards[1]), ['deReject', 'deApprove'])
  assert.equal(await controller.settleDeConsent('id-child', 'always'), false)
  assert.equal(owner.calls.some(call => call.method === 'POST'), false)
  assert.equal(await controller.settleDeConsent('id-child', 'approve'), true)
  assert.equal(await controller.settleDeConsent('id-root', 'always'), true)
  assert.deepEqual([...owner.decisions], [['id-child', 'approve'], ['id-root', 'always']])
})

test('Native Home shows the original-session fallback for a known legacy DE route', async t => {
  const owner = fixture([ticket('id-a', 'session-a')])
  owner.actions = ['approve', 'reject', 'return']
  const { controller, consent, ui, timers } = setup(t, owner)
  const leave = controller.mountDeConsent()
  await controller.refreshDeConsent()
  controller.writeDeDraft('id-a', 'draft from the previous epoch')
  owner.read = () => Response.json({ error: 'sessionId is required' }, { status: 400 })
  await controller.refreshDeConsent()
  assert.equal(consent().phase, 'session-only')
  assert.equal(consent().lastSuccessAt, null)
  assert.deepEqual(ids(consent()), [])
  assert.deepEqual(Object.keys(consent().drafts), [])
  const section = ui.DeConsentSection({ source: consent(), controller, t: key => key })
  assert.match(flatten(section), /deSessionOnly/)
  assert.doesNotMatch(flatten(section), /deNoApprovals|deLastSync|deReadFailed/)
  assert.equal(await controller.settleDeConsent('id-a', 'approve'), false)
  owner.read = () => Response.json({ error: 'temporary failure' }, { status: 503 })
  await controller.refreshDeConsent()
  assert.equal(consent().phase, 'session-only', 'a failed manual refresh must not restart legacy polling')
  assert.equal(consent().refreshResult, 'error')
  const count = owner.calls.length
  for (const timer of timers.values()) if ([5000, 30000].includes(timer.delay)) timer.callback()
  await controller.refreshCurrent()
  await tick()
  assert.equal(owner.calls.length, count, 'neither poll nor generic Home refresh queries a known session-only source')
  const delayed = deferred()
  owner.read = () => delayed.promise
  const probe = controller.refreshDeConsent()
  await tick()
  assert.equal(consent().refreshing, true)
  leave()
  assert.equal(consent().phase, 'session-only', 'leaving Home cancels the probe but retains known capability')
  assert.equal(consent().refreshing, false)
  controller.mountDeConsent()
  delayed.resolve(Response.json({ enabled: true, pending: [ticket('late', 'session-a')] }))
  await probe
  assert.equal(owner.calls.length, count + 1, 'returning Home does not automatically probe the old source')
  assert.deepEqual(ids(consent()), [], 'a response cancelled by navigation cannot restore a stale ticket')
  owner.read = null
  await controller.refreshDeConsent()
  assert.equal(consent().phase, 'ready', 'manual refresh can discover an upgraded source')
  owner.read = () => Response.json({ error: 'invalid sessionId' }, { status: 400 })
  await controller.refreshDeConsent()
  assert.equal(consent().phase, 'failed', 'unrelated errors do not masquerade as a legacy capability')
})

test('Native DE refresh single-flights, retains failed reads, and hides a missing or unauthorized source', async t => {
  const first = deferred()
  const owner = fixture([ticket('id-a', 'session-a')])
  owner.read = async response => { await first.promise; return response }
  const { controller, consent, ui, timers } = setup(t, owner)
  const leave = controller.mountDeConsent()
  const one = controller.refreshDeConsent()
  const two = controller.refreshDeConsent()
  assert.equal(one, two)
  assert.equal(consent().refreshing, true)
  await tick()
  assert.equal(owner.calls.length, 1)
  first.resolve()
  await two
  const lastSuccessAt = consent().lastSuccessAt
  assert.equal(consent().refreshResult, 'success')
  assert.equal(consent().refreshing, false)

  owner.read = () => new Response(null, { status: 503 })
  await controller.refreshDeConsent()
  assert.equal(consent().phase, 'failed')
  assert.equal(consent().lastSuccessAt, lastSuccessAt)
  assert.deepEqual(ids(consent()), ['id-a'])
  assert.equal(await controller.settleDeConsent('id-a', 'reject'), false)
  const failed = ui.DeConsentSection({ source: consent(), controller, t: key => key })
  const actionButtons = collect(failed, node => ['deApprove', 'deReject'].includes(flatten(node.children)))
  assert.equal(actionButtons.length, 2)
  assert.ok(actionButtons.every(node => node.props.disabled === true))
  assert.match(flatten(failed), /deReadFailed/)

  owner.read = () => new Response(null, { status: 403 })
  await controller.refreshDeConsent()
  assert.deepEqual(ids(consent()), [])
  assert.equal(consent().lastSuccessAt, null)
  assert.equal(ui.DeConsentSection({ source: consent() }), null)
  owner.read = () => new Response(null, { status: 404 })
  await controller.refreshDeConsent()
  assert.equal(ui.DeConsentSection({ source: consent() }), null)
  leave()
  assert.equal([...timers.values()].filter(timer => timer.delay === 5000).length, 0)
  assert.ok(owner.calls.every(call => call.method === 'GET'))
})

test('Native DE read is single-flight for concurrent poll and refresh triggers', async t => {
  const gate = deferred()
  const owner = fixture([ticket('id-a', 'session-a')])
  owner.read = async response => { await gate.promise; return response }
  const { controller, consent, timers } = setup(t, owner)
  controller.mountDeConsent()
  const first = controller.refreshDeConsent()
  const second = controller.refreshDeConsent()
  const poll = [...timers.values()].find(timer => timer.delay === 5000)
  assert.ok(poll, 'mounting Home starts the automatic poll')
  poll.callback()
  await tick()
  assert.equal(owner.calls.length, 1, 'poll, automatic mount read and both refreshes share one GET')
  assert.equal(second, first, 'a later trigger reuses the in-flight read promise')
  assert.equal(consent().refreshing, true)
  gate.resolve()
  const [one, two] = await Promise.all([first, second])
  assert.equal(one, two, 'every waiter receives the same resolved payload object')
  assert.deepEqual(one.pending.map(item => item.id), ['id-a'])
  assert.equal(owner.calls.length, 1, 'resolving the shared read never starts a second GET')
  assert.equal(consent().phase, 'ready')
  assert.equal(consent().refreshing, false)
  assert.equal(consent().refreshResult, 'success')
  assert.ok(Number.isFinite(consent().lastSuccessAt))
})

test('Native DE joined refresh reuses the read and never resets drafts or last success', async t => {
  const owner = fixture([ticket('id-a', 'session-a')])
  owner.actions = ['approve', 'reject', 'always', 'return']
  const { controller, consent } = setup(t, owner)
  await controller.refreshDeConsent()
  controller.writeDeDraft('id-a', 'keep me')
  const successAt = consent().lastSuccessAt
  assert.ok(Number.isFinite(successAt))

  const gate = deferred()
  owner.read = async response => { await gate.promise; return response }
  const first = controller.refreshDeConsent()
  await tick()
  assert.equal(owner.calls.length, 2, 'the first refresh issues exactly one new GET')
  controller.writeDeDraft('id-a', 'edited while the read is in flight')
  const second = controller.refreshDeConsent()
  assert.equal(second, first, 'the later trigger shares the in-flight read')
  assert.equal(owner.calls.length, 2, 'the later trigger does not issue its own GET')
  assert.equal(consent().refreshing, true)
  assert.equal(consent().drafts['id-a'], 'edited while the read is in flight', 'joining does not reset draft state')

  gate.resolve()
  const [one, two] = await Promise.all([first, second])
  assert.equal(one, two, 'both triggers resolve with the same read result')
  assert.equal(one.enabled, true, 'the shared result is the parsed payload, not a second read')
  assert.deepEqual(one.pending.map(item => item.id), ['id-a'])
  assert.equal(consent().drafts['id-a'], 'edited while the read is in flight', 'the completed read keeps the draft')
  assert.ok(Number.isFinite(consent().lastSuccessAt))
  assert.ok(consent().lastSuccessAt >= successAt, 'success time advances instead of being reset')
  assert.equal(consent().phase, 'ready')
  assert.equal(consent().refreshing, false)
})

test('Native DE owner receipts prevent old reads from restoring a decided row', async t => {
  const old = deferred()
  const owner = fixture([ticket('id-a', 'session-a'), ticket('id-b', 'session-b')])
  const { controller, consent } = setup(t, owner)
  await controller.refreshDeConsent()
  owner.read = async response => {
    owner.read = null
    await old.promise
    return response
  }
  const obsolete = controller.refreshDeConsent()
  await tick()
  const oldSignal = owner.calls.at(-1).signal
  assert.equal(await controller.settleDeConsent('id-a', 'reject'), true)
  assert.equal(oldSignal.aborted, true)
  assert.deepEqual(ids(consent()), ['id-b'])
  old.resolve()
  await obsolete
  assert.deepEqual(ids(consent()), ['id-b'])
  assert.deepEqual([...owner.decisions], [['id-a', 'reject']])

  owner.externalDecision('id-b', 'approve')
  assert.equal(await controller.settleDeConsent('id-b', 'reject'), false)
  assert.deepEqual(ids(consent()), [])
  assert.equal(consent().feedback, 'settled', 'an owner-side 404 is a definite first-settle loss, not an unknown outcome')
  assert.equal(await controller.settleDeConsent('id-b', 'approve'), false)
  assert.deepEqual([...owner.decisions], [['id-a', 'reject'], ['id-b', 'approve']])
})

test('Native DE locks one in-flight submit per row and validates the owner receipt', async t => {
  const pending = deferred()
  const owner = fixture([ticket('id-a', 'session-a'), ticket('id-b', 'session-b')])
  owner.beforePost = async id => { if (id === 'id-a') await pending.promise }
  const { controller, consent } = setup(t, owner)
  await controller.refreshDeConsent()
  const first = controller.settleDeConsent('id-a', 'approve')
  assert.deepEqual(Array.from(consent().acting), ['id-a'])
  assert.equal(await controller.settleDeConsent('id-a', 'reject'), false)
  owner.afterPost = id => id === 'id-b' ? Response.json({ ok: true, id: 'wrong-id', action: 'approve' }) : Response.json({ ok: true, id, action: 'approve' })
  assert.equal(await controller.settleDeConsent('id-b', 'approve'), false)
  assert.equal(consent().feedback, 'unknown')
  assert.deepEqual(ids(consent()), ['id-a'])
  pending.resolve()
  assert.equal(await first, true)
  assert.deepEqual(ids(consent()), [])
  assert.equal(owner.calls.filter(call => call.method === 'POST').length, 2)
})

test('Native DE clears cached rows when the host generation changes and rejects old responses', async t => {
  const owner = fixture([ticket('old', 'session-a')])
  const { controller, consent } = setup(t, owner)
  await controller.loadHome()
  controller.mountDeConsent()
  await controller.refreshDeConsent()
  const old = deferred()
  owner.read = async response => {
    owner.read = null
    await old.promise
    return response
  }
  const obsolete = controller.refreshDeConsent()
  await tick()
  owner.externalDecision('old', 'reject')
  owner.add(ticket('new', 'session-a'))
  owner.epoch = 'host-b'
  await controller.loadHome()
  assert.equal(consent(), null)
  await controller.refreshDeConsent()
  old.resolve()
  await obsolete
  assert.deepEqual(ids(consent()), ['new'])
  assert.equal(await controller.settleDeConsent('old', 'approve'), false)
})

test('Native DE retains ticket-scoped feedback through refresh and failure and forwards the original multiline text', async t => {
  const owner = fixture([ticket('id-a', 'session-a'), ticket('id-b', 'session-b')])
  owner.actions = ['approve', 'reject', 'always', 'return']
  const { controller, consent, ui } = setup(t, owner)
  await controller.refreshDeConsent()
  const view = () => ui.DeConsentSection({ source: consent(), controller, t: key => key })
  const drafts = () => collect(view(), node => node.type === 'textarea')
  const editor = drafts()[0]
  assert.equal(editor.props.value, '')
  editor.props.onChange({ target: { value: '  \n ' } })
  assert.equal(await controller.settleDeConsent('id-a', 'return'), false)
  assert.equal(owner.calls.filter(call => call.method === 'POST').length, 0)

  const feedback = '  请修改后重试\n    printf("quoted")\n  '
  editor.props.onChange({ target: { value: feedback } })
  await controller.refreshDeConsent()
  assert.deepEqual(drafts().map(node => node.props.value), [feedback, ''])
  owner.read = () => new Response(null, { status: 500 })
  await controller.refreshDeConsent()
  assert.equal(drafts()[0].props.value, feedback)
  assert.equal(await controller.settleDeConsent('id-a', 'return'), false)

  owner.read = null
  await controller.refreshDeConsent()
  const holding = deferred()
  owner.beforePost = () => holding.promise
  const result = controller.settleDeConsent('id-a', 'return')
  controller.writeDeDraft('id-a', 'changed during submit')
  assert.equal(drafts()[0].props.value, feedback)
  assert.equal(drafts()[0].props.readOnly, true)
  holding.resolve()
  assert.equal(await result, true)
  assert.deepEqual(owner.calls.find(call => call.method === 'POST'), { method: 'POST', id: 'id-a', action: 'return', feedback })
  assert.deepEqual(drafts().map(node => node.props.value), [''])
  assert.equal(consent().feedback, 'recorded')

  controller.writeDeDraft('id-b', 'protected draft')
  owner.read = () => new Response(null, { status: 401 })
  await controller.refreshDeConsent()
  assert.deepEqual(Object.keys(consent().drafts), [])
  assert.equal(view(), null)
})

async function eventually(predicate, timeout = 2000) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > timeout) throw new Error('condition was not reached in time')
    await new Promise(done => setTimeout(done, 10))
  }
}

test('Native DE turns an owner-side 404 into a definite first-settle loss and never re-submits the ticket', async t => {
  const owner = fixture([ticket('id-a', 'session-a'), ticket('id-b', 'session-b')])
  owner.actions = ['approve', 'reject', 'return']
  const { controller, consent, ui } = setup(t, owner)
  await controller.refreshDeConsent()
  controller.writeDeDraft('id-a', 'draft that loses the race')
  controller.writeDeDraft('id-b', 'draft that must survive')
  owner.externalDecision('id-a', 'approve')
  assert.equal(await controller.settleDeConsent('id-a', 'reject'), false)
  assert.equal(consent().feedback, 'settled', 'the already-handled 404 is reported as a definite result')
  assert.deepEqual(ids(consent()), ['id-b'])
  assert.deepEqual(Object.keys(consent().drafts), ['id-b'])
  assert.equal(consent().drafts['id-b'], 'draft that must survive')
  assert.deepEqual([...consent().uncertain], [], 'a definite loss is not an unknown outcome')
  assert.equal(owner.calls.filter(call => call.method === 'POST').length, 1)
  const section = ui.DeConsentSection({ source: consent(), controller, t: key => key })
  assert.match(flatten(section), /deDecisionSettled/)
  assert.equal(await controller.settleDeConsent('id-a', 'approve'), false, 'the removed ticket cannot be submitted again')
  assert.equal(owner.calls.filter(call => call.method === 'POST').length, 1)
})

test('Native DE drops an expired ticket on time and keeps every other row and draft', async t => {
  const owner = fixture([
    { ...ticket('id-a', 'session-a'), expiresAt: Date.now() + 300 },
    ticket('id-b', 'session-b'),
  ])
  owner.actions = ['approve', 'reject', 'return']
  const { controller, consent, ui } = setup(t, owner)
  await controller.refreshDeConsent()
  controller.writeDeDraft('id-a', 'expiring draft')
  controller.writeDeDraft('id-b', 'draft that must survive')
  assert.deepEqual(ids(consent()), ['id-a', 'id-b'])
  await eventually(() => !ids(consent()).includes('id-a'))
  assert.deepEqual(ids(consent()), ['id-b'])
  assert.deepEqual(Object.keys(consent().drafts), ['id-b'])
  assert.equal(consent().drafts['id-b'], 'draft that must survive')
  assert.equal(consent().feedback, null, 'expiry cleanup does not touch the shared feedback')
  assert.deepEqual([...consent().acting], [])
  assert.deepEqual([...consent().uncertain], [])
  assert.equal(await controller.settleDeConsent('id-a', 'approve'), false)
  assert.equal(owner.calls.filter(call => call.method === 'POST').length, 0)
  const section = ui.DeConsentSection({ source: consent(), controller, t: key => key })
  assert.equal(collect(section, node => node.type === 'article').length, 1)
})
