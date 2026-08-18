import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import Store from 'electron-store'
import { toCsv } from '../renderer/src/lib/csv'
import { Crawler } from './crawler'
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
const crawler = new Crawler()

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

function setupIPC(): void {
  ipcMain.handle('neocrawl:start', (_event, config: CrawlConfig) => {
    crawler.start(
      config,
      {
        onRows: (rows) => send('neocrawl:rows', rows),
        onProgress: (p) => send('neocrawl:progress', p),
        onDone: (r) => send('neocrawl:done', r),
        onError: (message) => send('neocrawl:error', message)
      },
      crawlsDir()
    )
  })
  ipcMain.handle('neocrawl:pause', () => crawler.pause())
  ipcMain.handle('neocrawl:resume', () => crawler.resume())
  ipcMain.handle('neocrawl:stop', () => crawler.stop())
  ipcMain.handle('neocrawl:clear', () => crawler.clear())
  ipcMain.handle('neocrawl:get-rows', () => crawler.getRows())
  ipcMain.handle('neocrawl:get-links', (_event, url: string) => crawler.getLinks(url))
  // Save dialog + write live in main: the renderer has no fs, and a
  // renderer-triggered <a download> wouldn't be a native dialog.
  ipcMain.handle(
    'neocrawl:export-csv',
    async (_event, rows: CrawlRow[], columns: string[]): Promise<string | null> => {
      if (!mainWindow) return null
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'Export CSV',
        defaultPath: 'neocrawl.csv',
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
  ipcMain.handle('neocrawl:save-crawl', async (): Promise<string | null> => {
    if (!mainWindow) return null
    const source = crawler.getDbPath()
    if (!source) throw new Error('Nothing to save — crawl a site first')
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
  ipcMain.handle('neocrawl:open-crawl', async () => {
    if (!mainWindow) return null
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Open Crawl',
      properties: ['openFile'],
      filters: [{ name: 'neocrawl', extensions: ['neocrawl'] }]
    })
    if (canceled || !filePaths[0]) return null
    try {
      return crawler.openFile(filePaths[0])
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Could not open crawl')
    }
  })
  ipcMain.handle('neocrawl:list-crawls', (): CrawlLibrary => {
    const current = crawler.getDbPath()
    return {
      crawls: listCrawls(crawlsDir()),
      currentPath: current ? resolve(current) : null
    }
  })
  ipcMain.handle('neocrawl:open-crawl-path', (_event, filePath: string) => {
    try {
      return crawler.openFile(resolveLibraryPath(crawlsDir(), filePath))
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Could not open crawl')
    }
  })
  ipcMain.handle('neocrawl:rename-crawl', (_event, filePath: string, name: string) => {
    const dir = crawlsDir()
    const from = resolveLibraryPath(dir, filePath)
    const to = resolveLibraryPath(dir, crawlDestPath(dir, name))
    if (from === to) return { path: from }
    const wasOpen = crawler.isOpenPath(from)
    if (wasOpen && crawler.isBusy()) {
      throw new Error('Stop the crawl before renaming')
    }
    try {
      if (wasOpen) crawler.closeMatching(from)
      renameCrawlFiles(from, to)
      setCrawlName(to, basename(to, '.neocrawl'))
      if (wasOpen) crawler.openFile(to)
      return { path: to }
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Could not rename crawl')
    }
  })
  ipcMain.handle('neocrawl:delete-crawl', (_event, filePath: string) => {
    const path = resolveLibraryPath(crawlsDir(), filePath)
    const cleared = crawler.isOpenPath(path)
    if (cleared) crawler.clear()
    try {
      deleteCrawlFiles(path)
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Could not delete crawl')
    }
    return { cleared }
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
