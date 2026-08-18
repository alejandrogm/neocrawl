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
  followInternalNofollow: false,
  followExternalNofollow: false,
  checkImages: true,
  checkCss: true,
  checkJs: true,
  theme: 'system'
}

const ZERO_PROGRESS: CrawlProgress = { crawled: 0, queued: 0, total: 0, rate: 0 }

// Stable so a hot-reloaded renderer reattaches to the same main-process Crawler.
const DEFAULT_CRAWL_ID = 'default'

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
    followInternalNofollow: s.followInternalNofollow,
    followExternalNofollow: s.followExternalNofollow,
    checkImages: s.checkImages,
    checkCss: s.checkCss,
    checkJs: s.checkJs
  }
}

interface AppState {
  crawlId: string
  url: string
  status: 'idle' | 'running' | 'paused' | 'done'
  view: 'reports' | 'library'
  rows: CrawlRow[]
  selectedUrl: string | null
  tab: TabId
  filter: FilterId
  search: string
  sortKey: string
  sortDir: 'asc' | 'desc'
  progress: CrawlProgress
  settings: Settings
  settingsOpen: boolean
  error: string | null
  setUrl: (url: string) => void
  setView: (view: AppState['view']) => void
  setTab: (tab: TabId) => void
  setFilter: (filter: FilterId) => void
  setSearch: (search: string) => void
  setSelectedUrl: (url: string | null) => void
  setStatus: (status: AppState['status']) => void
  setProgress: (progress: CrawlProgress) => void
  setError: (error: string | null) => void
  setSettings: (settings: Settings) => void
  setSettingsOpen: (open: boolean) => void
  setSort: (key: string) => void
  mergeRows: (batch: CrawlRow[]) => void
  setRows: (rows: CrawlRow[]) => void
  resetCrawl: () => void
}

export const useStore = create<AppState>((set) => ({
  crawlId: DEFAULT_CRAWL_ID,
  url: '',
  status: 'idle',
  view: 'reports',
  rows: [],
  selectedUrl: null,
  tab: 'internal',
  filter: 'all',
  search: '',
  sortKey: 'address',
  sortDir: 'asc',
  progress: ZERO_PROGRESS,
  settings: DEFAULT_SETTINGS,
  settingsOpen: false,
  error: null,
  setUrl: (url) => set({ url }),
  setView: (view) => set({ view }),
  setTab: (tab) => set({ tab, filter: 'all', view: 'reports' }),
  setFilter: (filter) => set({ filter }),
  setSearch: (search) => set({ search }),
  setSelectedUrl: (selectedUrl) => set({ selectedUrl }),
  setStatus: (status) => set({ status }),
  setProgress: (progress) => set({ progress }),
  setError: (error) => set({ error }),
  setSettings: (settings) => set({ settings }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setSort: (key) =>
    set((s) => ({
      sortKey: key,
      sortDir: s.sortKey === key && s.sortDir === 'asc' ? 'desc' : 'asc'
    })),
  // Upsert by address: live batches are deltas, and the done snapshot
  // resends every row with recomputed inlink counts.
  mergeRows: (batch) =>
    set((s) => {
      if (batch.length === 0) return s
      const map = new Map(s.rows.map((r) => [r.address, r]))
      for (const row of batch) map.set(row.address, row)
      return { rows: [...map.values()] }
    }),
  setRows: (rows) => set({ rows }),
  resetCrawl: () =>
    set({
      rows: [],
      selectedUrl: null,
      progress: ZERO_PROGRESS,
      error: null
    })
}))
