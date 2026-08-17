export interface FetchOpts {
  timeout: number
  userAgent: string
  method?: 'GET' | 'HEAD'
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

async function fetchOnce(
  url: string,
  method: 'GET' | 'HEAD',
  opts: FetchOpts
): Promise<FetchResult> {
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
      statusCode,
      statusText: res.statusText,
      contentType,
      xRobotsTag,
      redirectUrl,
      body,
      size,
      responseTime
    }
  } catch (err) {
    return {
      statusCode: 0,
      statusText: isTimeout(err) ? 'Timeout' : 'Network Error',
      contentType: '',
      xRobotsTag: '',
      redirectUrl: '',
      body: null,
      size: 0,
      responseTime: (performance.now() - t0) / 1000
    }
  }
}

export async function fetchUrl(url: string, opts: FetchOpts): Promise<FetchResult> {
  const method = opts.method ?? 'GET'
  let result = await fetchOnce(url, method, opts)
  if (result.statusCode === 0) {
    result = await fetchOnce(url, method, opts)
  }
  if (method === 'HEAD' && (result.statusCode === 405 || result.statusCode === 501)) {
    return fetchUrl(url, { ...opts, method: 'GET' })
  }
  return result
}
