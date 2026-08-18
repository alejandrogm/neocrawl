import { contextBridge, ipcRenderer } from 'electron'

const api = {
  start: (config: unknown) => ipcRenderer.invoke('neocrawl:start', config),
  pause: () => ipcRenderer.invoke('neocrawl:pause'),
  resume: () => ipcRenderer.invoke('neocrawl:resume'),
  stop: () => ipcRenderer.invoke('neocrawl:stop'),
  clear: () => ipcRenderer.invoke('neocrawl:clear'),
  getRows: () => ipcRenderer.invoke('neocrawl:get-rows'),
  getLinks: (url: string) => ipcRenderer.invoke('neocrawl:get-links', url),
  exportCsv: (rows: unknown, columns: string[]) =>
    ipcRenderer.invoke('neocrawl:export-csv', rows, columns),
  saveCrawl: () => ipcRenderer.invoke('neocrawl:save-crawl'),
  openCrawl: () => ipcRenderer.invoke('neocrawl:open-crawl'),
  listCrawls: () => ipcRenderer.invoke('neocrawl:list-crawls'),
  openCrawlPath: (path: string) => ipcRenderer.invoke('neocrawl:open-crawl-path', path),
  renameCrawl: (path: string, name: string) => ipcRenderer.invoke('neocrawl:rename-crawl', path, name),
  deleteCrawl: (path: string) => ipcRenderer.invoke('neocrawl:delete-crawl', path),
  revealCrawl: (path: string) => ipcRenderer.invoke('neocrawl:reveal-crawl', path),
  getSettings: () => ipcRenderer.invoke('neocrawl:get-settings'),
  setSettings: (s: unknown) => ipcRenderer.invoke('neocrawl:set-settings', s),
  onRows: (cb: (rows: unknown) => void) => {
    const handler = (_: Electron.IpcRendererEvent, rows: unknown) => cb(rows)
    ipcRenderer.on('neocrawl:rows', handler)
    return () => ipcRenderer.removeListener('neocrawl:rows', handler)
  },
  onProgress: (cb: (p: unknown) => void) => {
    const handler = (_: Electron.IpcRendererEvent, p: unknown) => cb(p)
    ipcRenderer.on('neocrawl:progress', handler)
    return () => ipcRenderer.removeListener('neocrawl:progress', handler)
  },
  onDone: (cb: (r: unknown) => void) => {
    const handler = (_: Electron.IpcRendererEvent, r: unknown) => cb(r)
    ipcRenderer.on('neocrawl:done', handler)
    return () => ipcRenderer.removeListener('neocrawl:done', handler)
  },
  onError: (cb: (message: string) => void) => {
    const handler = (_: Electron.IpcRendererEvent, message: string) => cb(message)
    ipcRenderer.on('neocrawl:error', handler)
    return () => ipcRenderer.removeListener('neocrawl:error', handler)
  },
  onMenu: (cb: (command: string) => void) => {
    const handler = (_: Electron.IpcRendererEvent, command: string) => cb(command)
    ipcRenderer.on('neocrawl:menu', handler)
    return () => ipcRenderer.removeListener('neocrawl:menu', handler)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('neocrawl', api)
  } catch (e) {
    console.error(e)
  }
} else {
  // @ts-ignore contextIsolation is on; this branch is the fail-closed fallback.
  window.neocrawl = api
}
