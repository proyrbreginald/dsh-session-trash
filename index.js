/**
 * Session trash Host half.
 *
 * Moves take a session out of every sidebar and search surface by filtering
 * `ctx.sessionQuery` and recording the id in the `session_trash` storage
 * domain. Session logs, workspace membership, pins, and archives stay intact,
 * so restoring is a pure visibility change. Permanent deletion is the only
 * operation that touches session files.
 */
import { rm } from 'node:fs/promises';
import { basename, dirname } from 'node:path';

export const name = 'dsh-session-trash';

export const inject = [
  'agents',
  'sessionPersistence',
  'sessionQuery',
  'sessions',
  'storageDomain',
  'workspaceRegistry',
];

const ROUTE_BASE = '/plugins/dsh-session-trash';
const DOMAIN_NAME = 'session_trash';
const MAX_BODY_BYTES = 16 * 1024;
const MAX_SESSION_ID = 256;
const MAX_TITLE = 400;
const STOP_WAIT_MS = 5_000;
const CORDIS_ORIGINAL = Symbol.for('cordis.original');

/** A request failure with an HTTP status and a stable client-facing code. */
class RouteError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = 'RouteError';
    this.status = status;
    this.code = code;
  }
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function warn(ctx, message) {
  try {
    ctx.logger?.warn?.(`[dsh-session-trash] ${message}`);
  } catch {
    // Logging must never turn a successful data operation into a failure.
  }
}

function parseRecord(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('session trash record must be an object');
  }
  const { sessionId, title, cwd, deletedAt } = raw;
  if (typeof sessionId !== 'string' || sessionId.length === 0 || sessionId.length > MAX_SESSION_ID) {
    throw new Error('session trash record has an invalid sessionId');
  }
  if (typeof title !== 'string' || title.length === 0 || title.length > MAX_TITLE) {
    throw new Error('session trash record has an invalid title');
  }
  if (cwd !== undefined && (typeof cwd !== 'string' || cwd.length > 4096)) {
    throw new Error('session trash record has an invalid cwd');
  }
  if (typeof deletedAt !== 'number' || !Number.isFinite(deletedAt) || Math.abs(deletedAt) > 8.64e15) {
    throw new Error('session trash record has an invalid deletedAt');
  }
  return {
    sessionId,
    title,
    ...(cwd === undefined ? {} : { cwd }),
    deletedAt,
  };
}

function parseTombstone(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('session trash tombstone must be an object');
  }
  const { deletedAt } = raw;
  if (typeof deletedAt !== 'number' || !Number.isFinite(deletedAt) || Math.abs(deletedAt) > 8.64e15) {
    throw new Error('session trash tombstone has an invalid deletedAt');
  }
  return { deletedAt };
}

export const DOMAIN_SPEC = {
  name: DOMAIN_NAME,
  version: 1,
  tables: {
    trash: { valueSchema: { parse: parseRecord } },
    tombstones: { valueSchema: { parse: parseTombstone } },
  },
};

function isSafeSessionId(value) {
  return typeof value === 'string'
    && value.length > 0
    && value.length <= MAX_SESSION_ID
    && !value.includes('/')
    && !value.includes('\\')
    && !value.includes('\0');
}

function requireSessionId(body) {
  const value = body !== null && typeof body === 'object' ? body.sessionId : undefined;
  if (!isSafeSessionId(value)) {
    throw new RouteError(400, 'a valid sessionId is required', 'bad-request');
  }
  return value;
}

function cleanTitle(value, fallback) {
  let title = typeof value === 'string' ? value.trim() : '';
  if (title === '') title = typeof fallback === 'string' ? fallback.trim() : '';
  title = title.replace(/\s+/g, ' ');
  if (title === '') title = 'session';
  if (title.length > MAX_TITLE) title = `${title.slice(0, MAX_TITLE - 1)}…`;
  return title;
}

async function readHeader(ctx, sessionId) {
  const live = ctx.sessions.get(sessionId);
  if (live !== undefined) return live.header;
  const snapshot = await ctx.sessionPersistence.stat(sessionId);
  return snapshot?.header;
}

function isArchived(ctx, sessionId) {
  return ctx.workspaceRegistry.archivedSessionIds.includes(sessionId);
}

function isRunning(ctx, sessionId) {
  return ctx.agents.get(sessionId)?.status === 'running';
}

