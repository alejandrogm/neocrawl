import robotsParser from 'robots-parser'
import { fetchUrl } from './fetcher'

interface CacheEntry {
  isAllowed: (url: string) => boolean
  crawlDelay: number
  sitemaps: string[]
}

function parseRobots(robotsUrl: string, body: string): ReturnType<typeof robotsParser> {
  const fn =
    typeof robotsParser === 'function'
      ? robotsParser
      : (robotsParser as unknown as { default: typeof robotsParser }).default
  return fn(robotsUrl, body)
}

export class RobotsCache {
  private cache = new Map<string, Promise<CacheEntry>>()

  constructor(
    private userAgent: string,
    private timeout: number,
    private onError?: (message: string) => void
  ) {}

  private load(origin: string): Promise<CacheEntry> {
    const cached = this.cache.get(origin)
    if (cached) return cached
    const pending = this.fetchEntry(origin)
    this.cache.set(origin, pending)
    return pending
  }

  private async fetchEntry(origin: string): Promise<CacheEntry> {
    const allowAll: CacheEntry = { isAllowed: () => true, crawlDelay: 0, sitemaps: [] }
    const robotsUrl = `${origin}/robots.txt`
    try {
      const res = await fetchUrl(robotsUrl, {
        userAgent: this.userAgent,
        timeout: this.timeout,
        method: 'GET'
      })
      // 404 / empty body: no robots.txt, allow-all. Network and 5xx mean we
      // couldn't check, so allow-all but tell the UI instead of failing closed.
      if (res.statusCode === 0 || res.statusCode >= 500) {
        const reason = res.statusText || (res.statusCode ? String(res.statusCode) : 'Network Error')
        this.onError?.(`Could not fetch robots.txt for ${origin} (${reason}). Treating as allow-all.`)
        return allowAll
      }
      if (res.statusCode < 200 || res.statusCode >= 300 || !res.body) return allowAll
      const parser = parseRobots(robotsUrl, res.body.toString('utf8'))
      return {
        isAllowed: (url) => parser.isAllowed(url, this.userAgent) !== false,
        crawlDelay: parser.getCrawlDelay(this.userAgent) ?? 0,
        sitemaps: parser.getSitemaps()
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Network Error'
      this.onError?.(`Could not fetch robots.txt for ${origin} (${reason}). Treating as allow-all.`)
      return allowAll
    }
  }

  async isAllowed(url: string): Promise<boolean> {
    try {
      const entry = await this.load(new URL(url).origin)
      return entry.isAllowed(url)
    } catch {
      return true
    }
  }

  async crawlDelay(url: string): Promise<number> {
    try {
      const entry = await this.load(new URL(url).origin)
      return entry.crawlDelay
    } catch {
      return 0
    }
  }

  async getSitemaps(url: string): Promise<string[]> {
    try {
      const entry = await this.load(new URL(url).origin)
      return entry.sitemaps
    } catch {
      return []
    }
  }
}
