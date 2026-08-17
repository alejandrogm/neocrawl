import robotsParser from 'robots-parser'
import { fetchUrl } from './fetcher'

interface CacheEntry {
  isAllowed: (url: string) => boolean
  crawlDelay: number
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
    private timeout: number
  ) {}

  private load(origin: string): Promise<CacheEntry> {
    const cached = this.cache.get(origin)
    if (cached) return cached
    const pending = this.fetchEntry(origin)
    this.cache.set(origin, pending)
    return pending
  }

  private async fetchEntry(origin: string): Promise<CacheEntry> {
    const allowAll: CacheEntry = { isAllowed: () => true, crawlDelay: 0 }
    const robotsUrl = `${origin}/robots.txt`
    try {
      const res = await fetchUrl(robotsUrl, {
        userAgent: this.userAgent,
        timeout: this.timeout,
        method: 'GET'
      })
      if (res.statusCode < 200 || res.statusCode >= 300 || !res.body) return allowAll
      const parser = parseRobots(robotsUrl, res.body.toString('utf8'))
      return {
        isAllowed: (url) => parser.isAllowed(url, this.userAgent) !== false,
        crawlDelay: parser.getCrawlDelay(this.userAgent) ?? 0
      }
    } catch {
      // Unreachable robots.txt is treated as allow-all — same as a 404.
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
}