/** Whether a turn, background job, or scheduled task still targets this session. */
async function sessionHasActivity(ctx, sessionId) {
  if (isRunning(ctx, sessionId)) return true;
  try {
    const activity = await ctx.waterfall(
      'workspace/session-activity',
      { sessionId },
      () => Promise.resolve([]),
    );
    return Array.isArray(activity) && activity.length > 0;
  } catch (error) {
    warn(ctx, `activity check failed for "${sessionId}": ${errorMessage(error)}`);
    return true;
  }
}

/**
 * Stop every activity the shared workspace stop seam owns (turn, jobs, and
 * scheduled tasks), then wait a bounded time for a live turn to reach
 * quiescence.
 * @returns whether the stop succeeded and no live turn remains running.
 */
async function stopSession(ctx, sessionId) {
  let failed = false;
  try {
    await ctx.parallel('workspace/session-stop', { sessionId });
  } catch (error) {
    failed = true;
    warn(ctx, `workspace stop failed for "${sessionId}": ${errorMessage(error)}`);
  }
  const agent = ctx.agents.get(sessionId);
  if (agent !== undefined && agent.status === 'running') {
    try {
      agent.cancel({ kind: 'user' });
    } catch (error) {
      warn(ctx, `agent cancel failed for "${sessionId}": ${errorMessage(error)}`);
    }
  }
  if (agent === undefined || agent.status !== 'running') return !failed;
  let timer;
  const timedOut = new Promise((resolve) => {
    timer = setTimeout(() => { resolve(true); }, STOP_WAIT_MS);
  });
  const idle = agent.whenIdle().then(() => false, () => false);
  const stopped = await Promise.race([idle, timedOut]);
  clearTimeout(timer);
  return !failed && stopped === false && agent.status !== 'running';
}

function emitRemoved(ctx, sessionId) {
  try {
    ctx.emit('api-session/removed', sessionId);
  } catch (error) {
    warn(ctx, `removed notification failed for "${sessionId}": ${errorMessage(error)}`);
  }
}

/** Open the plugin domain, waiting out a previous HMR instance's close. */
async function openDomain(ctx) {
  let last;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      return await ctx.storageDomain.open(DOMAIN_SPEC);
    } catch (error) {
      last = error;
      if (error?.code !== 'already-open' || attempt === 29) break;
      await new Promise((resolve) => { setTimeout(resolve, 100); });
    }
  }
  throw last;
}

/**
 * Hide trashed ids from the shared session-query surface.
 *
 * Session listing and content search have no extension point for visibility,
 * so the plugin wraps these methods on the raw service and removes the
 * wrapper on unload. Every sidebar, search box, and session tool reads these
 * methods, so the same set of sessions disappears everywhere.
 */
function patchSessionQuery(ctx, hidden, ready) {
  const service = ctx.get('sessionQuery');
  if (service === undefined) return () => {};
  const raw = service[CORDIS_ORIGINAL] ?? service;
  const restorers = [];

  const patch = (method, makeWrapper) => {
    const own = Object.getOwnPropertyDescriptor(raw, method);
    const prototype = Object.getPrototypeOf(raw);
    const original = own?.value ?? prototype?.[method];
    if (typeof original !== 'function') return;
    const wrapper = makeWrapper(original);
    raw[method] = wrapper;
    restorers.push(() => {
      const current = Object.getOwnPropertyDescriptor(raw, method)?.value;
      if (current !== wrapper) return;
      if (own !== undefined) Object.defineProperty(raw, method, own);
      else delete raw[method];
    });
  };

  patch('listSessions', original => async function listSessionsWithoutTrash(...args) {
    await ready;
    const records = await original.apply(this, args);
    return hidden.size === 0 ? records : records.filter(record => !hidden.has(record.header.id));
  });

  patch('searchSessions', original => async function searchSessionsWithoutTrash(...args) {
    await ready;
    const page = await original.apply(this, args);
    if (hidden.size === 0) return page;
    return { ...page, items: page.items.filter(hit => !hidden.has(hit.header.id)) };
  });

  patch('filterSessions', original => async function filterSessionsWithoutTrash(...args) {
    await ready;
    const records = await original.apply(this, args);
    return hidden.size === 0 ? records : records.filter(record => !hidden.has(record.header.id));
  });

  return () => {
    for (const restore of restorers.reverse()) restore();
  };
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new RouteError(413, 'request body is too large', 'too-large');
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    throw new RouteError(400, 'request body must be JSON', 'bad-json');
  }
}

