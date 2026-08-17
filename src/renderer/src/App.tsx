import { useStore } from './store'
import type { TabId } from './types'

const TABS: { id: TabId; label: string }[] = [
  { id: 'internal', label: 'Internal' },
  { id: 'external', label: 'External' },
  { id: 'response-codes', label: 'Response Codes' },
  { id: 'page-titles', label: 'Page Titles' },
  { id: 'meta-description', label: 'Meta Description' },
  { id: 'h1', label: 'H1' },
  { id: 'h2', label: 'H2' },
  { id: 'images', label: 'Images' },
  { id: 'canonicals', label: 'Canonicals' },
  { id: 'directives', label: 'Directives' },
  { id: 'depth', label: 'Depth' }
]

export function App() {
  const url = useStore((s) => s.url)
  const setUrl = useStore((s) => s.setUrl)
  const tab = useStore((s) => s.tab)
  const setTab = useStore((s) => s.setTab)

  return (
    <div className="app-root">
      <header className="toolbar">
        <input
          className="tb-url"
          placeholder="https://example.com"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button className="btn btn-primary" type="button" disabled>
          Start
        </button>
        <button className="btn btn-default" type="button" disabled>
          Pause
        </button>
        <button className="btn btn-default" type="button" disabled>
          Stop
        </button>
        <button className="btn btn-ghost" type="button" disabled>
          Clear
        </button>
      </header>
      <div className="body">
        <aside className="sidebar">
          <div className="sb-label">Reports</div>
          {TABS.map((t) => (
            <div
              key={t.id}
              className={`sb-item${tab === t.id ? ' active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              <span className="sb-item-count">0</span>
            </div>
          ))}
        </aside>
        <main className="content">
          <div className="empty">Enter a URL and press Start to crawl</div>
        </main>
      </div>
    </div>
  )
}
