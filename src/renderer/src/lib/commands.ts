import { buildDupIndex } from './duplicates'
import { TABS, viewRows } from './tabs'
import { toCrawlConfig, useStore } from '../store'
import type { CrawlSnapshot } from '../types'

let exporting = false
let saving = false
let opening = false

function showError(err: unknown, fallback: string): void {
  const msg = err instanceof Error && err.message ? err.message : fallback
  useStore.getState().setError(msg)
}

export async function startCrawl(): Promise<void> {
  const { crawlId, url, status, settings, setError, resetCrawl, setStatus, setView } = useStore.getState()
  if (status === 'running' || status === 'paused' || !url.trim()) return
  setError(null)
  resetCrawl()
  setView('reports')
  setStatus('running')
  try {
    await window.neocrawl.start(crawlId, toCrawlConfig(url.trim(), settings))
  } catch (err) {
    setStatus('idle')
    showError(err, 'Could not start crawl')
  }
}

export async function pauseCrawl(): Promise<void> {
  try {
    await window.neocrawl.pause(useStore.getState().crawlId)
    useStore.getState().setStatus('paused')
  } catch (err) {
    showError(err, 'Could not pause crawl')
  }
}

export async function resumeCrawl(): Promise<void> {
  try {
    await window.neocrawl.resume(useStore.getState().crawlId)
    useStore.getState().setStatus('running')
  } catch (err) {
    showError(err, 'Could not resume crawl')
  }
}

export async function stopCrawl(): Promise<void> {
  const { crawlId, status } = useStore.getState()
  if (status !== 'running' && status !== 'paused') return
  try {
    await window.neocrawl.stop(crawlId)
  } catch (err) {
    showError(err, 'Could not stop crawl')
  }
}

export async function clearCrawl(): Promise<void> {
  try {
    await window.neocrawl.clear(useStore.getState().crawlId)
    const { resetCrawl, setStatus } = useStore.getState()
    resetCrawl()
    setStatus('idle')
  } catch (err) {
    showError(err, 'Could not clear crawl')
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
  const { rows, tab, filter, search, sortKey, sortDir, setError } = useStore.getState()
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
  setError(null)
  try {
    await window.neocrawl.exportCsv(
      visible,
      TABS[tab].columns.map((c) => c.key)
    )
  } catch (err) {
    showError(err, 'Could not export CSV')
  } finally {
    exporting = false
  }
}

function applySnapshot(snap: CrawlSnapshot): void {
  const { setRows, setUrl, setStatus, setProgress, setSelectedUrl, setView } = useStore.getState()
  setSelectedUrl(null)
  setRows(snap.rows)
  setUrl(snap.config.startUrl)
  setStatus(snap.rows.length ? 'done' : 'idle')
  setProgress({
    crawled: snap.rows.length,
    queued: 0,
    total: snap.rows.length,
    rate: 0
  })
  setView('reports')
}

export async function saveCrawl(): Promise<void> {
  if (saving) return
  saving = true
  useStore.getState().setError(null)
  try {
    await window.neocrawl.saveCrawl(useStore.getState().crawlId)
  } catch (err) {
    showError(err, 'Could not save crawl')
  } finally {
    saving = false
  }
}

export async function openCrawl(): Promise<void> {
  if (opening) return
  opening = true
  useStore.getState().setError(null)
  try {
    const snap = await window.neocrawl.openCrawl(useStore.getState().crawlId)
    if (!snap) return
    applySnapshot(snap)
  } catch (err) {
    showError(err, 'Could not open crawl')
  } finally {
    opening = false
  }
}

export async function openCrawlPath(path: string): Promise<void> {
  if (opening) return
  opening = true
  useStore.getState().setError(null)
  try {
    applySnapshot(await window.neocrawl.openCrawlPath(useStore.getState().crawlId, path))
  } catch (err) {
    showError(err, 'Could not open crawl')
  } finally {
    opening = false
  }
}

export function openLibrary(): void {
  useStore.getState().setView('library')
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
}

export function handleShortcut(e: KeyboardEvent): void {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.repeat) return
  const key = e.key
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
