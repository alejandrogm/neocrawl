import type { CrawlRow } from '../types'

/**
 * Duplicate groups are a batch over the current row set, not an incremental
 * index. Empty values are omitted so "missing" titles don't collapse into one
 * fake duplicate group.
 */
export function buildDupIndex(rows: CrawlRow[], field: keyof CrawlRow): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const row of rows) {
    const raw = row[field]
    if (typeof raw !== 'string') continue
    const value = raw.trim()
    if (!value) continue
    const list = map.get(value)
    if (list) list.push(row.address)
    else map.set(value, [row.address])
  }
  return map
}

export function isDupValue(value: string, index: Map<string, string[]>): boolean {
  const v = value.trim()
  if (!v) return false
  return (index.get(v)?.length ?? 0) > 1
}
