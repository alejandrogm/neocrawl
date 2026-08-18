#!/usr/bin/env node
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const outfile = join(root, 'scripts', '.smoke-backoff.mjs')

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

const { HostGate, fetchUrl, retryAfterDelayMs } = await import(pathToFileURL(outfile).href)

let failed = false
function fail(msg) {
  console.error(`FAIL: ${msg}`)
  failed = true
}

function assert(cond, msg) {
  if (!cond) fail(msg)
}

function within(ms, expected, slack) {
  return ms >= expected - slack && ms <= expected + slack
}

try {
  assert(retryAfterDelayMs('1', 0) === 1000, `seconds 1 → 1000, got ${retryAfterDelayMs('1', 0)}`)
  assert(retryAfterDelayMs('5', 0) === 5000, `seconds 5 → 5000, got ${retryAfterDelayMs('5', 0)}`)
  assert(retryAfterDelayMs('120', 0) === 30_000, `seconds 120 should cap at 30s, got ${retryAfterDelayMs('120', 0)}`)
  assert(retryAfterDelayMs('', 0) === 1000, `empty attempt 0 → 1000, got ${retryAfterDelayMs('', 0)}`)
  assert(retryAfterDelayMs('', 1) === 2000, `empty attempt 1 → 2000, got ${retryAfterDelayMs('', 1)}`)
  assert(retryAfterDelayMs('nope', 0) === 1000, `garbage → fallback 1s, got ${retryAfterDelayMs('nope', 0)}`)
  assert(retryAfterDelayMs('nope', 1) === 2000, `garbage attempt 1 → 2s, got ${retryAfterDelayMs('nope', 1)}`)

  const future = new Date(Date.now() + 8000).toUTCString()
  const httpDateMs = retryAfterDelayMs(future, 0)
  assert(
    httpDateMs > 7000 && httpDateMs <= 8000,
    `HTTP-date ~8s away → ~8000, got ${httpDateMs}`
  )

  const far = new Date(Date.now() + 120_000).toUTCString()
  assert(retryAfterDelayMs(far, 0) === 30_000, `HTTP-date 120s away should cap at 30s, got ${retryAfterDelayMs(far, 0)}`)

  const past = new Date(Date.now() - 5000).toUTCString()
  assert(retryAfterDelayMs(past, 0) === 0, `past HTTP-date → 0, got ${retryAfterDelayMs(past, 0)}`)

  const gate = new HostGate()
  const tFast = Date.now()
  await Promise.all([
    gate.run('fast.example', 0, async () => {}),
    gate.run('fast.example', 0, async () => {})
  ])
  const fastMs = Date.now() - tFast
  assert(fastMs < 200, `delay 0 with no 429 must stay a free-for-all, took ${fastMs}ms`)

  gate.penalize('slow.example')
  gate.penalize('slow.example')
  const tSlow = Date.now()
  await gate.run('slow.example', 0, async () => {})
  const slowMs = Date.now() - tSlow
  assert(
    within(slowMs, 2000, 400),
    `two 429s should cool ~2s before the next request, took ${slowMs}ms`
  )

  const tOther = Date.now()
  await gate.run('fast.example', 0, async () => {})
  const otherMs = Date.now() - tOther
  assert(otherMs < 200, `a different host must not inherit the penalty, took ${otherMs}ms`)

  const once = new HostGate()
  once.penalize('once.example')
  const tOnce = Date.now()
  await once.run('once.example', 0, async () => {})
  const onceMs = Date.now() - tOnce
  assert(within(onceMs, 1000, 400), `first 429 should cool ~1s, took ${onceMs}ms`)

  const origFetch = globalThis.fetch
  async function withStatus(status, fn) {
    globalThis.fetch = async () => new Response('', { status, headers: { 'retry-after': '0' } })
    try {
      return await fn()
    } finally {
      globalThis.fetch = origFetch
    }
  }

  let n429 = 0
  const step = new HostGate()
  await withStatus(429, () =>
    fetchUrl('http://step.example/page', {
      timeout: 5,
      userAgent: 'smoke',
      on429: () => {
        n429 += 1
        step.penalize('step.example')
      }
    })
  )
  assert(n429 === 1, `429 must fire on429 once per URL, got ${n429}`)
  const tStep = Date.now()
  await step.run('step.example', 0, async () => {})
  const stepMs = Date.now() - tStep
  assert(
    within(stepMs, 1000, 400),
    `one 429'd URL must raise the host penalty by exactly one step, took ${stepMs}ms`
  )

  let n503 = 0
  await withStatus(503, () =>
    fetchUrl('http://step.example/page', {
      timeout: 5,
      userAgent: 'smoke',
      on429: () => {
        n503 += 1
      }
    })
  )
  assert(n503 === 1, `503 must fire on429 once per URL, got ${n503}`)

  let t = 0
  const lapse = new HostGate(() => t)
  lapse.penalize('lapse.example')
  t = 30_000
  const tLapse = Date.now()
  await lapse.run('lapse.example', 0, async () => {})
  const lapseMs = Date.now() - tLapse
  assert(lapseMs < 200, `penalty must lapse once its window has passed, took ${lapseMs}ms`)

  t = 0
  const mid = new HostGate(() => t)
  mid.penalize('mid.example')
  t = 1_000
  const tMid = Date.now()
  await Promise.all([
    mid.run('mid.example', 0, async () => {
      t = 30_000
    }),
    mid.run('mid.example', 0, async () => {})
  ])
  const midMs = Date.now() - tMid
  assert(midMs < 200, `release gap must use the lapsed penalty, took ${midMs}ms`)

  if (!failed) {
    console.log('ok: Retry-After parse + HostGate penalty escalation')
  }
} finally {
  await rm(outfile, { force: true })
}

if (failed) process.exitCode = 1
