const NEEDS_QUOTE = /[",\r\n]/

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
