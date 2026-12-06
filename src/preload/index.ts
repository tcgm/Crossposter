import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC } from '../shared/ipc'
import type { Account, PlatformDef, PlatformId, PostDraft, PostResult, UpdateStatus } from '../shared/types'

const api = {
  accounts: {
    list: (): Promise<Account[]> => ipcRenderer.invoke(IPC.accountsList),
    add: (platform: PlatformId, label: string): Promise<Account> =>
      ipcRenderer.invoke(IPC.accountsAdd, platform, label),
    remove: (accountId: string): Promise<void> => ipcRenderer.invoke(IPC.accountsRemove, accountId),
    checkSession: (accountId: string): Promise<boolean> => ipcRenderer.invoke(IPC.accountsCheckSession, accountId),
    addChannel: (accountId: string, label: string, url: string): Promise<Account | undefined> =>
      ipcRenderer.invoke(IPC.accountsAddChannel, accountId, label, url),
    removeChannel: (accountId: string, channelId: string): Promise<Account | undefined> =>
      ipcRenderer.invoke(IPC.accountsRemoveChannel, accountId, channelId)
  },
  platforms: {
    list: (): Promise<PlatformDef[]> => ipcRenderer.invoke(IPC.platformsList)
  },
  view: {
    show: (accountId: string, mode: 'login' | 'compose', bounds: Electron.Rectangle, overrideUrl?: string): Promise<void> =>
      ipcRenderer.invoke(IPC.viewShow, accountId, mode, bounds, overrideUrl),
    setBounds: (bounds: Electron.Rectangle): Promise<void> => ipcRenderer.invoke(IPC.viewSetBounds, bounds),
    hide: (): Promise<void> => ipcRenderer.invoke(IPC.viewHide),
    getCurrentPage: (accountId: string): Promise<{ url: string; title: string } | undefined> =>
      ipcRenderer.invoke(IPC.viewGetCurrentPage, accountId)
  },
  post: {
    fillDraft: (accountId: string, draft: PostDraft): Promise<PostResult> =>
      ipcRenderer.invoke(IPC.postFillDraft, accountId, draft)
  },
  files: {
    // File.path was deprecated/removed from the DOM File type — this is the
    // documented replacement for turning a renderer-side dropped/picked File
    // back into a real filesystem path we can hand to CDP later.
    getPathForFile: (file: File): string => webUtils.getPathForFile(file)
  },
  updates: {
    status: (): Promise<UpdateStatus> => ipcRenderer.invoke(IPC.updateStatus),
    check: (): Promise<void> => ipcRenderer.invoke(IPC.updateCheck),
    install: (): Promise<void> => ipcRenderer.invoke(IPC.updateInstall),
    onStatus: (callback: (status: UpdateStatus) => void): (() => void) => {
      const listener = (_: unknown, status: UpdateStatus): void => callback(status)
      ipcRenderer.on(IPC.updateStatusChanged, listener)
      return () => ipcRenderer.removeListener(IPC.updateStatusChanged, listener)
    }
  },
  app: {
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke(IPC.openExternal, url)
  },
  tray: {
    // Fires when the tray's "New Post" action is used, so the renderer can jump
    // to the Compose tab. Returns an unsubscribe function.
    onNewPost: (callback: () => void): (() => void) => {
      const listener = (): void => callback()
      ipcRenderer.on(IPC.trayNewPost, listener)
      return () => ipcRenderer.removeListener(IPC.trayNewPost, listener)
    }
  }
}

export type CrossposterApi = typeof api

contextBridge.exposeInMainWorld('api', api)
