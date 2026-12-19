import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const checkout = process.env.DSH_CHECKOUT
if (!checkout) {
  console.log('SKIP client render: set DSH_CHECKOUT to a DSH source checkout')
  process.exit(0)
}

const requireFromCheckout = createRequire(join(checkout, 'package.json'))
const React = requireFromCheckout('react')
const ReactDOM = requireFromCheckout('react-dom')
const { renderToStaticMarkup } = requireFromCheckout('react-dom/server')

let definition
globalThis.window = {
  __ModuleLoader__: {
    load(value) { definition = value },
  },
  addEventListener() {},
  removeEventListener() {},
}
globalThis.fetch = async () => {
  throw new Error('offline render test')
}

await import('../client.js')
assert.ok(definition, 'client module registers with the module loader')
assert.equal(definition.id, 'dsh-session-trash')

const mod = definition.factory((name) => {
  if (name === 'react') return React
  if (name === 'react-dom') return ReactDOM
  throw new Error(`unexpected client module: ${name}`)
})

const registrations = []
const contributions = []
const dictionaries = {}
let archived = []

const fakeWindow = globalThis.window
fakeWindow.addEventListener = () => {}
fakeWindow.removeEventListener = () => {}

const tFor = (language) => (namespace) => {
  const dict = dictionaries[namespace]?.[language]
  return (key, params = {}) => {
    const raw = dict?.[key]
    assert.equal(typeof raw, 'string', `missing ${language} dictionary key ${key}`)
    return raw.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? `{${name}}`))
  }
}

const ctx = {
  effect(callback) {
    return callback()
  },
  locale: {
    register(namespace, value) {
      dictionaries[namespace] = value
      return () => {}
    },
    bind(namespace) {
      return tFor('zh')(namespace)
    },
  },
  slots: {
    inject(_name, callback) {
      return callback()
    },
    register(options, component) {
      registrations.push({ options, component })
      return () => {}
    },
  },
  contextMenus: {
    register(contribution) {
      contributions.push(contribution)
      return () => {}
    },
    notify() {},
  },
  workspaces: {
    list: {
      getSnapshot: () => ({ archivedSessionIds: archived }),
    },
  },
  get() {
    return undefined
  },
  sessions: {},
}

mod.apply(ctx)

