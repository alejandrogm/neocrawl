/// <reference types="vite/client" />
declare const __BUILD_ID__: string

import type {
  CrawlConfig,
  CrawlLibrary,
  CrawlProgress,
  CrawlResult,
  CrawlRow,
  CrawlSnapshot,
  Link,
  Settings
} from './types'

declare global {
  interface Window {
    neocrawl: {
      start(config: CrawlConfig): Promise<void>
      pause(): Promise<void>
      resume(): Promise<void>
      stop(): Promise<void>
      clear(): Promise<void>
      getRows(): Promise<CrawlRow[]>
      getLinks(url: string): Promise<{ inlinks: Link[]; outlinks: Link[] }>
      exportCsv(rows: CrawlRow[], columns: string[]): Promise<string | null>
      saveCrawl(): Promise<string | null>
      openCrawl(): Promise<CrawlSnapshot | null>
      listCrawls(): Promise<CrawlLibrary>
      openCrawlPath(path: string): Promise<CrawlSnapshot>
      renameCrawl(path: string, name: string): Promise<{ path: string }>
      deleteCrawl(path: string): Promise<{ cleared: boolean }>
      revealCrawl(path: string): Promise<void>
      getSettings(): Promise<Settings>
      setSettings(s: Settings): Promise<void>
      onRows(cb: (rows: CrawlRow[]) => void): () => void
      onProgress(cb: (p: CrawlProgress) => void): () => void
      onDone(cb: (r: CrawlResult) => void): () => void
      onError(cb: (message: string) => void): () => void
      onMenu(cb: (command: string) => void): () => void
    }
  }
}

export {}
