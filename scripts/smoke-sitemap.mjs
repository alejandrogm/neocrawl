#!/usr/bin/env node
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const outfile = join(root, 'scripts', '.smoke-sitemap.mjs')

await esbuild.build({
  absWorkingDir: root,
  entryPoints: ['src/main/crawler/sitemap.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external'
})

const { parseSitemapXml, collectSitemapUrls, SITEMAP_DOC_CAP } = await import(pathToFileURL(outfile).href)

let failed = false
function fail(msg) {
  console.error(`FAIL: ${msg}`)
  failed = true
}

function assert(cond, msg) {
  if (!cond) fail(msg)
}

const URLSET = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/a</loc></url>
  <url><loc>https://example.com/b</loc></url>
</urlset>`

const INDEX = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://example.com/s1.xml</loc></sitemap>
  <sitemap><loc>https://example.com/s2.xml</loc></sitemap>
</sitemapindex>`

const CHILD = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/from-child</loc></url>
</urlset>`

const NESTED_INDEX = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://example.com/too-deep.xml</loc></sitemap>
</sitemapindex>`

const SELF_INDEX = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://example.com/sitemap.xml</loc></sitemap>
</sitemapindex>`

const IMAGE_URLSET = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>https://example.com/page</loc>
    <image:image><image:loc>https://example.com/pic.jpg</image:loc></image:image>
  </url>
</urlset>`

try {
  const urlset = parseSitemapXml(URLSET)
  assert(urlset.kind === 'urlset', `urlset kind, got ${urlset.kind}`)
  assert(
    urlset.locs.join(',') === 'https://example.com/a,https://example.com/b',
    `urlset locs, got ${urlset.locs.join(',')}`
  )

  const withImages = parseSitemapXml(IMAGE_URLSET)
  assert(
    withImages.locs.join(',') === 'https://example.com/page',
    `image:loc must not be treated as a page, got ${withImages.locs.join(',')}`
  )

  const empty = parseSitemapXml('')
  assert(empty.kind === 'none' && empty.locs.length === 0, `empty xml should yield none, got ${empty.kind}`)

  const garbage = parseSitemapXml('{{{ not xml')
  assert(garbage.kind === 'none' && garbage.locs.length === 0, `garbage xml should yield none, got ${garbage.kind}`)

  const neither = parseSitemapXml('<html><body>nope</body></html>')
  assert(neither.kind === 'none' && neither.locs.length === 0, `html should yield none, got ${neither.kind}`)

  let threw = false
  try {
    parseSitemapXml('')
    parseSitemapXml('not xml at all')
    parseSitemapXml('<')
  } catch (err) {
    threw = true
    fail(`parseSitemapXml threw: ${err instanceof Error ? err.message : err}`)
  }
  assert(!threw, 'parseSitemapXml must not throw on malformed input')

  const fetched = []
  const docs = {
    'https://example.com/sitemap.xml': INDEX,
    'https://example.com/s1.xml': CHILD,
    'https://example.com/s2.xml': NESTED_INDEX,
    'https://example.com/too-deep.xml': CHILD
  }
  const oneLevel = await collectSitemapUrls({
    seeds: ['https://example.com/sitemap.xml'],
    fetchXml: async (url) => {
      fetched.push(url)
      return docs[url] ?? null
    }
  })
  assert(
    fetched.join(',') === 'https://example.com/sitemap.xml,https://example.com/s1.xml,https://example.com/s2.xml',
    `one-level fetches, got ${fetched.join(',')}`
  )
  assert(
    oneLevel.join(',') === 'https://example.com/from-child',
    `one-level locs (nested index must not be followed), got ${oneLevel.join(',')}`
  )
  assert(!fetched.includes('https://example.com/too-deep.xml'), 'must not fetch a second index level')

  const selfFetched = []
  const selfLocs = await collectSitemapUrls({
    seeds: ['https://example.com/sitemap.xml'],
    fetchXml: async (url) => {
      selfFetched.push(url)
      if (selfFetched.length > 5) throw new Error('self-referencing index looped')
      return SELF_INDEX
    }
  })
  assert(selfFetched.length === 1, `self-ref index should fetch once, got ${selfFetched.length}`)
  assert(selfLocs.length === 0, `self-ref index should yield no page locs, got ${selfLocs.join(',')}`)

  let capFetches = 0
  const capSeeds = Array.from({ length: SITEMAP_DOC_CAP + 5 }, (_, i) => `https://example.com/s${i}.xml`)
  const capLocs = await collectSitemapUrls({
    seeds: capSeeds,
    fetchXml: async (url) => {
      capFetches += 1
      const i = capSeeds.indexOf(url)
      return `<?xml version="1.0"?><urlset><url><loc>https://example.com/p${i}</loc></url></urlset>`
    }
  })
  assert(capFetches === SITEMAP_DOC_CAP, `fetch cap ${SITEMAP_DOC_CAP}, got ${capFetches}`)
  assert(capLocs.length === SITEMAP_DOC_CAP, `capped page locs ${SITEMAP_DOC_CAP}, got ${capLocs.length}`)

  const broken = await collectSitemapUrls({
    seeds: ['https://example.com/missing.xml'],
    fetchXml: async () => null
  })
  assert(broken.length === 0, `failed fetch should yield no locs, got ${broken.join(',')}`)

  if (!failed) {
    console.log('ok: sitemap parse + one-level follow + cap + no-throw')
  }
} finally {
  await rm(outfile, { force: true })
}

if (failed) process.exitCode = 1
