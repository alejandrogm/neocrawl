import { contextBridge, ipcRenderer } from 'electron'

const api = {
  start: (crawlId: string, config: unknown) => ipcRenderer.invoke('neocrawl:start', crawlId, config),
  pause: (crawlId: string) => ipcRenderer.invoke('neocrawl:pause', crawlId),
  resume: (crawlId: string) => ipcRenderer.invoke('neocrawl:resume', crawlId),
  fix429: (crawlId: string) => ipcRenderer.invoke('neocrawl:fix-429', crawlId),
  stop: (crawlId: string) => ipcRenderer.invoke('neocrawl:stop', crawlId),
  clear: (crawlId: string) => ipcRenderer.invoke('neocrawl:clear', crawlId),
  close: (crawlId: string) => ipcRenderer.invoke('neocrawl:close', crawlId),
  getRows: (crawlId: string) => ipcRenderer.invoke('neocrawl:get-rows', crawlId),
  getLinks: (crawlId: string, url: string) => ipcRenderer.invoke('neocrawl:get-links', crawlId, url),
  exportCsv: (rows: unknown, columns: string[], fileName: string) =>
    ipcRenderer.invoke('neocrawl:export-csv', rows, columns, fileName),
  saveCrawl: (crawlId: string) => ipcRenderer.invoke('neocrawl:save-crawl', crawlId),
  openCrawl: (crawlId: string) => ipcRenderer.invoke('neocrawl:open-crawl', crawlId),
  listCrawls: () => ipcRenderer.invoke('neocrawl:list-crawls'),
  openCrawlPath: (crawlId: string, path: string) =>
    ipcRenderer.invoke('neocrawl:open-crawl-path', crawlId, path),
  renameCrawl: (path: string, name: string) => ipcRenderer.invoke('neocrawl:rename-crawl', path, name),
  deleteCrawl: (path: string) => ipcRenderer.invoke('neocrawl:delete-crawl', path),
  revealCrawl: (path: string) => ipcRenderer.invoke('neocrawl:reveal-crawl', path),
  getSettings: () => ipcRenderer.invoke('neocrawl:get-settings'),
  setSettings: (s: unknown) => ipcRenderer.invoke('neocrawl:set-settings', s),
  onRows: (cb: (payload: unknown) => void) => {
    const handler = (_: Electron.IpcRendererEvent, payload: unknown) => cb(payload)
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
  onError: (cb: (payload: unknown) => void) => {
    const handler = (_: Electron.IpcRendererEvent, payload: unknown) => cb(payload)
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
