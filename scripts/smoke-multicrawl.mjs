#!/usr/bin/env node
import { mkdtemp, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const outfile = join(root, 'scripts', '.smoke-multicrawl.mjs')

await esbuild.build({
  absWorkingDir: root,
  entryPoints: ['src/main/crawler/index.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external'
})

const { Crawler, HostGate } = await import(pathToFileURL(outfile).href)

function configFor(startUrl) {
  return {
    startUrl,
    concurrency: 5,
    timeout: 20,
    userAgent: 'neocrawl/0.1 (+https://github.com/) Mozilla/5.0 compatible',
    maxUrls: 20,
    maxDepth: null,
    respectRobots: true,
    respectNofollow: true,
    crawlSubdomains: false,
    crawlSitemaps: true,
    customSitemap: '',
    crawlSitemapOnly: false,
    followInternalNofollow: false,
    followExternalNofollow: false,
    checkImages: true,
    checkCss: true,
    checkJs: true
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function runCrawl(crawler, config, crawlsDir) {
  return new Promise((resolve, reject) => {
    try {
      crawler.start(
        config,
        {
          onRows: () => {},
          onProgress: () => {},
          onDone: resolve,
          onError: () => {}
        },
        crawlsDir
      )
    } catch (err) {
      reject(err)
    }
  })
}

function addresses(rows) {
  return new Set(rows.map((r) => r.address))
}

const sites = [
  { crawlId: 'a', startUrl: 'https://example.com' },
  { crawlId: 'b', startUrl: 'https://example.org' }
]

const crawlsDir = await mkdtemp(join(tmpdir(), 'neocrawl-multicrawl-'))
const gate = new HostGate()
const pool = new Map()
for (const site of sites) pool.set(site.crawlId, new Crawler(gate))

let failed = false
function fail(msg) {
  console.error(`FAIL: ${msg}`)
  failed = true
}

try {
  const results = await Promise.all(
    sites.map((site) => runCrawl(pool.get(site.crawlId), configFor(site.startUrl), crawlsDir))
  )

  const snapshots = sites.map((site, i) => {
    const crawler = pool.get(site.crawlId)
    const rows = crawler.getRows()
    const dbPath = crawler.getDbPath()
    const host = hostOf(site.startUrl)
    console.log(
      `== ${site.crawlId} ${site.startUrl} == crawled=${results[i].crawled} rows=${rows.length} db=${dbPath}`
    )
    return { ...site, crawler, rows, dbPath, host, result: results[i] }
  })

  for (const snap of snapshots) {
    if (!snap.dbPath) fail(`${snap.crawlId}: no database`)
    else if (!existsSync(snap.dbPath)) fail(`${snap.crawlId}: database file missing at ${snap.dbPath}`)
    if (snap.rows.length === 0) fail(`${snap.crawlId}: no rows`)
    if (snap.rows.length !== snap.result.crawled) {
      fail(`${snap.crawlId}: in-memory rows ${snap.rows.length} !== crawled ${snap.result.crawled}`)
    }
    const ownHostRows = snap.rows.filter((r) => hostOf(r.address) === snap.host)
    if (ownHostRows.length === 0) fail(`${snap.crawlId}: no rows on ${snap.host}`)
  }

  const [a, b] = snapshots
  if (a && b && a.dbPath && b.dbPath) {
    if (a.dbPath === b.dbPath) fail('both crawls wrote the same database path')

    const aAddrs = addresses(a.rows)
    const bAddrs = addresses(b.rows)
    for (const row of a.rows) {
      if (hostOf(row.address) === b.host) fail(`crawl a leaked ${b.host} row ${row.address}`)
    }
    for (const row of b.rows) {
      if (hostOf(row.address) === a.host) fail(`crawl b leaked ${a.host} row ${row.address}`)
    }
    const aStart = [...aAddrs].find((url) => hostOf(url) === a.host)
    const bStart = [...bAddrs].find((url) => hostOf(url) === b.host)
    if (aStart && bAddrs.has(aStart)) fail(`crawl b contains crawl a's start URL ${aStart}`)
    if (bStart && aAddrs.has(bStart)) fail(`crawl a contains crawl b's start URL ${bStart}`)

    // close() analogue: dispose the Crawler, leave the file, reopen from disk.
    for (const snap of snapshots) snap.crawler.clear()
    pool.clear()

    const readerGate = new HostGate()
    const readerA = new Crawler(readerGate)
    const readerB = new Crawler(readerGate)
    const readA = readerA.openFile(a.dbPath)
    const readB = readerB.openFile(b.dbPath)

    if (readA.rows.length !== a.rows.length) {
      fail(`db a row count ${readA.rows.length} !== crawled ${a.rows.length}`)
    }
    if (readB.rows.length !== b.rows.length) {
      fail(`db b row count ${readB.rows.length} !== crawled ${b.rows.length}`)
    }
    for (const row of readA.rows) {
      if (hostOf(row.address) === b.host) fail(`db a contains ${b.host} row ${row.address}`)
      if (!aAddrs.has(row.address)) fail(`db a has extra row ${row.address}`)
    }
    for (const row of readB.rows) {
      if (hostOf(row.address) === a.host) fail(`db b contains ${a.host} row ${row.address}`)
      if (!bAddrs.has(row.address)) fail(`db b has extra row ${row.address}`)
    }
    for (const addr of aAddrs) {
      if (!readA.rows.some((r) => r.address === addr)) fail(`db a missing row ${addr}`)
      if (hostOf(addr) === a.host && readB.rows.some((r) => r.address === addr)) {
        fail(`db b leaked crawl a address ${addr}`)
      }
    }
    for (const addr of bAddrs) {
      if (!readB.rows.some((r) => r.address === addr)) fail(`db b missing row ${addr}`)
      if (hostOf(addr) === b.host && readA.rows.some((r) => r.address === addr)) {
        fail(`db a leaked crawl b address ${addr}`)
      }
    }

    if (!failed) {
      console.log(
        `ok: two concurrent crawls isolated (${a.host} n=${readA.rows.length}, ${b.host} n=${readB.rows.length})`
      )
    }
    readerA.clear()
    readerB.clear()
  }
} finally {
  for (const crawler of pool.values()) crawler.clear()
  await rm(outfile, { force: true })
  await rm(crawlsDir, { recursive: true, force: true })
}

if (failed) process.exitCode = 1
