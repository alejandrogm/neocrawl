import type { CrawlRow, FilterId, TabId } from '../types'
import { isDupValue } from './duplicates'

export interface Column {
  key: keyof CrawlRow
  label: string
  numeric?: boolean
  format?: 'status' | 'indexability' | 'bytes' | 'seconds' | 'bool' | 'datetime'
}

export interface FilterCtx {
  dups: Map<string, string[]>
}

export interface FilterDef {
  id: FilterId
  label: string
  pred: (row: CrawlRow, ctx: FilterCtx) => boolean
}

export interface TabDef {
  id: TabId
  label: string
  columns: Column[]
  primaryText: keyof CrawlRow
  dupField?: keyof CrawlRow
  pred: (row: CrawlRow) => boolean
  filters: FilterDef[]
}

type AssetKind = 'html' | 'javascript' | 'css' | 'images' | 'pdf' | 'other'

function mimeOf(row: CrawlRow): string {
  return (row.contentType.split(';')[0] ?? '').trim().toLowerCase()
}

function pathOf(address: string): string {
  try {
    return new URL(address).pathname.toLowerCase()
  } catch {
    return address.toLowerCase()
  }
}

function kindOf(row: CrawlRow): AssetKind {
  const mime = mimeOf(row)
  const path = pathOf(row.address)
  if (mime === 'text/html' || mime === 'application/xhtml+xml') return 'html'
  if (mime === 'text/css' || path.endsWith('.css')) return 'css'
  if (
    mime === 'text/javascript' ||
    mime === 'application/javascript' ||
    mime === 'application/x-javascript' ||
    mime === 'application/ecmascript' ||
    mime.endsWith('+javascript') ||
    /\.(m?js)$/.test(path)
  ) {
    return 'javascript'
  }
  if (mime.startsWith('image/') || /\.(avif|bmp|gif|ico|jpe?g|png|svg|webp|tiff?)$/.test(path)) {
    return 'images'
  }
  if (mime === 'application/pdf' || path.endsWith('.pdf')) return 'pdf'
  return 'other'
}

function robotsFlags(row: CrawlRow): { noindex: boolean; nofollow: boolean } {
  const raw = `${row.metaRobots},${row.xRobotsTag}`.toLowerCase()
  const tokens = raw.split(/[,;]+/).map((t) => t.trim()).filter(Boolean)
  const none = tokens.includes('none')
  return {
    noindex: none || tokens.includes('noindex'),
    nofollow: none || tokens.includes('nofollow')
  }
}

function blockedByRobots(row: CrawlRow): boolean {
  return row.status === 'Blocked by robots.txt' || row.indexabilityStatus === 'Blocked by robots.txt'
}

function sameUrl(a: string, b: string): boolean {
  if (!a || !b) return false
  if (a === b) return true
  try {
    const ua = new URL(a)
    const ub = new URL(b)
    return ua.origin === ub.origin && ua.pathname === ub.pathname && ua.search === ub.search
  } catch {
    return false
  }
}

const ALL: FilterDef = { id: 'all', label: 'All', pred: () => true }

