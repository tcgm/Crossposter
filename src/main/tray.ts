import { BrowserWindow, Menu, Tray, nativeImage } from 'electron'
import { join } from 'path'

export interface TrayCallbacks {
  onNewPost: () => void
  onQuit: () => void
}

/**
 * The system tray icon is what makes this a background app: the window can be
 * closed (which just hides it — see index.ts) and Crossposter keeps running,
 * every account's logged-in session intact, reachable again with one click.
 */
export function createTray(mainWindow: BrowserWindow, callbacks: TrayCallbacks): Tray {
  const iconPath = join(__dirname, '../../resources/icon.png')
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
  const tray = new Tray(icon)
  tray.setToolTip('Crossposter')

  const showWindow = (): void => {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  }

  const newPost = (): void => {
    showWindow()
    callbacks.onNewPost()
  }

  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'New Post', click: newPost },
      { label: 'Show Crossposter', click: showWindow },
      { type: 'separator' },
      { label: 'Quit Crossposter', click: callbacks.onQuit }
    ])
  )

  // Left-click brings the window to front (Windows/Linux convention — the
  // context menu already handles right-click); double-click jumps straight
  // into a new post, since that's the whole point of putting this in the tray.
  tray.on('click', showWindow)
  tray.on('double-click', newPost)

  return tray
}
