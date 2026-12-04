import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createInteractionProviderRegistry } from '../src/index.mjs'

const globalScope = { type: 'global' }
const sessionScope = { type: 'session', sessionId: 's1' }
const alice = Object.freeze({ authenticated: true, subject: 'local:alice' })
const bob = Object.freeze({ authenticated: true, subject: 'local:bob' })
const listRequest = { scope: globalScope }
const createRegistry = (options) => createInteractionProviderRegistry({
  principalOf: (ctx) => ctx.authenticated === true ? ctx.subject : null,
  ...options,
})

function deferred() {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}

function provider(providerInstanceId, options = {}) {
  const hostInstanceId = 'host'
  const hostEpoch = options.hostEpoch ?? 'host-e1'
  const providerEpoch = options.providerEpoch ?? 'provider-e1'
  const description = {
    protocolVersion: 1, hostInstanceId, providerInstanceId, hostEpoch, providerEpoch,
    complete: options.complete ?? true, actions: ['approve', 'return_for_edit'],
    feedbackChannels: ['owner_result'],
  }
  const ticket = (requestId, fields = {}) => ({
    interactionKey: { hostInstanceId, providerInstanceId, requestId, attemptId: 'a1' },
    hostEpoch, providerEpoch, revision: 1, status: 'pending', sessionId: 's1',
    ...fields,
  })
  const calls = []
  const fixture = {
    ticket,
    calls,
    allow: (_req, context) => context === alice,
    result: (request) => ({ scope: request.scope, complete: true, watermark: 1, serverTime: 100, items: [ticket('shared-id')] }),
    delta: (request) => ({ events: [], watermark: request.cursor, serverTime: 100 }),
    get: () => ({ status: 'unknown' }),
    resolve: () => ({ ok: false, code: 'unknown' }),
  }
  const wire = (value) => JSON.parse(JSON.stringify(value))
  const owner = {
    describe: () => wire(description),
    authorize: (request, context) => fixture.allow(request, context),
    async list(request, context) {
      calls.push({ method: 'list', ...request })
      return wire(await fixture.result(request, context))
    },
    async get(request, context) {
      calls.push({ method: 'get', ...request })
      return wire(await fixture.get(request, context))
    },
    async subscribe(request, context) {
      calls.push({ method: 'subscribe', ...request })
      return wire(await fixture.delta(request, context))
    },
    async resolve(request, context) {
      calls.push({ method: 'resolve', ...request })
      return wire(await fixture.resolve(request, context))
    },
  }
  if (options.readOnly) delete owner.resolve
  if (options.noStream) delete owner.subscribe
  return { ...fixture, owner, control: fixture }
}

function requestFor(item, extra = {}) {
  return {
    scope: globalScope, interactionKey: item.interactionKey, hostEpoch: item.hostEpoch, providerEpoch: item.providerEpoch,
    ...extra,
  }
}

