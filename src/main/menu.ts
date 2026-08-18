import { Menu, app, type MenuItemConstructorOptions } from 'electron'

export type MenuCommand =
  | 'start'
  | 'stop'
  | 'focus-search'
  | 'export'
  | 'settings'
  | 'save'
  | 'open'
  | 'library'
  | 'new-tab'
  | 'close-tab'

export function createAppMenu(send: (command: MenuCommand) => void): Menu {
  const isMac = process.platform === 'darwin'
  const template: MenuItemConstructorOptions[] = []

  if (isMac) {
    template.push({
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: () => send('settings') },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    })
  }

  const fileExtra: MenuItemConstructorOptions[] = isMac
    ? []
    : [
        { type: 'separator' },
        { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: () => send('settings') },
        { type: 'separator' },
        { role: 'quit' }
      ]

  template.push({
    label: 'File',
    submenu: [
      { label: 'Open Crawl…', accelerator: 'CmdOrCtrl+O', click: () => send('open') },
      { label: 'Save Crawl…', accelerator: 'CmdOrCtrl+S', click: () => send('save') },
      { label: 'Crawl Library', click: () => send('library') },
      { type: 'separator' },
      { label: 'Export CSV', accelerator: 'CmdOrCtrl+E', click: () => send('export') },
      ...fileExtra
    ]
  })

  template.push({
    label: 'Edit',
    submenu: [
      { role: 'undo' },
      { role: 'redo' },
      { type: 'separator' },
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' },
      { role: 'selectAll' },
      { type: 'separator' },
      { label: 'Find', accelerator: 'CmdOrCtrl+F', click: () => send('focus-search') }
    ]
  })

  template.push({
    label: 'Crawl',
    submenu: [
      { label: 'Start', accelerator: 'CmdOrCtrl+Return', click: () => send('start') },
      { label: 'Stop', accelerator: 'CmdOrCtrl+.', click: () => send('stop') }
    ]
  })

  template.push({
    label: 'View',
    submenu: [
      { role: 'reload' },
      { role: 'toggleDevTools' },
      { type: 'separator' },
      { role: 'resetZoom' },
      { role: 'zoomIn' },
      { role: 'zoomOut' },
      { type: 'separator' },
      { role: 'togglefullscreen' }
    ]
  })

  template.push({
    label: 'Window',
    submenu: isMac
      ? [
          { role: 'minimize' },
          { role: 'zoom' },
          { type: 'separator' },
          { label: 'New Tab', accelerator: 'CmdOrCtrl+T', click: () => send('new-tab') },
          { label: 'Close Tab', accelerator: 'CmdOrCtrl+W', click: () => send('close-tab') },
          { type: 'separator' },
          { role: 'front' }
        ]
      : [
          { role: 'minimize' },
          { label: 'New Tab', accelerator: 'CmdOrCtrl+T', click: () => send('new-tab') },
          { label: 'Close Tab', accelerator: 'CmdOrCtrl+W', click: () => send('close-tab') },
          { type: 'separator' },
          // role:close defaults to Ctrl+W on Windows/Linux; Close Tab owns that chord.
          { role: 'close', accelerator: 'CmdOrCtrl+Shift+W' }
        ]
  })

  return Menu.buildFromTemplate(template)
}
