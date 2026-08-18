import { create } from 'zustand'
import type { CrawlConfig, CrawlProgress, CrawlRow, FilterId, Settings, TabId } from './types'

export const DEFAULT_SETTINGS: Settings = {
  concurrency: 5,
  timeout: 20,
  userAgent: 'neocrawl/0.1 (+https://github.com/) Mozilla/5.0 compatible',
  maxUrls: 10_000,
  maxDepth: null,
  respectRobots: true,
  respectNofollow: true,
  crawlSubdomains: false,
  crawlSitemaps: true,
  customSitemap: '',
  crawlSitemapOnly: false,
  followInternalNofollow: false,
  followExternalNofollow: false,
  checkImages: true,
  checkCss: true,
  checkJs: true,
  theme: 'system'
}

const ZERO_PROGRESS: CrawlProgress = { crawled: 0, queued: 0, total: 0, rate: 0 }

// Stable so a hot-reloaded renderer reattaches to the same main-process Crawler.
export const DEFAULT_CRAWL_ID = 'default'

export type CrawlStatus = 'idle' | 'running' | 'paused' | 'done' | 'error'

export interface CrawlSlice {
  url: string
  status: CrawlStatus
  rows: CrawlRow[]
  selectedUrl: string | null
  tab: TabId
  filter: FilterId
  search: string
  sortKey: string
  sortDir: 'asc' | 'desc'
  progress: CrawlProgress
  error: string | null
  filePath: string | null
  view: 'reports' | 'library'
}

export function emptySlice(): CrawlSlice {
  return {
    url: '',
    status: 'idle',
    rows: [],
    selectedUrl: null,
    tab: 'internal',
    filter: 'all',
    search: '',
    sortKey: 'foundOrder',
    sortDir: 'asc',
    progress: ZERO_PROGRESS,
    error: null,
    filePath: null,
    view: 'library'
  }
}

export function toCrawlConfig(startUrl: string, s: Settings): CrawlConfig {
  return {
    startUrl,
    concurrency: s.concurrency,
    timeout: s.timeout,
    userAgent: s.userAgent,
    maxUrls: s.maxUrls,
    maxDepth: s.maxDepth,
    respectRobots: s.respectRobots,
    respectNofollow: s.respectNofollow,
    crawlSubdomains: s.crawlSubdomains,
    crawlSitemaps: s.crawlSitemaps,
    customSitemap: s.customSitemap,
    crawlSitemapOnly: s.crawlSitemapOnly,
    followInternalNofollow: s.followInternalNofollow,
    followExternalNofollow: s.followExternalNofollow,
    checkImages: s.checkImages,
    checkCss: s.checkCss,
    checkJs: s.checkJs
  }
}

function mintId(crawls: Record<string, CrawlSlice>): string {
  let id = crypto.randomUUID().slice(0, 8)
  while (id === DEFAULT_CRAWL_ID || id in crawls) id = crypto.randomUUID().slice(0, 8)
  return id
}

interface AppState {
  crawls: Record<string, CrawlSlice>
  order: string[]
  activeId: string
  settings: Settings
  settingsOpen: boolean
  setUrl: (url: string, id?: string) => void
  setView: (view: CrawlSlice['view'], id?: string) => void
  setTab: (tab: TabId, id?: string) => void
  setFilter: (filter: FilterId, id?: string) => void
  setSearch: (search: string, id?: string) => void
  setSelectedUrl: (url: string | null, id?: string) => void
  setStatus: (status: CrawlStatus, id?: string) => void
  setProgress: (progress: CrawlProgress, id: string) => void
  setError: (error: string | null, id?: string) => void
  setFilePath: (filePath: string | null, id?: string) => void
  setSettings: (settings: Settings) => void
  setSettingsOpen: (open: boolean) => void
  setSort: (key: string, id?: string) => void
  mergeRows: (id: string, batch: CrawlRow[]) => void
  setRows: (rows: CrawlRow[], id?: string) => void
  resetCrawl: (id?: string) => void
  addTab: () => string
  focusTab: (id: string) => void
  closeTab: (id: string) => void
}

function patch(
  crawls: Record<string, CrawlSlice>,
  id: string,
  next: Partial<CrawlSlice>
): Record<string, CrawlSlice> | null {
  const slice = crawls[id]
  if (!slice) return null
  return { ...crawls, [id]: { ...slice, ...next } }
}

