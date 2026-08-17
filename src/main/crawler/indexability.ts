import { normaliseUrl } from './queue'
import type { CrawlRow } from './types'

const NOINDEX = /(?:^|[,;\s])(?:noindex|none)(?:[,;\s]|$)/i

export function classifyIndexability(row: {
  blockedByRobots: boolean
  statusCode: number
  metaRobots: string
  xRobotsTag: string
  canonical: string
  address: string
}): Pick<CrawlRow, 'indexability' | 'indexabilityStatus'> {
  if (row.blockedByRobots) {
    return { indexability: 'Non-Indexable', indexabilityStatus: 'Blocked by robots.txt' }
  }

  // HTTP class has to win over the generic "Non-200" bucket, otherwise
  // Redirected / Client Error / Server Error would be unreachable. Non-200
  // keeps the catch-all (0, 1xx, …) and includes the code as the spec asks.
  const code = row.statusCode
  if (code >= 300 && code < 400) {
    return { indexability: 'Non-Indexable', indexabilityStatus: 'Redirected' }
  }
  if (code >= 400 && code < 500) {
    return { indexability: 'Non-Indexable', indexabilityStatus: 'Client Error' }
  }
  if (code >= 500 && code < 600) {
    return { indexability: 'Non-Indexable', indexabilityStatus: 'Server Error' }
  }
  if (code !== 200) {
    return { indexability: 'Non-Indexable', indexabilityStatus: `Non-200 (${code})` }
  }

  if (NOINDEX.test(row.metaRobots) || NOINDEX.test(row.xRobotsTag)) {
    return { indexability: 'Non-Indexable', indexabilityStatus: 'noindex' }
  }

  if (row.canonical) {
    const canon = normaliseUrl(row.canonical, row.address)
    const self = normaliseUrl(row.address)
    if (canon && self && canon !== self) {
      return { indexability: 'Non-Indexable', indexabilityStatus: 'Canonicalised' }
    }
  }

  return { indexability: 'Indexable', indexabilityStatus: '' }
}
