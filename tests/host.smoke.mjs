import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { apply } from '../index.js'

const temp = await mkdtemp(join(tmpdir(), 'dsh-session-trash-'))
const sessionsDir = join(temp, 'sessions', 'project')
const emitted = []
const logs = []
const cleanups = []

function sessionHeader(id, cwd = '/tmp/project') {
  return { id, cwd, createdAt: 1, version: 4, isSeeded: false }
}

const headers = new Map()
const live = new Map()
const files = new Map()

async function addSession(id) {
  const header = sessionHeader(id)
  headers.set(id, header)
  live.set(id, { id, header })
  const path = join(sessionsDir, id, 'session.v4.jsonl.zstd')
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, 'log')
  files.set(id, path)
}

for (const id of ['s1', 's2', 's3']) await addSession(id)

const agents = new Map()
function idleAgent(id) {
  return { status: 'idle', cancel() {}, whenIdle: () => Promise.resolve() }
}
for (const id of ['s1', 's2', 's3']) agents.set(id, idleAgent(id))

const idleResolvers = []
const running = {
  status: 'running',
  cancel() {
    this.status = 'idle'
    for (const resolve of idleResolvers.splice(0)) resolve()
  },
  whenIdle() {
    return this.status === 'idle'
      ? Promise.resolve()
      : new Promise(resolve => { idleResolvers.push(resolve) })
  },
}
agents.set('s2', running)

const archived = new Set(['s3'])
const pinned = new Set(['s1'])
const workspaces = [{
  id: 'ws1',
  title: 'Test workspace',
  sessionIds: ['s1', 's2', 's3'],
  async detachSession(id) {
    this.sessionIds = this.sessionIds.filter(item => item !== id)
  },
}]

const queryRecords = () => [...headers.values()].map(header => ({ header }))
class QueryService {
  async listSessions() {
    return queryRecords()
  }
  async filterSessions() {
    return queryRecords()
  }
  async searchSessions() {
    return {
      items: [...headers.values()].map(header => ({
        header,
        bestMatch: { sessionId: header.id, surface: 'current', type: 'user/message', snippet: 'match' },
      })),
    }
  }
}
const sessionQuery = new QueryService()

const persistence = {
  async stat(id) {
    const path = files.get(id)
    if (path === undefined || !existsSync(path)) return undefined
    return { header: headers.get(id), location: { kind: 'jsonl', path } }
  },
}

const tables = new Map()
function table(name) {
  if (!tables.has(name)) tables.set(name, new Map())
  return {
    records: tables.get(name),
    get: key => tables.get(name).get(key),
    entries: () => tables.get(name).entries(),
    keys: () => tables.get(name).keys(),
    async put(key, value) { tables.get(name).set(key, value) },
    async delete(key) { return tables.get(name).delete(key) },
  }
}

const storageDomain = {
  spec: null,
  async open(spec) {
    this.spec = spec
    return {
      table: name => {
        if (!(name in spec.tables)) throw new Error(`unknown table ${name}`)
        return table(name)
      },
      async close() {},
    }
  },
  get() { return undefined },
}

const workspaceRegistry = {
  get archivedSessionIds() { return [...archived] },
  get pinnedSessionIds() { return [...pinned] },
  list: () => workspaces,
  async unarchiveSession(id) { archived.delete(id) },
  async unpinSession(id) { pinned.delete(id) },
  async archiveSession(id) { archived.add(id) },
}

const routes = new Map()
const listeners = new Map()
const scheduled = new Set()
const webServer = {
  register(route) {
    routes.set(route.path, route)
    return () => { routes.delete(route.path) }
  },
}

function makeContext() {
  const services = {
    agents,
    sessions: {
      get: id => live.get(id),
      list: () => [...live.values()],
      async flush(session) {
        const path = files.get(session.id)
        if (path !== undefined && existsSync(path)) return
        const target = join(sessionsDir, session.id, 'session.v4.jsonl.zstd')
        await mkdir(dirname(target), { recursive: true })
        await writeFile(target, 'flushed')
        files.set(session.id, target)
      },
    },
    sessionPersistence: persistence,
    sessionQuery,
    workspaceRegistry,
    storageDomain,
    webServer,
  }
  const ctx = {
    ...services,
    logger: { warn: message => { logs.push(message) } },
    get(name) { return services[name] },
    effect(callback, label) {
      const cleanup = callback()
      if (typeof cleanup === 'function') cleanups.push({ cleanup, label })
      return cleanup
    },
    inject(names, callback) {
      assert.deepEqual(names, ['webServer'])
      callback({
        webServer,
        effect(callback2, label) {
          const cleanup = callback2()
          if (typeof cleanup === 'function') cleanups.push({ cleanup, label })
          return cleanup
        },
      })
    },
    emit(event, ...args) {
      emitted.push({ event, args })
      for (const listener of listeners.get(event) ?? []) listener(...args)
    },
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, [])
      listeners.get(event).push(listener)
      return () => {
        const entries = listeners.get(event)
        if (entries === undefined) return
        const index = entries.indexOf(listener)
        if (index !== -1) entries.splice(index, 1)
      }
    },
    async waterfall(event, payload, fallback) {
      if (event === 'workspace/session-activity') {
        return scheduled.has(payload.sessionId) ? [{ kind: 'schedule', items: [] }] : []
      }
      return await fallback()
    },
    async parallel(event, payload) {
      if (event === 'workspace/session-stop') {
        scheduled.delete(payload.sessionId)
        for (const listener of listeners.get(event) ?? []) await listener(payload)
        const agent = agents.get(payload.sessionId)
        if (agent?.status === 'running') agent.cancel({ kind: 'user' })
      }
    },
  }
  return ctx
}

