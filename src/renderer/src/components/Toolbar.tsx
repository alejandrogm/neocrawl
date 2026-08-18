import { Settings } from 'lucide-react'
import { toCrawlConfig, useStore } from '../store'

export function Toolbar() {
  const url = useStore((s) => s.url)
  const setUrl = useStore((s) => s.setUrl)
  const status = useStore((s) => s.status)
  const settings = useStore((s) => s.settings)
  const setStatus = useStore((s) => s.setStatus)
  const setError = useStore((s) => s.setError)
  const resetCrawl = useStore((s) => s.resetCrawl)

  const busy = status === 'running' || status === 'paused'
  const canStart = !busy && url.trim().length > 0

  async function start(): Promise<void> {
    if (!canStart) return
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

  async function pause(): Promise<void> {
    await window.neocrawl.pause()
    setStatus('paused')
  }

  async function resume(): Promise<void> {
    await window.neocrawl.resume()
    setStatus('running')
  }

  async function stop(): Promise<void> {
    await window.neocrawl.stop()
  }

  async function clear(): Promise<void> {
    await window.neocrawl.clear()
    resetCrawl()
    setStatus('idle')
  }

  return (
    <header className="toolbar">
      <input
        className="tb-url"
        placeholder="https://example.com"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void start()
        }}
      />
      <button className="btn btn-primary" type="button" disabled={!canStart} onClick={() => void start()}>
        Start
      </button>
      {status === 'paused' ? (
        <button className="btn btn-default" type="button" onClick={() => void resume()}>
          Resume
        </button>
      ) : (
        <button
          className="btn btn-default"
          type="button"
          disabled={status !== 'running'}
          onClick={() => void pause()}
        >
          Pause
        </button>
      )}
      <button className="btn btn-default" type="button" disabled={!busy} onClick={() => void stop()}>
        Stop
      </button>
      <button className="btn btn-ghost" type="button" onClick={() => void clear()}>
        Clear
      </button>
      <button className="tb-icon-btn" type="button" aria-label="Settings" title="Settings">
        <Settings size={15} strokeWidth={1.75} />
      </button>
    </header>
  )
}
