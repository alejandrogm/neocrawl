export interface FrontierItem {
  url: string
  depth: number
  foundOn: string
  foundOrder: number
  foundAt: number
}

function isHttpUrl(u: URL): boolean {
  return u.protocol === 'http:' || u.protocol === 'https:'
}

/**
 * WHATWG `URL` already resolves `.`/`..` and lowercases the scheme. We only
 * touch host case, default ports, and the fragment. Trailing slashes on a path
 * are left alone — `/foo` and `/foo/` are different URLs and the crawl reports
 * both. Origin-only input (`https://example.com`) still becomes `…/` because
 * that is the URL standard, not us collapsing a slash.
 */
export function normaliseUrl(input: string, base?: string): string | null {
  let u: URL
  try {
    u = base ? new URL(input, base) : new URL(input)
  } catch {
    return null
  }
  if (!isHttpUrl(u)) return null
  u.hash = ''
  u.hostname = u.hostname.toLowerCase()
  if (
    (u.protocol === 'http:' && u.port === '80') ||
    (u.protocol === 'https:' && u.port === '443')
  ) {
    u.port = ''
  }
  return u.href
}

function isIpHost(host: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':')
}

/**
 * Two-label heuristic, not the public suffix list. `www.example.com` and
 * `blog.example.com` share `example.com`; `bbc.co.uk` is wrong and we live
 * with it so we don't take a PSL dependency for v1.
 */
export function registrableHost(host: string): string {
  const h = host.replace(/\.$/, '').toLowerCase()
  if (isIpHost(h)) return h
  const parts = h.split('.')
  if (parts.length <= 2) return h
  return parts.slice(-2).join('.')
}

export function inScope(url: string, startUrl: string, crawlSubdomains: boolean): boolean {
  let host: string
  let startHost: string
  try {
    host = new URL(url).hostname
    startHost = new URL(startUrl).hostname
  } catch {
    return false
  }
  if (crawlSubdomains) return registrableHost(host) === registrableHost(startHost)
  return host === startHost
}

export class Frontier {
  private q: FrontierItem[] = []
  private seen = new Set<string>()
  private nextOrder = 1
  private stamps = new Map<string, { order: number; at: number }>()

  get queued(): number {
    return this.q.length
  }

  get seenCount(): number {
    return this.seen.size
  }

  has(url: string): boolean {
    return this.seen.has(url)
  }

  enqueue(
    url: string,
    depth: number,
    foundOn: string,
    maxUrls: number,
    maxDepth: number | null
  ): boolean {
    const norm = normaliseUrl(url, foundOn || undefined)
    if (!norm) return false
    if (this.seen.has(norm)) return false
    if (maxDepth !== null && depth > maxDepth) return false
    if (this.seen.size >= maxUrls) return false
    this.seen.add(norm)
    const stamp = this.stamp(norm)
    this.q.push({
      url: norm,
      depth,
      foundOn,
      foundOrder: stamp.order,
      foundAt: stamp.at
    })
    return true
  }

  // Sitemap docs are fetched before workers run. Marking them seen here
  // stops a later in-page link from fetching the same XML twice.
  remember(url: string): { order: number; at: number } | null {
    const norm = normaliseUrl(url)
    if (!norm) return null
    this.seen.add(norm)
    return this.stamp(norm)
  }

  private stamp(norm: string): { order: number; at: number } {
    const existing = this.stamps.get(norm)
    if (existing) return existing
    const next = { order: this.nextOrder++, at: Date.now() }
    this.stamps.set(norm, next)
    return next
  }

  dequeue(): FrontierItem | undefined {
    return this.q.shift()
  }

  reset(): void {
    this.q = []
    this.seen.clear()
    this.nextOrder = 1
    this.stamps.clear()
  }
}