const registered = dictionaries.sessionTrash
assert.ok(registered?.zh && registered?.en, 'both locale dictionaries are registered')
assert.deepEqual(
  Object.keys(registered.zh).sort(),
  Object.keys(registered.en).sort(),
  'zh and en dictionaries expose the same keys',
)
const clientSource = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const dottedKeys = new Set(
  [...clientSource.matchAll(/'((?:error|dialog|notice|toast|move|menu)\.[A-Za-z]+)'/g)].map(match => match[1]),
)
for (const key of dottedKeys) {
  assert.equal(typeof registered.zh[key], 'string', `zh dictionary has ${key}`)
  assert.equal(typeof registered.en[key], 'string', `en dictionary has ${key}`)
}
const cssSource = clientSource.match(/const STYLES = `([\s\S]*?)`/)?.[1] ?? ''
const cssClasses = new Set([...cssSource.matchAll(/\.(dsh-session-trash-[A-Za-z0-9_-]+)/g)].map(match => match[1]))
const usedClasses = new Set()
for (const match of clientSource.matchAll(/className: '([^']+)'/g)) {
  for (const token of match[1].split(/\s+/)) {
    if (token.startsWith('dsh-session-trash-')) usedClasses.add(token)
  }
}
for (const match of clientSource.matchAll(/className: `([^`]+)`/g)) {
  for (const token of match[1].split(/\s+/)) {
    if (!token.startsWith('dsh-session-trash-')) continue
    const prefix = token.replace(/\$\{[^}]+\}$/, '')
    if (prefix.endsWith('-')) {
      for (const cssClass of cssClasses) {
        if (cssClass.startsWith(prefix)) usedClasses.add(cssClass)
      }
    } else {
      usedClasses.add(token)
    }
  }
}
for (const usedClass of usedClasses) {
  assert.ok(cssClasses.has(usedClass), `the stylesheet defines ${usedClass}`)
}

const bySlot = (name) => registrations.filter(item => item.options.name === name)
const main = bySlot('main')[0]
const trailing = registrations.find(item => item.options.name === 'sidebar.panellist.trailing')
const overlay = registrations.find(item => item.options.name === 'shell.overlay')
assert.ok(main, 'main panel is registered')
assert.ok(trailing, 'sidebar count is registered')
assert.ok(overlay, 'move confirmation overlay is registered')
assert.equal(main.options.key, 'session-trash')
assert.equal(registrations.find(item => item.options.name === 'sidebar.panellist')?.options.id, 'session-trash')
assert.ok(registrations.find(item => item.options.name === 'contextMenu.icon' && item.options.key === 'session-trash.trash'))
const menuIcon = registrations.find(item => item.options.name === 'contextMenu.icon')
const menuIconHtml = renderToStaticMarkup(React.createElement(menuIcon.component, {}))
assert.match(menuIconHtml, /viewBox="0 0 16 16"/)
assert.match(menuIconHtml, /width="14"/)
assert.match(menuIconHtml, /vector-effect="non-scaling-stroke"/)
assert.equal(contributions.length, 1)

const actions = {
  refresh: async () => {},
  restore: async () => {},
  deleteForever: async () => {},
  empty: async () => ({ deleted: 0, failed: [] }),
}

function renderPage(language, state) {
  const t = tFor(language)('sessionTrash')
  const useTrash = selector => selector(state)
  return renderToStaticMarkup(React.createElement(main.component, { useTrash, actions, t }))
}

const emptyZh = renderPage('zh', { phase: 'ready', records: [], error: null })
assert.match(emptyZh, /回收站是空的/)
assert.match(emptyZh, /在会话菜单中选择“移到回收站”/)

const emptyEn = renderPage('en', { phase: 'ready', records: [], error: null })
assert.match(emptyEn, /Trash is empty/)
assert.match(emptyEn, /Move to trash/)

const loading = renderPage('zh', { phase: 'loading', records: [], error: null })
assert.match(loading, /正在加载回收站/)

const failed = renderPage('zh', { phase: 'error', records: [], error: 'offline' })
assert.match(failed, /无法加载回收站/)
assert.match(failed, /重试/)

const records = [
  {
    sessionId: 'session-1',
    title: 'Alpha 会话',
    cwd: '/workspace/project-alpha',
    deletedAt: Date.now(),
  },
  {
    sessionId: 'session-2',
    title: 'Beta',
    deletedAt: Date.now() - 1000,
  },
]
const filled = renderPage('zh', { phase: 'ready', records, error: null })
assert.match(filled, /Alpha 会话/)
assert.match(filled, /project-alpha/)
assert.match(filled, /Beta/)
assert.match(filled, /搜索回收站/)
assert.match(filled, /恢复/)
assert.match(filled, /清空回收站 \(2\)/)
assert.match(filled, /移入时间/)
assert.match(filled, /aria-label="恢复“Alpha 会话”"/)
assert.match(filled, /aria-label="永久删除“Alpha 会话”"/)

const useCount = selector => selector({ records: [{}, {}] })
const badge = renderToStaticMarkup(React.createElement(trailing.component, {
  useTrash: useCount,
  wide: true,
  t: tFor('zh')('sessionTrash'),
}))
assert.match(badge, />2</)
assert.match(badge, /回收站中有 2 个会话/)
assert.match(badge, /role="img"/)
assert.match(badge, /aria-label="回收站中有 2 个会话"/)
assert.doesNotMatch(badge, />回收站中有/)
assert.doesNotMatch(badge, /visuallyHidden/)

const pending = { sessionId: 'session-2', title: 'Running one' }
const usePending = selector => selector(pending)
const overlayHtml = renderToStaticMarkup(React.createElement(overlay.component, {
  usePending,
  actions: { confirm: async () => {}, cancel() {} },
  t: tFor('zh')('sessionTrash'),
}))
assert.match(overlayHtml, /停止会话中的活动？/)
assert.match(overlayHtml, /Running one/)
assert.match(overlayHtml, /停止并移到回收站/)
assert.match(overlayHtml, /续跑/)

const menuActions = contributions[0].resolve({ sessionId: 'session-1', displayTitle: 'Alpha 会话' })
assert.equal(menuActions.length, 1)
assert.equal(menuActions[0].label, '移到回收站')
assert.equal(menuActions[0].icon.key, 'session-trash.trash')
assert.equal(typeof menuActions[0].run, 'function')

archived = ['session-1']
assert.deepEqual(contributions[0].resolve({ sessionId: 'session-1', displayTitle: 'Alpha 会话' }), [])

console.log('client render: ok')