test('Provider v1 aggregates only authorized sources and keeps attempt and ownership identities distinct', async () => {
  let time = 300
  const registry = createRegistry({ now: () => time })
  assert.deepEqual(await registry.list(listRequest, alice), {
    ok: true, scope: globalScope, complete: false, watermark: [], serverTime: 300, sources: [],
    lastAttemptAt: 300, lastCompleteSuccessAt: null, streamComplete: false, items: [], subscribeCursor: null,
  })
  const de = provider('de')
  const native = provider('native', { complete: false, readOnly: true, noStream: true })
  const secret = provider('secret')
  secret.control.allow = (_req, ctx) => ctx === bob
  de.control.result = ({ scope }) => {
    const a1 = de.ticket('shared-id')
    const a2 = de.ticket('shared-id', { interactionKey: { ...a1.interactionKey, attemptId: 'a2' } })
    return { scope, complete: true, watermark: 3, serverTime: 90, items: [a1, a2] }
  }
  registry.register(de.owner)
  registry.register(native.owner)
  registry.register(secret.owner)

  assert.deepEqual(await registry.describe(listRequest, null), { ok: false, code: 'unauthorized' })
  assert.deepEqual(await registry.list({ ...listRequest, actor: 'local:alice' }, { subject: alice.subject }), { ok: false, code: 'unauthorized' })
  const description = await registry.describe(listRequest, alice)
  assert.deepEqual(description.sources.map(({ providerInstanceId }) => providerInstanceId), ['de', 'native'])
  assert.deepEqual(description.sources[1].actions, [])
  assert.deepEqual(description.sources[0].feedbackChannels, ['owner_result'])

  time += 1
  const first = await registry.list(listRequest, alice)
  assert.equal(first.complete, false)
  assert.equal(first.lastCompleteSuccessAt, null)
  assert.deepEqual(first.sources.map(({ status, lastSuccessAt }) => [status, lastSuccessAt]), [['complete', 301], ['incomplete', 301]])
  assert.deepEqual(first.items.map(({ interactionKey: key }) => [key.providerInstanceId, key.requestId, key.attemptId]), [
    ['de', 'shared-id', 'a1'], ['de', 'shared-id', 'a2'], ['native', 'shared-id', 'a1'],
  ])
  assert.equal(secret.calls.length, 0)

  const restricted = await registry.list(listRequest, bob)
  assert.equal(restricted.complete, true)
  assert.equal(restricted.lastCompleteSuccessAt, 301)
  assert.deepEqual(restricted.items.map(({ interactionKey }) => interactionKey.providerInstanceId), ['secret'])
  assert.deepEqual(await registry.subscribe({ cursor: restricted.subscribeCursor }, alice), { ok: false, code: 'resync_required' })
  assert.deepEqual(await registry.subscribe({ cursor: first.subscribeCursor, scope: sessionScope }, alice), { ok: false, code: 'resync_required' })
  const nativeResolve = requestFor(native.ticket('shared-id'), { expectedRevision: 1, operationId: 'o1', action: 'approve' })
  assert.equal((await registry.resolve(nativeResolve, alice)).code, 'owner_unavailable')
  assert.deepEqual(native.calls.map(({ method }) => method), ['list'])

  de.control.delta = ({ cursor }) => ({
    events: [{ seq: cursor + 1, type: 'upsert', item: de.ticket('another') }], watermark: cursor + 1, serverTime: 91,
  })
  const batch = await registry.subscribe({ cursor: first.subscribeCursor }, alice)
  assert.equal(batch.ok, true)
  assert.equal(batch.streamComplete, false)
  assert.deepEqual(batch.events.map(({ seq, item }) => [seq, item.interactionKey.requestId]), [[4, 'another']])
})

test('Provider v1 commits a paginated source only at full coverage and keeps an independently failed source readable', async () => {
  let time = 10
  const registry = createRegistry({ now: () => time })
  const de = provider('de')
  const notifier = provider('notifier')
  registry.register(de.owner)
  registry.register(notifier.owner)
  de.control.result = ({ cursor, scope }) => ({
    items: [de.ticket(cursor === undefined ? 'de-first' : 'de-second')],
    complete: true, watermark: 1, serverTime: 90, scope,
    ...(cursor === undefined ? { nextCursor: 'page-two' } : {}),
  })

  const first = await registry.list(listRequest, alice)
  assert.equal(first.complete, true)
  assert.equal(first.lastCompleteSuccessAt, 10)
  assert.deepEqual(first.items.map(({ interactionKey }) => interactionKey.requestId), ['de-first', 'de-second', 'shared-id'])
  assert.deepEqual(de.calls.map(({ cursor }) => cursor), [undefined, 'page-two'])

  time += 1
  de.control.result = ({ cursor }) => ({
    items: [de.ticket(cursor === undefined ? 'partial-content' : 'wrong-snapshot')],
    complete: true, watermark: cursor === undefined ? 2 : 3, serverTime: 91,
    ...(cursor === undefined ? { nextCursor: 'page-two' } : {}),
  })
  notifier.control.result = () => ({ complete: true, watermark: 3, serverTime: 110, items: [] })
  const partial = await registry.list(listRequest, alice)
  assert.equal(partial.complete, false)
  assert.equal(partial.lastAttemptAt, 11)
  assert.equal(partial.lastCompleteSuccessAt, 10)
  assert.deepEqual(partial.sources.map(({ status, lastSuccessAt }) => [status, lastSuccessAt]), [['failed', 10], ['complete', 11]])
  assert.deepEqual(partial.items.map(({ interactionKey }) => interactionKey.requestId), ['de-first', 'de-second'])

  de.control.allow = (req, ctx) => ctx === alice && req.interactionKey?.requestId !== 'de-first'
  de.control.result = () => { throw new Error('provider failure with internal details') }
  const revokedItem = await registry.list(listRequest, alice)
  assert.deepEqual(revokedItem.items.map(({ interactionKey }) => interactionKey.requestId), ['de-second'])
  assert.equal(JSON.stringify(revokedItem).includes('internal details'), false)

  de.control.result = () => ({ ok: false, code: 'unauthorized' })
  const revokedSource = await registry.list(listRequest, alice)
  assert.deepEqual(revokedSource.sources.map(({ providerInstanceId }) => providerInstanceId), ['notifier'])
  assert.deepEqual(revokedSource.items, [])
})