export const useStore = create<AppState>((set, get) => ({
  crawls: { [DEFAULT_CRAWL_ID]: emptySlice() },
  order: [DEFAULT_CRAWL_ID],
  activeId: DEFAULT_CRAWL_ID,
  settings: DEFAULT_SETTINGS,
  settingsOpen: false,
  setUrl: (url, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, { url })
      return crawls ? { crawls } : s
    }),
  setView: (view, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, { view })
      return crawls ? { crawls } : s
    }),
  setTab: (tab, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, { tab, filter: 'all', view: 'reports' })
      return crawls ? { crawls } : s
    }),
  setFilter: (filter, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, { filter })
      return crawls ? { crawls } : s
    }),
  setSearch: (search, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, { search })
      return crawls ? { crawls } : s
    }),
  setSelectedUrl: (selectedUrl, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, { selectedUrl })
      return crawls ? { crawls } : s
    }),
  setStatus: (status, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, { status })
      return crawls ? { crawls } : s
    }),
  setProgress: (progress, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id, { progress })
      return crawls ? { crawls } : s
    }),
  setError: (error, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, { error })
      return crawls ? { crawls } : s
    }),
  setFilePath: (filePath, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, { filePath })
      return crawls ? { crawls } : s
    }),
  setSettings: (settings) => set({ settings }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setSort: (key, id) =>
    set((s) => {
      const t = id ?? s.activeId
      const slice = s.crawls[t]
      if (!slice) return s
      return {
        crawls: {
          ...s.crawls,
          [t]: {
            ...slice,
            sortKey: key,
            sortDir: slice.sortKey === key && slice.sortDir === 'asc' ? 'desc' : 'asc'
          }
        }
      }
    }),
  // Upsert by address: live batches are deltas, and the done snapshot
  // resends every row with recomputed inlink counts.
  mergeRows: (id, batch) =>
    set((s) => {
      const slice = s.crawls[id]
      if (!slice || batch.length === 0) return s
      const map = new Map(slice.rows.map((r) => [r.address, r]))
      for (const row of batch) map.set(row.address, row)
      return { crawls: { ...s.crawls, [id]: { ...slice, rows: [...map.values()] } } }
    }),
  setRows: (rows, id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, { rows })
      return crawls ? { crawls } : s
    }),
  resetCrawl: (id) =>
    set((s) => {
      const crawls = patch(s.crawls, id ?? s.activeId, {
        rows: [],
        selectedUrl: null,
        progress: ZERO_PROGRESS,
        error: null
      })
      return crawls ? { crawls } : s
    }),
  addTab: () => {
    const id = mintId(get().crawls)
    set((s) => ({
      crawls: { ...s.crawls, [id]: emptySlice() },
      order: [...s.order, id],
      activeId: id
    }))
    return id
  },
  focusTab: (id) =>
    set((s) => {
      if (!s.crawls[id] || s.activeId === id) return s
      return { activeId: id }
    }),
  closeTab: (id) =>
    set((s) => {
      if (!s.crawls[id]) return s
      const idx = s.order.indexOf(id)
      const order = s.order.filter((x) => x !== id)
      const crawls = { ...s.crawls }
      delete crawls[id]
      if (order.length === 0) {
        return {
          crawls: { [DEFAULT_CRAWL_ID]: emptySlice() },
          order: [DEFAULT_CRAWL_ID],
          activeId: DEFAULT_CRAWL_ID
        }
      }
      const activeId =
        s.activeId === id ? order[Math.min(idx, order.length - 1)]! : s.activeId
      return { crawls, order, activeId }
    })
}))

const FALLBACK_SLICE = emptySlice()

export function useActive<T>(pick: (slice: CrawlSlice) => T): T {
  return useStore((s) => pick(s.crawls[s.activeId] ?? FALLBACK_SLICE))
}

export function crawlIdForPath(path: string): string | undefined {
  for (const [id, slice] of Object.entries(useStore.getState().crawls)) {
    if (slice.filePath === path) return id
  }
  return undefined
}

export function cycleTab(dir: 1 | -1): void {
  const { order, activeId, focusTab } = useStore.getState()
  if (order.length < 2) return
  const i = order.indexOf(activeId)
  if (i < 0) return
  const next = order[(i + dir + order.length) % order.length]
  if (next) focusTab(next)
}
