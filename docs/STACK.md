# Stack

Modelled on [den](https://github.com/jalonsogo/den) (MIT) — same shape, same versions,
same conventions. Everything worth carrying over is captured here and in
[DESIGN.md](DESIGN.md); there is no vendored copy of den in this repo.

## Shape

Electron, three processes, bundled with **electron-vite**, packaged with
**electron-builder**.

```
src/main/       Node/Electron main — the crawl engine lives here
src/preload/    contextBridge — the only door between the two
src/renderer/   React app (Vite)
```

| Layer | Choice | Version |
|---|---|---|
| Shell | Electron | 43 |
| Bundler | electron-vite + Vite | 5 / 8.1 |
| Packager | electron-builder | 26 |
| UI | React | 18.3 |
| Language | TypeScript strict (`noUnusedLocals`, `noUnusedParameters`) | 5.7 |
| State | zustand | 5 |
| Styling | one hand-written `main.css`, CSS custom properties | — |
| Icons | lucide-react | 0.469 |
| Primitives | Radix (dialog, dropdown-menu, select, switch, tooltip) | 1.x/2.x |
| Validation | zod | 3 |
| Prefs | electron-store | 8 |

Added for neocrawl (not in den):

| Need | Choice | Why |
|---|---|---|
| HTML parsing | `cheerio` | No stdlib HTML parser. jQuery-ish selectors keep extractors one-liners. |
| robots.txt | `robots-parser` | Allow/Disallow precedence and wildcards are easy to get subtly wrong. |
| HTTP | **native `fetch`** (Node 22 global) | No client dep. Redirects handled manually (`redirect: 'manual'`) so the chain is inspectable. |

No test framework. **`npm run typecheck` + `npm run build` are the verification bar** —
same as den.

## Conventions carried over from den

- **One namespaced IPC surface.** Renderer never touches Node. It calls
  `window.neocrawl.*`; preload maps each to `ipcRenderer.invoke('neocrawl:*')` against
  `ipcMain.handle('neocrawl:*')`. Streams use `ipcRenderer.on('neocrawl:*')` and return
  an unsubscribe function for React effects.
- **Channel names are static string literals.** Never `'neocrawl:' + dynamic` — keeps
  the surface greppable.
- **CSP set in `index.html`**, `contextIsolation` on, `nodeIntegration` off.
- **No `<StrictMode>`.** den drops it because dev double-invoke churns imperative
  lifecycles; here it would double-start crawls.
- **`__BUILD_ID__`** stamped into all three processes so a hot-reloaded renderer talking
  to a stale main process is visible instead of looking like a bug.
- **Comments explain *why*, not *what*.** den's codebase is dense with paragraph-length
  comments on non-obvious decisions. Match that.
- Path alias `@renderer/*` → `src/renderer/src/*`.
- `.npmrc` has `legacy-peer-deps=true`.

## Commands

```bash
npm install
npm run dev         # electron-vite dev
npm run typecheck   # node + web, must pass
npm run build       # must pass
npm run build:mac   # dmg
```
