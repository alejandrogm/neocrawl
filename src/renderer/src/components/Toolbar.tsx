import { Settings } from 'lucide-react'
import { clearCrawl, pauseCrawl, resumeCrawl, startCrawl, stopCrawl } from '../lib/commands'
import { useStore } from '../store'

export function Toolbar() {
  const url = useStore((s) => s.url)
  const setUrl = useStore((s) => s.setUrl)
  const status = useStore((s) => s.status)
  const setSettingsOpen = useStore((s) => s.setSettingsOpen)

  const busy = status === 'running' || status === 'paused'
  const canStart = !busy && url.trim().length > 0

  return (
    <header className="toolbar">
      <input
        className="tb-url"
        placeholder="https://example.com"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) void startCrawl()
        }}
      />
      <button className="btn btn-primary" type="button" disabled={!canStart} onClick={() => void startCrawl()}>
        Start
      </button>
      {status === 'paused' ? (
        <button className="btn btn-default" type="button" onClick={() => void resumeCrawl()}>
          Resume
        </button>
      ) : (
        <button
          className="btn btn-default"
          type="button"
          disabled={status !== 'running'}
          onClick={() => void pauseCrawl()}
        >
          Pause
        </button>
      )}
      <button className="btn btn-default" type="button" disabled={!busy} onClick={() => void stopCrawl()}>
        Stop
      </button>
      <button className="btn btn-ghost" type="button" onClick={() => void clearCrawl()}>
        Clear
      </button>
      <button
        className="tb-icon-btn"
        type="button"
        aria-label="Settings"
        title="Settings"
        onClick={() => setSettingsOpen(true)}
      >
        <Settings size={15} strokeWidth={1.75} />
      </button>
    </header>
  )
}
