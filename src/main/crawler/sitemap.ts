import { load } from 'cheerio'

export const SITEMAP_DOC_CAP = 50

export type ParsedSitemap = {
  kind: 'urlset' | 'sitemapindex' | 'none'
  locs: string[]
}

function locTexts($: ReturnType<typeof load>, selector: string): string[] {
  const locs: string[] = []
  $(selector).each((_, el) => {
    const text = $(el).text().trim()
    if (text) locs.push(text)
  })
  return locs
}

export function parseSitemapXml(xml: string): ParsedSitemap {
  try {
    const $ = load(xml, { xmlMode: true })
    if ($('urlset').length) return { kind: 'urlset', locs: locTexts($, 'urlset url > loc') }
    if ($('sitemapindex').length) {
      return { kind: 'sitemapindex', locs: locTexts($, 'sitemapindex sitemap > loc') }
    }
    return { kind: 'none', locs: [] }
  } catch {
    return { kind: 'none', locs: [] }
  }
}

function isGzipSitemap(url: string): boolean {
  try {
    return new URL(url).pathname.toLowerCase().endsWith('.gz')
  } catch {
    return false
  }
}

export async function collectSitemapUrls(opts: {
  seeds: string[]
  fetchXml: (url: string) => Promise<string | null>
  maxDocuments?: number
}): Promise<string[]> {
  const max = opts.maxDocuments ?? SITEMAP_DOC_CAP
  const fetched = new Set<string>()
  const pages: string[] = []
  const nested: string[] = []

  async function fetchDoc(url: string): Promise<ParsedSitemap | null> {
    // .xml.gz needs decompression we do not do; skip rather than fetch bytes we cannot parse.
    if (isGzipSitemap(url)) return null
    if (fetched.has(url) || fetched.size >= max) return null
    fetched.add(url)
    let xml: string | null
    try {
      xml = await opts.fetchXml(url)
    } catch {
      return null
    }
    if (xml == null) return null
    return parseSitemapXml(xml)
  }

  for (const seed of opts.seeds) {
    const doc = await fetchDoc(seed)
    if (!doc) continue
    if (doc.kind === 'urlset') pages.push(...doc.locs)
    else if (doc.kind === 'sitemapindex') nested.push(...doc.locs)
  }

  for (const child of nested) {
    const doc = await fetchDoc(child)
    if (!doc) continue
    if (doc.kind === 'urlset') pages.push(...doc.locs)
  }

  return pages
}
