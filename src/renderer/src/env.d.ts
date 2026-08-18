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
      start(crawlId: string, config: CrawlConfig): Promise<void>
      pause(crawlId: string): Promise<void>
      resume(crawlId: string): Promise<void>
      fix429(crawlId: string): Promise<void>
      stop(crawlId: string): Promise<void>
      clear(crawlId: string): Promise<void>
      close(crawlId: string): Promise<void>
      getRows(crawlId: string): Promise<CrawlRow[]>
      getLinks(crawlId: string, url: string): Promise<{ inlinks: Link[]; outlinks: Link[] }>
      exportCsv(rows: CrawlRow[], columns: string[], fileName: string): Promise<string | null>
      saveCrawl(crawlId: string): Promise<string | null>
      openCrawl(crawlId: string): Promise<CrawlSnapshot | null>
      listCrawls(): Promise<CrawlLibrary>
      openCrawlPath(crawlId: string, path: string): Promise<CrawlSnapshot>
      renameCrawl(path: string, name: string): Promise<{ path: string }>
      deleteCrawl(path: string): Promise<{ cleared: boolean }>
      revealCrawl(path: string): Promise<void>
      getSettings(): Promise<Settings>
      setSettings(s: Settings): Promise<void>
      onRows(cb: (payload: { crawlId: string; rows: CrawlRow[] }) => void): () => void
      onProgress(cb: (p: CrawlProgress & { crawlId: string }) => void): () => void
      onDone(cb: (r: CrawlResult & { crawlId: string }) => void): () => void
      onError(cb: (payload: { crawlId: string; message: string }) => void): () => void
      onMenu(cb: (command: string) => void): () => void
    }
  }
}

export {}
