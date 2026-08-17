# Design

den's design system, verbatim. Tokens and primitives are already seeded in
`src/renderer/src/styles/main.css`. The full den stylesheet (4,300 lines) is in
`docs/reference/den-main.css` — **grep it before inventing any new component style**.

## Principles (as observed in den)

- **Dense, native, quiet.** 13px base font, 12–12.5px in chrome, 5–6px vertical padding
  in rows. Nothing is decorative.
- **Borders over shadows.** `1px solid var(--border)` separates everything. Shadows are
  reserved for overlays (modals, menus, popovers).
- **Greyscale first, colour as signal.** `--primary` is near-black/near-white; green,
  red, amber and blue only carry status meaning.
- **6px radius everywhere** (`--radius`), 7–8px on grouped/segmented controls, 10px on
  modals.
- **One stylesheet, plain class names.** No Tailwind, no CSS-in-JS, no CSS modules.
  Class names are terse and prefixed by area: `tb-*` toolbar, `sb-*` sidebar, `d-*`
  detail, `m-*` modal, `btn*` buttons.
- **Light and dark are token swaps only.** Never hardcode a colour in a component; every
  colour comes from a `var(--…)`.

## Tokens

Light (`:root`) / dark (`[data-theme="dark"]`, GitHub-dark palette):

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#ffffff` | `#0D1117` | canvas |
| `--bg-muted` | `#fafafa` | `#161B22` | panel, table header, hover row |
| `--bg-subtle` | `#f4f4f5` | `#1C2128` | input, elevated card |
| `--border` | `#e4e4e7` | `#30363D` | every divider |
| `--border-hi` | `#d4d4d8` | `#444C56` | hover divider, scrollbar thumb |
| `--t1` | `#09090b` | `#E6EDF3` | primary text |
| `--t2` | `#52525b` | `#8B949E` | secondary text |
| `--t3` | `#a1a1aa` | `#6E7681` | muted / placeholder |
| `--t4` | `#d4d4d8` | `#484F58` | faint |
| `--primary` / `--prim-fg` | `#18181b` / `#fff` | `#E6EDF3` / `#0D1117` | primary button |
| `--destruct` | `#ef4444` | `#F85149` | 4xx/5xx, destructive |
| `--green` | `#22c55e` | `#3FB950` | 2xx, indexable |
| `--blue` | `#3b82f6` | `#58A6FF` | info, links |
| `--yellow` | `#f59e0b` | `#D29922` | 3xx, warnings |
| `--sb-*` | — | — | sidebar surface set |
| `--radius` | `6px` | | |

Theme is applied **before first paint** in `main.tsx` from `localStorage`
(`neocrawl:themePref` = `light` \| `dark` \| `system`) by setting
`document.documentElement.dataset.theme`. No flash. See den's `main.tsx`.

Accent themes (den's `lib/themes.ts`, copied to `docs/reference/den-themes.ts`) are
**out of scope for v1** — light/dark only.

## Layout

```
┌──────────────────────────────────────────────────────────┐
│ toolbar   [URL input] [Start] [Pause] [Clear]  [⚙]       │ 52px, draggable
├──────────────────────────────────────────────────────────┤
│ progress bar (3px) + crawl-stats row                     │
├────────────┬─────────────────────────────────────────────┤
│ sidebar    │ tabs: Internal · External · Response Codes … │
│ 216px      ├─────────────────────────────────────────────┤
│ reports    │ filter row: [search] [filter select] [Export]│
│ + counts   ├─────────────────────────────────────────────┤
│            │ data grid (sticky header, sortable columns)  │
│            ├─────────────────────────────────────────────┤
│            │ detail dock — selected URL, 240px, resizable │
└────────────┴─────────────────────────────────────────────┘
```

## Seeded classes

Already in `main.css`, use them rather than writing new ones:

`.app-root` `.body` `.content` · `.toolbar` `.tb-url` · `.progress` `.progress-bar`
`.crawl-stats` `.crawl-stat` · `.sidebar` `.sb-label` `.sb-item` `.sb-item-count` ·
`.tabs` `.tab` `.tab-panel` · `.grid-wrap` `.grid` (`td.num`, `tr.selected`) ·
`.pill` `.pill-ok|warn|err|info` · `.detail-dock` `.dock-resize` `.kv` · `.empty` ·
`.btn` `.btn-default|primary|ghost|destructive|sm`

Status-code colour mapping: 2xx → `pill-ok`, 3xx → `pill-warn`, 4xx/5xx → `pill-err`,
0/blocked/no-response → `pill-info`.

## Rules

1. Never hardcode a hex value in a component. Add a token if one is genuinely missing.
2. New component styles go at the bottom of `main.css` under a
   `/* ── Name ── */` section header, matching den's banner style.
3. Font stack is `-apple-system, 'Helvetica Neue', sans-serif` at 13px — inherited from
   `html, body, #root`. Don't restate it per component.
4. Numeric table cells get `font-variant-numeric: tabular-nums` so columns don't jitter.
