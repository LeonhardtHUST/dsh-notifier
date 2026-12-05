import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createInteractionProviderRegistry } from '../src/index.mjs'

const globalScope = { type: 'global' }
const sessionScope = { type: 'session', sessionId: 's1' }
const alice = Object.freeze({ authenticated: true, subject: 'local:alice' })
const bob = Object.freeze({ authenticated: true, subject: 'local:bob' })
const listRequest = { scope: globalScope }
const createRegistry = (options) => createInteractionProviderRegistry({
  principalOf: (ctx) => ctx.authenticated === true ? ctx.subject : null,
  authorizationOf: (ctx) => ctx.witness ?? 'fixture-auth-v1',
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

function receiptFor(input, fields = {}) {
  const { interactionKey, hostEpoch, providerEpoch, operationId, expectedRevision, action } = input
  return { ok: true, interactionKey, hostEpoch, providerEpoch, operationId, expectedRevision,
    revision: expectedRevision + 1, action, ...fields }
}

const deGoldenBytes = readFileSync(new URL('./fixtures/contracts/provider-v1.json', import.meta.url))
const deGolden = JSON.parse(deGoldenBytes)

function mirroredRegistry(t, { complete = true, wrongReceipt = false } = {}) {
  const registry = createRegistry({ now: () => 1030 })
  const cursors = []
  registry.register({
    describe: () => ({ ...deGolden.ownerDescription, complete }),
    authorize: (_request, context) => context === alice,
    list({ cursor }) {
      cursors.push(cursor ?? null)
      assert.ok(cursor == null || cursor === deGolden.ownerPages[0].nextCursor)
      return structuredClone(deGolden.ownerPages[cursor == null ? 0 : 1])
    },
    get: () => structuredClone(deGolden.reads.getResult),
    subscribe(request) {
      assert.equal(request.cursor, deGolden.reads.subscribeRequest.cursor)
      return structuredClone(deGolden.reads.batch)
    },
    resolve(request) {
      assert.deepEqual(request.data, deGolden.request.data)
      const receipt = structuredClone(deGolden.receipt)
      if (wrongReceipt) receipt.operationId = 'different-operation'
      return receipt
    },
  })
  t.after(() => registry.dispose())
  return { registry, cursors }
}

test('DE v1 golden mirror matches pinned bytes and current registry reads', async t => {
  assert.equal(createHash('sha256').update(deGoldenBytes).digest('hex'), '8979e217e1529884688766e813b4cb94674854fcb26d2547aef3919b06e9bb14')
  const { registry, cursors } = mirroredRegistry(t, { complete: false })
  const scope = deGolden.request.scope
  assert.deepEqual(await registry.list({ scope }, {}), { ok: false, code: 'unauthorized' })
  assert.deepEqual(cursors, [])
  const first = await registry.list({ scope }, alice)
  assert.deepEqual(cursors, [null, 'page-2'])
  assert.deepEqual(first.items, deGolden.ownerPages[0].items)
  assert.equal(first.complete, false, 'complete owner pages cannot expand declared coverage')
  assert.deepEqual(await registry.get(deGolden.reads.getRequest, alice), deGolden.reads.getResult)
  const delta = await registry.subscribe({ scope, cursor: first.subscribeCursor }, alice)
  assert.deepEqual(delta.events, deGolden.reads.batch.events)
  assert.equal(typeof registry.getReceipt, 'undefined', 'historical DE draft is not enabled by the mirror')
})

test('DE v1 golden mirror settles only an exact same-operation receipt', async t => {
  const good = mirroredRegistry(t)
  const bad = mirroredRegistry(t, { wrongReceipt: true })
  const scope = deGolden.request.scope
  await good.registry.list({ scope }, alice)
  await bad.registry.list({ scope }, alice)
  assert.deepEqual(await good.registry.resolve(deGolden.request, alice), deGolden.receipt)
  const invalid = await bad.registry.resolve(deGolden.request, alice)
  assert.equal(invalid.ok, false)
  assert.equal(invalid.code, 'invalid_receipt')
})

test('DE v1 rejects a higher-revision rewrite of the same terminal decision across all reads', async t => {
  const registry = createRegistry()
  t.after(() => registry.dispose())
  const de = provider('de')
  registry.register(de.owner, { immutableTerminal: true })
  const rejected = de.ticket('request-1', { status: 'rejected', revision: 4 })
  const changed = { ...rejected, status: 'approved_once', revision: 5 }
  const snapshot = (item, watermark) => ({ items: [item], complete: true, watermark, serverTime: 100 })
  de.control.result = () => snapshot(rejected, 12)
  const first = await registry.list(listRequest, alice)
  assert.deepEqual(first.items, [rejected])
  de.control.delta = () => ({ events: [{ seq: 13, type: 'terminal', item: changed }], watermark: 13, serverTime: 101 })
  assert.deepEqual(await registry.subscribe({ cursor: first.subscribeCursor }, alice), { ok: false, code: 'resync_required' })
  de.control.get = () => ({ status: 'terminal', item: changed })
  assert.deepEqual(await registry.get(requestFor(rejected), alice), { ok: false, code: 'revision_conflict' })
  de.control.resolve = input => ({ ok: true, receipt: receiptFor(input), item: changed })
  assert.deepEqual(await registry.resolve(requestFor(rejected, {
    action: 'approve', operationId: 'new-operation', expectedRevision: 4, data: null,
  }), alice), { ok: false, code: 'invalid_receipt' })
  de.control.result = () => snapshot(changed, 13)
  const second = await registry.list(listRequest, alice)
  assert.equal(second.complete, false)
  assert.deepEqual(second.items, [rejected])
  de.control.result = () => snapshot({ ...rejected, revision: 5 }, 13)
  assert.equal((await registry.list(listRequest, alice)).complete, true)
})

test('The DE terminal policy still accepts a same-status revision bump and rejects bad options', async t => {
  const registry = createRegistry()
  t.after(() => registry.dispose())
  const de = provider('de')
  assert.throws(() => registry.register(de.owner, { immutableTerminal: 'yes' }), TypeError,
    'the policy option must be a real boolean, never a truthy string')
  registry.register(de.owner, { immutableTerminal: true })
  const first = de.ticket('request-1', { status: 'answered', revision: 4 })
  de.control.result = () => ({ items: [first], complete: true, watermark: 10, serverTime: 100 })
  await registry.list(listRequest, alice)
  // Progress within the same terminal status is legitimate bookkeeping, not a rewrite.
  de.control.get = () => ({ status: 'terminal', item: { ...first, revision: 5 } })
  const read = await registry.get(requestFor(first), alice)
  // A successful owner read is returned as-is; only failures carry { ok: false }.
  assert.equal(read.status, 'terminal', JSON.stringify(read))
  assert.equal(read.item.revision, 5)
})

test('a legacy owner does not inherit the DE terminal policy from its provider ID', async t => {
  const registry = createRegistry()
  t.after(() => registry.dispose())
  const legacy = provider('de')
  registry.register(legacy.owner)
  const previous = legacy.ticket('request-1', { status: 'legacy_status_a', revision: 1 })
  const next = { ...previous, status: 'legacy_status_b', revision: 2 }
  legacy.control.result = () => ({ items: [previous], complete: true, watermark: 1, serverTime: 100 })
  const first = await registry.list(listRequest, alice)
  legacy.control.delta = () => ({ events: [{ seq: 2, type: 'terminal', item: next }], watermark: 2, serverTime: 101 })
  const result = await registry.subscribe({ cursor: first.subscribeCursor }, alice)
  assert.deepEqual(result.events.map(event => event.item), [next])
})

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
  const joined = registry.list(listRequest, alice)
  gate.resolve()
  const [first, second] = await Promise.all([pending, joined])
  assert.equal(de.calls.length, 1)
  assert.deepEqual(first, second)
  first.items[0].status = 'caller_mutation'
  assert.equal(second.items[0].status, 'pending')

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
    assert.equal(Object.isFrozen(input), true)
    const binding = JSON.stringify([ctx.subject, input.interactionKey, input.hostEpoch, input.providerEpoch,
      input.expectedRevision, input.action, input.data])
    const prior = operations.get(input.operationId)
    if (prior) return prior.binding === binding ? prior.receipt : { ok: false, code: 'operation_conflict' }
    if (input.expectedRevision !== 1) return { ok: false, code: 'revision_conflict' }
    if (status !== 'pending') return { ok: false, code: 'already_resolved' }
    writes += 1
    status = 'returned_for_edit'
    const receipt = receiptFor(input, { decision: status })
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
  assert.deepEqual(winner, receiptFor(input, { decision: 'returned_for_edit' }))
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

test('Provider v1 never reuses a wider projection for a narrower authorization witness', async () => {
  const registry = createRegistry({ ownerTimeoutMs: 30 })
  const de = provider('de')
  de.control.allow = (_request, context) => context.subject === alice.subject
  const wide = Object.freeze({ ...alice, witness: 'wide' })
  const narrow = Object.freeze({ ...alice, witness: 'narrow' })
  const item = de.ticket('request', { restrictedDetail: 'wide-only fields' })
  de.control.result = () => ({ complete: true, watermark: 1, serverTime: 100, items: [item] })
  registry.register(de.owner)
  const old = await registry.list(listRequest, wide)
  assert.equal(old.items[0].restrictedDetail, 'wide-only fields')
  assert.ok(old.subscribeCursor)
  assert.equal((await registry.subscribe({ cursor: old.subscribeCursor }, narrow)).code, 'resync_required')

  de.control.result = ({ signal }) => new Promise(resolve => {
    signal.addEventListener('abort', () => resolve({ complete: false, watermark: 1, serverTime: 100, items: [] }), { once: true })
  })
  const failed = await registry.list({ ...listRequest, witness: 'wide' }, narrow)
  assert.deepEqual(failed.items, [])
  assert.equal(failed.complete, false)
  assert.equal(failed.sources[0].status, 'failed')

  de.control.result = () => ({ complete: false, watermark: 1, serverTime: 100, items: [] })
  assert.deepEqual((await registry.list(listRequest, narrow)).items, [])
  assert.equal((await registry.list(listRequest, { ...wide })).items[0].restrictedDetail, 'wide-only fields',
    'a fresh adapter context with the same trusted projection witness retains authorized coverage')
})

test('Provider v1 discards cached projections without a witness and checks rotation during a flight', async () => {
  const de = provider('de')
  const context = { ...alice, witness: 'wide' }
  const valid = () => ({ complete: true, watermark: 1, serverTime: 100, items: [de.ticket('request')] })
  de.control.allow = () => true
  de.control.result = valid
  const defaults = createRegistry({ authorizationOf: undefined })
  defaults.register(de.owner)
  const initial = await defaults.list(listRequest, context)
  assert.equal(initial.items.length, 1)
  assert.equal(initial.subscribeCursor, null)
  const concurrent = await Promise.all([defaults.list(listRequest, context), defaults.list(listRequest, { ...context })])
  assert.ok(concurrent.every(result => result.ok && result.subscribeCursor === null && result.items.length === 1))
  context.witness = 'narrow'
  de.control.result = () => { throw new Error('owner unavailable') }
  assert.deepEqual((await defaults.list(listRequest, context)).items, [])

  const registry = createRegistry()
  registry.register(de.owner)
  const entered = deferred()
  const gate = deferred()
  context.witness = 'wide'
  de.control.result = async () => {
    entered.resolve()
    await gate.promise
    return valid()
  }
  const old = registry.list(listRequest, context)
  await entered.promise
  context.witness = 'narrow'
  gate.resolve()
  assert.deepEqual(await old, { ok: false, code: 'resync_required' })
  de.control.result = () => ({ complete: false, watermark: 1, serverTime: 100, items: [] })
  assert.deepEqual((await registry.list(listRequest, context)).items, [])
})

test('Provider v1 rejects uncorrelated owner acknowledgements without changing the projection fence', async () => {
  const registry = createRegistry()
  const de = provider('de')
  const item = de.ticket('request')
  const terminal = { ...item, revision: 2, status: 'approved_once' }
  const input = requestFor(item, { expectedRevision: 1, operationId: 'op-1', action: 'approve' })
  de.control.result = () => ({ complete: true, watermark: 1, serverTime: 100, items: [item] })
  registry.register(de.owner)
  assert.equal((await registry.list(listRequest, alice)).complete, true)

  const acceptedLooking = [
    { ok: true },
    { ok: true, item: terminal },
    receiptFor(input, { operationId: 'another-operation' }),
    receiptFor(input, { interactionKey: de.ticket('another-request').interactionKey }),
    receiptFor(input, { providerEpoch: 'other-epoch' }),
    receiptFor(input, { revision: 1 }),
    receiptFor(input, { expectedRevision: 0 }),
    receiptFor(input, { action: 'reject' }),
    { ok: true, item: terminal, operationId: 'contradictory-envelope', receipt: receiptFor(input) },
  ]
  for (const result of acceptedLooking) {
    de.control.resolve = () => ({ ...result, watermark: 900 })
    assert.deepEqual(await registry.resolve(input, alice), { ok: false, code: 'invalid_receipt' })
  }
  assert.equal((await registry.resolve({ ...input, data: { value: NaN } }, alice)).code, 'invalid_request')
  const reread = await registry.list(listRequest, alice)
  assert.equal(reread.complete, true)
  assert.equal(reread.items[0].status, 'pending')

  de.control.get = () => ({ item: terminal, receipt: receiptFor(input, { operationId: 'another-operation' }), watermark: 800 })
  assert.deepEqual(await registry.get(requestFor(item, { operationId: 'op-1' }), alice), { ok: false, code: 'invalid_receipt' })
  de.control.get = () => ({ item: terminal, receipt: receiptFor(input) })
  assert.deepEqual(await registry.get(requestFor(item), alice), { ok: false, code: 'invalid_receipt' })
  assert.equal((await registry.list(listRequest, alice)).items[0].status, 'pending')

  de.control.resolve = () => ({ ok: true, item: terminal, receipt: receiptFor(input) })
  assert.equal((await registry.resolve(input, alice)).receipt.operationId, 'op-1')
  const proven = await registry.get(requestFor(item, { operationId: 'op-1' }), alice)
  assert.deepEqual(proven.receipt, receiptFor(input))
})

test('Provider v1 distinguishes explicitly hidden authorization from unverified coverage', async () => {
  const registry = createRegistry()
  const healthy = provider('healthy')
  const partlyHidden = provider('hidden')
  registry.register(healthy.owner)
  registry.register(partlyHidden.owner)
  await registry.list(listRequest, alice)
  partlyHidden.control.allow = request => {
    if (request.method === 'list') throw new Error('authorization provider failed')
    return true
  }
  const unverified = await registry.list(listRequest, alice)
  assert.equal(unverified.complete, false)
  assert.deepEqual(unverified.sources.map(source => source.providerInstanceId), ['healthy'])
  assert.deepEqual(unverified.items.map(item => item.interactionKey.providerInstanceId), ['healthy'])
  partlyHidden.control.allow = () => false
  const hidden = await registry.list(listRequest, alice)
  assert.equal(hidden.complete, true)
  assert.deepEqual(hidden.sources.map(source => source.providerInstanceId), ['healthy'])
})
