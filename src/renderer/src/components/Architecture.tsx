import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, File, Folder } from 'lucide-react'
import {
  architectureText,
  buildArchitecture,
  folderKeys,
  ROOT_PAGES_KEY,
  type ArchNode
} from '../lib/architecture'
import { useActive, useStore } from '../store'

type ArchFilter = 'all' | 'folders' | 'urls'

function statusDot(code: number): string {
  if (code >= 200 && code < 300) return 'ok'
  if (code >= 300 && code < 400) return 'warn'
  if (code >= 400) return 'err'
  return ''
}

function matchesFilter(node: ArchNode, filter: ArchFilter): boolean {
  if (filter === 'folders') return node.key !== ROOT_PAGES_KEY && node.children.length > 0
  if (filter === 'urls') return node.key === ROOT_PAGES_KEY
  return true
}

function NodeRow({
  node,
  depth,
  expanded,
  selectedUrl,
  toggle,
  onSelect
}: {
  node: ArchNode
  depth: number
  expanded: Set<string>
  selectedUrl: string | null
  toggle: (key: string) => void
  onSelect: (url: string) => void
}) {
  const hasKids = node.children.length > 0
  const open = hasKids && expanded.has(node.key)
  const selected = node.url != null && node.url === selectedUrl
  const dot = statusDot(node.statusCode)

  return (
    <>
      <div
        className={`arch-row${selected ? ' selected' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => {
          if (hasKids) toggle(node.key)
          if (node.url) onSelect(node.url)
        }}
      >
        <span className={`arch-chev${hasKids ? '' : ' empty'}${open ? ' open' : ''}`}>
          {hasKids ? <ChevronRight size={12} strokeWidth={2} /> : null}
        </span>
        <span className={`arch-dot ${dot}`} />
        {hasKids ? (
          <Folder size={13} strokeWidth={1.75} className="arch-ic" />
        ) : (
          <File size={13} strokeWidth={1.75} className="arch-ic" />
        )}
        <span className={`arch-name${hasKids ? ' folder' : ''}`}>{node.name}</span>
        {hasKids ? <span className="arch-count">{node.pages}</span> : null}
      </div>
      {open
        ? node.children.map((c) => (
            <NodeRow
              key={c.key}
              node={c}
              depth={depth + 1}
              expanded={expanded}
              selectedUrl={selectedUrl}
              toggle={toggle}
              onSelect={onSelect}
            />
          ))
        : null}
    </>
  )
}

export function Architecture() {
  const rows = useActive((c) => c.rows)
  const selectedUrl = useActive((c) => c.selectedUrl)
  const setSelectedUrl = useStore((s) => s.setSelectedUrl)
  const [filter, setFilter] = useState<ArchFilter>('all')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['/', ROOT_PAGES_KEY]))

  const root = useMemo(() => buildArchitecture(rows), [rows])

  useEffect(() => {
    setExpanded((prev) => {
      const next = new Set(prev)
      next.add('/')
      next.add(ROOT_PAGES_KEY)
      return next
    })
  }, [root.key])

  const slash = root.children.find((c) => c.key === ROOT_PAGES_KEY)
  const visibleKids = root.children.filter((c) => matchesFilter(c, filter))
  const folderN = root.children.filter((c) => c.key !== ROOT_PAGES_KEY).length
  const urlN = slash?.children.length ?? 0

  function toggle(key: string): void {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function expandAll(): void {
    setExpanded(new Set(folderKeys(root)))
  }

  function collapseAll(): void {
    setExpanded(new Set(['/', ROOT_PAGES_KEY]))
  }

  async function copyForAi(): Promise<void> {
    try {
      await navigator.clipboard.writeText(architectureText(root))
    } catch {
      // Clipboard can fail without focus; the tree is still usable.
    }
  }

  if (root.pages === 0) {
    return <div className="empty">No internal pages to map yet</div>
  }

  const displayRoot: ArchNode = { ...root, children: visibleKids }

  return (
    <div className="arch">
      <div className="arch-bar">
        <button className="btn btn-default btn-sm" type="button" onClick={expandAll}>
          Expand all
        </button>
        <button className="btn btn-default btn-sm" type="button" onClick={collapseAll}>
          Collapse all
        </button>
        <button className="btn btn-default btn-sm" type="button" onClick={() => void copyForAi()}>
          Copy for AI
        </button>
        <div className="seg arch-seg">
          <button
            type="button"
            className={filter === 'all' ? 'seg-opt on' : 'seg-opt'}
            onClick={() => setFilter('all')}
          >
            All ({root.children.length})
          </button>
          <button
            type="button"
            className={filter === 'folders' ? 'seg-opt on' : 'seg-opt'}
            onClick={() => setFilter('folders')}
          >
            With children ({folderN})
          </button>
          <button
            type="button"
            className={filter === 'urls' ? 'seg-opt on' : 'seg-opt'}
            onClick={() => setFilter('urls')}
          >
            URLs only ({urlN})
          </button>
        </div>
        <span className="arch-total">{root.pages} pages</span>
      </div>
      <div className="arch-tree">
        <NodeRow
          node={displayRoot}
          depth={0}
          expanded={expanded}
          selectedUrl={selectedUrl}
          toggle={toggle}
          onSelect={setSelectedUrl}
        />
      </div>
    </div>
  )
}
