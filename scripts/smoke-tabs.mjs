#!/usr/bin/env node
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const outfile = join(root, 'scripts', '.smoke-tabs.mjs')

await esbuild.build({
  absWorkingDir: root,
  entryPoints: ['src/renderer/src/store.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external'
})

const { DEFAULT_CRAWL_ID, emptySlice, useStore, cycleTab } = await import(pathToFileURL(outfile).href)

let failed = false
function fail(msg) {
  console.error(`FAIL: ${msg}`)
  failed = true
}

function assert(cond, msg) {
  if (!cond) fail(msg)
}

function row(address) {
  return {
    address,
    contentType: 'text/html',
    statusCode: 200,
    status: 'OK',
    indexability: 'Indexable',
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
    alt: '',
    inSitemap: false,
    isSitemap: false,
    foundOrder: 0,
    foundAt: 0
  }
}

const store = useStore
const A = DEFAULT_CRAWL_ID

try {
  const init = store.getState()
  assert(init.activeId === A, `first tab id should be '${A}', got ${init.activeId}`)
  assert(init.order.length === 1 && init.order[0] === A, 'first tab should be the only tab')
  assert(init.crawls[A], 'default slice missing')
  assert(init.crawls[A].rows.length === 0, 'default slice should start empty')
  assert(init.crawls[A].filePath === null, 'default filePath should be null')
  assert(init.crawls[A].view === 'library', 'first tab at startup should start on library')

  const B = store.getState().addTab()
  assert(typeof B === 'string' && B.length > 0, 'addTab should mint an id')
  assert(B !== A, 'second tab must not reuse the default id')
  assert(store.getState().activeId === B, 'addTab should focus the new tab')
  assert(store.getState().order.join(',') === `${A},${B}`, `tab order ${store.getState().order}`)
  assert(store.getState().crawls[B].view === 'library', 'newly added tab should start on library')
  assert(store.getState().crawls[A].view === 'library', 'addTab must not change the other tab view')

  store.getState().focusTab(A)
  assert(store.getState().activeId === A, 'focusTab A should make A active')

  const rowB = row('https://b.example/page')
  store.getState().mergeRows(B, [rowB])
  store.getState().setProgress({ crawled: 4, queued: 2, total: 6, rate: 1.25 }, B)
  store.getState().setStatus('running', B)
  store.getState().setError('bg failed', B)

  const afterB = store.getState()
  assert(afterB.activeId === A, 'routing into B must not change the active tab')
  assert(afterB.crawls[A].rows.length === 0, 'rows for B leaked into A')
  assert(afterB.crawls[B].rows.length === 1, `B should have 1 row, got ${afterB.crawls[B].rows.length}`)
  assert(afterB.crawls[B].rows[0].address === rowB.address, 'B row address mismatch')
  assert(afterB.crawls[A].status === 'idle', `A status should stay idle, got ${afterB.crawls[A].status}`)
  assert(afterB.crawls[B].status === 'running', `B status should be running, got ${afterB.crawls[B].status}`)
  assert(afterB.crawls[A].progress.crawled === 0, 'A progress crawled should stay 0')
  assert(afterB.crawls[B].progress.crawled === 4, `B progress crawled should be 4, got ${afterB.crawls[B].progress.crawled}`)
  assert(afterB.crawls[A].error === null, 'background error must not land on A')
  assert(afterB.crawls[B].error === 'bg failed', 'B should keep its own error')

  store.getState().mergeRows('unknown-id', [row('https://ghost.example/')])
  assert(store.getState().crawls['unknown-id'] === undefined, 'unknown crawlId should be ignored')
  assert(store.getState().crawls[A].rows.length === 0, 'unknown id must not write A')
  assert(store.getState().crawls[B].rows.length === 1, 'unknown id must not write B')

  const rowsA = store.getState().crawls[A].rows
  const rowsB = store.getState().crawls[B].rows
  store.getState().focusTab(B)
  store.getState().focusTab(A)
  assert(store.getState().crawls[A].rows === rowsA, 'focusing must not replace A rows')
  assert(store.getState().crawls[B].rows === rowsB, 'focusing must not replace B rows')
  assert(store.getState().crawls[B].status === 'running', 'focusing must not change B status')
  assert(store.getState().crawls[B].progress.crawled === 4, 'focusing must not change B progress')

  store.getState().setView('reports', A)
  assert(store.getState().crawls[A].view === 'reports', 'setView A should set A to reports')
  assert(store.getState().crawls[B].view === 'library', 'setView A must leave B on library')
  store.getState().focusTab(B)
  assert(store.getState().crawls[A].view === 'reports', 'focusTab B must not change A view')
  assert(store.getState().crawls[B].view === 'library', 'focusTab B must not change B view')
  store.getState().focusTab(A)
  assert(store.getState().crawls[A].view === 'reports', 'focusTab A must not change A view')
  assert(store.getState().crawls[B].view === 'library', 'focusTab A must not change B view')

  const C = store.getState().addTab()
  assert(store.getState().crawls[C].view === 'library', 'third tab should start on library')
  assert(store.getState().crawls[A].view === 'reports', 'addTab must not change A view')
  assert(store.getState().crawls[B].view === 'library', 'addTab must not change B view')

  function sliceFingerprint(state) {
    const out = {}
    for (const id of Object.keys(state.crawls)) {
      const s = state.crawls[id]
      out[id] = { rows: s.rows, status: s.status, view: s.view }
    }
    return out
  }

  function assertSlicesUntouched(before, after, msg) {
    const ids = Object.keys(before)
    assert(ids.join(',') === Object.keys(after).join(','), `${msg}: slice set changed`)
    for (const id of ids) {
      assert(after[id].rows === before[id].rows, `${msg}: ${id} rows moved`)
      assert(after[id].status === before[id].status, `${msg}: ${id} status changed`)
      assert(after[id].view === before[id].view, `${msg}: ${id} view changed`)
    }
  }

  store.getState().focusTab(C)
  assert(store.getState().order.join(',') === `${A},${B},${C}`, `cycle setup order ${store.getState().order}`)
  const beforeNext = sliceFingerprint(store.getState())
  cycleTab(1)
  assert(store.getState().activeId === A, `next from last should wrap to first, got ${store.getState().activeId}`)
  assert(store.getState().order.join(',') === `${A},${B},${C}`, 'cycle next must not reorder tabs')
  assertSlicesUntouched(beforeNext, sliceFingerprint(store.getState()), 'cycle next wrap')

  store.getState().focusTab(A)
  const beforePrev = sliceFingerprint(store.getState())
  cycleTab(-1)
  assert(store.getState().activeId === C, `previous from first should wrap to last, got ${store.getState().activeId}`)
  assert(store.getState().order.join(',') === `${A},${B},${C}`, 'cycle prev must not reorder tabs')
  assertSlicesUntouched(beforePrev, sliceFingerprint(store.getState()), 'cycle prev wrap')

  store.getState().focusTab(B)
  store.getState().closeTab(B)
  const afterCloseB = store.getState()
  assert(afterCloseB.crawls[B] === undefined, 'closed tab slice should be gone')
  assert(!afterCloseB.order.includes(B), 'closed tab should leave the order')
  assert(afterCloseB.activeId === C || afterCloseB.activeId === A, `neighbour focus, got ${afterCloseB.activeId}`)
  assert(afterCloseB.crawls[A].rows === rowsA, 'closing B must not touch A rows')

  store.getState().closeTab(A)
  store.getState().closeTab(C)
  const last = store.getState()
  assert(last.order.length === 1, `closing the last tab must leave one, got ${last.order.length}`)
  assert(last.crawls[last.activeId], 'the remaining tab must have a slice')
  assert(last.crawls[last.activeId].rows.length === 0, 'replacement tab should be empty')
  assert(last.crawls[last.activeId].status === 'idle', 'replacement tab should be idle')
  const blank = emptySlice()
  assert(last.crawls[last.activeId].url === blank.url, 'replacement tab should have no url')
  assert(last.crawls[last.activeId].filePath === null, 'replacement tab should have no file')
  assert(last.crawls[last.activeId].view === 'library', 'replacement tab should start on library')

  const onlyId = last.activeId
  const beforeOne = sliceFingerprint(last)
  cycleTab(1)
  assert(store.getState().activeId === onlyId, 'next with one tab should be a no-op')
  cycleTab(-1)
  assert(store.getState().activeId === onlyId, 'previous with one tab should be a no-op')
  assertSlicesUntouched(beforeOne, sliceFingerprint(store.getState()), 'single-tab cycle')

  if (!failed) console.log('ok: tab store routes events per crawlId and never drops to zero tabs')
} finally {
  await rm(outfile, { force: true })
}

if (failed) process.exitCode = 1
