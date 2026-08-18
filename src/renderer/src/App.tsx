import { useEffect } from 'react'
import { CrawlStats } from './components/CrawlStats'
import { DetailDock } from './components/DetailDock'
import { Grid } from './components/Grid'
import { Library } from './components/Library'
import { SettingsModal } from './components/SettingsModal'
import { Sidebar } from './components/Sidebar'
import { Toolbar } from './components/Toolbar'
import { handleMenuCommand, handleShortcut } from './lib/commands'
import { getThemePref, watchSystemTheme } from './lib/theme'
import { useStore } from './store'

export function App() {
  const mergeRows = useStore((s) => s.mergeRows)
  const setProgress = useStore((s) => s.setProgress)
  const setStatus = useStore((s) => s.setStatus)
  const setSettings = useStore((s) => s.setSettings)
  const error = useStore((s) => s.error)
  const setError = useStore((s) => s.setError)
  const view = useStore((s) => s.view)

  useEffect(() => {
    const crawlId = useStore.getState().crawlId
    void window.neocrawl
      .getSettings()
      .then((s) => {
        setSettings({ ...s, theme: getThemePref() })
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not load settings')
      })
    void window.neocrawl
      .getRows(crawlId)
      .then((rows) => {
        if (rows.length) mergeRows(rows)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not load crawl rows')
      })
    const offRows = window.neocrawl.onRows((payload) => {
      if (payload.crawlId !== useStore.getState().crawlId) return
      mergeRows(payload.rows)
    })
    const offProgress = window.neocrawl.onProgress((p) => {
      if (p.crawlId !== useStore.getState().crawlId) return
      setProgress(p)
    })
    const offDone = window.neocrawl.onDone((r) => {
      if (r.crawlId !== useStore.getState().crawlId) return
      setStatus('done')
    })
    const offError = window.neocrawl.onError((payload) => {
      if (payload.crawlId !== useStore.getState().crawlId) return
      setError(payload.message)
    })
    const offMenu = window.neocrawl.onMenu(handleMenuCommand)
    const offTheme = watchSystemTheme()
    const onKey = (e: KeyboardEvent): void => handleShortcut(e)
    window.addEventListener('keydown', onKey)
    return () => {
      offRows()
      offProgress()
      offDone()
      offError()
      offMenu()
      offTheme()
      window.removeEventListener('keydown', onKey)
    }
  }, [mergeRows, setProgress, setStatus, setSettings, setError])

  return (
    <div className="app-root">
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
