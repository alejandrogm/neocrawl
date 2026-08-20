# neocrawl — Spec

A desktop SEO crawler. Enter a URL, crawl the site, get the tables Screaming Frog gives
you. v1 is deliberately the *basic* version: HTML crawling only, no JavaScript
rendering, no APIs, no scheduling.

## 1. What it does

1. User types a start URL, hits **Start**.
2. Main process crawls the site breadth-first, N requests in parallel, extracting SEO
   data per URL.
3. Rows stream to the renderer as they complete; tables and counts update live.
4. User filters, sorts, inspects a URL's detail, exports CSV.

## 2. Crawl engine (`src/main/crawler/`)

**Fetch.** Native `fetch` with `redirect: 'manual'` so each hop in a redirect chain is
its own recorded row. `User-Agent` is configurable, defaults to
`neocrawl/0.1 (+https://github.com/) Mozilla/5.0 compatible`.

**Frontier.** FIFO queue of `{ url, depth, foundOn }`. A `Set` of normalised URLs guards
against re-queueing. Concurrency is a worker pool (default 5) pulling from the queue;
the in-flight cap follows live `config.concurrency` so Fix 429 can drop it to 1 without
respawning workers. The crawl ends when the queue drains and every worker is idle.

**URL normalisation** (before dedupe): lowercase scheme+host, strip default port, strip
fragment, resolve `.`/`..`, keep query string as-is, keep trailing slash as-is (a
trailing-slash difference is a real different URL — the crawler reports it, it doesn't
paper over it).

**In-scope** = same registrable host as the start URL (subdomains optional, off by
default). Out-of-scope URLs are recorded as External with status only (a HEAD, or a GET
if HEAD is rejected) and are never followed.

**robots.txt** fetched once per host, parsed with `robots-parser`. When "Respect
robots.txt" is on (default), disallowed URLs are recorded with status
`Blocked by robots.txt` and not fetched. `Crawl-delay` is honoured when present.

**Limits** (settings): max URLs (default 10,000), max depth (default unlimited),
concurrency (default 5), timeout (default 20s), retry once on network error/timeout.

**Only `text/html` is parsed.** Other content types record status/size/type and stop.

**Controls:** Start, Pause (workers finish in-flight requests, queue holds), Resume,
Stop, Clear. **Fix 429** pauses, sets live concurrency to 1, and puts the start host on
the 429 backoff so Resume does not immediately re-hit the rate limit.

## 3. Data extracted per URL

| Field | Source |
|---|---|
| Address | final URL |
| Content-Type, Status Code, Status | response |
| Indexability, Indexability Status | derived — see §4 |
| Title 1, Title 1 Length, Title 1 Pixel Width* | `<title>` |
| Meta Description 1 (+ Length) | `<meta name=description>` |
| Meta Keywords 1 | `<meta name=keywords>` |
| H1-1, H1-1 Length, H2-1, H2-2 | headings, in document order |
| Meta Robots 1 | `<meta name=robots>` |
| X-Robots-Tag 1 | response header |
| Canonical Link Element 1 | `<link rel=canonical>` |
| Word Count | text content of `<body>` minus script/style/noscript |
| Size (bytes) | response body length |
| Response Time (s) | wall clock |
| Redirect URL, Redirect Type | `Location` + status |
| Inlinks, Outlinks, Unique Inlinks, Unique Outlinks | link graph |
| Crawl Depth | BFS level from start URL |
| Found | Discovery order (1 = start URL) |
| Found At | Wall-clock time the URL was first queued |
| Hreflang* | `<link rel=alternate hreflang>` |

`*` Pixel Width and Hreflang are stretch — ship the rest first.

**Link discovery:** `a[href]` (skip `mailto:`, `tel:`, `javascript:`, `#`-only),
`link[rel=canonical]`, `link[rel=alternate]`, `img[src]`, `script[src]`,
`link[rel=stylesheet]`. Respects `<base href>`. Links inside `nofollow` (page-level meta
or `rel=nofollow` on the anchor) are recorded but not followed when "Respect nofollow"
is on (default on).

**Link graph:** every discovered edge is stored as `{ from, to, anchor, alt, rel,
type: 'ahref' | 'img' | 'css' | 'js' | 'canonical' | 'hreflang' }`. Inlinks/outlinks
tables in the detail dock read straight off it.

