import { resolve } from 'node:path'
import { createCrawlDb, newCrawlPath, openCrawlDb, type CrawlDb } from '../store/db'
import { extractHtml, decodeBody, isHtmlContentType, type DiscoveredLink } from './extract'
import { fetchUrl } from './fetcher'
import { classifyIndexability } from './indexability'
import { Frontier, inScope, normaliseUrl, type FrontierItem } from './queue'
import { RobotsCache } from './robots'
import type { CrawlConfig, CrawlProgress, CrawlResult, CrawlRow, CrawlSnapshot, Link } from './types'

export type CrawlHooks = {
  onRows: (rows: CrawlRow[]) => void
  onProgress: (p: CrawlProgress) => void
  onDone: (r: CrawlResult) => void
  onError: (message: string) => void
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * When Crawl-delay is set, requests to that host are serialised and spaced.
 * Delay 0 leaves the worker pool free to hit the host in parallel — otherwise
 * a 5-wide pool would ignore the directive.
 *
 * Lives on the crawl pool, not on a Crawler: two tabs on the same host must
 * share one chain, or each would honour Crawl-delay: 2 independently and hit
 * twice as fast as the host asked.
 */
export class HostGate {
  private chain = new Map<string, Promise<void>>()

  async run<T>(host: string, delaySec: number, fn: () => Promise<T>): Promise<T> {
    if (delaySec <= 0) return fn()
    const prev = this.chain.get(host) ?? Promise.resolve()
    let release!: () => void
    const mine = new Promise<void>((r) => {
      release = r
    })
    this.chain.set(
      host,
      prev.then(() => mine).catch(() => undefined)
    )
    await prev
    try {
      return await fn()
    } finally {
      void sleep(delaySec * 1000).then(release)
    }
  }
}

function blankRow(address: string): CrawlRow {
  return {
    address,
    contentType: '',
    statusCode: 0,
    status: '',
    indexability: 'Non-Indexable',
    indexabilityStatus: '',
    title: '',
    titleLength: 0,
    titleCount: 0,
    metaDescription: '',
    metaDescriptionLength: 0,
    metaDescriptionCount: 0,
    metaKeywords: '',
    h1: '',
    h1Length: 0,
    h1Count: 0,
    h2_1: '',
    h2_2: '',
    hasNofollowLinks: false,
    metaRobots: '',
    xRobotsTag: '',
    canonical: '',
    wordCount: 0,
    size: 0,
    responseTime: 0,
    redirectUrl: '',
    redirectType: '',
    inlinks: 0,
    outlinks: 0,
    uniqueInlinks: 0,
    uniqueOutlinks: 0,
    crawlDepth: 0,
    internal: true,
    alt: ''
  }
}

function ensureStartUrl(input: string): string {
  const trimmed = input.trim()
  if (!trimmed) throw new Error('Start URL is empty')
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  const norm = normaliseUrl(withScheme)
  if (!norm) throw new Error(`Invalid start URL: ${input}`)
  return norm
}

export class Crawler {
  private gen = 0
  private stopped = true
  private paused = false
  private inFlight = 0
  private startedAt = 0
  private startUrl = ''
  // Every URL in the start URL's own redirect chain. Membership is what lets a
  // hop move the crawl's scope host; a link found on a page never can.
  private startChain = new Set<string>()
  private config: CrawlConfig | null = null
  private hooks: CrawlHooks | null = null
  private frontier = new Frontier()
  private rows = new Map<string, CrawlRow>()
  private links: Link[] = []
  private pendingRows: CrawlRow[] = []
  private pendingLinks: Link[] = []
  private store: CrawlDb | null = null
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(private readonly gate: HostGate) {}

  start(config: CrawlConfig, hooks: CrawlHooks, crawlsDir: string): void {
    const startUrl = ensureStartUrl(config.startUrl)
    this.stopped = true
    this.gen += 1
    const gen = this.gen
    this.resetState()
    this.stopped = false
    this.paused = false
    this.config = config
    this.hooks = hooks
    this.startUrl = startUrl
    this.startChain = new Set([startUrl])
    this.startedAt = Date.now()
    this.store = createCrawlDb(newCrawlPath(crawlsDir, startUrl), {
      startUrl,
      config,
      startedAt: this.startedAt
    })
    this.frontier.enqueue(startUrl, 0, '', config.maxUrls, config.maxDepth)
    this.ensureTimer()
    void this.run(gen)
  }

  pause(): void {
    if (!this.stopped) this.paused = true
  }

  resume(): void {
    if (!this.stopped) this.paused = false
  }

  stop(): void {
    this.stopped = true
    this.paused = false
  }

  clear(): void {
    this.stopped = true
    this.paused = false
    this.gen += 1
    this.resetState()
    this.stopTimer()
  }

  getRows(): CrawlRow[] {
    return [...this.rows.values()]
  }

  getLinks(url: string): { inlinks: Link[]; outlinks: Link[] } {
    const inlinks = this.links.filter((l) => l.to === url)
    const outlinks = this.links.filter((l) => l.from === url)
    return { inlinks, outlinks }
  }

  getDbPath(): string | null {
    return this.store?.path ?? null
  }

  isBusy(): boolean {
    return !this.stopped
  }

  closeMatching(path: string): boolean {
    if (!this.store) return false
    if (resolve(this.store.path) !== resolve(path)) return false
    this.closeStore()
    return true
  }

  isOpenPath(path: string): boolean {
    return this.store != null && resolve(this.store.path) === resolve(path)
  }

  copyTo(dest: string): void {
    if (!this.store) throw new Error('Nothing to save — crawl a site first')
    this.store.copyTo(dest)
  }

  openFile(path: string): CrawlSnapshot {
    this.stopped = true
    this.paused = false
    this.gen += 1
    this.resetState()
    this.stopTimer()
    const store = openCrawlDb(path)
    try {
      const snapshot = store.load()
      this.store = store
      this.config = { ...snapshot.config }
      this.startUrl = snapshot.config.startUrl
      this.startChain = new Set([snapshot.config.startUrl])
      this.links = snapshot.links.map((l) => ({ ...l }))
      for (const row of snapshot.rows) this.rows.set(row.address, { ...row })
      return snapshot
    } catch (err) {
      store.close()
      throw err
    }
  }

  private closeStore(): void {
    this.store?.close()
    this.store = null
  }

  private resetState(): void {
    this.closeStore()
    this.frontier.reset()
    this.rows.clear()
    this.links = []
    this.pendingRows = []
    this.pendingLinks = []
    this.inFlight = 0
    this.config = null
    this.hooks = null
    this.startUrl = ''
    this.startChain = new Set()
  }

  private ensureTimer(): void {
    if (this.timer) return
    this.timer = setInterval(() => this.flush(), 200)
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private flush(): void {
    // Persistence rides the same 200 ms flush that already batches rows to the
    // renderer. A second timer would only add a second fsync cadence.
    const rows = this.pendingRows
    const links = this.pendingLinks
    if (this.store && (rows.length || links.length)) {
      this.store.writeBatch(rows, links, this.rows.size)
    }
    this.pendingLinks = []
    if (rows.length) {
      this.hooks?.onRows(rows)
      this.pendingRows = []
    }
    this.hooks?.onProgress(this.progress())
  }

  private progress(): CrawlProgress {
    const crawled = this.rows.size
    const queued = this.frontier.queued
    const elapsed = (Date.now() - this.startedAt) / 1000
    return {
      crawled,
      queued,
      total: crawled + queued + this.inFlight,
      rate: elapsed > 0 ? crawled / elapsed : 0
    }
  }

  private emitRow(row: CrawlRow): void {
    this.pendingRows.push({ ...row })
  }

  private async run(gen: number): Promise<void> {
    const config = this.config
    if (!config) return
    const concurrency = Math.max(1, config.concurrency)
    const robots = new RobotsCache(config.userAgent, config.timeout, (msg) =>
      this.hooks?.onError(msg)
    )
    const workers = Array.from({ length: concurrency }, () => this.worker(gen, robots))
    try {
      await Promise.all(workers)
    } catch (err) {
      if (gen === this.gen) {
        this.hooks?.onError(err instanceof Error ? err.message : 'Crawl failed')
      }
    }
    if (gen !== this.gen) return
    this.finish(gen)
  }

  private async worker(gen: number, robots: RobotsCache): Promise<void> {
    while (gen === this.gen && !this.stopped) {
      if (this.paused) {
        await sleep(50)
        continue
      }
      const item = this.frontier.dequeue()
      if (!item) {
        if (this.inFlight === 0) return
        await sleep(30)
        continue
      }
      this.inFlight += 1
      try {
        await this.crawlOne(item, gen, robots)
      } catch (err) {
        if (gen !== this.gen) return
        const row = blankRow(item.url)
        row.internal = inScope(item.url, this.startUrl, this.config?.crawlSubdomains ?? false)
        row.crawlDepth = item.depth
        row.status = 'Network Error'
        Object.assign(row, classifyIndexability({ ...row, blockedByRobots: false }))
        this.rows.set(item.url, row)
        this.emitRow(row)
        const detail = err instanceof Error ? err.message : String(err)
        this.hooks?.onError(`${item.url}: ${detail}`)
      } finally {
        this.inFlight -= 1
      }
    }
  }

  private async crawlOne(item: FrontierItem, gen: number, robots: RobotsCache): Promise<void> {
    const config = this.config
    if (!config || gen !== this.gen) return

    const internal = inScope(item.url, this.startUrl, config.crawlSubdomains)
    const row = blankRow(item.url)
    row.internal = internal
    row.crawlDepth = item.depth
    row.alt = this.links.find((l) => l.to === item.url && l.alt)?.alt ?? ''

    if (config.respectRobots) {
      const allowed = await robots.isAllowed(item.url)
      if (gen !== this.gen) return
      if (!allowed) {
        row.status = 'Blocked by robots.txt'
        Object.assign(row, classifyIndexability({ ...row, blockedByRobots: true }))
        this.rows.set(item.url, row)
        this.emitRow(row)
        return
      }
    }

    let host = ''
    try {
      host = new URL(item.url).hostname
    } catch {
      row.status = 'Network Error'
      Object.assign(row, classifyIndexability({ ...row, blockedByRobots: false }))
      this.rows.set(item.url, row)
      this.emitRow(row)
      return
    }

    const delay = config.respectRobots ? await robots.crawlDelay(item.url) : 0
    if (gen !== this.gen) return

    const result = await this.gate.run(host, delay, () =>
      fetchUrl(item.url, {
        timeout: config.timeout,
        userAgent: config.userAgent,
        method: internal ? 'GET' : 'HEAD'
      })
    )
    if (gen !== this.gen) return

    row.statusCode = result.statusCode
    row.status = result.statusText || (result.statusCode ? String(result.statusCode) : 'No Response')
    // Per-URL timeouts already appear as rows. The start URL is what the user
    // typed, so a total miss also raises the banner rather than looking like
    // an empty successful crawl.
    if (item.url === this.startUrl && result.statusCode === 0) {
      this.hooks?.onError(`${item.url}: ${row.status}`)
    }
    row.contentType = result.contentType
    row.xRobotsTag = result.xRobotsTag
    row.size = result.size
    row.responseTime = result.responseTime
    row.redirectUrl = result.redirectUrl ? (normaliseUrl(result.redirectUrl, item.url) ?? result.redirectUrl) : ''
    if (result.statusCode >= 300 && result.statusCode < 400) {
      row.redirectType = 'HTTP Redirect'
    }

    const isRedirect = result.statusCode >= 300 && result.statusCode < 400
    const canParse =
      internal &&
      !isRedirect &&
      !!result.body &&
      isHtmlContentType(result.contentType)

    if (canParse && result.body) {
      const extracted = extractHtml(decodeBody(result.body, result.contentType), item.url)
      row.title = extracted.title
      row.titleLength = extracted.title.length
      row.titleCount = extracted.titleCount
      row.metaDescription = extracted.metaDescription
      row.metaDescriptionLength = extracted.metaDescription.length
      row.metaDescriptionCount = extracted.metaDescriptionCount
      row.metaKeywords = extracted.metaKeywords
      row.h1 = extracted.h1
      row.h1Length = extracted.h1.length
      row.h1Count = extracted.h1Count
      row.h2_1 = extracted.h2_1
      row.h2_2 = extracted.h2_2
      row.metaRobots = extracted.metaRobots
      row.canonical = extracted.canonical
      row.wordCount = extracted.wordCount
      row.hasNofollowLinks = extracted.hasNofollowLinks
      this.recordLinks(item, extracted.links, config)
    }

    Object.assign(
      row,
      classifyIndexability({
        blockedByRobots: false,
        statusCode: row.statusCode,
        metaRobots: row.metaRobots,
        xRobotsTag: row.xRobotsTag,
        canonical: row.canonical,
        address: row.address
      })
    )

    this.rows.set(item.url, row)
    this.emitRow(row)

    // A start URL that redirects hands the crawl a new home: `candidleap.com`
    // 301s to `www.candidleap.com`, and the site the user asked for is the one
    // their URL actually lands on, not the one they typed. So a hop in the
    // start URL's own chain moves the scope host with it — otherwise the whole
    // crawl is a single External row and nothing gets crawled. Only the start
    // chain can do this, and only for a few hops, so a redirect loop can't drag
    // scope across the web.
    if (internal && row.redirectUrl && this.startChain.has(item.url) && this.startChain.size <= 5) {
      this.startChain.add(row.redirectUrl)
      this.startUrl = row.redirectUrl
    }

    // Redirect hops are recorded as their own rows; same depth so maxDepth 0
    // still follows the start URL's redirect onto the destination page.
    if (internal && row.redirectUrl) {
      this.frontier.enqueue(row.redirectUrl, item.depth, item.url, config.maxUrls, config.maxDepth)
    }
  }

  private recordLinks(item: FrontierItem, discovered: DiscoveredLink[], config: CrawlConfig): void {
    for (const d of discovered) {
      const to = normaliseUrl(d.href, item.url)
      if (!to) continue
      const link: Link = {
        from: item.url,
        to,
        anchor: d.anchor,
        alt: d.alt,
        rel: d.rel,
        type: d.type
      }
      this.links.push(link)
      this.pendingLinks.push(link)

      let follow = true
      if (d.type === 'img' && !config.checkImages) follow = false
      else if (d.type === 'css' && !config.checkCss) follow = false
      else if (d.type === 'js' && !config.checkJs) follow = false
      else if (d.type === 'ahref' && d.nofollow && config.respectNofollow) {
        const targetInternal = inScope(to, this.startUrl, config.crawlSubdomains)
        if (targetInternal && !config.followInternalNofollow) follow = false
        if (!targetInternal && !config.followExternalNofollow) follow = false
      }
      if (follow) {
        this.frontier.enqueue(to, item.depth + 1, item.url, config.maxUrls, config.maxDepth)
      }
    }
  }

  private recomputeLinkCounts(): void {
    for (const row of this.rows.values()) {
      row.inlinks = 0
      row.outlinks = 0
      row.uniqueInlinks = 0
      row.uniqueOutlinks = 0
    }
    const outgoing = new Map<string, string[]>()
    const incoming = new Map<string, string[]>()
    for (const l of this.links) {
      const outs = outgoing.get(l.from)
      if (outs) outs.push(l.to)
      else outgoing.set(l.from, [l.to])
      const ins = incoming.get(l.to)
      if (ins) ins.push(l.from)
      else incoming.set(l.to, [l.from])
    }
    for (const [url, tos] of outgoing) {
      const row = this.rows.get(url)
      if (!row) continue
      row.outlinks = tos.length
      row.uniqueOutlinks = new Set(tos).size
    }
    for (const [url, froms] of incoming) {
      const row = this.rows.get(url)
      if (!row) continue
      row.inlinks = froms.length
      row.uniqueInlinks = new Set(froms).size
    }
  }

  private finish(gen: number): void {
    if (gen !== this.gen) return
    this.stopped = true
    this.recomputeLinkCounts()
    this.stopTimer()
    const leftoverLinks = this.pendingLinks
    this.pendingRows = []
    this.pendingLinks = []
    const snapshot = this.getRows()
    if (this.store) {
      this.store.writeBatch(snapshot, leftoverLinks, snapshot.length)
      this.store.finish(Date.now(), snapshot.length)
    }
    if (snapshot.length) this.hooks?.onRows(snapshot)
    this.hooks?.onProgress(this.progress())
    this.hooks?.onDone({
      crawled: snapshot.length,
      durationMs: Date.now() - this.startedAt
    })
  }
}
