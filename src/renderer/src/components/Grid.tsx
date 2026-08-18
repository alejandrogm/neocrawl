import { useMemo, type ReactNode } from 'react'
import { exportCurrentView } from '../lib/commands'
import { buildDupIndex } from '../lib/duplicates'
import { TABS, viewRows, type Column } from '../lib/tabs'
import { useStore } from '../store'
import type { CrawlRow } from '../types'

function pillForStatus(code: number): string {
  if (code >= 200 && code < 300) return 'pill pill-ok'
  if (code >= 300 && code < 400) return 'pill pill-warn'
  if (code >= 400) return 'pill pill-err'
  return 'pill pill-info'
}

function pillForIndex(value: CrawlRow['indexability']): string {
  return value === 'Indexable' ? 'pill pill-ok' : 'pill pill-err'
}

function cell(col: Column, row: CrawlRow): ReactNode {
  if (col.format === 'status') {
    return <span className={pillForStatus(row.statusCode)}>{row.statusCode}</span>
  }
  if (col.format === 'indexability') {
    return <span className={pillForIndex(row.indexability)}>{row.indexability}</span>
  }
  if (col.format === 'bytes') return row.size.toLocaleString()
  if (col.format === 'seconds') return row.responseTime ? row.responseTime.toFixed(3) : ''
  const v = row[col.key]
  if (v == null || v === '') return ''
  return String(v)
}

export function Grid() {
  const rows = useStore((s) => s.rows)
  const tab = useStore((s) => s.tab)
  const filter = useStore((s) => s.filter)
  const search = useStore((s) => s.search)
  const sortKey = useStore((s) => s.sortKey)
  const sortDir = useStore((s) => s.sortDir)
  const selectedUrl = useStore((s) => s.selectedUrl)
  const status = useStore((s) => s.status)
  const error = useStore((s) => s.error)
  const setSort = useStore((s) => s.setSort)
  const setSelectedUrl = useStore((s) => s.setSelectedUrl)
  const setSearch = useStore((s) => s.setSearch)

  const dups = useMemo(() => {
    const field = TABS[tab].dupField
    if (!field) return new Map<string, string[]>()
    return buildDupIndex(
      rows.filter((row) => TABS[tab].pred(row)),
      field
    )
  }, [rows, tab])

  const visible = useMemo(
    () => viewRows(rows, tab, filter, search, sortKey, sortDir, dups),
    [rows, tab, filter, search, sortKey, sortDir, dups]
  )

  const columns = TABS[tab].columns
  const empty = visible.length === 0

  let emptyCopy = 'Enter a URL and press Start to crawl'
  let emptyKind: 'empty' | 'err' = 'empty'
  if (error && rows.length === 0) {
    emptyCopy = error
    emptyKind = 'err'
  } else if (rows.length === 0 && status === 'running') emptyCopy = 'Crawling…'
  else if (rows.length === 0 && status === 'paused') emptyCopy = 'Paused'
  else if (rows.length === 0 && status === 'done') emptyCopy = 'No URLs crawled'
  else if (rows.length > 0) emptyCopy = 'No URLs match this view'

  return (
    <>
      <div className="filter-row">
        <input
          id="crawl-search"
          className="tb-url filter-search"
          placeholder="Search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          className="btn btn-default btn-sm"
          type="button"
          disabled={empty}
          onClick={() => void exportCurrentView()}
        >
          Export
        </button>
      </div>
      {empty ? (
        <div className={emptyKind === 'err' ? 'empty err' : 'empty'}>{emptyCopy}</div>
      ) : (
        <div className="grid-wrap">
          <table className="grid">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={col.numeric ? 'num' : undefined}
                    onClick={() => setSort(col.key)}
                  >
                    {col.label}
                    {sortKey === col.key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr
                  key={row.address}
                  className={row.address === selectedUrl ? 'selected' : undefined}
                  onClick={() => setSelectedUrl(row.address)}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={col.numeric ? 'num' : undefined}
                      title={String(row[col.key] ?? '')}
                    >
                      {cell(col, row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