## 4. Indexability

`Indexable` unless one of, first match wins, reported verbatim as *Indexability Status*:

`Blocked by robots.txt` · `Non-200` (with the code) · `Redirected` · `noindex` (meta or
X-Robots-Tag) · `Canonicalised` (canonical points elsewhere) · `Client Error` ·
`Server Error`

## 5. Tabs and their filters

Each tab is a view over the same row set. Sidebar lists the tab, then its filters, each
with a live count.

| Tab | Filters |
|---|---|
| **Internal** | All · HTML · JavaScript · CSS · Images · PDF · Other |
| **External** | All · HTML · Images · Other |
| **Response Codes** | All · No Response · Success (2xx) · Redirection (3xx) · Client Error (4xx) · Server Error (5xx) · Blocked by robots.txt |
| **Page Titles** | All · Missing · Duplicate · Over 60 Characters · Below 30 Characters · Multiple |
| **Meta Description** | All · Missing · Duplicate · Over 155 Characters · Below 70 Characters · Multiple |
| **H1** | All · Missing · Duplicate · Over 70 Characters · Multiple |
| **H2** | All · Missing · Duplicate · Over 70 Characters · Multiple |
| **Images** | All · Over 100 KB · Missing Alt Text · Alt Text Over 100 Characters |
| **Canonicals** | All · Contains Canonical · Self Referencing · Canonicalised · Missing |
| **Directives** | All · Index · Noindex · Follow · Nofollow · Nofollow Links · Blocked by robots.txt |
| **Depth** *(chart-free list)* | grouped by crawl depth |

Duplicate detection: exact string match, computed on demand over the current row set
(a `Map<value, url[]>` rebuilt when the crawl finishes or on request — not per row).

## 6. UI behaviour

- **Grid:** sortable by any column (click header, second click reverses), search box
  filters the address + the tab's primary text column, column set changes per tab.
- **Detail dock:** selecting a row shows a `.kv` list of every field, plus Inlinks /
  Outlinks / Image Details sub-tabs.
- **Export:** current tab + filter → CSV, via a native save dialog. Default name is
  `{issue}-{dd-mm-yyyy}-neocrawl.csv` (`title-missing-18-08-2026-neocrawl.csv`).
- **Save / Open crawl:** whole crawl serialised to a `.neocrawl` JSON file. Rows live in
  memory; there is no database in v1.
- **Settings modal:** concurrency, timeout, user agent, max URLs, max depth, respect
  robots.txt, respect nofollow, crawl subdomains, follow internal/external nofollow,
  check images/CSS/JS.
- **Theme:** light / dark / system, persisted.
- Keyboard: `⌘Enter` start · `⌘.` stop · `⌘F` focus search · `⌘E` export · `⌘,` settings.

## 7. IPC surface

```ts
window.neocrawl = {
  start(config: CrawlConfig): Promise<void>
  pause(): Promise<void>
  resume(): Promise<void>
  stop(): Promise<void>
  clear(): Promise<void>
  getRows(): Promise<CrawlRow[]>            // full snapshot, for reconnect
  getLinks(url: string): Promise<{ inlinks: Link[]; outlinks: Link[] }>
  exportCsv(rows: CrawlRow[], columns: string[]): Promise<string | null>
  saveCrawl(): Promise<string | null>
  openCrawl(): Promise<CrawlSnapshot | null>
  getSettings(): Promise<Settings>
  setSettings(s: Settings): Promise<void>
  onRows(cb: (rows: CrawlRow[]) => void): () => void       // batched, ~200ms
  onProgress(cb: (p: CrawlProgress) => void): () => void
  onDone(cb: (r: CrawlResult) => void): () => void
}
```

Rows are pushed **batched on a ~200 ms timer**, never one IPC message per URL — a fast
crawl would otherwise flood the renderer.

## 8. Explicitly out of scope for v1

JavaScript rendering · sitemap.xml crawling and comparison · scheduled crawls · Search
Console / Analytics / PageSpeed APIs · custom extraction (XPath/regex) · spelling &
grammar · structured-data validation · site visualisations · SQLite storage database
mode · crawl comparison · AMP · list mode / SERP mode · multi-crawl projects.