function request(method, body, options = {}) {
  const text = body === undefined ? undefined : JSON.stringify(body)
  const req = {
    method,
    headers: {
      host: options.host ?? '127.0.0.1:3080',
      origin: options.origin ?? 'http://127.0.0.1:3080',
      ...(options.noPluginHeader === true ? {} : { 'x-dsh-session-trash': '1' }),
      ...(text === undefined ? {} : { 'content-type': 'application/json' }),
    },
    async *[Symbol.asyncIterator]() {
      if (text !== undefined) yield Buffer.from(text)
    },
  }
  const state = { status: null, body: null, ended: false }
  const res = {
    get writableEnded() { return state.ended },
    writeHead(status) { state.status = status },
    end(value) {
      state.ended = true
      state.body = JSON.parse(String(value))
    },
  }
  return { req, res, state }
}

async function call(path, method = 'GET', body, options = {}) {
  const route = routes.get(`/plugins/dsh-session-trash${path}`)
  assert.ok(route, `route ${path} is registered`)
  const { req, res, state } = request(method, body, options)
  await route.handler(req, res)
  return state
}

function textContains(queryResult) {
  return (Array.isArray(queryResult) ? queryResult : queryResult.items).map(item => item.header.id)
}

try {
  const ctx = makeContext()
  apply(ctx)

  const initial = await call('/list')
  assert.equal(initial.status, 200)
  assert.deepEqual(initial.body, { ok: true, records: [] })
  assert.equal(storageDomain.spec.name, 'session_trash')
  assert.equal(storageDomain.spec.layout, undefined)
  assert.throws(() => storageDomain.spec.tables.trash.valueSchema.parse({}))
  assert.deepEqual(textContains(await sessionQuery.listSessions()), ['s1', 's2', 's3'])

  const moved = await call('/move', 'POST', { sessionId: 's1', title: 'Alpha session' })
  assert.equal(moved.status, 200)
  assert.equal(moved.body.moved, true)
  assert.equal(moved.body.record.title, 'Alpha session')
  assert.deepEqual(textContains(await sessionQuery.listSessions()), ['s2', 's3'])
  assert.deepEqual(textContains(await sessionQuery.searchSessions()), ['s2', 's3'])
  assert.deepEqual(textContains(await sessionQuery.filterSessions()), ['s2', 's3'])
  assert.ok(existsSync(files.get('s1')), 'moving keeps the session file')
  assert.ok(workspaces[0].sessionIds.includes('s1'), 'moving keeps workspace membership')
  assert.equal(emitted.at(-1).event, 'api-session/removed')
  assert.equal(emitted.at(-1).args[0], 's1')
  const removedForS1 = emitted.filter(item => item.event === 'api-session/removed' && item.args[0] === 's1').length
  ctx.emit('api-session/added', { sessionId: 's1' })
  await Promise.resolve()
  assert.equal(
    emitted.filter(item => item.event === 'api-session/removed' && item.args[0] === 's1').length,
    removedForS1 + 1,
    'a hidden session added by an event is removed again',
  )
  assert.deepEqual((await call('/list')).body.records.map(item => item.sessionId), ['s1'])

  const earlyStart = await call('/move', 'POST', { sessionId: 's2', title: 'Running session', stop: false })
  assert.equal(earlyStart.status, 200)
  assert.equal(earlyStart.body.needsStop, true)
  assert.equal(running.status, 'running')
  assert.deepEqual((await call('/list')).body.records.map(item => item.sessionId), ['s1'])

  const stopped = await call('/move', 'POST', { sessionId: 's2', title: 'Running session', stop: true })
  assert.equal(stopped.status, 200)
  assert.equal(stopped.body.moved, true)
  assert.equal(stopped.body.stopped, true)
  assert.equal(running.status, 'idle')
  assert.deepEqual((await call('/list')).body.records.map(item => item.sessionId).sort(), ['s1', 's2'])

  const restored = await call('/restore', 'POST', { sessionId: 's1' })
  assert.equal(restored.status, 200)
  assert.equal(restored.body.restored, true)
  assert.deepEqual(textContains(await sessionQuery.listSessions()), ['s1', 's3'])
  assert.ok(existsSync(files.get('s1')))

  const movedAgain = await call('/move', 'POST', { sessionId: 's1', title: 'Alpha session' })
  assert.equal(movedAgain.status, 200)
  assert.equal(movedAgain.body.moved, true)

  const deleted = await call('/delete', 'POST', { sessionId: 's1' })
  assert.equal(deleted.status, 200)
  assert.equal(deleted.body.deleted, true)
  assert.equal(existsSync(files.get('s1')), false, 'permanent delete removes the session directory')
  assert.equal(workspaces[0].sessionIds.includes('s1'), false, 'permanent delete detaches the workspace')
  assert.equal(pinned.has('s1'), false, 'permanent delete removes pin state')
  assert.deepEqual(textContains(await sessionQuery.listSessions()), ['s3'], 'a live ghost stays hidden')
  assert.equal(table('tombstones').get('s1') !== undefined, true)

  const empty = await call('/empty', 'POST', {})
  assert.equal(empty.status, 200)
  assert.equal(empty.body.deleted, 1)
  assert.deepEqual(empty.body.failed, [])
  assert.equal(table('trash').records.size, 0)
  assert.equal(existsSync(files.get('s2')), false)
  assert.equal(archived.has('s3'), true, 'empty only touches trashed sessions')
  assert.deepEqual(textContains(await sessionQuery.listSessions()), ['s3'])

  const archivedMove = await call('/move', 'POST', { sessionId: 's3', title: 'Archived' })
  assert.equal(archivedMove.status, 409)
  assert.equal(archivedMove.body.code, 'archived')

  const missing = await call('/move', 'POST', { sessionId: 'missing', title: 'Missing' })
  assert.equal(missing.status, 404)

  const notInTrash = await call('/delete', 'POST', { sessionId: 's3' })
  assert.equal(notInTrash.status, 404)

  await addSession('s4')
  agents.set('s4', idleAgent('s4'))
  scheduled.add('s4')
  const scheduledMove = await call('/move', 'POST', { sessionId: 's4', title: 'Scheduled session' })
  assert.equal(scheduledMove.status, 200)
  assert.equal(scheduledMove.body.needsStop, true)
  assert.equal(scheduled.has('s4'), true, 'declining to stop leaves scheduled activity alone')
  const scheduledStopped = await call('/move', 'POST', { sessionId: 's4', title: 'Scheduled session', stop: true })
  assert.equal(scheduledStopped.status, 200)
  assert.equal(scheduledStopped.body.stopped, true)
  assert.equal(scheduled.has('s4'), false, 'confirming stops scheduled activity')

  const pendingHeader = sessionHeader('s5')
  headers.set('s5', pendingHeader)
  live.set('s5', { id: 's5', header: pendingHeader })
  agents.set('s5', idleAgent('s5'))
  files.delete('s5')
  const pendingMoved = await call('/move', 'POST', { sessionId: 's5', title: 'Pending session' })
  assert.equal(pendingMoved.status, 200)
  const pendingDeleted = await call('/delete', 'POST', { sessionId: 's5' })
  assert.equal(pendingDeleted.status, 200)
  assert.equal(existsSync(join(sessionsDir, 's5')), false, 'a live session without a file is flushed and removed')

  const badOrigin = await call('/list', 'GET', undefined, { origin: 'http://127.0.0.1:9999' })
  assert.equal(badOrigin.status, 403)
  const remoteOrigin = await call('/list', 'GET', undefined, { origin: 'https://example.com' })
  assert.equal(remoteOrigin.status, 403)
  const noPluginHeader = await call('/list', 'GET', undefined, { noPluginHeader: true })
  assert.equal(noPluginHeader.status, 403)
  const wrongMethod = await call('/list', 'POST', {})
  assert.equal(wrongMethod.status, 405)
  const badContentType = await call('/move', 'POST', undefined, {})
  assert.equal(badContentType.status, 415)

  assert.equal(Object.hasOwn(sessionQuery, 'listSessions'), true, 'the query service is wrapped')
  for (const { cleanup } of cleanups.reverse()) await cleanup()
  assert.equal(Object.hasOwn(sessionQuery, 'listSessions'), false, 'unload restores the query service')
  assert.equal(routes.size, 0, 'unload removes routes')
  assert.ok(logs.every(line => !line.includes('storage domain unavailable')))
  console.log('host smoke: ok')
} finally {
  await rm(temp, { recursive: true, force: true })
}
