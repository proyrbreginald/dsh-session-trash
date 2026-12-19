import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DOMAIN_SPEC } from '../index.js'

const checkout = process.env.DSH_CHECKOUT
if (!checkout) {
  console.log('SKIP domain integration: set DSH_CHECKOUT to a DSH source checkout')
  process.exit(0)
}
const source = (path: string) => pathToFileURL(join(checkout, path)).href

const { Context } = await import(source('vendor/cordis/src/index.ts'))
const { default: Storage } = await import(source('packages/storage/storage/src/index.ts'))
const StorageJson = await import(source('packages/storage/storage-json/src/index.ts'))
const StorageDomain = await import(source('packages/storage/storage-domain/src/index.ts'))

const root = await mkdtemp(join(tmpdir(), 'dsh-session-trash-domain-'))

async function waitFor(predicate: () => boolean) {
  const deadline = Date.now() + 5_000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for the storage stack')
    await new Promise(resolve => { setTimeout(resolve, 20) })
  }
}

async function boot() {
  const ctx = new Context()
  await ctx.plugin(Storage)
  await ctx.plugin(StorageJson, { root })
  await ctx.plugin(StorageDomain, { backend: 'json' })
  await waitFor(() => ctx.get('storageDomain') !== undefined)
  return ctx
}

try {
  const first = await boot()
  const domain = await first.storageDomain.open(DOMAIN_SPEC)
  const deletedAt = Date.now()
  await domain.table('trash').put('session-1', {
    sessionId: 'session-1',
    title: 'Alpha session',
    cwd: '/workspace/project',
    deletedAt,
  })
  await domain.table('tombstones').put('session-2', { deletedAt })
  assert.equal(domain.table('trash').get('session-1')?.title, 'Alpha session')
  assert.equal(domain.table('tombstones').get('session-2')?.deletedAt, deletedAt)
  await domain.close()
  await first.fiber.dispose()

  const second = await boot()
  const reopened = await second.storageDomain.open(DOMAIN_SPEC)
  assert.equal(reopened.table('trash').get('session-1')?.title, 'Alpha session')
  assert.equal(reopened.table('trash').get('session-1')?.cwd, '/workspace/project')
  assert.equal(reopened.table('tombstones').get('session-2')?.deletedAt, deletedAt)
  await reopened.close()
  await second.fiber.dispose()

  assert.throws(() => DOMAIN_SPEC.tables.trash.valueSchema.parse({
    sessionId: 'x',
    title: '',
    deletedAt,
  }))
  assert.throws(() => DOMAIN_SPEC.tables.trash.valueSchema.parse({
    sessionId: 'x',
    title: 'x',
    deletedAt: Number.MAX_SAFE_INTEGER,
  }))
  console.log('domain integration: ok')
} finally {
  await rm(root, { recursive: true, force: true })
}
