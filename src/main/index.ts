import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { initViewManager } from './viewManager'
import { registerIpcHandlers } from './ipc'
import { createTray } from './tray'
import { initUpdates } from './updates'
import { IPC } from '../shared/ipc'

// Real quits only happen via the tray's "Quit" item or an OS-level shutdown —
// closing the window just hides it (see the 'close' handler below) so the app
// keeps running in the background with every account's session intact.
let isQuitting = false

function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    icon: join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  initViewManager(mainWindow)

  mainWindow.on('ready-to-show', () => {
    mainWindow.maximize()
    mainWindow.show()
  })

  mainWindow.on('close', (event) => {
    if (isQuitting) return
    event.preventDefault()
    mainWindow.hide()
  })

  // Any link a BrowserView tries to open in a new window (OAuth popups, "open in new
  // tab" etc.) goes to the OS default browser instead of spawning inside the app.
  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.tcgm.crossposter')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerIpcHandlers()
  initUpdates()
  // Release pages only (the update menu's link): https, nothing else.
  ipcMain.handle(IPC.openExternal, (_, url: unknown) => {
    if (typeof url === 'string' && url.startsWith('https://')) return shell.openExternal(url)
    return undefined
  })
  const mainWindow = createWindow()

  createTray(mainWindow, {
    onNewPost: () => mainWindow.webContents.send(IPC.trayNewPost),
    onQuit: () => {
      isQuitting = true
      app.quit()
    }
  })

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    } else {
      mainWindow.show()
    }
  })
})

app.on('before-quit', () => {
  isQuitting = true
})

// Intentionally a no-op: the window only ever hides (see 'close' above), never
// actually closes from user action, so this would only fire on a real teardown
// that before-quit already covers.
app.on('window-all-closed', () => {})
