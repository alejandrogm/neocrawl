import { exportCsvName } from './csv'
import { buildDupIndex } from './duplicates'
import { TABS, viewRows } from './tabs'
import { crawlIdForPath, cycleTab, toCrawlConfig, useStore } from '../store'
import { setArchitecture } from './ui-flags'
import type { CrawlSnapshot } from '../types'

let exporting = false
let saving = false
let opening = false

function showError(err: unknown, fallback: string, id?: string): void {
  const msg = err instanceof Error && err.message ? err.message : fallback
  useStore.getState().setError(msg, id)
}

function activeId(): string {
  return useStore.getState().activeId
}

export async function startCrawl(): Promise<void> {
  const state = useStore.getState()
  const id = state.activeId
  const crawl = state.crawls[id]
  if (!crawl || crawl.status === 'running' || crawl.status === 'paused' || !crawl.url.trim()) return
  state.setError(null, id)
  state.resetCrawl(id)
  state.setView('reports', id)
  setArchitecture(false)
  state.setStatus('running', id)
  try {
    await window.neocrawl.start(id, toCrawlConfig(crawl.url.trim(), state.settings))
  } catch (err) {
    useStore.getState().setStatus('idle', id)
    showError(err, 'Could not start crawl', id)
    return
  }
  try {
    const lib = await window.neocrawl.listCrawls()
    const hit = lib.open.find((o) => o.crawlId === id)
    if (hit) useStore.getState().setFilePath(hit.path, id)
  } catch {
    // filePath is only for library focus-instead-of-reopen.
  }
}

export async function pauseCrawl(): Promise<void> {
  const id = activeId()
  try {
    await window.neocrawl.pause(id)
    useStore.getState().setStatus('paused', id)
  } catch (err) {
    showError(err, 'Could not pause crawl', id)
  }
}

export async function fix429(): Promise<void> {
  const state = useStore.getState()
  const id = state.activeId
  const crawl = state.crawls[id]
  if (!crawl) return
  const live = crawl.status === 'running' || crawl.status === 'paused'
  try {
    await window.neocrawl.fix429(id)
  } catch (err) {
    showError(err, 'Could not apply 429 fix', id)
    return
  }
  if (live) useStore.getState().setStatus('paused', id)
  const next = { ...state.settings, concurrency: 1 }
  try {
    await window.neocrawl.setSettings(next)
    useStore.getState().setSettings(next)
  } catch (err) {
    showError(err, 'Could not update settings', id)
    return
  }
  useStore.getState().setError(
    live
      ? 'Paused to clear 429s. Concurrency is now 1 — resume when the host recovers.'
      : 'Concurrency is now 1 for the next crawl.',
    id
  )
}

export async function resumeCrawl(): Promise<void> {
  const id = activeId()
  try {
    await window.neocrawl.resume(id)
    useStore.getState().setStatus('running', id)
  } catch (err) {
    showError(err, 'Could not resume crawl', id)
  }
}

export async function stopCrawl(): Promise<void> {
  const state = useStore.getState()
  const id = state.activeId
  const crawl = state.crawls[id]
  if (!crawl || (crawl.status !== 'running' && crawl.status !== 'paused')) return
  try {
    await window.neocrawl.stop(id)
  } catch (err) {
    showError(err, 'Could not stop crawl', id)
  }
}

export async function clearCrawl(): Promise<void> {
  const id = activeId()
  try {
    await window.neocrawl.clear(id)
    const { resetCrawl, setStatus } = useStore.getState()
    resetCrawl(id)
    setStatus('idle', id)
  } catch (err) {
    showError(err, 'Could not clear crawl', id)
  }
}

export function focusSearch(): void {
  document.getElementById('crawl-search')?.focus()
}

export function openSettings(): void {
  useStore.getState().setSettingsOpen(true)
}

export async function exportCurrentView(): Promise<void> {
  if (exporting) return
  const state = useStore.getState()
  const id = state.activeId
  const crawl = state.crawls[id]
  if (!crawl) return
  const { rows, tab, filter, search, sortKey, sortDir } = crawl
  const field = TABS[tab].dupField
  const dups = field
    ? buildDupIndex(
        rows.filter((row) => TABS[tab].pred(row)),
        field
      )
    : new Map<string, string[]>()
  const visible = viewRows(rows, tab, filter, search, sortKey, sortDir, dups)
  if (visible.length === 0) return
  exporting = true
  state.setError(null, id)
  try {
    await window.neocrawl.exportCsv(
      visible,
      TABS[tab].columns.map((c) => c.key),
      exportCsvName(tab, filter)
    )
  } catch (err) {
    showError(err, 'Could not export CSV', id)
  } finally {
    exporting = false
  }
}

function applySnapshot(id: string, snap: CrawlSnapshot, filePath: string | null): void {
  const { setRows, setUrl, setStatus, setProgress, setSelectedUrl, setView, setFilePath, setError, focusTab } =
    useStore.getState()
  setSelectedUrl(null, id)
  setRows(snap.rows, id)
  setUrl(snap.config.startUrl, id)
  setStatus(snap.rows.length ? 'done' : 'idle', id)
  setProgress(
    {
      crawled: snap.rows.length,
      queued: 0,
      total: snap.rows.length,
      rate: 0
    },
    id
  )
  setFilePath(filePath, id)
  setError(null, id)
  focusTab(id)
  setView('reports', id)
  setArchitecture(false)
}