function sendJson(res, status, value) {
  if (res.writableEnded) return;
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(body);
}

function isLoopbackName(value) {
  return value === 'localhost' || value === '127.0.0.1' || value === '::1' || value === '[::1]';
}

/** Only same-origin loopback pages that send the plugin header may use the trash. */
function trustedRequest(req) {
  const rawHost = req.headers.host;
  if (typeof rawHost !== 'string') return false;
  const normalizedHost = rawHost.trim().toLowerCase();
  let host = normalizedHost;
  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    host = end === -1 ? host : host.slice(1, end);
  } else {
    const colon = host.lastIndexOf(':');
    if (colon !== -1) host = host.slice(0, colon);
  }
  if (!isLoopbackName(host)) return false;
  if (req.headers['x-dsh-session-trash'] !== '1') return false;
  const fetchSite = req.headers['sec-fetch-site'];
  if (fetchSite !== undefined && fetchSite !== 'same-origin' && fetchSite !== 'none') return false;
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  if (typeof origin !== 'string') return false;
  try {
    const url = new URL(origin);
    return isLoopbackName(url.hostname.toLowerCase()) && url.host.toLowerCase() === normalizedHost;
  } catch {
    return false;
  }
}

async function handleRoute(req, res, method, handler) {
  try {
    if (!trustedRequest(req)) {
      sendJson(res, 403, { ok: false, error: 'only loopback pages may use the session trash', code: 'forbidden' });
      return;
    }
    if ((req.method ?? '').toUpperCase() !== method) {
      sendJson(res, 405, { ok: false, error: 'method not allowed', code: 'method' });
      return;
    }
    if (method === 'POST' && !String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
      sendJson(res, 415, { ok: false, error: 'content-type must be application/json', code: 'content-type' });
      return;
    }
    const body = method === 'POST' ? await readJsonBody(req) : {};
    const result = await handler(body);
    sendJson(res, result.status ?? 200, result.body);
  } catch (error) {
    const status = error instanceof RouteError ? error.status : 500;
    const code = error instanceof RouteError ? error.code : 'internal';
    sendJson(res, status, { ok: false, error: errorMessage(error), code });
  }
}

async function cleanupSession(ctx, sessionId) {
  const failures = [];
  const attempt = async (label, operation) => {
    try {
      await operation();
    } catch (error) {
      failures.push(`${label}: ${errorMessage(error)}`);
    }
  };
  await attempt('delete files', () => removeSessionStorage(ctx, sessionId));
  const registry = ctx.workspaceRegistry;
  if (registry.archivedSessionIds.includes(sessionId)) {
    await attempt('unarchive', () => registry.unarchiveSession(sessionId));
  }
  if (registry.pinnedSessionIds.includes(sessionId)) {
    await attempt('unpin', () => registry.unpinSession(sessionId));
  }
  for (const workspace of registry.list()) {
    if (!workspace.sessionIds.includes(sessionId)) continue;
    await attempt('detach', () => workspace.detachSession(sessionId));
  }
  try {
    const domains = ctx.get('storageDomain');
    const cache = typeof domains?.get === 'function' ? domains.get('session_projcache') : undefined;
    if (cache !== undefined) await cache.table('sessions').delete(sessionId);
  } catch (error) {
    // Projection caches are derived and cold reads rebuild them.
    warn(ctx, `projection cache cleanup failed for "${sessionId}": ${errorMessage(error)}`);
  }
  return failures;
}

function isBusyFsError(error) {
  const code = error?.code;
  return code === 'EBUSY' || code === 'EPERM' || code === 'EACCES' || code === 'ENOTEMPTY';
}

async function rmWithRetry(target, options) {
  let last;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      await rm(target, options);
      return;
    } catch (error) {
      if (!isBusyFsError(error) || attempt === 5) throw error;
      last = error;
      await new Promise((resolve) => { setTimeout(resolve, 120); });
    }
  }
  throw last;
}

