#!/usr/bin/env node
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const startUrl = process.argv[2] || 'https://example.com'
const maxUrls = Number.parseInt(process.argv[3] || '30', 10)

const outfile = join(root, 'scripts', '.smoke-crawler.mjs')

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

const { Crawler } = await import(pathToFileURL(outfile).href)

const config = {
  startUrl,
  concurrency: 5,
  timeout: 20,
  userAgent: 'neocrawl/0.1 (+https://github.com/) Mozilla/5.0 compatible',
  maxUrls: Number.isFinite(maxUrls) && maxUrls > 0 ? maxUrls : 30,
  maxDepth: null,
  respectRobots: true,
  respectNofollow: true,
  crawlSubdomains: false,
  followInternalNofollow: false,
  followExternalNofollow: false,
  checkImages: true,
  checkCss: true,
  checkJs: true
}

const crawler = new Crawler()
let batches = 0

const result = await new Promise((resolve, reject) => {
  try {
    crawler.start(config, {
      onRows: () => {
        batches += 1
      },
      onProgress: () => {},
      onDone: resolve
    })
  } catch (err) {
    reject(err)
  }
})

const rows = crawler.getRows()
const sample = rows.map((r) => ({
  address: r.address,
  code: r.statusCode,
  status: r.status,
  indexability: r.indexability,
  indexabilityStatus: r.indexabilityStatus,
  title: r.title,
  h1: r.h1,
  internal: r.internal,
  depth: r.crawlDepth,
  in: r.inlinks,
  out: r.outlinks,
  type: (r.contentType.split(';')[0] || '').trim()
}))

console.log(`\n== smoke ${startUrl} ==`)
console.log(
  `crawled=${result.crawled} durationMs=${result.durationMs} batches=${batches} rows=${rows.length}`
)
console.log(
  `internal=${rows.filter((r) => r.internal).length} external=${rows.filter((r) => !r.internal).length}`
)
console.table(sample)

const start = rows.find((r) => r.internal && r.statusCode === 200 && r.contentType.includes('text/html'))
if (!start) {
  console.error('FAIL: no internal HTML 200 row')
  process.exitCode = 1
} else if (!start.title && startUrl.includes('example.com')) {
  console.error('FAIL: example.com row has empty title')
  process.exitCode = 1
} else {
  console.log('ok: got internal HTML row', start.address, JSON.stringify(start.title))
}

await rm(outfile, { force: true })
