import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import Store from 'electron-store'
import { toCsv } from '../renderer/src/lib/csv'
import { Crawler, HostGate, type CrawlHooks } from './crawler'
import { createAppMenu, type MenuCommand } from './menu'
import { parseSettings } from './snapshot'
import {
  crawlDestPath,
  deleteCrawlFiles,
  listCrawls,
  renameCrawlFiles,
  resolveLibraryPath,
  setCrawlName
} from './store/db'
import type { CrawlConfig, CrawlLibrary, CrawlRow, Settings } from './crawler/types'

declare const __BUILD_ID__: string

app.setName('neocrawl')

// Packaged builds take their icon from electron-builder; in dev the app is
// literally Electron.app, so the dock keeps its icon unless we set one here.
const ICON = join(__dirname, '../../resources/icon/dock.png')

const DEFAULT_SETTINGS: Settings = {
  concurrency: 5,
  timeout: 20,
  userAgent: 'neocrawl/0.1 (+https://github.com/) Mozilla/5.0 compatible',
  maxUrls: 10_000,
  maxDepth: null,
  respectRobots: true,
  respectNofollow: true,
  crawlSubdomains: false,
  crawlSitemaps: true,
  customSitemap: '',
  crawlSitemapOnly: false,
  followInternalNofollow: false,
  followExternalNofollow: false,
  checkImages: true,
  checkCss: true,
  checkJs: true,
  theme: 'system'
}

const store = new Store<{ settings: Settings }>({
  defaults: { settings: DEFAULT_SETTINGS }
})

let mainWindow: BrowserWindow | null = null
const pool = new Map<string, Crawler>()
// One chain per host for the whole app. A gate on each Crawler would let two
// tabs honour Crawl-delay independently and hit the host twice as fast.
const gate = new HostGate()

function send(
  channel: 'neocrawl:rows' | 'neocrawl:progress' | 'neocrawl:done' | 'neocrawl:error',
  payload: unknown
): void {
  mainWindow?.webContents.send(channel, payload)
}

function sendMenu(command: MenuCommand): void {
  mainWindow?.webContents.send('neocrawl:menu', command)
}

// Only hand web/mail URLs to the OS. Renderer-influenced links must never
// reach shell.openExternal with a file://, custom-scheme, or other URL that
// could trigger an unexpected OS handler.
const SAFE_EXTERNAL_SCHEMES = new Set(['http:', 'https:', 'mailto:'])
function openExternalSafe(url: string): void {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    console.warn('openExternal: not a parseable URL, dropped:', url)
    return
  }
  if (!SAFE_EXTERNAL_SCHEMES.has(parsed.protocol)) {
    console.warn('blocked openExternal for disallowed scheme:', url)
    return
  }
  shell.openExternal(url).catch((e) => console.error('openExternal failed for', url, e))
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 18 },
    icon: ICON,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function crawlsDir(): string {
  return join(app.getPath('userData'), 'crawls')
}

function asCrawlId(crawlId: unknown): string {
  if (typeof crawlId !== 'string' || !crawlId) throw new Error('Missing crawl id')
  return crawlId
}

function csvDefaultName(fileName: unknown): string {
  if (typeof fileName !== 'string' || !fileName) return 'neocrawl.csv'
  const base = basename(fileName)
  return /^[a-zA-Z0-9._-]+\.csv$/.test(base) ? base : 'neocrawl.csv'
}

function crawlerFor(crawlId: string): Crawler {
  let crawler = pool.get(crawlId)
  if (!crawler) {
    crawler = new Crawler(gate)
    pool.set(crawlId, crawler)
  }
  return crawler
}

function existingCrawler(crawlId: string): Crawler | undefined {
  return pool.get(crawlId)
}

function findOpen(path: string): { crawlId: string; crawler: Crawler } | undefined {
  const resolved = resolve(path)
  for (const [crawlId, crawler] of pool) {
    if (crawler.isOpenPath(resolved)) return { crawlId, crawler }
  }
  return undefined
}

function hooksFor(crawlId: string): CrawlHooks {
  return {
    onRows: (rows) => send('neocrawl:rows', { crawlId, rows }),
    onProgress: (p) => send('neocrawl:progress', { crawlId, ...p }),
    onDone: (r) => send('neocrawl:done', { crawlId, ...r }),
    onError: (message) => send('neocrawl:error', { crawlId, message })
  }
}

function openCrawls(): { crawlId: string; path: string }[] {
  const open: { crawlId: string; path: string }[] = []
  for (const [crawlId, crawler] of pool) {
    const path = crawler.getDbPath()
    if (path) open.push({ crawlId, path: resolve(path) })
  }
  return open
}

