# neocrawl — agent rules

A desktop SEO crawler (a basic Screaming Frog) built on the exact stack and design
system of [den](https://github.com/jalonsogo/den).

## Read first

- `docs/SPEC.md` — what to build.
- `docs/PLAN.md` — phase order and the verification bar.
- `docs/STACK.md` — architecture and IPC conventions.
- `docs/DESIGN.md` — tokens, layout, class names.
- `docs/reference/` — den's real `main.css`, `themes.ts`, `preload.ts`, `spec.md`.
  **Grep these before inventing a pattern.**

## Non-negotiables

1. **Typecheck and build must pass** before you call a phase done:
   `npm run typecheck && npm run build`. `noUnusedLocals` / `noUnusedParameters` are on.
2. **No new dependencies** beyond those in `package.json` without saying so explicitly
   in your summary. Reach for stdlib and native platform features first.
3. **IPC:** renderer never imports Node or Electron. `window.neocrawl.*` →
   `ipcRenderer.invoke('neocrawl:<name>')` → `ipcMain.handle('neocrawl:<name>')`.
   Channel names are static string literals.
4. **Styling:** one stylesheet, `src/renderer/src/styles/main.css`. No Tailwind, no
   CSS-in-JS, no inline colours. Every colour is a `var(--token)`. New sections go at
   the bottom under a `/* ── Name ── */` banner.
5. **No `<StrictMode>`** — its dev double-invoke would start crawls twice.
6. **Crawl state lives in the main process.** The renderer holds a projection, never the
   source of truth. Rows arrive batched (~200 ms), never one message per URL.
7. **Comments explain why, not what.** Match den's density: a paragraph on a non-obvious
   decision, nothing on the obvious ones.
8. **Simplest thing that works.** No abstraction with one implementation, no config for
   a constant, no scaffolding "for later". Shortest working diff wins.
9. Don't touch `docs/reference/` — it is a read-only copy of another repo.
10. Commit at the end of each phase with a conventional-commit subject under 50 chars.
