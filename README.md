# neocrawl

A desktop SEO crawler. Enter a URL, crawl the site, get the tables Screaming Frog gives you — internal/external URLs, response codes, titles, meta descriptions, headings, images, canonicals, directives, and depth. v1 is HTML crawling only: no JavaScript rendering, no APIs, no scheduling.

## Stack

Electron 43, electron-vite, React 18, TypeScript. The crawl engine lives in the main process (native `fetch`, cheerio, robots-parser). The renderer is a projection over `window.neocrawl.*` IPC. One stylesheet (`src/renderer/src/styles/main.css`) using den's design tokens.

## Run

```bash
npm install
npm run dev
```

```bash
npm run typecheck   # node + web, must pass
npm run build       # must pass
npm run build:mac   # dmg
```

## Screenshots

_Add screenshots here._