const COL = {
  address: { key: 'address', label: 'Address' },
  contentType: { key: 'contentType', label: 'Content Type' },
  statusCode: { key: 'statusCode', label: 'Status Code', numeric: true, format: 'status' },
  status: { key: 'status', label: 'Status' },
  indexability: { key: 'indexability', label: 'Indexability', format: 'indexability' },
  indexabilityStatus: { key: 'indexabilityStatus', label: 'Indexability Status' },
  title: { key: 'title', label: 'Title 1' },
  titleLength: { key: 'titleLength', label: 'Title 1 Length', numeric: true },
  metaDescription: { key: 'metaDescription', label: 'Meta Description 1' },
  metaDescriptionLength: {
    key: 'metaDescriptionLength',
    label: 'Meta Description 1 Length',
    numeric: true
  },
  h1: { key: 'h1', label: 'H1-1' },
  h1Length: { key: 'h1Length', label: 'H1-1 Length', numeric: true },
  h2_1: { key: 'h2_1', label: 'H2-1' },
  h2_2: { key: 'h2_2', label: 'H2-2' },
  canonical: { key: 'canonical', label: 'Canonical Link Element 1' },
  wordCount: { key: 'wordCount', label: 'Word Count', numeric: true },
  size: { key: 'size', label: 'Size (bytes)', numeric: true, format: 'bytes' },
  responseTime: {
    key: 'responseTime',
    label: 'Response Time (s)',
    numeric: true,
    format: 'seconds'
  },
  redirectUrl: { key: 'redirectUrl', label: 'Redirect URL' },
  inlinks: { key: 'inlinks', label: 'Inlinks', numeric: true },
  outlinks: { key: 'outlinks', label: 'Outlinks', numeric: true },
  crawlDepth: { key: 'crawlDepth', label: 'Crawl Depth', numeric: true },
  inSitemap: { key: 'inSitemap', label: 'In Sitemap', format: 'bool' },
  isSitemap: { key: 'isSitemap', label: 'Sitemap', format: 'bool' },
  foundOrder: { key: 'foundOrder', label: 'Found', numeric: true },
  foundAt: { key: 'foundAt', label: 'Found At', numeric: true, format: 'datetime' },
  alt: { key: 'alt', label: 'Alt Text' },
  metaRobots: { key: 'metaRobots', label: 'Meta Robots 1' },
  xRobotsTag: { key: 'xRobotsTag', label: 'X-Robots-Tag 1' }
} as const satisfies Record<string, Column>

/**
 * Tab membership and every sidebar filter are predicates over the same row
 * set. Components only look up ids; they never decide what "HTML" or
 * "Duplicate" means. Depth groups are the exception that still lives here:
 * the ids aren't known until we see the rows, so `filtersFor` extends this
 * table rather than letting the sidebar invent predicates.
 */
