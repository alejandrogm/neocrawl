import { Plus, X } from 'lucide-react'
import { closeTabById } from '../lib/commands'
import { useStore } from '../store'

function hostOf(url: string): string {
  if (!url.trim()) return 'New tab'
  try {
    const trimmed = url.trim()
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    return new URL(withScheme).hostname.replace(/^www\./, '') || 'New tab'
  } catch {
    return 'New tab'
  }
}

export function CrawlTabs() {
  const order = useStore((s) => s.order)
  const crawls = useStore((s) => s.crawls)
  const activeId = useStore((s) => s.activeId)
  const focusTab = useStore((s) => s.focusTab)
  const addTab = useStore((s) => s.addTab)

  return (
    <div className="crawl-tabs" role="tablist">
      {order.map((id) => {
        const slice = crawls[id]
        if (!slice) return null
        const active = id === activeId
        return (
          <div
            key={id}
            role="tab"
            aria-selected={active}
            tabIndex={0}
            className={`crawl-tab${active ? ' active' : ''}`}
            onClick={() => focusTab(id)}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return
              if (e.key === 'Enter' || e.key === ' ') {
                if (e.key === ' ') e.preventDefault()
                focusTab(id)
              }
            }}
          >
            <span className={`crawl-tab-dot ${slice.status}`} />
            <span className="crawl-tab-label">{hostOf(slice.url)}</span>
            <button
              className="crawl-tab-close"
              type="button"
              aria-label="Close tab"
              onClick={(e) => {
                e.stopPropagation()
                void closeTabById(id)
              }}
            >
              <X size={12} strokeWidth={2} />
            </button>
          </div>
        )
      })}
      <button
        className="crawl-tab-add"
        type="button"
        aria-label="New tab"
        onClick={() => addTab()}
      >
        <Plus size={14} strokeWidth={2} />
      </button>
    </div>
  )
}
