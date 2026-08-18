import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  renameSync,
  statSync,
  unlinkSync
} from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { CrawlConfig, CrawlLibraryEntry, CrawlRow, CrawlSnapshot, Link } from '../crawler/types'

// node:sqlite is still experimental. Every call lives in this file so an
// Electron major that shifts the API is a one-file change.

export const SCHEMA_VERSION = 4

const SCHEMA = `
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE rows (
  address TEXT PRIMARY KEY,
  content_type TEXT,
  status_code INTEGER,
  status TEXT,
  indexability TEXT,
  indexability_status TEXT,
  title TEXT,
  title_length INTEGER,
  title_count INTEGER,
  meta_description TEXT,
  meta_description_length INTEGER,
  meta_description_count INTEGER,
  meta_keywords TEXT,
  h1 TEXT,
  h1_length INTEGER,
  h1_count INTEGER,
  h2_1 TEXT,
  h2_2 TEXT,
  has_nofollow_links INTEGER,
  meta_robots TEXT,
  x_robots_tag TEXT,
  canonical TEXT,
  word_count INTEGER,
  size INTEGER,
  response_time REAL,
  redirect_url TEXT,
  redirect_type TEXT,
  inlinks INTEGER,
  outlinks INTEGER,
  unique_inlinks INTEGER,
  unique_outlinks INTEGER,
  crawl_depth INTEGER,
  internal INTEGER,
  alt TEXT,
  in_sitemap INTEGER,
  is_sitemap INTEGER,
  found_order INTEGER,
  found_at INTEGER
);
CREATE TABLE links (
  from_url TEXT,
  to_url TEXT,
  anchor TEXT,
  alt TEXT,
  rel TEXT,
  type TEXT
);
CREATE INDEX idx_rows_status_code ON rows(status_code);
CREATE INDEX idx_rows_title ON rows(title);
CREATE INDEX idx_rows_meta_description ON rows(meta_description);
CREATE INDEX idx_rows_h1 ON rows(h1);
CREATE INDEX idx_links_to_url ON links(to_url);
CREATE INDEX idx_links_from_url ON links(from_url);
PRAGMA user_version = ${SCHEMA_VERSION};
`

const INSERT_ROW = `
INSERT OR REPLACE INTO rows (
  address, content_type, status_code, status,
  indexability, indexability_status,
  title, title_length, title_count,
  meta_description, meta_description_length, meta_description_count,
  meta_keywords, h1, h1_length, h1_count, h2_1, h2_2,
  has_nofollow_links, meta_robots, x_robots_tag, canonical,
  word_count, size, response_time, redirect_url, redirect_type,
  inlinks, outlinks, unique_inlinks, unique_outlinks,
  crawl_depth, internal, alt, in_sitemap, is_sitemap, found_order, found_at
) VALUES (
  ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
)
`

const INSERT_LINK = `
INSERT INTO links (from_url, to_url, anchor, alt, rel, type) VALUES (?, ?, ?, ?, ?, ?)
`

