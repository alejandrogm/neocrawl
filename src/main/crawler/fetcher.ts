export interface FetchOpts {
  timeout: number
  userAgent: string
  method?: 'GET' | 'HEAD'
  on429?: () => void
}

export interface FetchResult {
  statusCode: number
  statusText: string
  contentType: string
  xRobotsTag: string
  redirectUrl: string
  body: Buffer | null
  size: number
  responseTime: number
}

function resolveLocation(location: string, fromUrl: string): string {
  try {
    return new URL(location, fromUrl).href
  } catch {
    return location
  }
}

function isTimeout(err: unknown): boolean {
  return err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Retry-After is either delta-seconds or an HTTP-date. Unparseable values fall
 * back to 1s then 2s so a mute 429 still backs off instead of retrying in a
 * tight loop. A single wait never exceeds 30s — a host asking for minutes
 * would stall the whole crawl.
 */
export function retryAfterDelayMs(retryAfter: string, attempt: number): number {
  const fallback = attempt === 0 ? 1000 : 2000
  const trimmed = retryAfter.trim()
  if (trimmed) {
    if (/^\d+$/.test(trimmed)) {
      return Math.min(Number.parseInt(trimmed, 10) * 1000, 30_000)
    }
    const at = Date.parse(trimmed)
    if (!Number.isNaN(at)) {
      return Math.min(Math.max(0, at - Date.now()), 30_000)
    }
  }
  return fallback
}

async function fetchOnce(
  url: string,
  method: 'GET' | 'HEAD',
  opts: FetchOpts
): Promise<{ result: FetchResult; retryAfter: string }> {
  const t0 = performance.now()
  try {
    const res = await fetch(url, {
      method,
      redirect: 'manual',
      headers: { 'user-agent': opts.userAgent, accept: '*/*' },
      signal: AbortSignal.timeout(opts.timeout * 1000)
    })
    const responseTime = (performance.now() - t0) / 1000
    const contentType = res.headers.get('content-type') ?? ''
    const location = res.headers.get('location') ?? ''
    const xRobotsTag = res.headers.get('x-robots-tag') ?? ''
    let body: Buffer | null = null
    let size = 0
    if (method === 'HEAD') {
      const cl = res.headers.get('content-length')
      size = cl != null ? Number.parseInt(cl, 10) || 0 : 0
    } else {
      body = Buffer.from(await res.arrayBuffer())
      size = body.byteLength
    }
    const statusCode = res.status
    const redirectUrl =
      statusCode >= 300 && statusCode < 400 && location
        ? resolveLocation(location, url)
        : ''
    return {
      result: {
        statusCode,
        statusText: res.statusText,
        contentType,
        xRobotsTag,
        redirectUrl,
        body,
        size,
        responseTime
      },
      retryAfter: res.headers.get('retry-after') ?? ''
    }
  } catch (err) {
    return {
      result: {
        statusCode: 0,
        statusText: isTimeout(err) ? 'Timeout' : 'Network Error',
        contentType: '',
        xRobotsTag: '',
        redirectUrl: '',
        body: null,
        size: 0,
        responseTime: (performance.now() - t0) / 1000
      },
      retryAfter: ''
    }
  }
}

function isRateLimited(status: number): boolean {
  return status === 429 || status === 503
}

export async function fetchUrl(url: string, opts: FetchOpts): Promise<FetchResult> {
  const method = opts.method ?? 'GET'
  let { result, retryAfter } = await fetchOnce(url, method, opts)
  if (result.statusCode === 0) {
    ;({ result, retryAfter } = await fetchOnce(url, method, opts))
  }
  // Once per URL, not per retry: each call doubles the host penalty, so three
  // fires on one 429'd URL jump 1s → 2s → 4s and a 5-wide pool hits the 10s
  // cap within seconds of the first throttle.
  if (isRateLimited(result.statusCode)) opts.on429?.()
  for (let attempt = 0; attempt < 2 && isRateLimited(result.statusCode); attempt++) {
    await sleep(retryAfterDelayMs(retryAfter, attempt))
    ;({ result, retryAfter } = await fetchOnce(url, method, opts))
  }
  if (method === 'HEAD' && (result.statusCode === 405 || result.statusCode === 501)) {
    return fetchUrl(url, { ...opts, method: 'GET' })
  }
  return result
}
