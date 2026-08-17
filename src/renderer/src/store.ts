import { create } from 'zustand'
import type { CrawlProgress, CrawlRow, FilterId, Settings, TabId } from './types'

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

interface AppState {
  url: string
  status: 'idle' | 'running' | 'paused' | 'done'
  rows: CrawlRow[]
  selectedUrl: string | null
  tab: TabId
  filter: FilterId
  search: string
  sortKey: string
  sortDir: 'asc' | 'desc'
  progress: CrawlProgress
  settings: Settings
  error: string | null
  setUrl: (url: string) => void
  setTab: (tab: TabId) => void
  setFilter: (filter: FilterId) => void
  setSearch: (search: string) => void
  setSelectedUrl: (url: string | null) => void
}

export const useStore = create<AppState>((set) => ({
  url: '',
  status: 'idle',
  rows: [],
  selectedUrl: null,
  tab: 'internal',
  filter: 'all',
  search: '',
  sortKey: 'address',
  sortDir: 'asc',
  progress: { crawled: 0, queued: 0, total: 0, rate: 0 },
  settings: DEFAULT_SETTINGS,
  error: null,
  setUrl: (url) => set({ url }),
  setTab: (tab) => set({ tab, filter: 'all' }),
  setFilter: (filter) => set({ filter }),
  setSearch: (search) => set({ search }),
  setSelectedUrl: (selectedUrl) => set({ selectedUrl })
}))