export async function saveCrawl(): Promise<void> {
  if (saving) return
  const id = activeId()
  saving = true
  useStore.getState().setError(null, id)
  try {
    await window.neocrawl.saveCrawl(id)
  } catch (err) {
    showError(err, 'Could not save crawl', id)
  } finally {
    saving = false
  }
}

export async function openCrawl(): Promise<void> {
  if (opening) return
  const id = activeId()
  opening = true
  useStore.getState().setError(null, id)
  try {
    const snap = await window.neocrawl.openCrawl(id)
    if (!snap) return
    let filePath: string | null = null
    try {
      const lib = await window.neocrawl.listCrawls()
      filePath = lib.open.find((o) => o.crawlId === id)?.path ?? null
    } catch {
      // Snapshot is already applied; path is only for focus-instead-of-reopen.
    }
    applySnapshot(id, snap, filePath)
  } catch (err) {
    showError(err, 'Could not open crawl', id)
  } finally {
    opening = false
  }
}

export async function openCrawlPath(path: string): Promise<void> {
  const existing = crawlIdForPath(path)
  if (existing) {
    const { focusTab, setView } = useStore.getState()
    focusTab(existing)
    setView('reports', existing)
    setArchitecture(false)
    return
  }
  try {
    const lib = await window.neocrawl.listCrawls()
    const hit = lib.open.find((o) => o.path === path)
    if (hit && useStore.getState().crawls[hit.crawlId]) {
      const { focusTab, setView } = useStore.getState()
      focusTab(hit.crawlId)
      setView('reports', hit.crawlId)
      setArchitecture(false)
      return
    }
  } catch {
    // Fall through and try opening; a list failure shouldn't block the library.
  }
  if (opening) return
  opening = true
  const { order, crawls, addTab } = useStore.getState()
  const onlyId = order.length === 1 ? order[0] : undefined
  const only = onlyId ? crawls[onlyId] : undefined
  // One idle tab (the startup library) should become the crawl, not sit
  // empty next to a newly minted tab.
  const reuse =
    Boolean(onlyId) && only != null && only.status !== 'running' && only.status !== 'paused'
  const id = reuse && onlyId ? onlyId : addTab()
  useStore.getState().setError(null, id)
  try {
    applySnapshot(id, await window.neocrawl.openCrawlPath(id, path), path)
  } catch (err) {
    if (!reuse) {
      try {
        await window.neocrawl.close(id)
      } catch {
        // Slice is going away regardless.
      }
      useStore.getState().closeTab(id)
    }
    showError(err, 'Could not open crawl')
  } finally {
    opening = false
  }
}

export function openLibrary(): void {
  setArchitecture(false)
  useStore.getState().setView('library')
}

export function newTab(): void {
  useStore.getState().addTab()
}

const closingIds = new Set<string>()

export async function closeTabById(id: string): Promise<void> {
  if (closingIds.has(id) || !useStore.getState().crawls[id]) return
  closingIds.add(id)
  try {
    await window.neocrawl.close(id)
    useStore.getState().closeTab(id)
  } catch (err) {
    useStore.getState().setError(err instanceof Error ? err.message : 'Could not close crawl', id)
  } finally {
    closingIds.delete(id)
  }
}

export function closeActiveTab(): void {
  void closeTabById(useStore.getState().activeId)
}

export function handleMenuCommand(command: string): void {
  if (command === 'start') void startCrawl()
  else if (command === 'stop') void stopCrawl()
  else if (command === 'focus-search') focusSearch()
  else if (command === 'export') void exportCurrentView()
  else if (command === 'settings') openSettings()
  else if (command === 'save') void saveCrawl()
  else if (command === 'open') void openCrawl()
  else if (command === 'library') openLibrary()
  else if (command === 'new-tab') newTab()
  else if (command === 'close-tab') closeActiveTab()
}

export function handleShortcut(e: KeyboardEvent): void {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.repeat) return
  const key = e.key
  // Ctrl+Tab is not a menu accelerator; Cmd+Tab is the OS app switcher.
  if (key === 'Tab') {
    if (!e.ctrlKey) return
    e.preventDefault()
    cycleTab(e.shiftKey ? -1 : 1)
    return
  }
  if (key === 'Enter') {
    e.preventDefault()
    void startCrawl()
  } else if (key === '.') {
    e.preventDefault()
    void stopCrawl()
  } else if (key === 'f' || key === 'F') {
    e.preventDefault()
    focusSearch()
  } else if (key === 'e' || key === 'E') {
    e.preventDefault()
    void exportCurrentView()
  } else if (key === ',') {
    e.preventDefault()
    openSettings()
  } else if (key === 's' || key === 'S') {
    e.preventDefault()
    void saveCrawl()
  } else if (key === 'o' || key === 'O') {
    e.preventDefault()
    void openCrawl()
  }
}