async function removeSessionStorage(ctx, sessionId) {
  const live = ctx.sessions.get(sessionId);
  if (live !== undefined) {
    // A fresh live session has not materialized a file yet; flushing it first
    // makes deletion remove a real artifact instead of racing a later append.
    try {
      await ctx.sessions.flush(live);
    } catch (error) {
      throw new Error(`could not flush the live session before deletion: ${errorMessage(error)}`);
    }
  }
  const snapshot = await ctx.sessionPersistence.stat(sessionId);
  if (snapshot === undefined) return;
  const location = snapshot.location;
  if (location === undefined) {
    if (live !== undefined) throw new Error('the live session has no persisted files after flush');
    return;
  }
  if (location.kind !== 'jsonl') {
    throw new Error(`unsupported session storage kind "${location.kind}"`);
  }
  const directory = dirname(location.path);
  if (basename(location.path).startsWith('session.')) {
    await rmWithRetry(directory, { recursive: true, force: true });
  } else {
    await rmWithRetry(location.path, { force: true });
  }
}

async function deleteTrashRecord(ctx, domain, sessionId) {
  const stopped = await stopSession(ctx, sessionId);
  if (!stopped) {
    throw new RouteError(409, 'the session activity did not stop in time; try again', 'busy');
  }
  const failures = await cleanupSession(ctx, sessionId);
  if (failures.length > 0) {
    throw new RouteError(500, `could not delete the session completely: ${failures.join('; ')}`, 'delete-failed');
  }
  const tombstones = domain.table('tombstones');
  if (tombstones.get(sessionId) === undefined) {
    await tombstones.put(sessionId, { deletedAt: Date.now() });
  }
  return { tombstones };
}

async function deleteTrashEntry(ctx, domain, hidden, sessionId) {
  const trash = domain.table('trash');
  if (trash.get(sessionId) === undefined) {
    throw new RouteError(404, 'session is not in the trash', 'not-in-trash');
  }
  await deleteTrashRecord(ctx, domain, sessionId);
  hidden.add(sessionId);
  await trash.delete(sessionId);
  emitRemoved(ctx, sessionId);
}

/**
 * Install the trash routes and its shared state.
 * @param ctx - Host plugin context with the injected session services.
 */
