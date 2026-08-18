import { useStore } from '../store'

export function CrawlStats() {
  const progress = useStore((s) => s.progress)
  const error = useStore((s) => s.error)
  const { crawled, queued, total, rate } = progress
  const pct = total > 0 ? Math.min(100, (crawled / total) * 100) : 0

  return (
    <>
      <div className="progress">
        <div className="progress-bar" style={{ width: `${pct}%` }} />
      </div>
      <div className="crawl-stats">
        <span className="crawl-stat">
          <b>{crawled}</b> crawled
        </span>
        <span className="crawl-stat">
          <b>{queued}</b> queued
        </span>
        <span className="crawl-stat">
          <b>{total}</b> total
        </span>
        <span className="crawl-stat">
          <b>{rate.toFixed(1)}</b> /s
        </span>
        {error ? (
          <span className="crawl-stat">
            <b>{error}</b>
          </span>
        ) : null}
      </div>
    </>
  )
}
