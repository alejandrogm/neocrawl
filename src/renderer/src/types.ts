export interface CrawlRow {
  address: string
  contentType: string
  statusCode: number
  status: string
  indexability: 'Indexable' | 'Non-Indexable'
  indexabilityStatus: string
  title: string
  titleLength: number
  titleCount: number
  metaDescription: string
  metaDescriptionLength: number
  metaDescriptionCount: number
  metaKeywords: string
  h1: string
  h1Length: number
  h1Count: number
  h2_1: string
  h2_2: string
  hasNofollowLinks: boolean
  metaRobots: string
  xRobotsTag: string
  canonical: string
  wordCount: number
  size: number
  responseTime: number
  redirectUrl: string
  redirectType: string
  inlinks: number
  outlinks: number
  uniqueInlinks: number
  uniqueOutlinks: number
  crawlDepth: number
  internal: boolean
  alt: string
  inSitemap: boolean
  isSitemap: boolean
  foundOrder: number
  foundAt: number
}

export interface Link {
  from: string
  to: string
  anchor: string
  alt: string
  rel: string
  type: 'ahref' | 'img' | 'css' | 'js' | 'canonical' | 'hreflang'
}

export interface CrawlConfig {
  startUrl: string
  concurrency: number
  timeout: number
  userAgent: string
  maxUrls: number
  maxDepth: number | null
  respectRobots: boolean
  respectNofollow: boolean
  crawlSubdomains: boolean
  crawlSitemaps: boolean
  customSitemap: string
  crawlSitemapOnly: boolean
  followInternalNofollow: boolean
  followExternalNofollow: boolean
  checkImages: boolean
  checkCss: boolean
  checkJs: boolean
}

export interface Settings {
  concurrency: number
  timeout: number
  userAgent: string
  maxUrls: number
  maxDepth: number | null
  respectRobots: boolean
  respectNofollow: boolean
  crawlSubdomains: boolean
  crawlSitemaps: boolean
  customSitemap: string
  crawlSitemapOnly: boolean
  followInternalNofollow: boolean
  followExternalNofollow: boolean
  checkImages: boolean
  checkCss: boolean
  checkJs: boolean
  theme: 'light' | 'dark' | 'system'
}

export interface CrawlProgress {
  crawled: number
  queued: number
  total: number
  rate: number
}

export interface CrawlResult {
  crawled: number
  durationMs: number
}

export interface CrawlSnapshot {
  rows: CrawlRow[]
  links: Link[]
  config: CrawlConfig
}

export interface CrawlLibraryEntry {
  path: string
  name: string
  host: string
  startedAt: number
  urlCount: number
  size: number
}

export interface CrawlLibrary {
  crawls: CrawlLibraryEntry[]
  open: { crawlId: string; path: string }[]
}

export type TabId =
  | 'internal'
  | 'external'
  | 'response-codes'
  | 'page-titles'
  | 'meta-description'
  | 'h1'
  | 'h2'
  | 'images'
  | 'canonicals'
  | 'directives'
  | 'sitemaps'
  | 'depth'

export type FilterId =
  | 'all'
  | 'html'
  | 'javascript'
  | 'css'
  | 'images'
  | 'pdf'
  | 'other'
  | 'no-response'
  | 'success'
  | 'redirection'
  | 'client-error'
  | 'server-error'
  | 'blocked-robots'
  | 'missing'
  | 'duplicate'
  | 'over-60'
  | 'below-30'
  | 'multiple'
  | 'over-155'
  | 'below-70'
  | 'over-70'
  | 'over-100kb'
  | 'missing-alt'
  | 'alt-over-100'
  | 'contains-canonical'
  | 'self-referencing'
  | 'canonicalised'
  | 'index'
  | 'noindex'
  | 'follow'
  | 'nofollow'
  | 'nofollow-links'
  | 'in-sitemap'
  | 'not-in-sitemap'
  | 'crawled-sitemaps'
  | 'non-indexable-in-sitemap'
  | 'orphan-sitemap'
  | `depth-${number}`
