import { useEffect } from 'react'
import { CrawlStats } from './components/CrawlStats'
import { DetailDock } from './components/DetailDock'
import { Grid } from './components/Grid'
import { Sidebar } from './components/Sidebar'
import { Toolbar } from './components/Toolbar'
import { useStore } from './store'

export function App() {
  const mergeRows = useStore((s) => s.mergeRows)
  const setProgress = useStore((s) => s.setProgress)
  const setStatus = useStore((s) => s.setStatus)
  const setSettings = useStore((s) => s.setSettings)

  useEffect(() => {
    void window.neocrawl.getSettings().then(setSettings)
    void window.neocrawl.getRows().then((rows) => {
      if (rows.length) mergeRows(rows)
    })
    const offRows = window.neocrawl.onRows(mergeRows)
    const offProgress = window.neocrawl.onProgress(setProgress)
    const offDone = window.neocrawl.onDone(() => setStatus('done'))
    return () => {
      offRows()
      offProgress()
      offDone()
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
    </div>
  )
}
