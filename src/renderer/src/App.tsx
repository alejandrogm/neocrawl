import { useEffect } from 'react'
import { Architecture } from './components/Architecture'
import { CrawlStats } from './components/CrawlStats'
import { CrawlTabs } from './components/CrawlTabs'
import { DetailDock } from './components/DetailDock'
import { Grid } from './components/Grid'
import { Library } from './components/Library'
import { SettingsModal } from './components/SettingsModal'
import { Sidebar } from './components/Sidebar'
import { Toolbar } from './components/Toolbar'
import { handleMenuCommand, handleShortcut } from './lib/commands'
import { getThemePref, watchSystemTheme } from './lib/theme'
import { useArchitecture } from './lib/ui-flags'
import { DEFAULT_CRAWL_ID, useActive, useStore } from './store'

export function App() {
  const error = useActive((c) => c.error)
  const view = useActive((c) => c.view)
  const architecture = useArchitecture()
  const setError = useStore((s) => s.setError)

  useEffect(() => {
    if (!window.neocrawl) return
    const { mergeRows, setProgress, setStatus, setError, setSettings, setFilePath } =
      useStore.getState()
    void window.neocrawl
      .getSettings()
      .then((s) => {
        setSettings({ ...s, theme: getThemePref() })
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not load settings')
      })
    void window.neocrawl
      .getRows(DEFAULT_CRAWL_ID)
      .then((rows) => {
        if (rows.length) mergeRows(DEFAULT_CRAWL_ID, rows)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not load crawl rows', DEFAULT_CRAWL_ID)
      })
    void window.neocrawl.listCrawls().then((lib) => {
      const { crawls } = useStore.getState()
      for (const o of lib.open) {
        if (crawls[o.crawlId]) setFilePath(o.path, o.crawlId)
      }
    }).catch(() => {})
    // Route by payload id, never by the visible tab — a background crawl
    // must keep accumulating rows while another tab is in front.
    const offRows = window.neocrawl.onRows((payload) => {
      mergeRows(payload.crawlId, payload.rows)
    })
    const offProgress = window.neocrawl.onProgress((p) => {
      const { crawlId, crawled, queued, total, rate } = p
      setProgress({ crawled, queued, total, rate }, crawlId)
    })
    const offDone = window.neocrawl.onDone((r) => {
      setStatus('done', r.crawlId)
    })
    const offError = window.neocrawl.onError((payload) => {
      setStatus('error', payload.crawlId)
      setError(payload.message, payload.crawlId)
    })
    const offMenu = window.neocrawl.onMenu(handleMenuCommand)
    const offTheme = watchSystemTheme()
    const onKey = (e: KeyboardEvent): void => handleShortcut(e)
    window.addEventListener('keydown', onKey, true)
    return () => {
      offRows()
      offProgress()
      offDone()
      offError()
      offMenu()
      offTheme()
      window.removeEventListener('keydown', onKey, true)
    }
  }, [])

  return (
    <div className="app-root">
      <CrawlTabs />
      <Toolbar />
      <CrawlStats />
      {error ? (
        <div className="error-bar" role="alert">
          <span>{error}</span>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      ) : null}
      <div className="body">
        <Sidebar />
        <main className="content">
          {view === 'library' ? (
            <Library />
          ) : architecture ? (
            <>
              <Architecture />
              <DetailDock />
            </>
          ) : (
            <>
              <Grid />
              <DetailDock />
            </>
          )}
        </main>
      </div>
      <SettingsModal />
    </div>
  )
}
