// Provider v1 aggregates authorized owner projections. Settlement and durable receipts
// stay with the owner. The registry is an in-process port for authenticated adapters.
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { setBounded } from '../inbound/_bounded.mjs'

const MAX_SOURCES = 32
const MAX_SCOPES = 64
const MAX_CURSORS = 128
const MAX_PAGES = 32
const MAX_ITEMS = 1024
const MAX_VERSIONS = 4096
const KEY_FIELDS = ['hostInstanceId', 'providerInstanceId', 'requestId', 'attemptId']
const identifier = (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 256
const sequence = (value) => Number.isSafeInteger(value) && value >= 0
const ownerKey = ({ hostInstanceId, providerInstanceId }) => JSON.stringify([hostInstanceId, providerInstanceId])
const itemKey = (key) => JSON.stringify(KEY_FIELDS.map((field) => key[field]))
const validKey = (key) => KEY_FIELDS.every((field) => identifier(key?.[field]))
const epochsMatch = (left, right) => left?.hostEpoch === right.hostEpoch && left?.providerEpoch === right.providerEpoch
const failure = (code) => ({ ok: false, code })
const wireCopy = (value) => JSON.parse(JSON.stringify(value))

function scopeOf(scope) {
  if (scope?.type === 'global') return Object.freeze({ type: 'global' })
  if (scope?.type === 'session' && identifier(scope.sessionId)) return Object.freeze({ type: 'session', sessionId: scope.sessionId })
  return null
}

function scopeMatches(item, scope) {
  return scope.type === 'global' || item.sessionId === scope.sessionId
}

function checkedItem(raw, source, scope) {
  const item = wireCopy(raw)
  if (!validKey(item?.interactionKey) || ownerKey(item.interactionKey) !== source.id
    || !epochsMatch(item, source.description) || !sequence(item.revision)
    || !identifier(item.status) || !scopeMatches(item, scope)) throw new Error('invalid_item')
  return item
}

function receiptMatches(receipt, result, input, method, item, known) {
  if (!identifier(input.operationId) || receipt?.operationId !== input.operationId
    || !validKey(receipt.interactionKey) || itemKey(receipt.interactionKey) !== itemKey(input.interactionKey)
    || !epochsMatch(receipt, input) || !identifier(receipt.action)
    || !sequence(receipt.expectedRevision) || !sequence(receipt.revision) || receipt.revision <= receipt.expectedRevision
    || (receipt.ok !== undefined && receipt.ok !== true) || receipt.decision === 'pending') return false
  if (method === 'resolve' && (receipt.action !== input.action || receipt.expectedRevision !== input.expectedRevision)) return false
  if (item && (item.status === 'pending' || item.revision < receipt.revision)) return false
  if (known?.status === 'pending' && known.revision >= receipt.revision) return false
  if (result !== receipt && result.interactionKey !== undefined
    && (!validKey(result.interactionKey) || itemKey(result.interactionKey) !== itemKey(input.interactionKey))) return false
  return ['hostEpoch', 'providerEpoch', 'operationId', 'expectedRevision', 'revision', 'action'].every(field =>
    result[field] === undefined || result[field] === receipt[field])
}

function acceptsVersion(source, version, item) {
  return !version || (item.revision >= version.revision
    && !(version.status !== 'pending' && item.status === 'pending')
    && (version.status === null || version.status === item.status
      || ((!source.immutableTerminal || version.status === 'pending') && version.revision < item.revision)))
}

function updateVersion(source, key, item) {
  if (!acceptsVersion(source, source.versions.get(key), item)) return false
  setBounded(source.versions, key, { revision: item.revision, status: item.status }, MAX_VERSIONS)
  return true
}

function currentItem(source, item) {
  const version = source.versions.get(itemKey(item.interactionKey))
  return version && item.revision === version.revision && item.status === version.status
}

async function beforeTimeout(timeoutMs, run) {
  const controller = new AbortController()
  let timer
  try {
    return await Promise.race([
      Promise.resolve().then(() => run(controller.signal)),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort()
          reject(new Error('owner_timeout'))
        }, timeoutMs)
      }),
    ])
  } finally { clearTimeout(timer) }
}

async function authorization(source, method, request, context, timeoutMs) {
  try {
    const result = await beforeTimeout(timeoutMs, (signal) => source.owner.authorize({ ...request, method, signal }, context))
    return typeof result === 'boolean' ? result : null
  } catch { return null }
}