export const TABS: Record<TabId, TabDef> = {
  internal: {
    id: 'internal',
    label: 'Internal',
    primaryText: 'title',
    pred: (row) => row.internal,
    columns: [
      COL.address,
      COL.foundOrder,
      COL.foundAt,
      COL.contentType,
      COL.statusCode,
      COL.status,
      COL.indexability,
      COL.indexabilityStatus,
      COL.title,
      COL.titleLength,
      COL.h1,
      COL.canonical,
      COL.size,
      COL.wordCount,
      COL.crawlDepth,
      COL.inSitemap,
      COL.inlinks,
      COL.outlinks,
      COL.responseTime
    ],
    filters: [
      ALL,
      { id: 'html', label: 'HTML', pred: (row) => kindOf(row) === 'html' },
      { id: 'javascript', label: 'JavaScript', pred: (row) => kindOf(row) === 'javascript' },
      { id: 'css', label: 'CSS', pred: (row) => kindOf(row) === 'css' },
      { id: 'images', label: 'Images', pred: (row) => kindOf(row) === 'images' },
      { id: 'pdf', label: 'PDF', pred: (row) => kindOf(row) === 'pdf' },
      { id: 'other', label: 'Other', pred: (row) => kindOf(row) === 'other' }
    ]
  },
  external: {
    id: 'external',
    label: 'External',
    primaryText: 'title',
    pred: (row) => !row.internal,
    columns: [
      COL.address,
      COL.foundOrder,
      COL.contentType,
      COL.statusCode,
      COL.status,
      COL.indexability,
      COL.size,
      COL.responseTime
    ],
    filters: [
      ALL,
      { id: 'html', label: 'HTML', pred: (row) => kindOf(row) === 'html' },
      { id: 'images', label: 'Images', pred: (row) => kindOf(row) === 'images' },
      { id: 'other', label: 'Other', pred: (row) => kindOf(row) === 'other' }
    ]
  },
  'response-codes': {
    id: 'response-codes',
    label: 'Response Codes',
    primaryText: 'title',
    pred: () => true,
    columns: [
      COL.address,
      COL.foundOrder,
      COL.statusCode,
      COL.status,
      COL.indexability,
      COL.indexabilityStatus,
      COL.contentType,
      COL.redirectUrl,
      COL.size,
      COL.responseTime
    ],
    filters: [
      ALL,
      {
        id: 'no-response',
        label: 'No Response',
        pred: (row) => row.statusCode === 0 && !blockedByRobots(row)
      },
      {
        id: 'success',
        label: 'Success (2xx)',
        pred: (row) => row.statusCode >= 200 && row.statusCode < 300
      },
      {
        id: 'redirection',
        label: 'Redirection (3xx)',
        pred: (row) => row.statusCode >= 300 && row.statusCode < 400
      },
      {
        id: 'client-error',
        label: 'Client Error (4xx)',
        pred: (row) => row.statusCode >= 400 && row.statusCode < 500
      },
      {
        id: 'server-error',
        label: 'Server Error (5xx)',
        pred: (row) => row.statusCode >= 500 && row.statusCode < 600
      },
      {
        id: 'blocked-robots',
        label: 'Blocked by robots.txt',
        pred: blockedByRobots
      }
    ]
  },
  'page-titles': {
    id: 'page-titles',
    label: 'Page Titles',
    primaryText: 'title',
    dupField: 'title',
    pred: (row) => row.internal && kindOf(row) === 'html',
    columns: [COL.address, COL.foundOrder, COL.title, COL.titleLength, COL.indexability, COL.statusCode],
    filters: [
      ALL,
      { id: 'missing', label: 'Missing', pred: (row) => !row.title.trim() },
      { id: 'duplicate', label: 'Duplicate', pred: (row, ctx) => isDupValue(row.title, ctx.dups) },
      { id: 'over-60', label: 'Over 60 Characters', pred: (row) => row.titleLength > 60 },
      {
        id: 'below-30',
        label: 'Below 30 Characters',
        pred: (row) => row.titleLength > 0 && row.titleLength < 30
      },
      { id: 'multiple', label: 'Multiple', pred: (row) => row.titleCount > 1 }
    ]
  },
  'meta-description': {
    id: 'meta-description',
    label: 'Meta Description',
    primaryText: 'metaDescription',
    dupField: 'metaDescription',
    pred: (row) => row.internal && kindOf(row) === 'html',
    columns: [
      COL.address,
      COL.foundOrder,
      COL.metaDescription,
      COL.metaDescriptionLength,
      COL.title,
      COL.statusCode
    ],
    filters: [
      ALL,
      { id: 'missing', label: 'Missing', pred: (row) => !row.metaDescription.trim() },
      {
        id: 'duplicate',
        label: 'Duplicate',
        pred: (row, ctx) => isDupValue(row.metaDescription, ctx.dups)
      },
      {
        id: 'over-155',
        label: 'Over 155 Characters',
        pred: (row) => row.metaDescriptionLength > 155
      },
      {
        id: 'below-70',
        label: 'Below 70 Characters',
        pred: (row) => row.metaDescriptionLength > 0 && row.metaDescriptionLength < 70
      },
      { id: 'multiple', label: 'Multiple', pred: (row) => row.metaDescriptionCount > 1 }
    ]
  },
  h1: {
    id: 'h1',
    label: 'H1',
    primaryText: 'h1',
    dupField: 'h1',
    pred: (row) => row.internal && kindOf(row) === 'html',
    columns: [COL.address, COL.foundOrder, COL.h1, COL.h1Length, COL.title, COL.statusCode],
    filters: [
      ALL,
      { id: 'missing', label: 'Missing', pred: (row) => !row.h1.trim() },
      { id: 'duplicate', label: 'Duplicate', pred: (row, ctx) => isDupValue(row.h1, ctx.dups) },
      { id: 'over-70', label: 'Over 70 Characters', pred: (row) => row.h1Length > 70 },
      { id: 'multiple', label: 'Multiple', pred: (row) => row.h1Count > 1 }
    ]
  },
  h2: {
    id: 'h2',
    label: 'H2',
    primaryText: 'h2_1',
    dupField: 'h2_1',
    pred: (row) => row.internal && kindOf(row) === 'html',
    columns: [COL.address, COL.foundOrder, COL.h2_1, COL.h2_2, COL.title, COL.statusCode],
    filters: [
      ALL,
      { id: 'missing', label: 'Missing', pred: (row) => !row.h2_1.trim() },
      { id: 'duplicate', label: 'Duplicate', pred: (row, ctx) => isDupValue(row.h2_1, ctx.dups) },
      { id: 'over-70', label: 'Over 70 Characters', pred: (row) => row.h2_1.length > 70 },
      {
        id: 'multiple',
        label: 'Multiple',
        pred: (row) => Boolean(row.h2_1.trim() && row.h2_2.trim())
      }
    ]
  },
  images: {
    id: 'images',
    label: 'Images',
    primaryText: 'alt',
    pred: (row) => kindOf(row) === 'images',
    columns: [COL.address, COL.foundOrder, COL.contentType, COL.size, COL.alt, COL.statusCode],
    filters: [
      ALL,
      { id: 'over-100kb', label: 'Over 100 KB', pred: (row) => row.size > 100 * 1024 },
      { id: 'missing-alt', label: 'Missing Alt Text', pred: (row) => !row.alt.trim() },
      { id: 'alt-over-100', label: 'Alt Text Over 100 Characters', pred: (row) => row.alt.length > 100 }
    ]
  },
  canonicals: {
    id: 'canonicals',
    label: 'Canonicals',
    primaryText: 'title',
    pred: (row) => row.internal && kindOf(row) === 'html',
    columns: [COL.address, COL.foundOrder, COL.canonical, COL.indexability, COL.indexabilityStatus, COL.statusCode],
    filters: [
      ALL,
      {
        id: 'contains-canonical',
        label: 'Contains Canonical',
        pred: (row) => Boolean(row.canonical.trim())
      },
      {
        id: 'self-referencing',
        label: 'Self Referencing',
        pred: (row) => Boolean(row.canonical.trim()) && sameUrl(row.canonical, row.address)
      },
      {
        id: 'canonicalised',
        label: 'Canonicalised',
        pred: (row) =>
          Boolean(row.canonical.trim()) && !sameUrl(row.canonical, row.address)
      },
      { id: 'missing', label: 'Missing', pred: (row) => !row.canonical.trim() }
    ]
  },
  directives: {
    id: 'directives',
    label: 'Directives',
    primaryText: 'title',
    pred: (row) => row.internal && (kindOf(row) === 'html' || blockedByRobots(row)),
    columns: [
      COL.address,
      COL.foundOrder,
      COL.status,
      COL.metaRobots,
      COL.xRobotsTag,
      COL.indexability,
      COL.indexabilityStatus,
      COL.statusCode
    ],
    filters: [
      ALL,
      { id: 'index', label: 'Index', pred: (row) => !blockedByRobots(row) && !robotsFlags(row).noindex },
      { id: 'noindex', label: 'Noindex', pred: (row) => !blockedByRobots(row) && robotsFlags(row).noindex },
      { id: 'follow', label: 'Follow', pred: (row) => !blockedByRobots(row) && !robotsFlags(row).nofollow },
      { id: 'nofollow', label: 'Nofollow', pred: (row) => !blockedByRobots(row) && robotsFlags(row).nofollow },
      { id: 'nofollow-links', label: 'Nofollow Links', pred: (row) => row.hasNofollowLinks },
      { id: 'blocked-robots', label: 'Blocked by robots.txt', pred: blockedByRobots }
    ]
  },
  sitemaps: {
    id: 'sitemaps',
    label: 'Sitemaps',
    primaryText: 'title',
    pred: (row) => row.internal || row.isSitemap,
    columns: [
      COL.address,
      COL.foundOrder,
      COL.isSitemap,
      COL.inSitemap,
      COL.statusCode,
      COL.status,
      COL.indexability,
      COL.indexabilityStatus,
      COL.title,
      COL.canonical,
      COL.inlinks,
      COL.crawlDepth
    ],
    filters: [
      ALL,
      { id: 'crawled-sitemaps', label: 'Crawled sitemaps', pred: (row) => row.isSitemap },
      { id: 'in-sitemap', label: 'URLs in Sitemap', pred: (row) => row.inSitemap },
      {
        id: 'not-in-sitemap',
        label: 'URLs not in Sitemap',
        pred: (row) => !row.inSitemap && !row.isSitemap
      },
      {
        id: 'non-indexable-in-sitemap',
        label: 'Non-Indexable in Sitemap',
        pred: (row) => row.inSitemap && row.indexability === 'Non-Indexable'
      },
      {
        id: 'orphan-sitemap',
        label: 'Orphan URLs',
        pred: (row) => row.inSitemap && !row.isSitemap && row.uniqueInlinks === 0
      }
    ]
  },
  depth: {
    id: 'depth',
    label: 'Depth',
    primaryText: 'title',
    pred: (row) => row.internal,
    columns: [
      COL.address,
      COL.foundOrder,
      COL.crawlDepth,
      COL.statusCode,
      COL.title,
      COL.indexability,
      COL.inlinks
    ],
    filters: [ALL]
  }
}