test('Provider v1 coalesces a refresh and invalidates cursors on gaps and topology changes', async () => {
  const registry = createRegistry()
  const de = provider('de')
  const unregister = registry.register(de.owner)
  const gate = deferred()
  de.control.result = async () => {
    await gate.promise
    return { complete: true, watermark: 4, serverTime: 100, items: [de.ticket('request')] }
  }
  const pending = registry.list(listRequest, alice)
  assert.equal(registry.list(listRequest, alice), pending)
  gate.resolve()
  const first = await pending
  assert.equal(de.calls.length, 1)

  de.control.delta = () => ({
    events: [{ seq: 5, type: 'terminal', item: de.ticket('request', { revision: 2, status: 'approved_once' }) }],
    watermark: 5, serverTime: 101,
  })
  const batch = await registry.subscribe({ cursor: first.subscribeCursor }, alice)
  assert.equal(batch.events[0].item.status, 'approved_once')
  assert.deepEqual(await registry.subscribe({ cursor: first.subscribeCursor }, alice), { ok: false, code: 'resync_required' })

  de.control.delta = () => ({
    events: [{ seq: 7, type: 'upsert', item: de.ticket('skipped-sequence') }],
    watermark: 7, serverTime: 102,
  })
  assert.deepEqual(await registry.subscribe({ cursor: batch.cursor }, alice), { ok: false, code: 'resync_required' })
  const stale = await registry.list(listRequest, alice)
  assert.equal(stale.complete, false)
  assert.equal(stale.sources[0].status, 'failed')
  assert.equal(stale.items[0].status, 'approved_once')

  unregister()
  assert.throws(() => registry.register(de.owner), /duplicate_provider_epoch/)
  const next = provider('de', { providerEpoch: 'provider-e2' })
  registry.register(next.owner)
  assert.deepEqual(await registry.get(requestFor(de.ticket('request')), alice), { ok: false, code: 'stale_epoch' })
  unregister()
  assert.equal((await registry.list(listRequest, alice)).items[0].providerEpoch, 'provider-e2')
})

test('Provider v1 never commits late old-epoch or older cross-scope snapshots', async () => {
  const registry = createRegistry()
  const de = provider('de')
  const native = provider('native')
  registry.register(de.owner)
  registry.register(native.owner)
  const entered = deferred()
  const gate = deferred()
  de.control.result = async ({ scope }) => {
    if (scope.type === 'session') return {
      complete: true, watermark: 2, serverTime: 101, items: [de.ticket('request', { revision: 2, status: 'rejected' })],
    }
    entered.resolve()
    await gate.promise
    return { complete: true, watermark: 1, serverTime: 100, items: [de.ticket('request')] }
  }

  const old = registry.list(listRequest, alice)
  await entered.promise
  assert.equal((await registry.list({ scope: sessionScope }, alice)).items[0].status, 'rejected')
  gate.resolve()
  const wrapper = await old
  assert.equal(wrapper.complete, false)
  assert.deepEqual(wrapper.items.map(({ interactionKey }) => interactionKey.providerInstanceId), ['native'])

  const reloadEntered = deferred()
  const reloadGate = deferred()
  de.control.result = async () => {
    reloadEntered.resolve()
    await reloadGate.promise
    return { complete: true, watermark: 9, serverTime: 105, items: [de.ticket('late')] }
  }
  const obsolete = registry.list(listRequest, alice)
  await reloadEntered.promise
  const replacement = provider('de', { hostEpoch: 'host-e2' })
  registry.register(replacement.owner)
  reloadGate.resolve()
  assert.deepEqual(await obsolete, { ok: false, code: 'resync_required' })
  assert.deepEqual((await registry.list(listRequest, alice)).items.map(({ hostEpoch }) => hostEpoch), ['host-e2'])
  const staleNative = requestFor(native.ticket('shared-id'), { operationId: 'old', expectedRevision: 1, action: 'approve' })
  assert.equal((await registry.resolve(staleNative, alice)).code, 'owner_unavailable')
  assert.throws(() => registry.register(provider('late-host-source').owner), /stale_host_epoch/)
})

