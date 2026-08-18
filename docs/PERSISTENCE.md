# Persistence

Crawls are SQLite databases. A `.neocrawl` file *is* a database file, written as the
crawl runs — there is no serialize step and no save button standing between a 40-minute
crawl and losing it.

## Why not JSON

The original `saveCrawl` did `JSON.stringify(snapshot, null, 2)` over the whole
in-memory crawl. Three problems, in order of how soon you hit them: it only ran when the
user asked (a crash lost everything), it re-serialized the entire crawl every time, and
at ~50k rows plus ~2M link edges the resulting string passes V8's ~512 MB string cap and
throws. A crawler whose save path breaks on medium sites doesn't have a save path.

## Why `node:sqlite`

Built into the Node that Electron 43 ships (Node 24.17) — **no dependency, no native
rebuild, no `electron-rebuild` step**. Verified before this was designed:

```
{"node":"24.17.0","electron":"43.0.0","nodeSqlite":"OK"}
```

It is still marked experimental upstream, so every call to it lives in
`src/main/store/db.ts` and nowhere else. If the API shifts on an Electron major, one
file changes.

## Schema

`PRAGMA journal_mode = WAL`, `PRAGMA user_version` carries the schema version.

```sql
meta(key TEXT PRIMARY KEY, value TEXT)
  -- schemaVersion, startUrl, config (JSON), startedAt, finishedAt, urlCount

rows(address TEXT PRIMARY KEY, content_type TEXT, status_code INTEGER, status TEXT,
     indexability TEXT, indexability_status TEXT, title TEXT, title_length INTEGER, …)
  -- One column per SEO field. NOT a JSON blob: filters and duplicate detection are
  -- SQL, and a blob would force a full-table parse for every count.

links(from_url TEXT, to_url TEXT, anchor TEXT, alt TEXT, rel TEXT, type TEXT)
```

Indexes: `rows(status_code)`, `rows(title)`, `rows(meta_description)`, `rows(h1)` —
these back the Duplicate filters. `links(to_url)` and `links(from_url)` — inlinks and
outlinks in the detail dock.

## Write path

Rows are written in the **existing 200 ms flush**, one transaction per batch. Nothing
new is scheduled; the flush that already pushes rows to the renderer now also writes
them. WAL plus a single transaction per batch keeps this far ahead of the crawl rate,
which is bounded by the network anyway.

Autosave is therefore not a feature — it's the absence of one. There is no other write
path.

## Files

A crawl opens a database at:

```
<userData>/crawls/<yyyy-mm-dd-hhmm>-<host>.neocrawl
```

- **Save As** — a file copy. Not a serialize.
- **Open** — point the crawler at the file. No parse step, so it's instant regardless of
  size.
- **Crawl library** — the directory listing *is* the library. Name, host, date and URL
  count come from `meta`.

## Legacy JSON — dropped

The pre-SQLite JSON format is **gone**, reader and writer both. No crawl worth keeping
was ever saved in it, so an import shim would be dead code carried forever to migrate
nothing. `parseSnapshot` and its Zod row schema go with it; `parseSettings` stays
(settings are still JSON in electron-store). Opening an old `.neocrawl` JSON file
reports that the format is no longer supported.

## Deliberately not done

**Query-per-view.** The renderer still receives every row and filters in memory. That
holds to roughly 50k URLs. The fix — send counts plus the visible page, and push filters
into SQL — is a contained change *because* the schema is columnar, and it should happen
when a real crawl actually stutters, not before.
