# Build plan

Six phases. Each phase is one `cursor-agent` run and must end green:
`npm run typecheck && npm run build`. Don't start a phase before the previous one is
green.

Already scaffolded (do not redo): `package.json`, `electron.vite.config.ts`, the three
`tsconfig*.json`, `.npmrc`, `src/renderer/index.html`,
`src/renderer/src/styles/main.css` (tokens + primitives), `src/renderer/src/env.d.ts`,
`docs/`.

---

## Phase 1 — Shell boots

- `src/main/index.ts` — `BrowserWindow` (1440×900, min 1100×700,
  `titleBarStyle: 'hiddenInset'`, `contextIsolation: true`, `nodeIntegration: false`),
  `electron-store` for settings, `app` lifecycle, external-link guard.
- `src/preload/index.ts` — `contextBridge.exposeInMainWorld('neocrawl', api)`, every
  method an `ipcRenderer.invoke('neocrawl:*')`; `on*` methods return unsubscribe.
- `src/renderer/src/main.tsx` — theme applied before first paint, no `StrictMode`.
- `src/renderer/src/App.tsx` — `.app-root` → `.toolbar` + `.body` (`.sidebar` +
  `.content`), all empty states.
- `src/renderer/src/types.ts` — `CrawlRow`, `Link`, `CrawlConfig`, `Settings`,
  `CrawlProgress`, `CrawlResult`, `TabId`, `FilterId`.
- `src/renderer/src/store.ts` — zustand store, shape only.

**Green when:** `npm run dev` opens a themed, empty window; typecheck + build pass.

## Phase 2 — Crawl engine (main process, headless)

- `src/main/crawler/queue.ts` — frontier, normalisation, dedupe, depth, scope.
- `src/main/crawler/fetcher.ts` — `fetch` with `redirect: 'manual'`, timeout via
  `AbortSignal.timeout`, one retry, response timing, byte size.
- `src/main/crawler/robots.ts` — per-host robots.txt fetch + cache + `robots-parser`.
- `src/main/crawler/extract.ts` — cheerio extractors for every field in SPEC §3, plus
  link discovery per SPEC §3.
- `src/main/crawler/indexability.ts` — SPEC §4, first match wins.
- `src/main/crawler/index.ts` — worker pool, start/pause/resume/stop/clear, in-memory
  `rows: Map<url, CrawlRow>` and `links: Link[]`, batched emit on a 200 ms timer.
- Wire the IPC handlers in `src/main/index.ts`.

**Green when:** typecheck + build pass, and a `node --experimental-strip-types` smoke
script (`scripts/smoke-crawl.ts`, gitignored is fine) crawls a real site and prints
rows.

## Phase 3 — Grid + tabs

- `Toolbar.tsx` — URL input, Start/Pause/Stop/Clear, settings button.
- `CrawlStats.tsx` — progress bar + counts (crawled / queued / total / rate).
- `Sidebar.tsx` — tabs and their filters with live counts (SPEC §5).
- `Grid.tsx` — sticky-header sortable table, per-tab column sets, row selection.
- `lib/tabs.ts` — one declarative table: tab → columns, filters, predicate per filter.
  **Every filter is a pure predicate over `CrawlRow[]`; no filter logic inside
  components.**
- `lib/duplicates.ts` — duplicate index built on demand.
- Store wired to `onRows` / `onProgress` / `onDone`.

**Green when:** a real crawl fills the grid live, every tab and filter shows the right
count, sorting works.

## Phase 4 — Detail dock + export

- `DetailDock.tsx` — `.kv` field list, resizable, Inlinks / Outlinks sub-tabs fed by
  `getLinks`.
- `lib/csv.ts` — RFC 4180 quoting (quotes doubled, fields with `,"\n` quoted); export
  the current tab + filter + sort, native save dialog from main.

**Green when:** exported CSV opens cleanly in Numbers/Excel with a title containing a
comma and a quote.

## Phase 5 — Settings, save/open, keyboard

- `SettingsModal.tsx` (Radix dialog) — every setting in SPEC §6, persisted via
  `electron-store`.
- Save / Open `.neocrawl` JSON via native dialogs.
- Keyboard shortcuts + an app menu that mirrors them.
- Theme switcher (light / dark / system).

## Phase 6 — Polish

- Empty, loading and error states for every view.
- Errors surfaced in the UI, never only `console.error`.
- README with screenshots section.
- Full pass against `docs/DESIGN.md`: no hardcoded colours, no stray class names.

---

## Verification bar (every phase)

```bash
npm run typecheck
npm run build
```

Both must exit 0. There is no test framework — types and a real crawl are the check.
