# Multiple crawls

One window, several crawls open at once, each in its own tab — running, paused, or just
sitting there being read.

## Shape

The single `Crawler` in `src/main/index.ts` becomes a **pool**: `Map<crawlId, Crawler>`.
A `Crawler` already owns everything a crawl needs (frontier, worker loop, config, rows,
links, database handle), so the instance is the unit of concurrency and nothing inside
it has to change. `crawlId` is a short opaque string minted when a tab is created.

**Every IPC channel takes `crawlId` as its first argument**, and every event carries it:

```ts
start(crawlId, config)   pause(crawlId)   resume(crawlId)   stop(crawlId)
getRows(crawlId)         getLinks(crawlId, url)             close(crawlId)
onRows(cb)   // cb({ crawlId, rows })
onProgress(cb)           // cb({ crawlId, ...progress })
onDone(cb)               // cb({ crawlId, ...result })
```

A renderer that ignores the id would merge two crawls into one grid, so the id is not
optional anywhere — it is the first parameter, not an options bag field, to make an
omission a type error.

## Politeness is global, not per-crawl

`HostGate` currently lives on each `Crawler`. Two tabs crawling the same host would then
each honour `Crawl-delay: 2` separately and hit the host twice as fast as it asked. The
gate **moves up to the pool** and is shared by every crawler: one chain per host across
the whole app. This is the one piece of state that must not be per-crawl.

## Tabs (renderer)

A tab strip above the toolbar. Each tab shows the crawl's host, a status dot (running /
paused / done / error), and a close button; a `+` opens an empty tab.

Renderer state becomes per-crawl slices keyed by `crawlId`: rows, link cache, progress,
error banner, selected row, active report tab, filter, search, sort. Column widths stay
global — they're a display preference, not crawl state.

Closing a tab stops that crawl and disposes its `Crawler`; the database file stays on
disk, so the crawl reappears in the library. Opening a crawl from the library focuses
the existing tab if that file is already open. If the window has a single tab that is
not running or paused, the crawl opens there; otherwise it opens in a new tab.

CSS: the report tabs already own `.tabs` / `.tab`. The crawl strip is `.crawl-tabs` /
`.crawl-tab`, styled as a browser-style strip in den's idiom.

## Limits

Each open crawl holds its rows in main **and** a copy in the renderer, so N open crawls
cost N times the memory of one. Fine for a handful of ordinary crawls; the fix, when it
matters, is the query-per-view grid deferred in [PERSISTENCE.md](PERSISTENCE.md) — the
schema is already columnar, so it stays a contained change.

Tabs are **not** restored across restarts in this pass. Every crawl is a file in the
library, so reopening is two clicks, and session restore would mean deciding what to do
with a crawl that was mid-run when the app quit.

## Phases

1. **Pool + `crawlId` IPC.** Main process only. Shared `HostGate`. Verified headless by
   a smoke script running two crawls concurrently and checking neither's rows leak into
   the other's database.
2. **Tab strip + per-crawl renderer state.** Library opens into tabs.
