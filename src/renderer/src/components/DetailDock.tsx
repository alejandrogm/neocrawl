import { Fragment, useEffect, useRef, useState, type PointerEvent } from 'react'
import { useActive, useStore } from '../store'
import type { CrawlRow, Link } from '../types'

const MIN_H = 120
const MAX_H = 560
const DEFAULT_H = 240

type DockTab = 'details' | 'inlinks' | 'outlinks'

const FIELDS: { key: keyof CrawlRow; label: string }[] = [
  { key: 'address', label: 'Address' },
  { key: 'contentType', label: 'Content Type' },
  { key: 'statusCode', label: 'Status Code' },
  { key: 'status', label: 'Status' },
  { key: 'indexability', label: 'Indexability' },
  { key: 'indexabilityStatus', label: 'Indexability Status' },
  { key: 'title', label: 'Title 1' },
  { key: 'titleLength', label: 'Title 1 Length' },
  { key: 'titleCount', label: 'Title 1 Count' },
  { key: 'metaDescription', label: 'Meta Description 1' },
  { key: 'metaDescriptionLength', label: 'Meta Description 1 Length' },
  { key: 'metaDescriptionCount', label: 'Meta Description 1 Count' },
  { key: 'metaKeywords', label: 'Meta Keywords 1' },
  { key: 'h1', label: 'H1-1' },
  { key: 'h1Length', label: 'H1-1 Length' },
  { key: 'h1Count', label: 'H1-1 Count' },
  { key: 'h2_1', label: 'H2-1' },
  { key: 'h2_2', label: 'H2-2' },
  { key: 'canonical', label: 'Canonical Link Element 1' },
  { key: 'metaRobots', label: 'Meta Robots 1' },
  { key: 'xRobotsTag', label: 'X-Robots-Tag 1' },
  { key: 'wordCount', label: 'Word Count' },
  { key: 'size', label: 'Size (bytes)' },
  { key: 'responseTime', label: 'Response Time (s)' },
  { key: 'redirectUrl', label: 'Redirect URL' },
  { key: 'redirectType', label: 'Redirect Type' },
  { key: 'inlinks', label: 'Inlinks' },
  { key: 'outlinks', label: 'Outlinks' },
  { key: 'uniqueInlinks', label: 'Unique Inlinks' },
  { key: 'uniqueOutlinks', label: 'Unique Outlinks' },
  { key: 'crawlDepth', label: 'Crawl Depth' },
  { key: 'foundOrder', label: 'Found' },
  { key: 'foundAt', label: 'Found At' },
  { key: 'inSitemap', label: 'In Sitemap' },
  { key: 'isSitemap', label: 'Sitemap' },
  { key: 'internal', label: 'Internal' },
  { key: 'hasNofollowLinks', label: 'Nofollow Links' },
  { key: 'alt', label: 'Alt Text' }
]

function formatField(row: CrawlRow, key: keyof CrawlRow): string {
  const v = row[key]
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (v == null || v === '') return ''
  if (key === 'foundAt') {
    if (typeof v !== 'number' || v <= 0) return ''
    return new Date(v).toLocaleString()
  }
  if (key === 'foundOrder' && v === 0) return ''
  return String(v)
}

function LinksTable({
  links,
  dir,
  loading,
  error
}: {
  links: Link[]
  dir: 'in' | 'out'
  loading: boolean
  error: string | null
}) {
  if (loading) return <div className="empty">Loading…</div>
  if (error) return <div className="empty err">{error}</div>
  if (links.length === 0) {
    return <div className="empty">{dir === 'in' ? 'No inlinks' : 'No outlinks'}</div>
  }
  const hrefLabel = dir === 'in' ? 'From' : 'To'
  return (
    <div className="grid-wrap">
      <table className="grid">
        <thead>
          <tr>
            <th>{hrefLabel}</th>
            <th>Anchor</th>
            <th>Alt</th>
            <th>Rel</th>
            <th>Type</th>
          </tr>
        </thead>
        <tbody>
          {links.map((link, i) => (
            <tr key={`${link.from}\0${link.to}\0${i}`}>
              <td title={dir === 'in' ? link.from : link.to}>
                {dir === 'in' ? link.from : link.to}
              </td>
              <td title={link.anchor}>{link.anchor}</td>
              <td title={link.alt}>{link.alt}</td>
              <td>{link.rel}</td>
              <td>{link.type}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function DetailDock() {
  const rows = useActive((c) => c.rows)
  const selectedUrl = useActive((c) => c.selectedUrl)
  const crawlId = useStore((s) => s.activeId)
  const row = selectedUrl ? (rows.find((r) => r.address === selectedUrl) ?? null) : null

  const [tab, setTab] = useState<DockTab>('details')
  const [height, setHeight] = useState(DEFAULT_H)
  const [links, setLinks] = useState<{ inlinks: Link[]; outlinks: Link[] }>({
    inlinks: [],
    outlinks: []
  })
  const [linksLoading, setLinksLoading] = useState(false)
  const [linksError, setLinksError] = useState<string | null>(null)
  const drag = useRef<{ y: number; h: number } | null>(null)

  useEffect(() => {
    if (!selectedUrl) {
      setLinks({ inlinks: [], outlinks: [] })
      setLinksError(null)
      setLinksLoading(false)
      setTab('details')
      return
    }
    let cancelled = false
    setLinksLoading(true)
    setLinksError(null)
    void window.neocrawl
      .getLinks(crawlId, selectedUrl)
      .then((next) => {
        if (cancelled) return
        setLinks(next)
        setLinksLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLinksError(err instanceof Error ? err.message : 'Could not load links')
        setLinksLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedUrl, rows, crawlId])

  function onPointerDown(e: PointerEvent<HTMLDivElement>): void {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, h: height }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>): void {
    const start = drag.current
    if (!start) return
    setHeight(Math.min(MAX_H, Math.max(MIN_H, start.h - (e.clientY - start.y))))
  }

  function onPointerUp(): void {
    drag.current = null
  }

  return (
    <section className="detail-dock" style={{ height }}>
      <div
        className="dock-resize"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      />
      <div className="tabs">
        <div
          className={`tab${tab === 'details' ? ' active' : ''}`}
          onClick={() => setTab('details')}
        >
          Details
        </div>
        <div
          className={`tab${tab === 'inlinks' ? ' active' : ''}`}
          onClick={() => setTab('inlinks')}
        >
          Inlinks
        </div>
        <div
          className={`tab${tab === 'outlinks' ? ' active' : ''}`}
          onClick={() => setTab('outlinks')}
        >
          Outlinks
        </div>
      </div>
      <div className={`tab-panel${tab === 'details' ? ' active' : ''}`}>
        {row ? (
          <dl className="kv">
            {FIELDS.map((f) => (
              <Fragment key={f.key}>
                <dt>{f.label}</dt>
                <dd>{formatField(row, f.key)}</dd>
              </Fragment>
            ))}
          </dl>
        ) : (
          <div className="empty">Select a URL</div>
        )}
      </div>
      <div className={`tab-panel${tab === 'inlinks' ? ' active' : ''}`}>
        {row ? (
          <LinksTable links={links.inlinks} dir="in" loading={linksLoading} error={linksError} />
        ) : (
          <div className="empty">Select a URL</div>
        )}
      </div>
      <div className={`tab-panel${tab === 'outlinks' ? ' active' : ''}`}>
        {row ? (
          <LinksTable links={links.outlinks} dir="out" loading={linksLoading} error={linksError} />
        ) : (
          <div className="empty">Select a URL</div>
        )}
      </div>
    </section>
  )
}
