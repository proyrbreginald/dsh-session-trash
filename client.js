/**
 * Session trash Client half.
 *
 * Registers the left-sidebar panel, its count badge, the session menu action,
 * and the running-session confirmation. No Harness Client package is loaded as
 * a module; React and React DOM are the only runtime imports.
 */
window.__ModuleLoader__.load({
  id: 'dsh-session-trash',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'sessionTrash'
    const PANEL_ID = 'session-trash'
    const BASE = '/plugins/dsh-session-trash'
    const STYLE_ID = 'dsh-session-trash-style'

    const zh = {
      panel: '回收站',
      title: '回收站',
      subtitle: '已移入回收站的会话会保留在这里，你可以恢复或永久删除。',
      refresh: '刷新',
      refreshing: '刷新中…',
      emptyTrash: '清空回收站',
      emptyTrashCount: '清空回收站 ({count})',
      loading: '正在加载回收站…',
      loadFailed: '无法加载回收站',
      retry: '重试',
      emptyTitle: '回收站是空的',
      emptyBody: '在会话菜单中选择“移到回收站”，会话就会出现在这里。',
      searchPlaceholder: '搜索回收站',
      searchAria: '搜索回收站中的会话',
      searchClear: '清除搜索',
      searchNoMatches: '没有匹配的会话',
      listAria: '回收站中的会话',
      workspace: '工作区',
      movedAt: '移入时间',
      restore: '恢复',
      restoring: '恢复中…',
      deleteForever: '永久删除',
      deleting: '删除中…',
      restoreAria: '恢复“{title}”',
      deleteAria: '永久删除“{title}”',
      dismiss: '关闭通知',
      untitled: '未命名会话',
      menu: {
        moveToTrash: '移到回收站',
      },
      move: {
        failed: '移到回收站失败',
        runningTitle: '停止会话中的活动？',
        runningBody: '“{title}”仍有运行中或已计划的任务。移到回收站会停止当前任务、后台任务和计划任务；恢复会话不会让它们续跑。',
        stopAndTrash: '停止并移到回收站',
        stopping: '正在停止…',
      },
      toast: {
        moved: '已移到回收站',
        movedAfterStop: '已停止任务并移到回收站',
        undo: '撤销',
        undoFailed: '撤销失败',
      },
      dialog: {
        deleteTitle: '永久删除会话？',
        deleteBody: '将永久删除“{title}”的全部对话记录、文件和工作区记录，并停止仍在运行的任务，且无法恢复。',
        emptyTitle: '清空回收站？',
        emptyBody: '将永久删除回收站中的 {count} 个会话及其全部数据，并停止仍在运行的任务，且无法恢复。',
        emptyConfirm: '清空回收站',
        emptying: '清空中…',
      },
      notice: {
        restored: '已恢复“{title}”',
        restoredAfterStop: '已恢复会话；任务未续跑',
        deleted: '已永久删除“{title}”',
        emptied: '回收站已清空',
        emptiedPartial: '已删除 {deleted} 个会话，{failed} 个失败',
        restoreFailed: '恢复会话失败',
        deleteFailed: '删除会话失败',
        emptyFailed: '清空回收站失败',
        refreshFailed: '刷新回收站失败',
      },
      error: {
        busy: '会话仍在停止，请稍后重试。',
        archived: '已归档的会话需要先取消归档，再移到回收站。',
        missing: '该会话的数据已不存在。',
        storage: '回收站存储当前不可用。',
        notInTrash: '该会话不在回收站中。',
        deleteFailed: '未能完全删除该会话，请稍后重试。',
        restoreFailed: '恢复会话失败，请稍后重试。',
        internal: '服务暂时不可用，请稍后重试。',
        request: '请求无效，请刷新页面后重试。',
        forbidden: '只有本机页面可以管理回收站。',
        withDetail: '操作失败：{detail}',
      },
      cancel: '取消',
      countAria: '回收站中有 {count} 个会话',
    }

    const en = {
      panel: 'Trash',
      title: 'Trash',
      subtitle: 'Sessions moved here stay available until you restore or permanently delete them.',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      emptyTrash: 'Empty trash',
      emptyTrashCount: 'Empty trash ({count})',
      loading: 'Loading trash…',
      loadFailed: 'Couldn’t load the trash',
      retry: 'Retry',
      emptyTitle: 'Trash is empty',
      emptyBody: 'Choose “Move to trash” from a session’s menu and it will appear here.',
      searchPlaceholder: 'Search trash',
      searchAria: 'Search sessions in the trash',
      searchClear: 'Clear search',
      searchNoMatches: 'No matching sessions',
      listAria: 'Sessions in the trash',
      workspace: 'Workspace',
      movedAt: 'Moved',
      restore: 'Restore',
      restoring: 'Restoring…',
      deleteForever: 'Delete permanently',
      deleting: 'Deleting…',
      restoreAria: 'Restore “{title}”',
      deleteAria: 'Permanently delete “{title}”',
      dismiss: 'Dismiss notification',
      untitled: 'Untitled session',
      menu: {
        moveToTrash: 'Move to trash',
      },
      move: {
        failed: 'Couldn’t move to trash',
        runningTitle: 'Stop activity in this session?',
        runningBody: '“{title}” still has running or scheduled tasks. Moving it to the trash stops the current task, background jobs, and scheduled tasks; restoring the session later won’t resume them.',
        stopAndTrash: 'Stop and move to trash',
        stopping: 'Stopping…',
      },
      toast: {
        moved: 'Moved to trash',
        movedAfterStop: 'Stopped the task and moved it to trash',
        undo: 'Undo',
        undoFailed: 'Couldn’t undo',
      },
      dialog: {
        deleteTitle: 'Delete session permanently?',
        deleteBody: 'This permanently deletes all messages, files, and workspace records for “{title}” and stops any running tasks. You can’t undo this.',
        emptyTitle: 'Empty the trash?',
        emptyBody: 'This permanently deletes all {count} sessions in the trash and their data, and stops any running tasks. You can’t undo this.',
        emptyConfirm: 'Empty trash',
        emptying: 'Emptying…',
      },
      notice: {
        restored: 'Restored “{title}”',
        restoredAfterStop: 'Session restored; the task did not resume',
        deleted: 'Permanently deleted “{title}”',
        emptied: 'Trash emptied',
        emptiedPartial: 'Deleted {deleted} sessions; {failed} failed',
        restoreFailed: 'Couldn’t restore the session',
        deleteFailed: 'Couldn’t delete the session',
        emptyFailed: 'Couldn’t empty the trash',
        refreshFailed: 'Couldn’t refresh the trash',
      },
      error: {
        busy: 'The session is still stopping. Try again in a moment.',
        archived: 'Unarchive the session before moving it to the trash.',
        missing: 'This session’s data no longer exists.',
        storage: 'Trash storage is currently unavailable.',
        notInTrash: 'This session is not in the trash.',
        deleteFailed: 'Couldn’t finish deleting the session. Try again.',
        restoreFailed: 'Couldn’t restore the session. Try again.',
        internal: 'The service is temporarily unavailable. Try again.',
        request: 'The request was invalid. Refresh the page and try again.',
        forbidden: 'Only local pages can manage the trash.',
        withDetail: 'Something went wrong: {detail}',
      },
      cancel: 'Cancel',
      countAria: '{count} sessions in the trash',
    }

    const STYLES = `
.dsh-session-trash-page {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 14px;
  line-height: 1.6;
  container-type: inline-size;
}
.dsh-session-trash-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-gutter: stable;
}
.dsh-session-trash-content {
  box-sizing: border-box;
  max-width: calc(960px + 2 * clamp(24px, 4vw, 48px));
  min-height: 100%;
  margin: 0 auto;
  padding: 0 clamp(24px, 4vw, 48px) 48px;
}
.dsh-session-trash-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
  padding-top: 28px;
}
.dsh-session-trash-headingText {
  min-width: 0;
}
.dsh-session-trash-heading h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 500;
  line-height: 28px;
}
.dsh-session-trash-heading h1:focus {
  outline: none;
}
.dsh-session-trash-heading h1:focus-visible {
  border-radius: 4px;
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 4px;
}
[data-platform='darwin'] .dsh-session-trash-heading {
  padding-top: calc(28px + var(--dsh-frame-top-clearance, 0px));
}
.dsh-session-trash-subtitle {
  max-width: 620px;
  margin: 6px 0 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-session-trash-headerActions {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.dsh-session-trash-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-session-trash-button:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dsh-session-trash-button:disabled {
  cursor: default;
  opacity: 0.45;
}
.dsh-session-trash-button-primary {
  border-color: var(--dsw-alias-button-primary-fill);
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}
.dsh-session-trash-button-danger {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-border-l1));
  color: var(--dsw-alias-state-error-primary);
}
.dsh-session-trash-button-ghost {
  border-color: transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
}
@media (hover: hover) {
  .dsh-session-trash-button:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dsh-session-trash-button-primary:hover:not(:disabled) {
    background: var(--dsw-alias-button-primary-hover);
  }
  .dsh-session-trash-button-danger:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover-danger);
  }
}
.dsh-session-trash-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.dsh-session-trash-search {
  box-sizing: border-box;
  flex: 1 1 220px;
  max-width: 360px;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
}
.dsh-session-trash-search::placeholder {
  color: var(--dsw-alias-label-secondary);
  opacity: 0.8;
}
.dsh-session-trash-search::-webkit-search-cancel-button {
  display: none;
}
.dsh-session-trash-search:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}
.dsh-session-trash-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
.dsh-session-trash-noticeDot {
  flex: none;
  width: 6px;
  height: 6px;
  margin-top: 7px;
  border-radius: 50%;
  background: var(--dsw-alias-state-business-primary);
}
.dsh-session-trash-noticeText {
  flex: 1;
  min-width: 0;
}
.dsh-session-trash-noticeClose {
  flex: none;
  padding: 0 2px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 16px;
  line-height: 20px;
  cursor: pointer;
}
.dsh-session-trash-noticeClose:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}
@media (hover: hover) {
  .dsh-session-trash-noticeClose:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-session-trash-notice-success {
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
}
.dsh-session-trash-notice-success .dsh-session-trash-noticeDot {
  background: var(--dsw-alias-state-success-primary);
}
.dsh-session-trash-notice-error {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
}
.dsh-session-trash-notice-error .dsh-session-trash-noticeDot {
  background: var(--dsw-alias-state-error-primary);
}
.dsh-session-trash-notice-warning {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
}
.dsh-session-trash-notice-warning .dsh-session-trash-noticeDot {
  background: var(--dsw-alias-state-warn-primary);
}
.dsh-session-trash-list {
  overflow: hidden;
  margin: 0;
  padding: 0;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-layer-1);
  list-style: none;
}
.dsh-session-trash-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-top: 0.5px solid var(--dsw-alias-border-l3);
}
.dsh-session-trash-row:first-child {
  border-top: 0;
}
@media (hover: hover) {
  .dsh-session-trash-row:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dsh-session-trash-rowIcon {
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);
  color: var(--dsw-alias-state-business-primary);
}
.dsh-session-trash-rowMain {
  flex: 1;
  min-width: 0;
}
.dsh-session-trash-rowTitle {
  overflow: hidden;
  font-size: 14px;
  font-weight: 500;
  line-height: 21px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-session-trash-rowMeta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  margin-top: 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-session-trash-metaItem {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.dsh-session-trash-metaValue {
  overflow: hidden;
  max-width: 240px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-session-trash-rowActions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
}
.dsh-session-trash-rowActions .dsh-session-trash-button {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}
.dsh-session-trash-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  box-sizing: border-box;
  min-height: 280px;
  padding: 48px 24px;
  text-align: center;
}
.dsh-session-trash-stateIcon {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  margin-bottom: 6px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);
  color: var(--dsw-alias-state-business-primary);
}
.dsh-session-trash-stateTitle {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  line-height: 24px;
}
.dsh-session-trash-stateBody {
  max-width: 420px;
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-session-trash-stateError {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-session-trash-spinner {
  display: inline-block;
  width: 18px;
  height: 18px;
  border: 2px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 28%, transparent);
  border-top-color: var(--dsw-alias-state-business-primary);
  border-radius: 50%;
  animation: dsh-session-trash-spin 0.8s linear infinite;
}
.dsh-session-trash-button .dsh-session-trash-spinner {
  width: 14px;
  height: 14px;
  margin-right: 6px;
}
@keyframes dsh-session-trash-spin {
  to { transform: rotate(360deg); }
}
.dsh-session-trash-dialogBackdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--dsw-alias-bg-mask-1);
  backdrop-filter: var(--dsw-mask-blur);
}
.dsh-session-trash-dialog {
  box-sizing: border-box;
  width: min(440px, 100%);
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 24px;
  border: 0;
  border-radius: var(--dsw-radius-panel, 16px);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-prominent);
}
.dsh-session-trash-dialog h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
}
.dsh-session-trash-dialogText {
  margin: 10px 0 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 21px;
  overflow-wrap: anywhere;
}
.dsh-session-trash-dialogError {
  margin: 12px 0 0;
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
.dsh-session-trash-dialogFooter {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}
.dsh-session-trash-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-label-primary-foreground);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
}
.dsh-session-trash-badge:not([data-wide]) {
  min-width: 14px;
  height: 14px;
  padding: 0 3px;
  border-radius: 7px;
  font-size: 10px;
  line-height: 14px;
}
@container (max-width: 640px) {
  .dsh-session-trash-content {
    padding-inline: 16px;
  }
  .dsh-session-trash-heading {
    padding-top: 20px;
  }
  .dsh-session-trash-row {
    flex-wrap: wrap;
    align-items: flex-start;
  }
  .dsh-session-trash-rowActions {
    width: 100%;
    padding-left: 48px;
    justify-content: flex-start;
  }
  .dsh-session-trash-search {
    max-width: none;
  }
  .dsh-session-trash-metaValue {
    max-width: 180px;
  }
}
@container (max-width: 420px) {
  .dsh-session-trash-heading {
    padding-top: 20px;
  }
  .dsh-session-trash-rowActions {
    padding-left: 0;
  }
}
@media (pointer: coarse) {
  .dsh-session-trash-search {
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-session-trash-spinner {
    animation: none;
  }
}
`

    /**
     * The locale service stores one flat `Record<string, string>` per
     * language. Keep the source dictionaries grouped for readability, then
     * flatten them before registration so keys such as `menu.moveToTrash`
     * resolve instead of falling back to the raw key.
     */
    function flattenDictionary(dictionary, prefix = '', target = {}) {
      for (const [key, value] of Object.entries(dictionary)) {
        const path = prefix === '' ? key : `${prefix}.${key}`
        if (typeof value === 'string') {
          target[path] = value
        } else if (value !== null && typeof value === 'object') {
          flattenDictionary(value, path, target)
        }
      }
      return target
    }

    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set: (next) => {
          if (Object.is(next, value)) return
          value = next
          for (const listener of [...listeners]) listener()
        },
      }
    }

    const trashStore = createStore({ phase: 'idle', records: [], error: null })
    const moveRequestStore = createStore(null)
    let refreshSequence = 0

    function setRecords(records) {
      const current = trashStore.getSnapshot()
      trashStore.set({ ...current, phase: 'ready', records, error: null })
    }

    function addRecord(record) {
      if (record === null || typeof record !== 'object' || typeof record.sessionId !== 'string') return
      const current = trashStore.getSnapshot()
      const records = [record, ...current.records.filter(item => item.sessionId !== record.sessionId)]
        .sort((left, right) => (right.deletedAt ?? 0) - (left.deletedAt ?? 0))
      trashStore.set({ ...current, phase: 'ready', records, error: null })
    }

    function removeRecord(sessionId) {
      const current = trashStore.getSnapshot()
      const records = current.records.filter(item => item.sessionId !== sessionId)
      if (records.length === current.records.length) return
      trashStore.set({ ...current, phase: 'ready', records, error: null })
    }

    function findRecord(sessionId) {
      return trashStore.getSnapshot().records.find(item => item.sessionId === sessionId)
    }

    async function api(path, options = {}) {
      const init = {
        method: options.method ?? 'GET',
        credentials: 'same-origin',
        headers: {
          accept: 'application/json',
          'x-dsh-session-trash': '1',
        },
      }
      if (options.body !== undefined) {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(options.body)
      }
      const response = await fetch(`${BASE}${path}`, init)
      let data = {}
      try {
        data = await response.json()
      } catch {
        data = {}
      }
      if (!response.ok || data.ok !== true) {
        const message = typeof data.error === 'string' && data.error !== ''
          ? data.error
          : `HTTP ${response.status}`
        const error = new Error(message)
        error.code = data.code
        error.status = response.status
        throw error
      }
      return data
    }

    async function refreshTrash() {
      const sequence = ++refreshSequence
      const current = trashStore.getSnapshot()
      if (current.phase === 'idle' || (current.phase === 'error' && current.records.length === 0)) {
        trashStore.set({ ...current, phase: 'loading', error: null })
      }
      try {
        const data = await api('/list')
        if (sequence !== refreshSequence) return
        trashStore.set({
          phase: 'ready',
          records: Array.isArray(data.records) ? data.records : [],
          error: null,
        })
      } catch (error) {
        if (sequence !== refreshSequence) return
        trashStore.set({
          ...trashStore.getSnapshot(),
          phase: 'error',
          error: error instanceof Error ? error.message : String(error),
        })
        throw error
      }
    }

    function describeError(error, fallbackKey, t) {
      const code = error !== null && typeof error === 'object' ? error.code : undefined
      const knownKeys = {
        busy: 'error.busy',
        archived: 'error.archived',
        missing: 'error.missing',
        'not-found': 'error.missing',
        'storage-unavailable': 'error.storage',
        'not-in-trash': 'error.notInTrash',
        'delete-failed': 'error.deleteFailed',
        'restore-failed': 'error.restoreFailed',
        internal: 'error.internal',
        'bad-request': 'error.request',
        'bad-json': 'error.request',
        'too-large': 'error.request',
        'content-type': 'error.request',
        method: 'error.request',
        forbidden: 'error.forbidden',
      }
      const key = typeof code === 'string' ? knownKeys[code] : undefined
      if (key !== undefined) return t(key)
      const detail = error !== null && typeof error === 'object' && typeof error.message === 'string'
        ? error.message
        : ''
      return detail === '' ? t(fallbackKey) : t('error.withDetail', { detail })
    }

    function formatDateTime(milliseconds) {
      const date = new Date(milliseconds)
      try {
        return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
      } catch {
        return date.toLocaleString()
      }
    }

    function workspaceName(cwd) {
      if (typeof cwd !== 'string' || cwd.trim() === '') return ''
      const parts = cwd.split(/[\\/]+/).filter(Boolean)
      return parts.length === 0 ? cwd : parts[parts.length - 1]
    }

    function TrashGlyph({ size = 16, scaled = false }) {
      const stroke = {
        stroke: 'currentColor',
        strokeWidth: 1,
        ...(scaled ? {} : { vectorEffect: 'non-scaling-stroke' }),
      }
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
      },
      h('path', { ...stroke, d: 'M1.28149 3.88831H14.7187' }),
      h('path', {
        ...stroke,
        d: 'M5.41602 3.88833V2.47962C5.41602 2.29282 5.52492 2.11366 5.71876 1.98157C5.9126 1.84948 6.17551 1.77527 6.44964 1.77527H9.55053C9.82466 1.77527 10.0876 1.84948 10.2814 1.98157C10.4753 2.11366 10.5842 2.29282 10.5842 2.47962V3.88833',
      }),
      h('path', {
        ...stroke,
        d: 'M2.57349 3.88831L3.19366 13.2943C3.21937 13.5502 3.33952 13.7872 3.53065 13.9593C3.72178 14.1313 3.97016 14.2259 4.22729 14.2246H11.7728C12.0299 14.2259 12.2783 14.1313 12.4694 13.9593C12.6605 13.7872 12.7807 13.5502 12.8064 13.2943L13.4266 3.88831',
      }),
      h('path', { ...stroke, d: 'M6.44946 6.98926V11.1238' }),
      h('path', { ...stroke, d: 'M9.55054 6.98926V11.1238' }))
    }

    function Dialog({
      titleId,
      title,
      children,
      footer,
      onClose,
      busy,
    }) {
      const dialogRef = useRef(null)
      const closeRef = useRef(onClose)
      const busyRef = useRef(busy)
      closeRef.current = onClose
      busyRef.current = busy

      useEffect(() => {
        const previous = document.activeElement
        const node = dialogRef.current
        const focusable = () => {
          if (node === null) return []
          return [...node.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          )].filter(element => !element.hasAttribute('aria-hidden'))
        }
        const initial = node?.querySelector('[data-autofocus]') ?? focusable()[0] ?? node
        if (initial && typeof initial.focus === 'function') initial.focus()
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            if (busyRef.current) return
            event.preventDefault()
            closeRef.current()
            return
          }
          if (event.key !== 'Tab') return
          const items = focusable()
          if (items.length === 0) {
            event.preventDefault()
            return
          }
          const first = items[0]
          const last = items[items.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('keydown', onKeyDown)
          if (previous && previous.isConnected && !previous.disabled && typeof previous.focus === 'function') {
            previous.focus()
          }
        }
      }, [])

      const node = h('div', {
        className: 'dsh-session-trash-dialogBackdrop',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget && !busy) onClose()
        },
      },
      h('div', {
        ref: dialogRef,
        className: 'dsh-session-trash-dialog',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
        tabIndex: -1,
      },
      h('h2', { id: titleId }, title),
      children,
      h('div', { className: 'dsh-session-trash-dialogFooter' }, footer)))

      // The overlay slot lives inside the frame's z-index:20 layer. Rendering
      // the dialog into the document body lets it cover the mobile drawer mask
      // and sidebar (z-index 70/71) as the host Modal does.
      if (typeof document !== 'undefined' && ReactDOM && typeof ReactDOM.createPortal === 'function') {
        return ReactDOM.createPortal(node, document.body)
      }
      return node
    }

    function TrashPage({ useTrash, actions, t }) {
      const snapshot = useTrash(state => state)
      const { records, phase, error } = snapshot
      const [query, setQuery] = useState('')
      const [refreshing, setRefreshing] = useState(false)
      const [notice, setNotice] = useState(null)
      const [busy, setBusy] = useState(null)
      const [pendingDelete, setPendingDelete] = useState(null)
      const [confirmEmpty, setConfirmEmpty] = useState(false)
      const [confirming, setConfirming] = useState(false)
      const [modalError, setModalError] = useState(null)
      const headingRef = useRef(null)
      const [focusRequest, setFocusRequest] = useState(0)

      const refresh = useCallback(async (showNotice = false) => {
        setRefreshing(true)
        if (showNotice) setNotice(null)
        try {
          await actions.refresh()
        } catch (failure) {
          setNotice({ tone: 'error', text: describeError(failure, 'notice.refreshFailed', t) })
        } finally {
          setRefreshing(false)
        }
      }, [actions, t])

      useEffect(() => {
        void refresh(false)
      }, [refresh])

      useEffect(() => {
        if (notice === null || notice.tone !== 'success') return undefined
        const timer = window.setTimeout(() => setNotice(null), 4500)
        return () => { window.clearTimeout(timer) }
      }, [notice])

      useEffect(() => {
        if (focusRequest === 0) return
        headingRef.current?.focus()
      }, [focusRequest])

      const requestHeadingFocus = () => setFocusRequest(value => value + 1)

      const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase()
        if (needle === '') return records
        return records.filter((record) => {
          const title = typeof record.title === 'string' ? record.title.toLowerCase() : ''
          const cwd = typeof record.cwd === 'string' ? record.cwd.toLowerCase() : ''
          return title.includes(needle) || cwd.includes(needle)
        })
      }, [records, query])

      const handleRestore = async (record) => {
        if (busy !== null || confirming) return
        setBusy({ kind: 'restore', id: record.sessionId })
        setNotice(null)
        try {
          await actions.restore(record.sessionId)
          setNotice({ tone: 'success', text: t('notice.restored', { title: record.title }) })
          requestHeadingFocus()
        } catch (failure) {
          setNotice({ tone: 'error', text: describeError(failure, 'notice.restoreFailed', t) })
          if (failure?.code === 'not-in-trash') {
            void refreshTrash().catch(() => {})
          }
        } finally {
          setBusy(null)
        }
      }

      const openDelete = (record) => {
        if (busy !== null || confirming) return
        setModalError(null)
        setPendingDelete(record)
      }

      const closeDelete = () => {
        if (confirming) return
        setPendingDelete(null)
        setModalError(null)
      }

      const confirmDelete = async () => {
        if (pendingDelete === null || confirming) return
        setConfirming(true)
        setModalError(null)
        try {
          await actions.deleteForever(pendingDelete.sessionId)
          setPendingDelete(null)
          setNotice({ tone: 'success', text: t('notice.deleted', { title: pendingDelete.title }) })
          requestHeadingFocus()
        } catch (failure) {
          if (failure?.code === 'not-in-trash') {
            setPendingDelete(null)
            setNotice({ tone: 'error', text: describeError(failure, 'notice.deleteFailed', t) })
            requestHeadingFocus()
            void refreshTrash().catch(() => {})
          } else {
            setModalError(describeError(failure, 'notice.deleteFailed', t))
          }
        } finally {
          setConfirming(false)
        }
      }

      const openEmpty = () => {
        if (records.length === 0 || busy !== null) return
        setModalError(null)
        setConfirmEmpty(true)
      }

      const closeEmpty = () => {
        if (confirming) return
        setConfirmEmpty(false)
        setModalError(null)
      }

      const confirmEmptyTrash = async () => {
        if (confirming) return
        setConfirming(true)
        setModalError(null)
        try {
          const result = await actions.empty()
          setConfirmEmpty(false)
          if (result.failed.length > 0) {
            setNotice({
              tone: 'warning',
              text: t('notice.emptiedPartial', { deleted: result.deleted, failed: result.failed.length }),
            })
          } else {
            setNotice({ tone: 'success', text: t('notice.emptied') })
          }
          requestHeadingFocus()
        } catch (failure) {
          setModalError(describeError(failure, 'notice.emptyFailed', t))
        } finally {
          setConfirming(false)
        }
      }

      const header = h('div', { className: 'dsh-session-trash-heading' },
        h('div', { className: 'dsh-session-trash-headingText' },
          h('h1', { ref: headingRef, tabIndex: -1 }, t('title')),
          h('p', { className: 'dsh-session-trash-subtitle' }, t('subtitle'))),
        h('div', { className: 'dsh-session-trash-headerActions' },
          h('button', {
            type: 'button',
            className: 'dsh-session-trash-button',
            'aria-busy': refreshing || undefined,
            disabled: refreshing || phase === 'loading',
            onClick: () => { void refresh(true) },
          }, refreshing ? t('refreshing') : t('refresh')),
          h('button', {
            type: 'button',
            className: 'dsh-session-trash-button dsh-session-trash-button-danger',
            disabled: records.length === 0 || busy !== null || confirming,
            onClick: openEmpty,
          }, records.length === 0 ? t('emptyTrash') : t('emptyTrashCount', { count: records.length }))))

      const noticeNode = notice === null
        ? null
        : h('div', {
          className: `dsh-session-trash-notice dsh-session-trash-notice-${notice.tone}`,
          role: notice.tone === 'error' ? 'alert' : 'status',
        },
        h('span', { className: 'dsh-session-trash-noticeDot', 'aria-hidden': true }),
        h('span', { className: 'dsh-session-trash-noticeText' }, notice.text),
        h('button', {
          type: 'button',
          className: 'dsh-session-trash-noticeClose',
          'aria-label': t('dismiss'),
          onClick: () => setNotice(null),
        }, '×'))

      const staleError = error === null || notice !== null
        ? null
        : h('div', { className: 'dsh-session-trash-notice dsh-session-trash-notice-warning', role: 'status' },
          h('span', { className: 'dsh-session-trash-noticeDot', 'aria-hidden': true }),
          h('span', null, t('error.withDetail', { detail: error })))

      const toolbar = records.length === 0
        ? null
        : h('div', { className: 'dsh-session-trash-toolbar' },
          h('input', {
            type: 'search',
            className: 'dsh-session-trash-search',
            value: query,
            onChange: (event) => setQuery(event.target.value),
            placeholder: t('searchPlaceholder'),
            'aria-label': t('searchAria'),
          }),
          query === ''
            ? null
            : h('button', {
              type: 'button',
              className: 'dsh-session-trash-button dsh-session-trash-button-ghost',
              onClick: () => setQuery(''),
            }, t('searchClear')))

      let body
      if (phase === 'loading' && records.length === 0) {
        body = h('div', { className: 'dsh-session-trash-state', role: 'status' },
          h('span', { className: 'dsh-session-trash-spinner', 'aria-hidden': true }),
          h('p', { className: 'dsh-session-trash-stateBody' }, t('loading')))
      } else if (phase === 'error' && records.length === 0) {
        body = h('div', { className: 'dsh-session-trash-state' },
          h('h2', { className: 'dsh-session-trash-stateTitle' }, t('loadFailed')),
          h('p', { className: 'dsh-session-trash-stateBody dsh-session-trash-stateError' },
            error === null ? t('notice.refreshFailed') : t('error.withDetail', { detail: error })),
          h('button', {
            type: 'button',
            className: 'dsh-session-trash-button dsh-session-trash-button-primary',
            disabled: refreshing,
            onClick: () => { void refresh(true) },
          }, t('retry')))
      } else if (records.length === 0) {
        body = h('div', { className: 'dsh-session-trash-state' },
          h('div', { className: 'dsh-session-trash-stateIcon', 'aria-hidden': true },
            h(TrashGlyph, { size: 34, scaled: true })),
          h('h2', { className: 'dsh-session-trash-stateTitle' }, t('emptyTitle')),
          h('p', { className: 'dsh-session-trash-stateBody' }, t('emptyBody')))
      } else if (filtered.length === 0) {
        body = h('div', { className: 'dsh-session-trash-state' },
          h('p', { className: 'dsh-session-trash-stateBody' }, t('searchNoMatches')))
      } else {
        body = h('ul', { className: 'dsh-session-trash-list', 'aria-label': t('listAria') },
          filtered.map((record) => {
            const working = busy !== null && busy.id === record.sessionId
            const label = workspaceName(record.cwd)
            const sessionTitle = record.title || t('untitled')
            return h('li', { key: record.sessionId, className: 'dsh-session-trash-row' },
              h('span', { className: 'dsh-session-trash-rowIcon', 'aria-hidden': true },
                h(TrashGlyph, { size: 18 })),
              h('div', { className: 'dsh-session-trash-rowMain' },
                h('div', { className: 'dsh-session-trash-rowTitle', title: sessionTitle }, sessionTitle),
                h('div', { className: 'dsh-session-trash-rowMeta' },
                  label === ''
                    ? null
                    : h('span', { className: 'dsh-session-trash-metaItem', title: record.cwd },
                      h('span', null, t('workspace')),
                      h('span', { className: 'dsh-session-trash-metaValue' }, label)),
                  h('span', { className: 'dsh-session-trash-metaItem' },
                    h('span', null, t('movedAt')),
                    h('time', { dateTime: new Date(record.deletedAt).toISOString() },
                      formatDateTime(record.deletedAt))))),
              h('div', { className: 'dsh-session-trash-rowActions' },
                h('button', {
                  type: 'button',
                  className: 'dsh-session-trash-button',
                  'aria-label': t('restoreAria', { title: sessionTitle }),
                  disabled: busy !== null || confirming,
                  onClick: () => { void handleRestore(record) },
                }, working && busy.kind === 'restore' ? t('restoring') : t('restore')),
                h('button', {
                  type: 'button',
                  className: 'dsh-session-trash-button dsh-session-trash-button-danger',
                  'aria-label': t('deleteAria', { title: sessionTitle }),
                  disabled: busy !== null || confirming,
                  onClick: () => openDelete(record),
                }, t('deleteForever'))))
          }))
      }

      return h('div', { className: 'dsh-session-trash-page' },
        h('div', { className: 'dsh-session-trash-scroll' },
          h('div', { className: 'dsh-session-trash-content' },
            header,
            noticeNode,
            staleError,
            toolbar,
            body)),
        pendingDelete === null
          ? null
          : h(Dialog, {
            titleId: 'dsh-session-trash-delete-title',
            title: t('dialog.deleteTitle'),
            onClose: closeDelete,
            busy: confirming,
            footer: [
              h('button', {
                key: 'cancel',
                type: 'button',
                className: 'dsh-session-trash-button',
                disabled: confirming,
                'data-autofocus': '',
                onClick: closeDelete,
              }, t('cancel')),
              h('button', {
                key: 'delete',
                type: 'button',
                className: 'dsh-session-trash-button dsh-session-trash-button-danger',
                disabled: confirming,
                onClick: () => { void confirmDelete() },
              }, confirming
                ? [h('span', { key: 'spinner', className: 'dsh-session-trash-spinner', 'aria-hidden': true }), t('deleting')]
                : t('deleteForever')),
            ],
          },
          h('p', { className: 'dsh-session-trash-dialogText' },
            t('dialog.deleteBody', { title: pendingDelete.title || t('untitled') })),
          modalError === null
            ? null
            : h('p', { className: 'dsh-session-trash-dialogError', role: 'alert' }, modalError)),
        confirmEmpty
          ? h(Dialog, {
            titleId: 'dsh-session-trash-empty-title',
            title: t('dialog.emptyTitle'),
            onClose: closeEmpty,
            busy: confirming,
            footer: [
              h('button', {
                key: 'cancel',
                type: 'button',
                className: 'dsh-session-trash-button',
                disabled: confirming,
                'data-autofocus': '',
                onClick: closeEmpty,
              }, t('cancel')),
              h('button', {
                key: 'empty',
                type: 'button',
                className: 'dsh-session-trash-button dsh-session-trash-button-danger',
                disabled: confirming,
                onClick: () => { void confirmEmptyTrash() },
              }, confirming
                ? [h('span', { key: 'spinner', className: 'dsh-session-trash-spinner', 'aria-hidden': true }), t('dialog.emptying')]
                : t('dialog.emptyConfirm')),
            ],
          },
          h('p', { className: 'dsh-session-trash-dialogText' },
            t('dialog.emptyBody', { count: records.length })),
          modalError === null
            ? null
            : h('p', { className: 'dsh-session-trash-dialogError', role: 'alert' }, modalError))
          : null)
    }

    function MoveConfirmDialog({ usePending, actions, t }) {
      const pending = usePending(state => state)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const pendingId = pending === null ? null : pending.sessionId

      useEffect(() => {
        setBusy(false)
        setError(null)
      }, [pendingId])

      if (pending === null) return null

      const cancel = () => {
        if (!busy) actions.cancel()
      }
      const confirm = async () => {
        if (busy) return
        setBusy(true)
        setError(null)
        try {
          await actions.confirm()
        } catch (failure) {
          setError(describeError(failure, 'move.failed', t))
          setBusy(false)
        }
      }

      return h(Dialog, {
        titleId: 'dsh-session-trash-move-title',
        title: t('move.runningTitle'),
        onClose: cancel,
        busy,
        footer: [
          h('button', {
            key: 'cancel',
            type: 'button',
            className: 'dsh-session-trash-button',
            disabled: busy,
            'data-autofocus': '',
            onClick: cancel,
          }, t('cancel')),
          h('button', {
            key: 'confirm',
            type: 'button',
            className: 'dsh-session-trash-button dsh-session-trash-button-primary',
            disabled: busy,
            onClick: () => { void confirm() },
          }, busy ? t('move.stopping') : t('move.stopAndTrash')),
        ],
      },
      h('p', { className: 'dsh-session-trash-dialogText' },
        t('move.runningBody', { title: pending.title || t('untitled') })),
      error === null
        ? null
        : h('p', { className: 'dsh-session-trash-dialogError', role: 'alert' }, error))
    }

    function TrashNavIcon({ size }) {
      return h(TrashGlyph, { size })
    }

    function TrashNavCount({ useTrash, wide, t }) {
      const count = useTrash(state => state.records.length)
      if (count === 0) return null
      const shown = count > 99 ? '99+' : String(count)
      // The host button labels itself and points aria-describedby at this
      // trailing container, so keep the sentence as an accessible label rather
      // than as text that can surface inside the visual pill.
      return h('span', {
        className: 'dsh-session-trash-badge',
        'data-wide': wide ? '' : undefined,
        role: 'img',
        'aria-label': t('countAria', { count }),
      },
      h('span', { 'aria-hidden': true }, shown))
    }

    function apply(ctx) {
      ctx.effect(
        () => ctx.locale.register(NS, { zh: flattenDictionary(zh), en: flattenDictionary(en) }),
        'dsh-session-trash: dictionaries',
      )
      const t = ctx.locale.bind(NS)

      ctx.effect(() => {
        if (typeof document === 'undefined') return () => {}
        const existing = document.getElementById(STYLE_ID)
        if (existing !== null) existing.remove()
        const style = document.createElement('style')
        style.id = STYLE_ID
        style.textContent = STYLES
        document.head.appendChild(style)
        return () => { style.remove() }
      }, 'dsh-session-trash: styles')

      const notify = (text, success, action) => {
        try {
          ctx.contextMenus.notify(text, success, action)
        } catch (error) {
          console.warn('[dsh-session-trash] notification failed', error)
        }
      }

      const refreshSessions = () => {
        try {
          const sessions = ctx.get('sessions')
          return sessions !== undefined && typeof sessions.refresh === 'function'
            ? sessions.refresh()
            : Promise.resolve()
        } catch (error) {
          return Promise.reject(error)
        }
      }

      const settleLists = async () => {
        await Promise.allSettled([refreshTrash().catch(() => {}), refreshSessions()])
      }

      const finishMove = async (sessionId, title, stopped) => {
        await settleLists()
        notify(t(stopped ? 'toast.movedAfterStop' : 'toast.moved'), true, {
          label: t('toast.undo'),
          run: async () => {
            const result = await api('/restore', { method: 'POST', body: { sessionId } })
            removeRecord(sessionId)
            await settleLists()
            notify(t(stopped ? 'notice.restoredAfterStop' : 'notice.restored', {
              title: result.record?.title ?? title,
            }), true)
          },
          failureLabel: t('toast.undoFailed'),
        })
      }

      const attemptMove = async (sessionId, title) => {
        const sessionTitle = typeof title === 'string' && title.trim() !== '' ? title.trim() : t('untitled')
        const result = await api('/move', {
          method: 'POST',
          body: { sessionId, title: sessionTitle, stop: false },
        })
        if (result.needsStop === true) {
          moveRequestStore.set({ sessionId, title: sessionTitle })
          return
        }
        if (result.record !== undefined) addRecord(result.record)
        await finishMove(sessionId, sessionTitle, result.stopped === true)
      }

      const confirmMove = async () => {
        const pending = moveRequestStore.getSnapshot()
        if (pending === null) return
        const result = await api('/move', {
          method: 'POST',
          body: { sessionId: pending.sessionId, title: pending.title, stop: true },
        })
        if (result.needsStop === true) {
          const error = new Error('the session is still running')
          error.code = 'busy'
          throw error
        }
        if (result.record !== undefined) addRecord(result.record)
        moveRequestStore.set(null)
        await finishMove(pending.sessionId, pending.title, result.stopped === true)
      }

      const actions = {
        refresh: async () => { await refreshTrash() },
        restore: async (sessionId) => {
          const record = findRecord(sessionId)
          const result = await api('/restore', { method: 'POST', body: { sessionId } })
          removeRecord(sessionId)
          await settleLists()
          return result.record ?? record
        },
        deleteForever: async (sessionId) => {
          const result = await api('/delete', { method: 'POST', body: { sessionId } })
          removeRecord(sessionId)
          await settleLists()
          return result
        },
        empty: async () => {
          const result = await api('/empty', { method: 'POST', body: {} })
          const failed = Array.isArray(result.failed) ? result.failed : []
          const failedIds = new Set(failed.map(item => item.sessionId))
          if (failedIds.size > 0) {
            setRecords(trashStore.getSnapshot().records.filter(item => failedIds.has(item.sessionId)))
          } else {
            setRecords([])
          }
          await settleLists()
          return { deleted: typeof result.deleted === 'number' ? result.deleted : 0, failed }
        },
      }

      ctx.effect(() => ctx.contextMenus.register({
        id: 'session-trash.move',
        target: 'session',
        order: 550,
        observe: () => [ctx.locale, ctx.workspaces.list],
        resolve: ({ sessionId, displayTitle }) => {
          if (ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(sessionId)) return []
          return [{
            id: 'move-to-trash',
            label: t('menu.moveToTrash'),
            icon: { key: 'session-trash.trash' },
            separatorBefore: true,
            failureLabel: t('move.failed'),
            run: () => attemptMove(sessionId, displayTitle),
          }]
        },
      }), 'dsh-session-trash: session menu')

      ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
        name: 'contextMenu.icon',
        key: 'session-trash.trash',
      }, () => h(TrashGlyph, { size: 14 })))

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
        inject: () => ({ hooks: { trash: trashStore }, actions }),
      }, TrashPage))

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 30,
        locale: NS,
        label: () => t('panel'),
      }, TrashNavIcon))

      ctx.slots.inject('sidebar.panellist.trailing', () => ctx.slots.register({
        name: 'sidebar.panellist.trailing',
        id: PANEL_ID,
        locale: NS,
        inject: () => ({ hooks: { trash: trashStore } }),
      }, TrashNavCount))

      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'dsh-session-trash-move',
        order: 100,
        locale: NS,
        inject: () => ({
          hooks: { pending: moveRequestStore },
          actions: {
            confirm: confirmMove,
            cancel: () => { moveRequestStore.set(null) },
          },
        }),
      }, MoveConfirmDialog))

      void refreshTrash().catch(() => {})

      if (typeof window !== 'undefined') {
        const onFocus = () => { void refreshTrash().catch(() => {}) }
        window.addEventListener('focus', onFocus)
        ctx.effect(() => () => window.removeEventListener('focus', onFocus), 'dsh-session-trash: focus refresh')
      }
    }

    return {
      inject: ['slots', 'locale', 'contextMenus', 'sessions', 'workspaces'],
      apply,
    }
  },
})