async function can(source, method, request, context, timeoutMs) {
  return await authorization(source, method, request, context, timeoutMs) === true
}

async function visible(source, rows, request, context, timeoutMs) {
  const authorized = await Promise.all(rows.map((item) => authorization(source, 'get', {
    scope: request.scope,
    interactionKey: item.interactionKey,
    hostEpoch: item.hostEpoch,
    providerEpoch: item.providerEpoch,
  }, context, timeoutMs)))
  return { items: rows.filter((_, index) => authorized[index] === true), unverified: authorized.includes(null) }
}

async function ownerSnapshot(source, scope, context, signal) {
  const items = new Map()
  const cursors = new Set()
  let first
  let cursor
  do {
    signal.throwIfAborted()
    const page = await source.owner.list({ scope, cursor, signal }, context)
    if (page?.ok === false && page.code === 'unauthorized') return page
    if (page?.ok === false || !Array.isArray(page?.items) || typeof page.complete !== 'boolean'
      || !sequence(page.watermark) || !Number.isFinite(page.serverTime)
      || (page.scope !== undefined && JSON.stringify(scopeOf(page.scope)) !== JSON.stringify(scope))
      || (first && (first.complete !== page.complete || first.watermark !== page.watermark))) {
      throw new Error('invalid_snapshot')
    }
    first ??= page
    for (const raw of page.items) {
      const item = checkedItem(raw, source, scope)
      const key = itemKey(item.interactionKey)
      if (items.has(key) || items.size >= MAX_ITEMS) throw new Error('invalid_snapshot')
      items.set(key, item)
    }
    cursor = page.nextCursor
    if (cursor !== undefined && cursor !== null) {
      if (!identifier(cursor) || cursors.has(cursor) || cursors.size >= MAX_PAGES - 1) throw new Error('invalid_cursor')
      cursors.add(cursor)
    }
  } while (cursor !== undefined && cursor !== null)
  return {
    items: [...items.values()],
    complete: first.complete && source.description.complete,
    watermark: first.watermark,
    serverTime: first.serverTime,
    ownerCursor: first.subscribeCursor ?? first.watermark,
  }
}

async function ownerDelta(source, scope, previous, context, signal) {
  const batch = await source.owner.subscribe({ scope, cursor: previous.ownerCursor, signal }, context)
  if (batch?.ok === false && batch.code === 'unauthorized') return batch
  if (batch?.ok === false || !Array.isArray(batch?.events) || batch.events.length > MAX_ITEMS
    || !sequence(batch.watermark) || !Number.isFinite(batch.serverTime)) throw new Error('invalid_delta')
  let seq = previous.watermark
  const versions = new Map()
  const events = batch.events.map((event) => {
    if (event?.seq !== ++seq || !['upsert', 'terminal'].includes(event.type)) throw new Error('sequence_gap')
    const item = checkedItem(event.item, source, scope)
    if ((event.type === 'upsert') !== (item.status === 'pending')) throw new Error('invalid_delta')
    const key = itemKey(item.interactionKey)
    if (!acceptsVersion(source, versions.get(key), item)) throw new Error('invalid_delta')
    versions.set(key, item)
    return { seq, type: event.type, item }
  })
  if (batch.watermark !== seq) throw new Error('sequence_gap')
  return { events, watermark: seq, serverTime: batch.serverTime, ownerCursor: batch.cursor ?? seq }
}

function usableDelta(source, previous, batch) {
  if (!batch || batch.watermark < source.watermark) return false
  const keys = new Set(previous.items.keys())
  for (const { item } of batch.events) {
    const key = itemKey(item.interactionKey)
    if (!acceptsVersion(source, source.versions.get(key), item)) return false
    keys.add(key)
  }
  return keys.size <= MAX_ITEMS
}

/**
 * An owner supplies describe(), authorize(), list(), and optional get/subscribe/resolve.
 * principalOf and authorizationOf receive the adapter's verified context. The
 * optional authorization witness must change whenever the permitted projection
 * changes. Without a witness, each list is fresh and cannot mint a cursor.
 */