const LINK_TYPES = new Set<Link['type']>(['ahref', 'img', 'css', 'js', 'canonical', 'hreflang'])

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function crawlFileName(startUrl: string, at = new Date()): string {
  const stamp = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}`
  let host = 'crawl'
  try {
    host = new URL(startUrl).hostname || 'crawl'
  } catch {
    host = 'crawl'
  }
  host = host.replace(/[^a-zA-Z0-9.-]/g, '_')
  return `${stamp}-${host}.neocrawl`
}

export function newCrawlPath(crawlsDir: string, startUrl: string): string {
  mkdirSync(crawlsDir, { recursive: true })
  const base = crawlFileName(startUrl)
  const candidate = join(crawlsDir, base)
  if (!existsSync(candidate)) return candidate
  const stem = base.slice(0, -'.neocrawl'.length)
  for (let i = 2; i < 1000; i++) {
    const next = join(crawlsDir, `${stem}-${i}.neocrawl`)
    if (!existsSync(next)) return next
  }
  throw new Error('Could not create a unique crawl file')
}

function userVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined
  return row?.user_version ?? 0
}

function migrate(db: DatabaseSync): void {
  const version = userVersion(db)
  if (version === 0) {
    db.exec(SCHEMA)
    return
  }
  if (version > SCHEMA_VERSION) {
    throw new Error('Crawl file was written by a newer version of neocrawl')
  }
  if (version < 2) {
    db.exec('ALTER TABLE rows ADD COLUMN in_sitemap INTEGER NOT NULL DEFAULT 0')
    db.exec('PRAGMA user_version = 2')
  }
  if (version < 3) {
    db.exec('ALTER TABLE rows ADD COLUMN is_sitemap INTEGER NOT NULL DEFAULT 0')
    db.exec('PRAGMA user_version = 3')
  }
  if (version < 4) {
    db.exec('ALTER TABLE rows ADD COLUMN found_order INTEGER NOT NULL DEFAULT 0')
    db.exec('ALTER TABLE rows ADD COLUMN found_at INTEGER NOT NULL DEFAULT 0')
    db.exec('PRAGMA user_version = 4')
  }
}

function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL')
  migrate(db)
  return db
}

function rowValues(row: CrawlRow): (string | number)[] {
  return [
    row.address,
    row.contentType,
    row.statusCode,
    row.status,
    row.indexability,
    row.indexabilityStatus,
    row.title,
    row.titleLength,
    row.titleCount,
    row.metaDescription,
    row.metaDescriptionLength,
    row.metaDescriptionCount,
    row.metaKeywords,
    row.h1,
    row.h1Length,
    row.h1Count,
    row.h2_1,
    row.h2_2,
    row.hasNofollowLinks ? 1 : 0,
    row.metaRobots,
    row.xRobotsTag,
    row.canonical,
    row.wordCount,
    row.size,
    row.responseTime,
    row.redirectUrl,
    row.redirectType,
    row.inlinks,
    row.outlinks,
    row.uniqueInlinks,
    row.uniqueOutlinks,
    row.crawlDepth,
    row.internal ? 1 : 0,
    row.alt,
    row.inSitemap ? 1 : 0,
    row.isSitemap ? 1 : 0,
    row.foundOrder,
    row.foundAt
  ]
}

function asString(value: unknown): string {
  return value == null ? '' : String(value)
}

function asNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number(value) || 0
}

function rowFromDb(r: Record<string, unknown>): CrawlRow {
  const indexability = r.indexability === 'Indexable' ? 'Indexable' : 'Non-Indexable'
  return {
    address: asString(r.address),
    contentType: asString(r.content_type),
    statusCode: asNumber(r.status_code),
    status: asString(r.status),
    indexability,
    indexabilityStatus: asString(r.indexability_status),
    title: asString(r.title),
    titleLength: asNumber(r.title_length),
    titleCount: asNumber(r.title_count),
    metaDescription: asString(r.meta_description),
    metaDescriptionLength: asNumber(r.meta_description_length),
    metaDescriptionCount: asNumber(r.meta_description_count),
    metaKeywords: asString(r.meta_keywords),
    h1: asString(r.h1),
    h1Length: asNumber(r.h1_length),
    h1Count: asNumber(r.h1_count),
    h2_1: asString(r.h2_1),
    h2_2: asString(r.h2_2),
    hasNofollowLinks: asNumber(r.has_nofollow_links) === 1,
    metaRobots: asString(r.meta_robots),
    xRobotsTag: asString(r.x_robots_tag),
    canonical: asString(r.canonical),
    wordCount: asNumber(r.word_count),
    size: asNumber(r.size),
    responseTime: asNumber(r.response_time),
    redirectUrl: asString(r.redirect_url),
    redirectType: asString(r.redirect_type),
    inlinks: asNumber(r.inlinks),
    outlinks: asNumber(r.outlinks),
    uniqueInlinks: asNumber(r.unique_inlinks),
    uniqueOutlinks: asNumber(r.unique_outlinks),
    crawlDepth: asNumber(r.crawl_depth),
    internal: asNumber(r.internal) === 1,
    alt: asString(r.alt),
    inSitemap: asNumber(r.in_sitemap) === 1,
    isSitemap: asNumber(r.is_sitemap) === 1,
    foundOrder: asNumber(r.found_order),
    foundAt: asNumber(r.found_at)
  }
}

function linkFromDb(r: Record<string, unknown>): Link {
  const type = asString(r.type)
  if (!LINK_TYPES.has(type as Link['type'])) {
    throw new Error(`Could not open crawl: unknown link type ${type}`)
  }
  return {
    from: asString(r.from_url),
    to: asString(r.to_url),
    anchor: asString(r.anchor),
    alt: asString(r.alt),
    rel: asString(r.rel),
    type: type as Link['type']
  }
}

export class CrawlDb {
  readonly path: string
  private db: DatabaseSync
  private insertRow
  private insertLink
  private upsertMeta

  constructor(path: string, db: DatabaseSync) {
    this.path = path
    this.db = db
    this.insertRow = db.prepare(INSERT_ROW)
    this.insertLink = db.prepare(INSERT_LINK)
    this.upsertMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)')
  }

  setMeta(key: string, value: string): void {
    this.upsertMeta.run(key, value)
  }

  writeBatch(rows: CrawlRow[], links: Link[], urlCount: number): void {
    if (!rows.length && !links.length) return
    this.db.exec('BEGIN')
    try {
      for (const row of rows) this.insertRow.run(...rowValues(row))
      for (const link of links) {
        this.insertLink.run(link.from, link.to, link.anchor, link.alt, link.rel, link.type)
      }
      this.upsertMeta.run('urlCount', String(urlCount))
      this.db.exec('COMMIT')
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    }
  }

  finish(finishedAt: number, urlCount: number): void {
    this.db.exec('BEGIN')
    try {
      this.upsertMeta.run('finishedAt', String(finishedAt))
      this.upsertMeta.run('urlCount', String(urlCount))
      this.db.exec('COMMIT')
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    }
    this.checkpoint()
  }

  load(): CrawlSnapshot {
    const metaRows = this.db.prepare('SELECT key, value FROM meta').all() as { key: string; value: string }[]
    const meta = new Map(metaRows.map((r) => [r.key, r.value ?? '']))
    const rawConfig = meta.get('config')
    if (!rawConfig) throw new Error('Could not open crawl: missing config')
    let config: CrawlConfig
    try {
      config = JSON.parse(rawConfig) as CrawlConfig
    } catch {
      throw new Error('Could not open crawl: config is not valid JSON')
    }
    const rows = (this.db.prepare('SELECT * FROM rows ORDER BY address').all() as Record<string, unknown>[]).map(
      rowFromDb
    )
    const links = (this.db.prepare('SELECT * FROM links ORDER BY rowid').all() as Record<string, unknown>[]).map(
      linkFromDb
    )
    return { rows, links, config }
  }

  copyTo(dest: string): void {
    // A naive copy of a WAL-mode file can miss pages still in the -wal sidecar.
    // Truncate-checkpoint first so dest is a single self-contained database.
    this.checkpoint()
    if (dest === this.path) return
    mkdirSync(dirname(dest), { recursive: true })
    copyFileSync(this.path, dest)
  }

  close(): void {
    if (!this.db.isOpen) return
    this.checkpoint()
    this.db.close()
  }

  private checkpoint(): void {
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  }
}

export function createCrawlDb(
  path: string,
  init: { startUrl: string; config: CrawlConfig; startedAt: number }
): CrawlDb {
  mkdirSync(dirname(path), { recursive: true })
  const store = new CrawlDb(path, openDatabase(path))
  store.setMeta('schemaVersion', String(SCHEMA_VERSION))
  store.setMeta('startUrl', init.startUrl)
  store.setMeta('config', JSON.stringify(init.config))
  store.setMeta('startedAt', String(init.startedAt))
  store.setMeta('urlCount', '0')
  store.setMeta('name', basename(path).slice(0, -'.neocrawl'.length))
  return store
}

const SQLITE_MAGIC = Buffer.from('SQLite format 3\0')

function isSqliteFile(path: string): boolean {
  const fd = openSync(path, 'r')
  try {
    const buf = Buffer.alloc(SQLITE_MAGIC.length)
    const n = readSync(fd, buf, 0, buf.length, 0)
    return n === buf.length && buf.equals(SQLITE_MAGIC)
  } finally {
    closeSync(fd)
  }
}

export function openCrawlDb(path: string): CrawlDb {
  if (!existsSync(path)) throw new Error(`Could not open crawl: file not found`)
  // node:sqlite opens for write and can clobber a text file. Reject anything
  // that isn't a database so old JSON .neocrawl files fail closed with a
  // message instead of a SQLITE_NOTADB crash (or a truncated file).
  if (!isSqliteFile(path)) {
    throw new Error('Could not open crawl: the JSON format is no longer supported')
  }
  return new CrawlDb(path, openDatabase(path))
}

function sidecarPaths(path: string): string[] {
  return [path, `${path}-wal`, `${path}-shm`]
}

function diskSize(path: string): number {
  let n = 0
  for (const p of sidecarPaths(path)) {
    if (existsSync(p)) n += statSync(p).size
  }
  return n
}

function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname || ''
  } catch {
    return ''
  }
}

function stemName(path: string): string {
  return basename(path).slice(0, -'.neocrawl'.length)
}

// Library listing opens each file read-only and reads `meta` only. Loading
// `rows` here would defeat the point of the library — a 50k crawl would hitch
// just to show its name and URL count.
function readLibraryMeta(path: string): { name: string; startUrl: string; startedAt: number; urlCount: number } {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    const rows = db.prepare('SELECT key, value FROM meta').all() as { key: string; value: string }[]
    const meta = new Map(rows.map((r) => [r.key, r.value ?? '']))
    return {
      name: meta.get('name') || stemName(path),
      startUrl: meta.get('startUrl') ?? '',
      startedAt: Number(meta.get('startedAt')) || 0,
      urlCount: Number(meta.get('urlCount')) || 0
    }
  } finally {
    db.close()
  }
}

export function resolveLibraryPath(crawlsDir: string, filePath: string): string {
  const root = resolve(crawlsDir)
  const resolved = resolve(filePath)
  if (!resolved.startsWith(root + sep) || !resolved.endsWith('.neocrawl')) {
    throw new Error('Not a library crawl')
  }
  return resolved
}

export function listCrawls(crawlsDir: string): CrawlLibraryEntry[] {
  if (!existsSync(crawlsDir)) return []
  const entries: CrawlLibraryEntry[] = []
  for (const file of readdirSync(crawlsDir)) {
    if (!file.endsWith('.neocrawl')) continue
    const path = resolve(crawlsDir, file)
    try {
      const size = diskSize(path)
      if (!isSqliteFile(path)) {
        entries.push({ path, name: stemName(path), host: '', startedAt: 0, urlCount: 0, size })
        continue
      }
      const meta = readLibraryMeta(path)
      entries.push({
        path,
        name: meta.name,
        host: hostFromUrl(meta.startUrl),
        startedAt: meta.startedAt,
        urlCount: meta.urlCount,
        size
      })
    } catch {
      entries.push({ path, name: stemName(path), host: '', startedAt: 0, urlCount: 0, size: 0 })
    }
  }
  entries.sort((a, b) => b.startedAt - a.startedAt || a.name.localeCompare(b.name))
  return entries
}

export function deleteCrawlFiles(path: string): void {
  for (const p of sidecarPaths(path)) {
    if (existsSync(p)) unlinkSync(p)
  }
}

export function renameCrawlFiles(from: string, to: string): void {
  if (from === to) return
  if (existsSync(to)) throw new Error('A crawl with that name already exists')
  for (const suffix of ['', '-wal', '-shm'] as const) {
    const src = `${from}${suffix}`
    if (existsSync(src)) renameSync(src, `${to}${suffix}`)
  }
}

export function crawlDestPath(crawlsDir: string, name: string): string {
  const base = basename(name.trim()).replace(/\.neocrawl$/i, '')
  if (!base || base === '.' || base === '..' || /[/\\]/.test(base)) {
    throw new Error('Name is empty')
  }
  return join(crawlsDir, `${base}.neocrawl`)
}

export function setCrawlName(path: string, name: string): void {
  const db = openDatabase(path)
  try {
    db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run('name', name)
  } finally {
    db.close()
  }
}
