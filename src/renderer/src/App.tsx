import { useEffect } from 'react'
import { CrawlStats } from './components/CrawlStats'
import { DetailDock } from './components/DetailDock'
import { Grid } from './components/Grid'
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

  useEffect(() => {
    void window.neocrawl.getSettings().then((s) => {
      setSettings({ ...s, theme: getThemePref() })
    })
    void window.neocrawl.getRows().then((rows) => {
      if (rows.length) mergeRows(rows)
    })
    const offRows = window.neocrawl.onRows(mergeRows)
    const offProgress = window.neocrawl.onProgress(setProgress)
    const offDone = window.neocrawl.onDone(() => setStatus('done'))
    const offMenu = window.neocrawl.onMenu(handleMenuCommand)
    const offTheme = watchSystemTheme()
    const onKey = (e: KeyboardEvent): void => handleShortcut(e)
    window.addEventListener('keydown', onKey)
    return () => {
      offRows()
      offProgress()
      offDone()
      offMenu()
      offTheme()
      window.removeEventListener('keydown', onKey)
    }
  }, [mergeRows, setProgress, setStatus, setSettings])

  return (
    <div className="app-root">
      <Toolbar />
      <CrawlStats />
      <div className="body">
        <Sidebar />
        <main className="content">
          <Grid />
          <DetailDock />
        </main>
      </div>
      <SettingsModal />
    </div>
  )
}