export function createInteractionProviderRegistry({ principalOf, authorizationOf, now = Date.now, ownerTimeoutMs = 5_000 } = {}) {
  const sources = new Map()
  const scopes = new Map()
  const cursors = new Map()
  const retiredEpochs = new Map()
  const retiredHostEpochs = new Map()
  const timeoutMs = sequence(ownerTimeoutMs) && ownerTimeoutMs > 0 ? Math.min(30_000, ownerTimeoutMs) : 5_000
  let topology = 0
  let disposed = false

  const principal = (context) => {
    if (disposed || context === undefined || context === null) return null
    try {
      const value = principalOf?.(context)
      return identifier(value) ? value : null
    } catch { return null }
  }
  const witnessOf = (context) => {
    try {
      const value = authorizationOf?.(context)
      return identifier(value) ? value : null
    } catch { return null }
  }
  const sameAccess = (context, subject, witness) => principal(context) === subject && witnessOf(context) === witness

  const active = (source) => !disposed && sources.get(source.id) === source
  const targetOf = (request) => validKey(request?.interactionKey) ? sources.get(ownerKey(request.interactionKey)) : undefined

  function resetTopology() {
    topology += 1
    cursors.clear()
    for (const state of scopes.values()) {
      for (const source of state.results.keys()) {
        if (!active(source)) state.results.delete(source)
      }
      state.lastCompleteSuccessAt = null
    }
  }

  function newCursor(state) {
    cursors.delete(state.cursor)
    if (!state.witness || ![...state.results].some(([source, result]) => source.description.canSubscribe && result.status !== 'failed')) {
      state.cursor = null
      return null
    }
    const cursor = randomUUID()
    state.cursor = cursor
    setBounded(cursors, cursor, { topology, key: state.key }, MAX_CURSORS)
    return cursor
  }

  function forgetItem(subject, witness, source, key) {
    for (const state of scopes.values()) {
      if (state.subject !== subject || state.witness !== witness || !state.results.get(source)?.items.delete(key)) continue
      cursors.delete(state.cursor)
      state.cursor = null
    }
  }

  function summary(state) {
    const records = [...state.results.entries()]
    const complete = !state.authorizationUnknown && records.length > 0 && records.every(([, result]) => result.status === 'complete')
    return {
      ok: true,
      scope: { ...state.scope },
      complete,
      watermark: records.map(([source, result]) => ({
        hostInstanceId: source.description.hostInstanceId,
        providerInstanceId: source.description.providerInstanceId,
        watermark: result.watermark ?? null,
      })),
      serverTime: now(),
      sources: records.map(([source, { status, serverTime, lastSuccessAt }]) => ({
        ...source.description,
        status,
        serverTime: serverTime ?? null,
        lastSuccessAt: lastSuccessAt ?? null,
      })),
      lastAttemptAt: state.lastAttemptAt,
      lastCompleteSuccessAt: state.lastCompleteSuccessAt,
      streamComplete: complete && records.every(([source]) => source.description.canSubscribe),
    }
  }

  async function readSource(source, state, context) {
    const request = { scope: state.scope }
    const initial = await authorization(source, 'list', request, context, timeoutMs)
    if (initial !== true) return { access: initial }
    let snapshot
    try {
      snapshot = await beforeTimeout(timeoutMs, (signal) => ownerSnapshot(source, state.scope, context, signal))
    } catch { /* use authorized prior data */ }
    if (snapshot?.code === 'unauthorized') return { access: false }
    const refreshed = await authorization(source, 'list', request, context, timeoutMs)
    if (refreshed !== true) return { access: refreshed }

    const prior = state.results.get(source)
    const [retained, read] = await Promise.all([
      visible(source, [...(prior?.items.values() ?? [])], request, context, timeoutMs),
      visible(source, snapshot?.items ?? [], request, context, timeoutMs),
    ])
    const access = await authorization(source, 'list', request, context, timeoutMs)
    return { access, prior, snapshot, retained: retained.items, read: read.items, visibilityUnknown: read.unverified }
  }

  function commitSnapshot(source, state, result) {
    if (result.access !== true) {
      state.results.delete(source)
      return
    }
    const { prior, snapshot, retained, read, visibilityUnknown } = result
    const items = new Map(retained.filter((item) => currentItem(source, item)).map((item) => [itemKey(item.interactionKey), item]))
    if (!snapshot || snapshot.watermark < source.watermark
      || read.some((item) => !acceptsVersion(source, source.versions.get(itemKey(item.interactionKey)), item))) {
      state.results.set(source, { ...prior, items, status: 'failed' })
      return
    }
    if (snapshot.complete) items.clear()
    for (const item of read) {
      const key = itemKey(item.interactionKey)
      updateVersion(source, key, item)
      setBounded(items, key, item, MAX_ITEMS)
    }
    source.watermark = snapshot.watermark
    state.results.set(source, {
      ...snapshot,
      items,
      lastSuccessAt: now(),
      status: snapshot.complete && !visibilityUnknown ? 'complete' : 'incomplete',
    })
  }

  async function forward(method, request, context) {
    const subject = principal(context)
    const witness = witnessOf(context)
    const scope = scopeOf(request?.scope)
    if (!subject) return failure('unauthorized')
    if (!scope || !validKey(request?.interactionKey) || !identifier(request.hostEpoch)
      || !identifier(request.providerEpoch) || (request.operationId !== undefined && !identifier(request.operationId))) {
      return failure('invalid_request')
    }
    if (method === 'resolve' && (!identifier(request.operationId) || !identifier(request.action)
      || !sequence(request.expectedRevision))) return failure('invalid_request')

    const source = targetOf(request)
    if (!source) return failure('owner_unavailable')

    const input = {
      scope,
      interactionKey: Object.freeze(Object.fromEntries(KEY_FIELDS.map((field) => [field, request.interactionKey[field]]))),
      hostEpoch: request.hostEpoch,
      providerEpoch: request.providerEpoch,
      ...(request.operationId !== undefined ? { operationId: request.operationId } : {}),
    }
    if (method === 'resolve') {
      try {
        const data = request.data === undefined ? undefined : wireCopy(request.data)
        if (!isDeepStrictEqual(data, request.data)) return failure('invalid_request')
        Object.assign(input, { expectedRevision: request.expectedRevision, action: request.action, data })
      } catch { return failure('invalid_request') }
    }
    Object.freeze(input)
    const key = itemKey(input.interactionKey)
    const denied = () => {
      if (method === 'get') forgetItem(subject, witness, source, key)
      return failure('unauthorized')
    }
    if (!await can(source, method, input, context, timeoutMs) || !sameAccess(context, subject, witness)) return denied()
    if (!active(source) || !epochsMatch(input, source.description)) return failure('stale_epoch')
    if (typeof source.owner[method] !== 'function') return failure('owner_unavailable')
    if (method === 'resolve' && !source.description.actions.includes(input.action)) return failure('unsupported_action')

    try {
      const raw = await beforeTimeout(timeoutMs, (signal) => {
        if (!active(source)) return failure('stale_epoch')
        if (!sameAccess(context, subject, witness)) return failure('unauthorized')
        return source.owner[method](method === 'get' ? { ...input, signal } : input, context)
      })
      const result = wireCopy(raw)
      if (!active(source)) return failure('stale_epoch')
      if (!await can(source, method, input, context, timeoutMs) || !sameAccess(context, subject, witness)) return denied()
      if (!active(source)) return failure('stale_epoch')
      if (result === null || typeof result !== 'object') return failure('owner_unavailable')
      if (result.code === 'unauthorized' || result.status === 'unauthorized') return denied()
      if (method === 'resolve' && typeof result.ok !== 'boolean') return failure('owner_unavailable')
      if (result.status === 'pending' && result.item?.status !== 'pending') return failure('owner_unavailable')
      const item = result.item ? checkedItem(result.item, source, scope) : null
      if (item && itemKey(item.interactionKey) !== key) return failure('owner_unavailable')
      const nestedReceipt = Object.hasOwn(result, 'receipt')
      const settled = method === 'resolve' && result.ok === true
      let receipt
      if (settled || nestedReceipt) {
        receipt = nestedReceipt ? result.receipt : result
        if (result.ok === false || !receiptMatches(receipt, result, input, method, item, source.versions.get(key))) {
          return failure('invalid_receipt')
        }
      } else if (result.operationId !== undefined && (method === 'get' || result.operationId !== input.operationId)) {
        return failure('invalid_receipt')
      }
      if (item) {
        if (!updateVersion(source, key, item)) {
          if (method === 'get') return failure('revision_conflict')
          if (source.immutableTerminal) return failure('invalid_receipt')
        }
      } else if (receipt) {
        // The owner can acknowledge a decision with just a receipt. Keep pending
        // projections fenced until the owner supplies the actual terminal item.
        const known = source.versions.get(key)
        if (!known || known.status === 'pending') {
          setBounded(source.versions, key, {
            revision: receipt.revision,
            status: null,
          }, MAX_VERSIONS)
        }
      }
      if (sequence(result.watermark)) source.watermark = Math.max(source.watermark, result.watermark)
      return result
    } catch { return failure('owner_unavailable') }
  }

  return Object.freeze({
    // Trusted server-side adapter option; never derive this policy from a provider ID or client payload.
    register(owner, { immutableTerminal = false } = {}) {
      if (typeof immutableTerminal !== 'boolean') throw new TypeError('invalid_provider')
      if (disposed || typeof owner?.describe !== 'function' || typeof owner.authorize !== 'function'
        || typeof owner.list !== 'function') throw new TypeError('invalid_provider')
      const raw = owner.describe()
      if (raw?.protocolVersion !== 1 || !identifier(raw.hostInstanceId) || !identifier(raw.providerInstanceId)
        || !identifier(raw.hostEpoch) || !identifier(raw.providerEpoch) || typeof raw.complete !== 'boolean'
        || !Array.isArray(raw.actions) || !raw.actions.every(identifier)
        || (raw.feedbackChannels !== undefined && (!Array.isArray(raw.feedbackChannels)
          || !raw.feedbackChannels.every(identifier)))) throw new TypeError('invalid_provider')
      const id = ownerKey(raw)
      const current = sources.get(id)
      const registration = JSON.stringify([id, raw.hostEpoch, raw.providerEpoch])
      const hostRegistration = JSON.stringify([raw.hostInstanceId, raw.hostEpoch])
      if ((current && epochsMatch(raw, current.description)) || retiredEpochs.has(registration)) throw new Error('duplicate_provider_epoch')
      if (retiredHostEpochs.has(hostRegistration)) throw new Error('stale_host_epoch')
      const replacedHostSources = [...sources.values()].filter(({ description }) =>
        description.hostInstanceId === raw.hostInstanceId && description.hostEpoch !== raw.hostEpoch)
      if (!current && replacedHostSources.length === 0 && sources.size >= MAX_SOURCES) throw new Error('provider_capacity')
      const actions = Object.freeze(typeof owner.resolve === 'function' ? [...new Set(raw.actions)] : [])
      const description = Object.freeze({
        protocolVersion: 1,
        hostInstanceId: raw.hostInstanceId,
        providerInstanceId: raw.providerInstanceId,
        hostEpoch: raw.hostEpoch,
        providerEpoch: raw.providerEpoch,
        actions,
        complete: raw.complete,
        feedbackChannels: Object.freeze([...new Set(raw.feedbackChannels ?? [])]),
        canGet: typeof owner.get === 'function',
        canSubscribe: typeof owner.subscribe === 'function',
      })
      const source = { id, owner, description, immutableTerminal, versions: new Map(), watermark: -1 }
      for (const old of replacedHostSources) {
        sources.delete(old.id)
        const { hostInstanceId, hostEpoch } = old.description
        setBounded(retiredHostEpochs, JSON.stringify([hostInstanceId, hostEpoch]), true, MAX_CURSORS)
      }
      setBounded(retiredEpochs, registration, true, MAX_CURSORS)
      sources.set(id, source)
      resetTopology()
      return () => {
        if (!active(source)) return
        sources.delete(id)
        resetTopology()
      }
    },

    async describe(request, context) {
      const subject = principal(context)
      const witness = witnessOf(context)
      if (!subject) return failure('unauthorized')
      const scope = scopeOf(request?.scope)
      if (!scope) return failure('invalid_request')
      const allowed = await Promise.all([...sources.values()].map(async (source) =>
        (await can(source, 'describe', { scope }, context, timeoutMs)) ? source : null))
      if (!sameAccess(context, subject, witness)) return failure('unauthorized')
      return { ok: true, protocolVersion: 1, sources: allowed.filter((source) => source && active(source)).map((source) => source.description) }
    },

    list(request, context) {
      const subject = principal(context)
      const witness = witnessOf(context)
      const scope = scopeOf(request?.scope)
      if (!subject) return Promise.resolve(failure('unauthorized'))
      if (!scope || request.cursor != null) return Promise.resolve(failure('invalid_request'))
      const key = JSON.stringify([subject, witness, scope])
      const match = witness ? scopes.get(key) : undefined
      const state = match ?? { key, subject, witness, scope, results: new Map(), generation: 0, lastCompleteSuccessAt: null }
      if (state.flight?.context === context && state.flight.topology === topology) return state.flight.promise.then(structuredClone)
      if (witness) setBounded(scopes, key, state, MAX_SCOPES, (_, evicted) => cursors.delete(evicted.cursor))
      const generation = ++state.generation
      const startTopology = topology
      state.lastAttemptAt = now()
      const flight = { context, topology: startTopology }
      state.flight = flight
      flight.promise = Promise.all([...sources.values()].map(async (source) => [source, await readSource(source, state, context)]))
        .then((results) => {
          if ((witness && scopes.get(key) !== state) || generation !== state.generation || topology !== startTopology
            || !sameAccess(context, subject, witness)) return failure('resync_required')
          state.authorizationUnknown = results.some(([, result]) => result.access === null)
          for (const [source, result] of results) commitSnapshot(source, state, result)
          const output = summary(state)
          if (output.complete) state.lastCompleteSuccessAt = now()
          return {
            ...output,
            lastCompleteSuccessAt: state.lastCompleteSuccessAt,
            items: [...state.results].flatMap(([source, result]) =>
              [...result.items.values()].filter((item) => currentItem(source, item))),
            subscribeCursor: newCursor(state),
          }
        })
        .finally(() => {
          if (state.flight === flight) state.flight = null
        })
      return flight.promise.then(structuredClone)
    },

    async subscribe(request, context) {
      const subject = principal(context)
      const witness = witnessOf(context)
      if (!subject) return failure('unauthorized')
      const entry = cursors.get(request?.cursor)
      const state = entry && scopes.get(entry.key)
      if (!state || !witness || state.subject !== subject || state.witness !== witness) return failure('resync_required')
      if (state.cursor !== request.cursor || entry.topology !== topology
        || (request.scope !== undefined && JSON.stringify(scopeOf(request.scope)) !== JSON.stringify(state.scope))) {
        return failure('resync_required')
      }

      const generation = state.generation
      const outgoing = await Promise.all([...state.results].map(async ([source, previous]) => {
        const scope = state.scope
        if (!source.description.canSubscribe || previous.status === 'failed') {
          return await can(source, 'list', { scope }, context, timeoutMs) ? { source, skipped: true } : { source, revoked: true }
        }
        if (!await can(source, 'subscribe', { scope }, context, timeoutMs)) return { source, revoked: true }
        try {
          const batch = await beforeTimeout(timeoutMs, (signal) => ownerDelta(source, scope, previous, context, signal))
          if (batch.code === 'unauthorized') return { source, revoked: true }
          const checked = await visible(source, [...previous.items.values(), ...batch.events.map((event) => event.item)], state, context, timeoutMs)
          const everyVisible = checked.items.length === previous.items.size + batch.events.length
          if (!await can(source, 'subscribe', { scope }, context, timeoutMs) || !everyVisible) return { source, revoked: true }
          return { source, previous, batch }
        } catch { return { source } }
      }))
      if (topology !== entry.topology || generation !== state.generation || state.cursor !== request.cursor
        || scopes.get(state.key) !== state || !sameAccess(context, subject, witness)) return failure('resync_required')
      for (const result of outgoing) {
        if (result.revoked) state.results.delete(result.source)
      }
      if (outgoing.some(({ source, previous, batch, skipped }) => !skipped && !usableDelta(source, previous, batch))) {
        cursors.delete(state.cursor)
        state.cursor = null
        return failure('resync_required')
      }
      const events = []
      for (const { source, previous, batch } of outgoing) {
        if (!batch) continue
        const items = new Map(previous.items)
        for (const event of batch.events) {
          const key = itemKey(event.item.interactionKey)
          if (updateVersion(source, key, event.item)) {
            items.set(key, event.item)
            events.push(event)
          }
        }
        source.watermark = batch.watermark
        state.results.set(source, {
          ...previous, items, serverTime: batch.serverTime, watermark: batch.watermark, ownerCursor: batch.ownerCursor,
        })
      }
      return { ...summary(state), events: structuredClone(events), cursor: newCursor(state) }
    },

    get: (request, context) => forward('get', request, context),
    resolve: (request, context) => forward('resolve', request, context),

    dispose() {
      disposed = true
      sources.clear()
      scopes.clear()
      retiredEpochs.clear()
      retiredHostEpochs.clear()
      resetTopology()
    },
  })
}
