import { buildDupIndex } from './duplicates'
import { TABS, viewRows } from './tabs'
import { toCrawlConfig, useStore } from '../store'

let exporting = false
let saving = false
let opening = false

export async function startCrawl(): Promise<void> {
  const { url, status, settings, setError, resetCrawl, setStatus } = useStore.getState()
  if (status === 'running' || status === 'paused' || !url.trim()) return
  setError(null)
  resetCrawl()
  setStatus('running')
  try {
    await window.neocrawl.start(toCrawlConfig(url.trim(), settings))
  } catch (err) {
    setStatus('idle')
    setError(err instanceof Error ? err.message : String(err))
  }
}

export async function pauseCrawl(): Promise<void> {
  await window.neocrawl.pause()
  useStore.getState().setStatus('paused')
}

export async function resumeCrawl(): Promise<void> {
  await window.neocrawl.resume()
  useStore.getState().setStatus('running')
}

export async function stopCrawl(): Promise<void> {
  const { status } = useStore.getState()
  if (status !== 'running' && status !== 'paused') return
  await window.neocrawl.stop()
}

export async function clearCrawl(): Promise<void> {
  await window.neocrawl.clear()
  const { resetCrawl, setStatus } = useStore.getState()
  resetCrawl()
  setStatus('idle')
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
    setError(err instanceof Error ? err.message : String(err))
  } finally {
    exporting = false
  }
}

export async function saveCrawl(): Promise<void> {
  if (saving) return
  saving = true
  const { setError } = useStore.getState()
  setError(null)
  try {
    await window.neocrawl.saveCrawl()
  } catch (err) {
    setError(err instanceof Error ? err.message : String(err))
  } finally {
    saving = false
  }
}

export async function openCrawl(): Promise<void> {
  if (opening) return
  opening = true
  const { setError, setRows, setUrl, setStatus, setProgress, setSelectedUrl } = useStore.getState()
  setError(null)
  try {
    const snap = await window.neocrawl.openCrawl()
    if (!snap) return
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
  } catch (err) {
    setError(err instanceof Error ? err.message : String(err))
  } finally {
    opening = false
  }
}

export function handleMenuCommand(command: string): void {
  if (command === 'start') void startCrawl()
  else if (command === 'stop') void stopCrawl()
  else if (command === 'focus-search') focusSearch()
  else if (command === 'export') void exportCurrentView()
  else if (command === 'settings') openSettings()
  else if (command === 'save') void saveCrawl()
  else if (command === 'open') void openCrawl()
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
