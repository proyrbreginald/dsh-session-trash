import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { apply } from '../index.js'

const checkout = process.env.DSH_CHECKOUT
if (!checkout) {
  console.log('SKIP query proxy integration: set DSH_CHECKOUT to a DSH source checkout')
  process.exit(0)
}
const source = (path: string) => pathToFileURL(join(checkout, path)).href

const { Context, Service } = await import(source('vendor/cordis/src/index.ts'))

const headers = ['hidden', 'visible'].map(id => ({
  id,
  cwd: '/tmp/project',
  createdAt: 1,
  version: 4,
  isSeeded: false,
}))

class QueryService extends Service {
  constructor(ctx: any) {
    super(ctx, 'sessionQuery')
  }
  async listSessions() {
    return headers.map(header => ({ header }))
  }
  async filterSessions() {
    return headers.map(header => ({ header }))
  }
  async searchSessions() {
    return {
      items: headers.map(header => ({
        header,
        bestMatch: { sessionId: header.id, surface: 'current', type: 'user/message', snippet: 'match' },
      })),
    }
  }
}

const ctx = new Context()
await ctx.plugin(QueryService)

const tables = {
  trash: new Map([['hidden', { sessionId: 'hidden', title: 'Hidden', deletedAt: Date.now() }]]),
  tombstones: new Map(),
}
const domain = {
  table(name: string) {
    const records = tables[name]
    return {
      get: (key: string) => records.get(key),
      entries: () => records.entries(),
      keys: () => records.keys(),
      async put(key: string, value: unknown) { records.set(key, value) },
      async delete(key: string) { return records.delete(key) },
    }
  },
  async close() {},
}

ctx.provide('storageDomain', { async open() { return domain } })
ctx.provide('sessions', { get: () => undefined, list: () => [] })
ctx.provide('agents', { get: () => undefined })
ctx.provide('sessionPersistence', { async stat() { return undefined } })
ctx.provide('workspaceRegistry', {
  archivedSessionIds: [],
  pinnedSessionIds: [],
  list: () => [],
})

const fiber = ctx.plugin({
  name: 'trash-proxy-test',
  inject: ['agents', 'sessionPersistence', 'sessionQuery', 'sessions', 'storageDomain', 'workspaceRegistry'],
  apply: (child: any) => { apply(child) },
})
await fiber.await()

const ids = async (method: 'listSessions' | 'searchSessions' | 'filterSessions') => {
  const result = await ctx.sessionQuery[method]()
  return (Array.isArray(result) ? result : result.items).map((item: any) => item.header.id)
}

assert.deepEqual(await ids('listSessions'), ['visible'])
assert.deepEqual(await ids('searchSessions'), ['visible'])
assert.deepEqual(await ids('filterSessions'), ['visible'])

await fiber.dispose()
assert.deepEqual(await ids('listSessions'), ['hidden', 'visible'])
assert.deepEqual(await ids('searchSessions'), ['hidden', 'visible'])
assert.deepEqual(await ids('filterSessions'), ['hidden', 'visible'])

await ctx.fiber.dispose()
console.log('query proxy integration: ok')