function setupIPC(): void {
  ipcMain.handle('neocrawl:start', (_event, crawlId: unknown, config: CrawlConfig) => {
    const id = asCrawlId(crawlId)
    crawlerFor(id).start(config, hooksFor(id), crawlsDir())
  })
  ipcMain.handle('neocrawl:pause', (_event, crawlId: unknown) => existingCrawler(asCrawlId(crawlId))?.pause())
  ipcMain.handle('neocrawl:resume', (_event, crawlId: unknown) => existingCrawler(asCrawlId(crawlId))?.resume())
  ipcMain.handle('neocrawl:fix-429', (_event, crawlId: unknown) => existingCrawler(asCrawlId(crawlId))?.fix429())
  ipcMain.handle('neocrawl:stop', (_event, crawlId: unknown) => existingCrawler(asCrawlId(crawlId))?.stop())
  ipcMain.handle('neocrawl:clear', (_event, crawlId: unknown) => existingCrawler(asCrawlId(crawlId))?.clear())
  ipcMain.handle('neocrawl:close', (_event, crawlId: unknown) => {
    const id = asCrawlId(crawlId)
    const crawler = pool.get(id)
    if (!crawler) return
    // Stop and drop the instance; the .neocrawl file stays in the library.
    crawler.clear()
    pool.delete(id)
  })
  ipcMain.handle('neocrawl:get-rows', (_event, crawlId: unknown) => existingCrawler(asCrawlId(crawlId))?.getRows() ?? [])
  ipcMain.handle('neocrawl:get-links', (_event, crawlId: unknown, url: string) =>
    existingCrawler(asCrawlId(crawlId))?.getLinks(url) ?? { inlinks: [], outlinks: [] }
  )
  // Save dialog + write live in main: the renderer has no fs, and a
  // renderer-triggered <a download> wouldn't be a native dialog.
  ipcMain.handle(
    'neocrawl:export-csv',
    async (_event, rows: CrawlRow[], columns: string[], fileName: unknown): Promise<string | null> => {
      if (!mainWindow) return null
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'Export CSV',
        defaultPath: csvDefaultName(fileName),
        filters: [{ name: 'CSV', extensions: ['csv'] }]
      })
      if (canceled || !filePath) return null
      try {
        await writeFile(filePath, toCsv(rows, columns), 'utf8')
      } catch (err) {
        throw new Error(`Could not export CSV: ${err instanceof Error ? err.message : String(err)}`)
      }
      return filePath
    }
  )
  ipcMain.handle('neocrawl:save-crawl', async (_event, crawlId: unknown): Promise<string | null> => {
    if (!mainWindow) return null
    const crawler = existingCrawler(asCrawlId(crawlId))
    const source = crawler?.getDbPath()
    if (!crawler || !source) throw new Error('Nothing to save — crawl a site first')
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Crawl',
      defaultPath: basename(source),
      filters: [{ name: 'neocrawl', extensions: ['neocrawl'] }]
    })
    if (canceled || !filePath) return null
    try {
      crawler.copyTo(filePath)
    } catch (err) {
      throw new Error(`Could not save crawl: ${err instanceof Error ? err.message : String(err)}`)
    }
    return filePath
  })
  ipcMain.handle('neocrawl:open-crawl', async (_event, crawlId: unknown) => {
    if (!mainWindow) return null
    const id = asCrawlId(crawlId)
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Open Crawl',
      properties: ['openFile'],
      filters: [{ name: 'neocrawl', extensions: ['neocrawl'] }]
    })
    if (canceled || !filePaths[0]) return null
    try {
      const hit = findOpen(filePaths[0])
      if (hit && hit.crawlId !== id) throw new Error('That crawl is already open')
      return crawlerFor(id).openFile(filePaths[0])
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Could not open crawl')
    }
  })
  ipcMain.handle('neocrawl:list-crawls', (): CrawlLibrary => {
    return {
      crawls: listCrawls(crawlsDir()),
      open: openCrawls()
    }
  })
  ipcMain.handle('neocrawl:open-crawl-path', (_event, crawlId: unknown, filePath: string) => {
    const id = asCrawlId(crawlId)
    try {
      const path = resolveLibraryPath(crawlsDir(), filePath)
      const hit = findOpen(path)
      if (hit && hit.crawlId !== id) throw new Error('That crawl is already open')
      return crawlerFor(id).openFile(path)
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Could not open crawl')
    }
  })
  ipcMain.handle('neocrawl:rename-crawl', (_event, filePath: string, name: string) => {
    const dir = crawlsDir()
    const from = resolveLibraryPath(dir, filePath)
    const to = resolveLibraryPath(dir, crawlDestPath(dir, name))
    if (from === to) return { path: from }
    const hit = findOpen(from)
    if (hit?.crawler.isBusy()) {
      throw new Error('Stop the crawl before renaming')
    }
    try {
      if (hit) hit.crawler.closeMatching(from)
      renameCrawlFiles(from, to)
      setCrawlName(to, basename(to, '.neocrawl'))
      if (hit) hit.crawler.openFile(to)
      return { path: to }
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Could not rename crawl')
    }
  })
  ipcMain.handle('neocrawl:delete-crawl', (_event, filePath: string) => {
    const path = resolveLibraryPath(crawlsDir(), filePath)
    const hit = findOpen(path)
    if (hit) {
      hit.crawler.clear()
      pool.delete(hit.crawlId)
    }
    try {
      deleteCrawlFiles(path)
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Could not delete crawl')
    }
    return { cleared: Boolean(hit) }
  })
  ipcMain.handle('neocrawl:reveal-crawl', (_event, filePath: string) => {
    shell.showItemInFolder(resolveLibraryPath(crawlsDir(), filePath))
  })
  ipcMain.handle('neocrawl:get-settings', (): Settings => {
    try {
      return parseSettings({ ...DEFAULT_SETTINGS, ...store.get('settings') })
    } catch {
      return DEFAULT_SETTINGS
    }
  })
  ipcMain.handle('neocrawl:set-settings', (_event, s: unknown) => {
    try {
      store.set('settings', parseSettings(s))
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Could not save settings')
    }
  })
}

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock?.setIcon(ICON)
  console.log(`[neocrawl] main build ${__BUILD_ID__}`)
  electronApp.setAppUserModelId('app.neocrawl')
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  Menu.setApplicationMenu(createAppMenu(sendMenu))
  setupIPC()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
    else {
      mainWindow?.show()
      mainWindow?.focus()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