export const TAB_ORDER: TabId[] = [
  'internal',
  'external',
  'response-codes',
  'page-titles',
  'meta-description',
  'h1',
  'h2',
  'images',
  'canonicals',
  'directives',
  'sitemaps',
  'depth'
]

export function filtersFor(tabId: TabId, rows: CrawlRow[]): FilterDef[] {
  const tab = TABS[tabId]
  if (tabId !== 'depth') return tab.filters
  const depths = new Set<number>()
  for (const row of rows) {
    if (tab.pred(row)) depths.add(row.crawlDepth)
  }
  const grouped: FilterDef[] = [...depths]
    .sort((a, b) => a - b)
    .map((d) => ({
      id: `depth-${d}` as FilterId,
      label: String(d),
      pred: (row: CrawlRow) => row.crawlDepth === d
    }))
  return [ALL, ...grouped]
}

export function tabCount(rows: CrawlRow[], tabId: TabId): number {
  const pred = TABS[tabId].pred
  let n = 0
  for (const row of rows) if (pred(row)) n += 1
  return n
}

export function sidebarCounts(
  rows: CrawlRow[],
  tabId: TabId,
  dups: Map<string, string[]>
): { id: FilterId; label: string; count: number }[] {
  const tab = TABS[tabId]
  const ctx: FilterCtx = { dups }
  const scoped: CrawlRow[] = []
  for (const row of rows) if (tab.pred(row)) scoped.push(row)
  return filtersFor(tabId, rows).map((f) => ({
    id: f.id,
    label: f.label,
    count:
      f.id === 'all' ? scoped.length : scoped.reduce((n, row) => n + (f.pred(row, ctx) ? 1 : 0), 0)
  }))
}

