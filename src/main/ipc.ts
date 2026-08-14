import { ipcMain, session } from 'electron'
import { IPC } from '../shared/ipc'
import type { Account, PlatformId, PostDraft, PostResult } from '../shared/types'
import {
  addAccount,
  addChannel,
  getAccount,
  listAccounts,
  removeAccount,
  removeChannel,
  touchAccountPosted
} from './accountStore'
import { PLATFORM_LIST, getPlatform } from './platforms'
import {
  attachFilesToInput,
  captureDebugSnapshot,
  destroyViewForPartition,
  getCurrentPageInfo,
  hideActiveView,
  navigateAndWait,
  runScriptInPartition,
  setViewBounds,
  showAccountView,
  waitForSelectors
} from './viewManager'

export function registerIpcHandlers(): void {
  ipcMain.handle(IPC.accountsList, (): Account[] => listAccounts())

  ipcMain.handle(IPC.platformsList, () =>
    PLATFORM_LIST.map(
      ({ id, name, color, maxChars, supportsImages, supportsTitle, supportsRichText, supportsChannels }) => ({
        id,
        name,
        color,
        maxChars,
        supportsImages,
        supportsTitle,
        supportsRichText,
        supportsChannels
      })
    )
  )

  ipcMain.handle(IPC.accountsAdd, (_e, platform: PlatformId, label: string): Account => {
    getPlatform(platform) // throws on unknown id
    return addAccount(platform, label)
  })

  ipcMain.handle(IPC.accountsRemove, async (_e, accountId: string): Promise<void> => {
    const account = getAccount(accountId)
    removeAccount(accountId)
    if (account) {
      destroyViewForPartition(account.partition)
      await session.fromPartition(account.partition).clearStorageData()
    }
  })

  // Best-effort "is this account signed in" check — we have no API to ask the
  // platform directly, so this just looks at whether the account's isolated
  // session has picked up any cookies at all. A freshly added account that's
  // never been through login has none; one that has almost certainly does.
  // Not a guarantee (a session could still be expired server-side) but a much
  // better signal than "last posted" alone.
  ipcMain.handle(IPC.accountsCheckSession, async (_e, accountId: string): Promise<boolean> => {
    const account = getAccount(accountId)
    if (!account) return false
    const cookies = await session.fromPartition(account.partition).cookies.get({})
    return cookies.length > 0
  })

  // Discord accounts fan out to multiple channels (Account.channels) rather
  // than one fixed compose URL — these just persist that list.
  ipcMain.handle(IPC.accountsAddChannel, (_e, accountId: string, label: string, url: string): Account | undefined =>
    addChannel(accountId, label, url)
  )
  ipcMain.handle(
    IPC.accountsRemoveChannel,
    (_e, accountId: string, channelId: string): Account | undefined => removeChannel(accountId, channelId)
  )

  // Shows the account's real login page (or compose page) embedded in the window,
  // at the bounds the renderer computed for its "session panel" placeholder <div>.
  // overrideUrl lets the renderer target a specific Discord channel instead of
  // the platform's default compose URL.
  ipcMain.handle(
    IPC.viewShow,
    (_e, accountId: string, mode: 'login' | 'compose', bounds: Electron.Rectangle, overrideUrl?: string) => {
      const account = getAccount(accountId)
      if (!account) throw new Error('Account not found')
      const platform = getPlatform(account.platform)
      const url = overrideUrl ?? (mode === 'login' ? platform.loginUrl : platform.composeUrl)
      showAccountView(account.partition, url, bounds)
    }
  )

  // Lets the renderer read back what the embedded view is actually showing —
  // used to add "whatever Discord channel I've navigated to right now" as a
  // channel without the user needing to copy a link from Discord's own UI.
  ipcMain.handle(IPC.viewGetCurrentPage, (_e, accountId: string) => {
    const account = getAccount(accountId)
    if (!account) return undefined
    return getCurrentPageInfo(account.partition)
  })

  ipcMain.handle(IPC.viewSetBounds, (_e, bounds: Electron.Rectangle) => setViewBounds(bounds))

  ipcMain.handle(IPC.viewHide, () => hideActiveView())

  // Assumes the renderer has already shown the account's compose view (view:show
  // with mode "compose") so the right URL is attached and on screen. This handler
  // just waits for the SPA to mount and injects the platform's fill script — it
  // never auto-submits, the embedded view stays visible so the user makes the final
  // "Post" click themselves, on the real site, in the real DOM.
  ipcMain.handle(IPC.postFillDraft, async (_e, accountId: string, draft: PostDraft): Promise<PostResult> => {
    const account = getAccount(accountId)
    if (!account) return { accountId, status: 'error', message: 'Account not found' }
    const platform = getPlatform(account.platform)

    try {
      if (platform.buildComposeUrl) {
        // The site itself parses the URL and fills its own composer — no DOM
        // guessing needed, so we just navigate and let it happen.
        await navigateAndWait(account.partition, platform.buildComposeUrl(draft))

        // Electron's "page loaded" only covers the initial document — it says
        // nothing about how long the SPA's own hydration takes after that, and
        // that gap is exactly what caused a slow-loading composer to read as a
        // false-positive "filled". Actually wait for the composer to exist.
        if (platform.readySelectors?.length) {
          const ready = await waitForSelectors(account.partition, platform.readySelectors, 18000)
          if (!ready) {
            return {
              accountId,
              status: 'error',
              message: 'The compose page never finished loading in time. Check your connection and try again.',
              debugSnapshot: await captureDebugSnapshot(account.partition)
            }
          }
        }
      } else {
        // Give the SPA a moment to mount before we start polling for the compose box.
        await new Promise((r) => setTimeout(r, 600))
        const raw = await runScriptInPartition(account.partition, platform.buildFillScript(draft))
        const result = JSON.parse(raw) as { ok: boolean; error?: string }
        if (!result.ok) {
          return {
            accountId,
            status: 'error',
            message: result.error ?? 'Fill script failed',
            debugSnapshot: await captureDebugSnapshot(account.partition)
          }
        }
      }

      let imageWarning: string | undefined
      let debugSnapshot: string | undefined
      if (draft.images.length > 0) {
        try {
          await attachFilesToInput(account.partition, draft.images.map((img) => img.path), {
            inputSelectors: platform.imageInputSelectors,
            triggerSelectors: platform.imageTriggerSelectors
          })
        } catch (err) {
          // Text landed fine even if images didn't — surface it as a warning, not
          // a hard failure, since the user still has a usable draft to review.
          imageWarning = err instanceof Error ? err.message : String(err)
          debugSnapshot = await captureDebugSnapshot(account.partition)
        }
      }

      touchAccountPosted(accountId)
      return {
        accountId,
        status: imageWarning ? 'error' : 'filled',
        message: imageWarning
          ? `Text filled, but images failed: ${imageWarning}`
          : 'Draft filled in — review and click Post on the site.',
        debugSnapshot
      }
    } catch (err) {
      return {
        accountId,
        status: 'error',
        message: err instanceof Error ? err.message : String(err),
        debugSnapshot: await captureDebugSnapshot(account.partition)
      }
    }
  })
}