test('Provider v1 forwards frozen operation fields to the owner and uses owner receipt and CAS results', async () => {
  const registry = createRegistry()
  const de = provider('de')
  const notifier = provider('notifier')
  const item = de.ticket('request')
  const operations = new Map()
  let writes = 0
  let status = 'pending'
  de.control.resolve = (input, ctx) => {
    assert.equal(ctx, alice)
    assert.equal(Object.hasOwn(input, 'actor'), false)
    const binding = JSON.stringify([ctx.subject, input.interactionKey, input.hostEpoch, input.providerEpoch,
      input.expectedRevision, input.action, input.data])
    const prior = operations.get(input.operationId)
    if (prior) return prior.binding === binding ? prior.receipt : { ok: false, code: 'operation_conflict' }
    if (input.expectedRevision !== 1) return { ok: false, code: 'revision_conflict' }
    if (status !== 'pending') return { ok: false, code: 'already_resolved' }
    writes += 1
    status = 'returned_for_edit'
    const receipt = { ok: true, operationId: input.operationId, decision: status }
    operations.set(input.operationId, { binding, receipt })
    return receipt
  }
  de.control.get = (input) => ({
    status, item: de.ticket('request', { revision: status === 'pending' ? 1 : 2, status }),
    receipt: operations.get(input.operationId)?.receipt,
  })
  de.control.result = () => ({ complete: true, watermark: 1, serverTime: 100, items: [item] })
  registry.register(de.owner)
  registry.register(notifier.owner)
  assert.equal((await registry.list(listRequest, alice)).items[0].status, 'pending')
  const oldGet = deferred()
  const getEntered = deferred()
  const actualGet = de.control.get
  de.control.get = async () => {
    getEntered.resolve()
    await oldGet.promise
    return { status: 'pending', item }
  }
  const staleGet = registry.get(requestFor(item), alice)
  await getEntered.promise
  const input = requestFor(item, {
    expectedRevision: 1, operationId: 'op-1', action: 'return_for_edit',
    data: { text: '保留第一行\n  console.log("quoted")\n' }, actor: 'local:mallory',
  })
  assert.equal((await registry.resolve(input, bob)).code, 'unauthorized')
  assert.equal((await registry.resolve({ ...input, expectedRevision: 0 }, alice)).code, 'revision_conflict')
  const [winner, duplicate] = await Promise.all([registry.resolve(input, alice), registry.resolve(input, alice)])
  assert.deepEqual(winner, { ok: true, operationId: 'op-1', decision: 'returned_for_edit' })
  assert.deepEqual(duplicate, winner)
  assert.equal(de.calls.find(({ operationId }) => operationId === 'op-1').data.text, input.data.text)
  assert.equal(writes, 1)
  assert.equal((await registry.resolve({ ...input, data: { text: 'changed' } }, alice)).code, 'operation_conflict')
  assert.equal((await registry.resolve({ ...input, operationId: 'op-2' }, alice)).code, 'already_resolved')
  assert.equal(notifier.calls.some(({ method }) => method === 'resolve'), false)

  oldGet.resolve()
  assert.equal((await staleGet).code, 'revision_conflict')
  assert.equal((await registry.list(listRequest, alice)).items.some(({ interactionKey }) => interactionKey.providerInstanceId === 'de'), false)
  de.control.get = actualGet
  assert.deepEqual((await registry.get(requestFor(item, { operationId: 'op-1' }), alice)).receipt, winner)
  assert.equal((await registry.get(requestFor(item, { operationId: 'op-1' }), bob)).code, 'unauthorized')
})

test('Provider v1 times out an owner snapshot while completing available sources', async () => {
  const registry = createRegistry({ ownerTimeoutMs: 50 })
  const de = provider('de')
  const slow = provider('slow')
  slow.control.result = ({ signal }) => new Promise((resolve) => {
    signal.addEventListener('abort', () => resolve({ complete: true, watermark: 1, serverTime: 100, items: [slow.ticket('too-late')] }), { once: true })
  })
  registry.register(de.owner)
  registry.register(slow.owner)
  const result = await registry.list(listRequest, alice)
  assert.equal(result.complete, false)
  assert.deepEqual(result.sources.map(({ status }) => status), ['complete', 'failed'])
  assert.deepEqual(result.items.map(({ interactionKey }) => interactionKey.providerInstanceId), ['de'])
  assert.equal(slow.calls[0].signal.aborted, true)
})

test('Provider v1 discards cached item access and its cursor when the owner revokes a direct read', async () => {
  const registry = createRegistry()
  const de = provider('de')
  registry.register(de.owner)
  const list = await registry.list(listRequest, alice)
  de.control.get = () => ({ ok: false, code: 'unauthorized' })
  assert.deepEqual(await registry.get(requestFor(list.items[0]), alice), { ok: false, code: 'unauthorized' })
  assert.deepEqual(await registry.subscribe({ cursor: list.subscribeCursor }, alice), { ok: false, code: 'resync_required' })
  de.control.result = () => { throw new Error('offline') }
  const cached = await registry.list(listRequest, alice)
  assert.equal(cached.complete, false)
  assert.deepEqual(cached.items, [])
})