function compare(a: CrawlRow, b: CrawlRow, key: string): number {
  const av = a[key as keyof CrawlRow]
  const bv = b[key as keyof CrawlRow]
  if (typeof av === 'number' && typeof bv === 'number') return av - bv
  if (typeof av === 'boolean' && typeof bv === 'boolean') return Number(av) - Number(bv)
  return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' })
}

export function viewRows(
  rows: CrawlRow[],
  tabId: TabId,
  filterId: FilterId,
  search: string,
  sortKey: string,
  sortDir: 'asc' | 'desc',
  dups: Map<string, string[]>
): CrawlRow[] {
  const tab = TABS[tabId]
  const ctx: FilterCtx = { dups }
  const filter = filtersFor(tabId, rows).find((f) => f.id === filterId)
  if (!filter) return []
  const q = search.trim().toLowerCase()
  const out = rows.filter((row) => {
    if (!tab.pred(row) || !filter.pred(row, ctx)) return false
    if (!q) return true
    const extra = String(row[tab.primaryText] ?? '').toLowerCase()
    return row.address.toLowerCase().includes(q) || extra.includes(q)
  })
  const key = tab.columns.some((c) => c.key === sortKey) ? sortKey : 'address'
  const dir = sortDir === 'asc' ? 1 : -1
  out.sort((a, b) => dir * compare(a, b, key))
  return out
}
