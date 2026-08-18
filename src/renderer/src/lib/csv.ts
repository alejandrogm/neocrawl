const NEEDS_QUOTE = /[",\r\n]/

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * `{issue}-{dd-mm-yyyy}-neocrawl.csv`. Filter-only on Internal/External so HTML
 * exports as `html-…`; issue filters that repeat across tabs keep the tab
 * (`title-missing-…`).
 */
export function exportCsvName(tab: string, filter: string, at = new Date()): string {
  const tabSlug = tab === 'page-titles' ? 'title' : tab
  let issue: string
  if (!filter || filter === 'all') issue = tabSlug
  else if (tab === 'internal' || tab === 'external') issue = filter
  else if (filter.startsWith(`${tabSlug}-`) || filter.startsWith(`${tab}-`)) issue = filter
  else issue = `${tabSlug}-${filter}`
  const day = `${pad(at.getDate())}-${pad(at.getMonth() + 1)}-${at.getFullYear()}`
  return `${issue}-${day}-neocrawl.csv`
}

/** RFC 4180: quote only when the field contains comma, quote, or linebreak; quotes inside are doubled. */
export function csvField(value: unknown): string {
  const s = value == null ? '' : String(value)
  if (NEEDS_QUOTE.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function toCsv(rows: readonly object[], columns: string[]): string {
  const header = columns.map(csvField).join(',')
  const lines = rows.map((row) =>
    columns.map((c) => csvField((row as Record<string, unknown>)[c])).join(',')
  )
  return [header, ...lines].join('\r\n') + '\r\n'
}
