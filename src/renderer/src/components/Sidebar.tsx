import { useMemo } from 'react'
import { architecturePageCount } from '../lib/architecture'
import { setArchitecture, useArchitecture } from '../lib/ui-flags'
import { buildDupIndex } from '../lib/duplicates'
import { sidebarCounts, TAB_ORDER, TABS, tabCount } from '../lib/tabs'
import { useActive, useStore } from '../store'

export function Sidebar() {
  const rows = useActive((c) => c.rows)
  const tab = useActive((c) => c.tab)
  const filter = useActive((c) => c.filter)
  const reports = useActive((c) => c.view === 'reports')
  const architecture = useArchitecture()
  const setTab = useStore((s) => s.setTab)
  const setFilter = useStore((s) => s.setFilter)
  const setView = useStore((s) => s.setView)

  const dups = useMemo(() => {
    const field = TABS[tab].dupField
    if (!field) return new Map<string, string[]>()
    return buildDupIndex(
      rows.filter((row) => TABS[tab].pred(row)),
      field
    )
  }, [rows, tab])

  const nested = useMemo(
    () => sidebarCounts(rows, tab, dups).filter((c) => c.id !== 'all'),
    [rows, tab, dups]
  )

  return (
    <aside className="sidebar">
      <div className="sb-label">Reports</div>
      {TAB_ORDER.map((id) => {
        const def = TABS[id]
        const active = reports && !architecture && tab === id
        return (
          <div key={id}>
            <div
              className={`sb-item${active ? ' active' : ''}`}
              onClick={() => {
                setArchitecture(false)
                setTab(id)
              }}
            >
              {def.label}
              <span className="sb-item-count">{tabCount(rows, id)}</span>
            </div>
            {active
              ? nested.map((f) => (
                  <div
                    key={f.id}
                    className={`sb-item filter${filter === f.id ? ' active' : ''}`}
                    onClick={() => setFilter(f.id)}
                  >
                    {f.label}
                    <span className="sb-item-count">{f.count}</span>
                  </div>
                ))
              : null}
          </div>
        )
      })}
      <div
        className={`sb-item${reports && architecture ? ' active' : ''}`}
        onClick={() => {
          setArchitecture(true)
          setView('reports')
        }}
      >
        Architecture
        <span className="sb-item-count">{architecturePageCount(rows)}</span>
      </div>
    </aside>
  )
}
