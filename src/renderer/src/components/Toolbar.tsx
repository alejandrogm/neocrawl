import { Menu, Settings } from 'lucide-react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { clearCrawl, fix429, pauseCrawl, resumeCrawl, startCrawl, stopCrawl } from '../lib/commands'
import { useActive, useStore } from '../store'

export function Toolbar() {
  const url = useActive((c) => c.url)
  const status = useActive((c) => c.status)
  const setUrl = useStore((s) => s.setUrl)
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
      <div className="tb-actions">
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button className="tb-icon-btn" type="button" aria-label="Crawl menu" title="Crawl menu">
              <Menu size={15} strokeWidth={1.75} />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className="dd-content" align="end" sideOffset={4}>
              <DropdownMenu.Item className="dd-item" onSelect={() => void fix429()}>
                Fix 429
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        <button
          className="tb-icon-btn"
          type="button"
          aria-label="Settings"
          title="Settings"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings size={15} strokeWidth={1.75} />
        </button>
      </div>
    </header>
  )
}
