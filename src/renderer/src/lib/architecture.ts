import type { CrawlRow } from '../types'

export type ArchNode = {
  name: string
  key: string
  url: string | null
  statusCode: number
  children: ArchNode[]
  pages: number
}

type Mutable = {
  name: string
  key: string
  url: string | null
  statusCode: number
  kids: Map<string, Mutable>
  pages: number
}

function skipAsset(row: CrawlRow): boolean {
  const mime = (row.contentType.split(';')[0] ?? '').trim().toLowerCase()
  let path = ''
  try {
    path = new URL(row.address).pathname.toLowerCase()
  } catch {
    path = row.address.toLowerCase()
  }
  if (mime.startsWith('image/') || /\.(avif|bmp|gif|ico|jpe?g|png|svg|webp|tiff?)$/.test(path)) {
    return true
  }
  if (mime === 'text/css' || path.endsWith('.css')) return true
  if (
    mime.includes('javascript') ||
    mime.includes('ecmascript') ||
    /\.(m?js)$/.test(path)
  ) {
    return true
  }
  return false
}

function freeze(n: Mutable): ArchNode {
  const children = [...n.kids.values()]
    .map(freeze)
    .sort((a, b) => {
      const af = a.children.length > 0 ? 0 : 1
      const bf = b.children.length > 0 ? 0 : 1
      if (af !== bf) return af - bf
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    })
  return {
    name: n.name,
    key: n.key,
    url: n.url,
    statusCode: n.statusCode,
    children,
    pages: n.pages
  }
}

export function buildArchitecture(rows: CrawlRow[]): ArchNode {
  const root: Mutable = {
    name: 'Site root',
    key: '/',
    url: null,
    statusCode: 0,
    kids: new Map(),
    pages: 0
  }
  let host = ''
  for (const row of rows) {
    if (!row.internal || skipAsset(row)) continue
    let u: URL
    try {
      u = new URL(row.address)
    } catch {
      continue
    }
    if (!host) host = u.hostname.replace(/^www\./, '')
    const parts = u.pathname
      .split('/')
      .filter(Boolean)
      .map((p) => {
        try {
          return decodeURIComponent(p)
        } catch {
          return p
        }
      })
    if (parts.length === 0) {
      root.url = row.address
      root.statusCode = row.statusCode
      root.pages += 1
      continue
    }
    let cur = root
    let acc = ''
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i]!
      acc += `/${seg}`
      let child = cur.kids.get(seg)
      if (!child) {
        child = {
          name: seg,
          key: acc,
          url: null,
          statusCode: 0,
          kids: new Map(),
          pages: 0
        }
        cur.kids.set(seg, child)
      }
      if (i === parts.length - 1) {
        child.url = row.address
        child.statusCode = row.statusCode
      }
      child.pages += 1
      cur = child
    }
    root.pages += 1
  }
  if (host) root.name = host
  return bucketRootPages(freeze(root))
}

export const ROOT_PAGES_KEY = '/_'

function bucketRootPages(root: ArchNode): ArchNode {
  const leaves: ArchNode[] = []
  const folders: ArchNode[] = []
  for (const c of root.children) {
    if (c.children.length === 0) leaves.push(c)
    else folders.push(c)
  }
  if (root.url) {
    leaves.unshift({
      name: '/',
      key: '/__index',
      url: root.url,
      statusCode: root.statusCode,
      children: [],
      pages: 1
    })
  }
  if (leaves.length === 0) {
    return { ...root, url: null, statusCode: 0 }
  }
  const slash: ArchNode = {
    name: '/',
    key: ROOT_PAGES_KEY,
    url: null,
    statusCode: 0,
    children: leaves,
    pages: leaves.reduce((n, l) => n + l.pages, 0)
  }
  return {
    ...root,
    url: null,
    statusCode: 0,
    children: [slash, ...folders]
  }
}

export function architecturePageCount(rows: CrawlRow[]): number {
  let n = 0
  for (const row of rows) {
    if (row.internal && !skipAsset(row)) n += 1
  }
  return n
}

export function folderKeys(node: ArchNode): string[] {
  const out: string[] = []
  if (node.children.length === 0) return out
  out.push(node.key)
  for (const c of node.children) out.push(...folderKeys(c))
  return out
}

export function architectureText(node: ArchNode, indent = ''): string {
  const suffix = node.children.length > 0 ? ` (${node.pages})` : ''
  const line = `${indent}${node.name}${suffix}`
  const next = `${indent}  `
  return [line, ...node.children.map((c) => architectureText(c, next))].join('\n')
}
