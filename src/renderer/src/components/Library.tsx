import { useEffect, useRef, useState, type MouseEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { FolderOpen } from 'lucide-react'
import { openCrawlPath } from '../lib/commands'
import { crawlIdForPath, useStore } from '../store'
import type { CrawlLibraryEntry } from '../types'

function formatDate(ms: number): string {
  if (!ms) return '—'
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function Library() {
  const setError = useStore((s) => s.setError)

  const [crawls, setCrawls] = useState<CrawlLibraryEntry[] | null>(null)
  const [openPaths, setOpenPaths] = useState<Set<string>>(() => new Set())
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [pendingDelete, setPendingDelete] = useState<CrawlLibraryEntry | null>(null)
  const renameRef = useRef<HTMLInputElement>(null)
  const skipRenameBlur = useRef(false)

  async function refresh(): Promise<void> {
    try {
      const lib = await window.neocrawl.listCrawls()
      setCrawls(lib.crawls)
      setOpenPaths(new Set(lib.open.map((o) => o.path)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not list crawls')
      setCrawls([])
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  useEffect(() => {
    if (renaming) renameRef.current?.focus()
  }, [renaming])

  function startRename(entry: CrawlLibraryEntry, e: MouseEvent): void {
    e.stopPropagation()
    setRenaming(entry.path)
    setRenameValue(entry.name)
  }

  async function commitRename(path: string): Promise<void> {
    if (skipRenameBlur.current) {
      skipRenameBlur.current = false
      return
    }
    const name = renameValue.trim()
    setRenaming(null)
    if (!name) return
    try {
      const { path: next } = await window.neocrawl.renameCrawl(path, name)
      const id = crawlIdForPath(path)
      if (id) useStore.getState().setFilePath(next, id)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rename crawl')
    }
  }

  async function onDelete(): Promise<void> {
    if (!pendingDelete) return
    const entry = pendingDelete
    setPendingDelete(null)
    try {
      const openId = crawlIdForPath(entry.path)
      const { cleared } = await window.neocrawl.deleteCrawl(entry.path)
      if (cleared) {
        const id = openId ?? crawlIdForPath(entry.path)
        if (id) {
          try {
            await window.neocrawl.close(id)
          } catch {
            // File is already gone; drop the slice regardless.
          }
          useStore.getState().closeTab(id)
        }
      }
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete crawl')
    }
  }

  async function onReveal(path: string, e: MouseEvent): Promise<void> {
    e.stopPropagation()
    try {
      await window.neocrawl.revealCrawl(path)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reveal crawl')
    }
  }

  const empty = crawls !== null && crawls.length === 0

  return (
    <div className="page">
      <div className="page-hdr">
        <div className="page-title">Crawl library</div>
      </div>
      <div className={empty ? 'page-body page-body-center' : 'page-body'}>
        {crawls === null ? (
          <div className="empty">Loading…</div>
        ) : empty ? (
          <div className="empty">
            <span className="empty-mark">
              <FolderOpen size={28} strokeWidth={1.5} />
            </span>
            <span>No crawls yet</span>
            <span>Start a crawl and it is saved here automatically.</span>
          </div>
        ) : (
          <div className="lib-tbl">
            <div className="lib-hdr lib-row-crawl">
              <span>Name</span>
              <span>Host</span>
              <span>Date</span>
              <span className="lib-num">URLs</span>
              <span className="lib-num">Size</span>
              <span />
            </div>
            {crawls.map((entry) => {
              const open = openPaths.has(entry.path)
              const isRenaming = renaming === entry.path
              return (
                <div
                  key={entry.path}
                  className={`lib-row lib-row-crawl lib-row-click${open ? ' open' : ''}`}
                  onClick={() => {
                    if (!isRenaming) void openCrawlPath(entry.path)
                  }}
                >
                  <span className="lib-primary">
                    {isRenaming ? (
                      <input
                        ref={renameRef}
                        className="finput"
                        value={renameValue}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={() => void commitRename(entry.path)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            e.currentTarget.blur()
                          } else if (e.key === 'Escape') {
                            e.preventDefault()
                            skipRenameBlur.current = true
                            setRenaming(null)
                          }
                        }}
                      />
                    ) : (
                      <>
                        <span className="lib-name">{entry.name}</span>
                        {open ? <span className="pill pill-info">Open</span> : null}
                      </>
                    )}
                  </span>
                  <span className="lib-muted">{entry.host || '—'}</span>
                  <span className="lib-muted">{formatDate(entry.startedAt)}</span>
                  <span className="lib-num">{entry.urlCount.toLocaleString()}</span>
                  <span className="lib-num">{formatSize(entry.size)}</span>
                  <span className="lib-row-actions">
                    <button
                      className="btn btn-default btn-sm"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        void openCrawlPath(entry.path)
                      }}
                    >
                      Open
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      type="button"
                      onClick={(e) => startRename(entry, e)}
                    >
                      Rename
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      type="button"
                      onClick={(e) => void onReveal(entry.path, e)}
                    >
                      Reveal in Finder
                    </button>
                    <button
                      className="btn btn-destructive btn-sm"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setPendingDelete(entry)
                      }}
                    >
                      Delete
                    </button>
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <Dialog.Root
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="overlay">
            <Dialog.Content className="modal modal-sm">
              <div className="m-hdr">
                <Dialog.Title className="m-title">Delete crawl</Dialog.Title>
                <Dialog.Description className="m-sub">
                  Delete “{pendingDelete?.name}”? The file is removed from disk. This cannot be
                  undone.
                </Dialog.Description>
              </div>
              <div className="m-ftr">
                <Dialog.Close className="btn btn-default" type="button">
                  Cancel
                </Dialog.Close>
                <button className="btn btn-destructive" type="button" onClick={() => void onDelete()}>
                  Delete
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Overlay>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