export function apply(ctx) {
  const hidden = new Set();
  let domain;
  let openError;

  const ready = (async () => {
    try {
      domain = await openDomain(ctx);
    } catch (error) {
      openError = error;
      warn(ctx, `storage domain unavailable: ${errorMessage(error)}`);
      return;
    }
    ctx.logger?.info?.('[dsh-session-trash] storage ready');
    const tombstones = domain.table('tombstones');
    for (const [sessionId] of domain.table('trash').entries()) hidden.add(sessionId);
    for (const [sessionId] of [...tombstones.entries()]) {
      let stillNeeded = ctx.sessions.get(sessionId) !== undefined;
      if (!stillNeeded) {
        try {
          stillNeeded = (await ctx.sessionPersistence.stat(sessionId)) !== undefined;
        } catch {
          // A failed existence read keeps the marker instead of risking a ghost row.
          stillNeeded = true;
        }
      }
      if (stillNeeded) {
        hidden.add(sessionId);
        continue;
      }
      try {
        await tombstones.delete(sessionId);
      } catch (error) {
        hidden.add(sessionId);
        warn(ctx, `tombstone cleanup failed for "${sessionId}": ${errorMessage(error)}`);
      }
    }
  })();

  ctx.effect(() => () => ready.then(() => domain?.close()), 'dsh-session-trash: storage');
  ctx.effect(() => patchSessionQuery(ctx, hidden, ready), 'dsh-session-trash: session visibility');
  ctx.effect(() => ctx.on('api-session/added', (summary) => {
    const sessionId = summary?.sessionId;
    if (typeof sessionId === 'string' && hidden.has(sessionId)) {
      // Let the controller finish forwarding the added event first; the client
      // then receives removed after it and keeps the hidden row out.
      queueMicrotask(() => { emitRemoved(ctx, sessionId); });
    }
  }), 'dsh-session-trash: suppress hidden additions');

  let mutationTail = Promise.resolve();
  const serialize = (operation) => {
    const run = mutationTail.then(operation, operation);
    mutationTail = run.then(() => undefined, () => undefined);
    return run;
  };

  const requireDomain = async () => {
    await ready;
    if (domain === undefined) {
      const reason = openError === undefined ? 'storage is not open' : errorMessage(openError);
      throw new RouteError(503, `session trash storage is unavailable: ${reason}`, 'storage-unavailable');
    }
    return domain;
  };

  const routes = {
    list: async () => {
      const trash = (await requireDomain()).table('trash');
      const records = [...trash.entries()]
        .map(([, record]) => record)
        .sort((left, right) => right.deletedAt - left.deletedAt);
      return { body: { ok: true, records } };
    },
    move: async (body) => {
      const sessionId = requireSessionId(body);
      const stop = body.stop === true;
      const opened = await requireDomain();
      const trash = opened.table('trash');
      if (trash.get(sessionId) !== undefined) {
        hidden.add(sessionId);
        return { body: { ok: true, moved: true, already: true } };
      }
      const header = await readHeader(ctx, sessionId);
      if (header === undefined) throw new RouteError(404, 'session not found', 'not-found');
      if (isArchived(ctx, sessionId)) {
        throw new RouteError(409, 'unarchive the session before moving it to the trash', 'archived');
      }
      let stopped = false;
      if (await sessionHasActivity(ctx, sessionId)) {
        if (!stop) return { body: { ok: true, needsStop: true } };
        const stoppedAll = await stopSession(ctx, sessionId);
        if (!stoppedAll) {
          throw new RouteError(409, 'the session activity did not stop in time; try again', 'busy');
        }
        stopped = true;
      }
      let fallbackTitle = sessionId;
      const live = ctx.sessions.get(sessionId);
      if (live !== undefined) {
        const snapshot = ctx.get('sessionTitle')?.get(live);
        if (snapshot?.title !== undefined) fallbackTitle = snapshot.title;
      }
      const cwd = typeof header.cwd === 'string' && header.cwd !== '' && header.cwd.length <= 4096
        ? header.cwd
        : undefined;
      const record = {
        sessionId,
        title: cleanTitle(body.title, fallbackTitle),
        ...(cwd === undefined ? {} : { cwd }),
        deletedAt: Date.now(),
      };
      await trash.put(sessionId, record);
      hidden.add(sessionId);
      emitRemoved(ctx, sessionId);
      return { body: { ok: true, moved: true, record, stopped } };
    },
    restore: async (body) => {
      const sessionId = requireSessionId(body);
      const opened = await requireDomain();
      const trash = opened.table('trash');
      const record = trash.get(sessionId);
      if (record === undefined) {
        throw new RouteError(404, 'session is not in the trash', 'not-in-trash');
      }
      const header = await readHeader(ctx, sessionId);
      if (header === undefined) {
        throw new RouteError(409, 'session data no longer exists; delete this entry instead', 'missing');
      }
      if (isArchived(ctx, sessionId)) {
        try {
          await ctx.workspaceRegistry.unarchiveSession(sessionId);
        } catch (error) {
          throw new RouteError(500, `could not unarchive the session: ${errorMessage(error)}`, 'restore-failed');
        }
      }
      const tombstones = opened.table('tombstones');
      if (tombstones.get(sessionId) !== undefined) await tombstones.delete(sessionId);
      await trash.delete(sessionId);
      hidden.delete(sessionId);
      return { body: { ok: true, restored: true, record } };
    },
    delete: async (body) => {
      const sessionId = requireSessionId(body);
      const opened = await requireDomain();
      await deleteTrashEntry(ctx, opened, hidden, sessionId);
      return { body: { ok: true, deleted: true } };
    },
    empty: async () => {
      const opened = await requireDomain();
      const ids = [...opened.table('trash').keys()];
      let deleted = 0;
      const failed = [];
      for (const sessionId of ids) {
        try {
          await deleteTrashEntry(ctx, opened, hidden, sessionId);
          deleted += 1;
        } catch (error) {
          failed.push({ sessionId, error: errorMessage(error) });
        }
      }
      return { body: { ok: true, deleted, failed } };
    },
  };

  ctx.inject(['webServer'], (webCtx) => {
    const register = (suffix, method, handler) => {
      const path = `${ROUTE_BASE}${suffix}`;
      const routed = method === 'POST' ? (body) => serialize(() => handler(body)) : handler;
      webCtx.effect(
        () => webCtx.webServer.register({
          kind: 'exact',
          path,
          handler: (req, res) => handleRoute(req, res, method, routed),
        }),
        `dsh-session-trash: route ${suffix}`,
      );
    };
    register('/list', 'GET', routes.list);
    register('/move', 'POST', routes.move);
    register('/restore', 'POST', routes.restore);
    register('/delete', 'POST', routes.delete);
    register('/empty', 'POST', routes.empty);
  });
}
