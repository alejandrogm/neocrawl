import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { exportCurrentView } from '../lib/commands'
import { buildDupIndex } from '../lib/duplicates'
import { TABS, viewRows, type Column } from '../lib/tabs'
import { useActive, useStore } from '../store'
import type { CrawlRow, TabId } from '../types'

const COL_WIDTHS_KEY = 'neocrawl:colWidths'
const ROW_NUM_KEY = '#'
const MIN_COL_W = 48
const DEFAULT_ROW_NUM_W = 48

type ColWidths = Record<string, Record<string, number>>

function defaultWidth(col: Column): number {
  if (col.key === 'address' || col.key === 'canonical' || col.key === 'redirectUrl') return 280
  if (col.format === 'datetime') return 160
  if (col.numeric || col.format === 'bool') return 90
  if (col.format === 'status' || col.format === 'indexability') return 110
  return 160
}

function loadWidths(): ColWidths {
  try {
    const raw = localStorage.getItem(COL_WIDTHS_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const out: ColWidths = {}
    for (const [tab, cols] of Object.entries(parsed as Record<string, unknown>)) {
      if (!cols || typeof cols !== 'object') continue
      const inner: Record<string, number> = {}
      for (const [k, v] of Object.entries(cols as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v)) inner[k] = Math.max(MIN_COL_W, v)
      }
      out[tab] = inner
    }
    return out
  } catch {
    return {}
  }
}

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
  if (col.format === 'datetime') {
    const n = row[col.key]
    if (typeof n !== 'number' || n <= 0) return ''
    return new Date(n).toLocaleString()
  }
  const v = row[col.key]
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (v == null || v === '') return ''
  if (col.key === 'foundOrder' && v === 0) return ''
  return String(v)
}

export function Grid() {
  const rows = useActive((c) => c.rows)
  const tab = useActive((c) => c.tab)
  const filter = useActive((c) => c.filter)
  const search = useActive((c) => c.search)
  const sortKey = useActive((c) => c.sortKey)
  const sortDir = useActive((c) => c.sortDir)
  const selectedUrl = useActive((c) => c.selectedUrl)
  const status = useActive((c) => c.status)
  const error = useActive((c) => c.error)
  const setSort = useStore((s) => s.setSort)
  const setSelectedUrl = useStore((s) => s.setSelectedUrl)
  const setSearch = useStore((s) => s.setSearch)

  const [widths, setWidths] = useState<ColWidths>(loadWidths)
  const widthsRef = useRef(widths)
  widthsRef.current = widths
  const drag = useRef<{
    key: string
    startX: number
    startW: number
    colEl: HTMLElement
  } | null>(null)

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

  function colWidth(key: string, col?: Column): number {
    const stored = widths[tab]?.[key]
    if (typeof stored === 'number') return stored
    return col ? defaultWidth(col) : DEFAULT_ROW_NUM_W
  }

  function writeWidths(next: ColWidths, persist: boolean): void {
    widthsRef.current = next
    setWidths(next)
    if (persist) localStorage.setItem(COL_WIDTHS_KEY, JSON.stringify(next))
  }

  function setColWidth(tabId: TabId, key: string, w: number, persist: boolean): void {
    const prev = widthsRef.current
    writeWidths({ ...prev, [tabId]: { ...prev[tabId], [key]: w } }, persist)
  }

  function resetColWidth(key: string): void {
    const prev = widthsRef.current
    const tabW = { ...prev[tab] }
    delete tabW[key]
    writeWidths({ ...prev, [tab]: tabW }, true)
  }

  function onResizeDown(e: PointerEvent<HTMLSpanElement>, key: string, col?: Column): void {
    e.preventDefault()
    e.stopPropagation()
    const table = e.currentTarget.closest('table')
    const colEl = table?.querySelector(`col[data-col="${CSS.escape(key)}"]`)
    if (!(colEl instanceof HTMLElement)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { key, startX: e.clientX, startW: colWidth(key, col), colEl }
  }

  function onResizeMove(e: PointerEvent<HTMLSpanElement>): void {
    const d = drag.current
    if (!d) return
    // Write the <col> directly so a live crawl of tens of thousands of rows
    // doesn't re-render on every pointermove.
    d.colEl.style.width = `${Math.max(MIN_COL_W, Math.round(d.startW + (e.clientX - d.startX)))}px`
  }

  function onResizeUp(): void {
    const d = drag.current
    if (!d) return
    const w = Math.max(MIN_COL_W, Math.round(parseFloat(d.colEl.style.width) || d.startW))
    drag.current = null
    if (w === d.startW) return
    setColWidth(tab, d.key, w, true)
  }

  function resizeHandle(key: string, col?: Column): ReactNode {
    return (
      <span
        className="grid-col-resize"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          resetColWidth(key)
        }}
        onPointerDown={(e) => onResizeDown(e, key, col)}
        onPointerMove={onResizeMove}
        onPointerUp={onResizeUp}
      />
    )
  }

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
          <table className="grid grid-data">
            <colgroup>
              <col data-col={ROW_NUM_KEY} style={{ width: colWidth(ROW_NUM_KEY) }} />
              {columns.map((col) => (
                <col key={col.key} data-col={col.key} style={{ width: colWidth(col.key, col) }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className="num row-num">
                  #
                  {resizeHandle(ROW_NUM_KEY)}
                </th>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={col.numeric ? 'num' : undefined}
                    onClick={() => setSort(col.key)}
                  >
                    {col.label}
                    {sortKey === col.key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                    {resizeHandle(col.key, col)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((row, i) => (
                <tr
                  key={row.address}
                  className={row.address === selectedUrl ? 'selected' : undefined}
                  onClick={() => setSelectedUrl(row.address)}
                >
                  <td className="num row-num">{i + 1}</td>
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
