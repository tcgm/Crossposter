import { BrowserView, BrowserWindow, session } from 'electron'

// One BrowserView is created per account partition and reused across the login-view
// and the post-fill-view — it's just a real, isolated Chromium session that happens to
// be shown inside our window instead of its own. We keep a small pool so switching
// between accounts doesn't re-pay the webContents startup cost every time.
const viewPool = new Map<string, BrowserView>()
let attachedView: BrowserView | null = null
let win: BrowserWindow | null = null

export function initViewManager(window: BrowserWindow): void {
  win = window
}

function getOrCreateView(partition: string): BrowserView {
  let view = viewPool.get(partition)
  if (!view) {
    view = new BrowserView({
      webPreferences: {
        session: session.fromPartition(partition),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false
      }
    })
    viewPool.set(partition, view)
  }
  return view
}

export function showAccountView(partition: string, url: string, bounds: Electron.Rectangle): BrowserView {
  if (!win) throw new Error('viewManager not initialized')
  const view = getOrCreateView(partition)

  if (attachedView && attachedView !== view) {
    win.removeBrowserView(attachedView)
  }
  if (attachedView !== view) {
    win.addBrowserView(view)
    attachedView = view
  }
  view.setBounds(bounds)
  view.setAutoResize({ width: true, height: true })

  const currentUrl = view.webContents.getURL()
  if (!currentUrl.startsWith(url.split('?')[0].split('#')[0])) {
    view.webContents.loadURL(url).catch(() => {
      // Navigation errors surface to the user as a blank/errored embedded page,
      // which is enough signal — no need to crash the app over it.
    })
  }
  return view
}

export function setViewBounds(bounds: Electron.Rectangle): void {
  attachedView?.setBounds(bounds)
}

export function hideActiveView(): void {
  if (win && attachedView) {
    win.removeBrowserView(attachedView)
    attachedView = null
  }
}

export function getViewForPartition(partition: string): BrowserView | undefined {
  return viewPool.get(partition)
}

/**
 * Reads back whatever the account's embedded view is actually showing right
 * now — used so the user can navigate to a Discord channel themselves in the
 * login/session view and add exactly that page as a channel, rather than
 * having to go copy a link from Discord's own UI.
 */
export function getCurrentPageInfo(partition: string): { url: string; title: string } | undefined {
  const view = viewPool.get(partition)
  if (!view) return undefined
  return { url: view.webContents.getURL(), title: view.webContents.getTitle() }
}

export async function runScriptInPartition(partition: string, script: string): Promise<string> {
  const view = viewPool.get(partition)
  if (!view) throw new Error('No active view for this account. Open it first.')
  return view.webContents.executeJavaScript(script, true)
}

/**
 * Polls the live page for any of `selectors`, generously, before trusting that a
 * compose-intent navigation actually landed. Electron's "page loaded" event fires
 * on the initial document — it says nothing about how long the SPA's own client-
 * side hydration takes after that, and heavier sites (X's feature-flag payload
 * alone can be hundreds of KB) can keep working well past it.
 */
export async function waitForSelectors(partition: string, selectors: string[], timeoutMs: number): Promise<boolean> {
  if (!selectors.length) return true
  const view = viewPool.get(partition)
  if (!view) throw new Error('No active view for this account. Open it first.')
  return view.webContents.executeJavaScript(
    `(async () => {
      const selectors = ${JSON.stringify(selectors)}
      const deadline = Date.now() + ${timeoutMs}
      while (Date.now() < deadline) {
        for (const sel of selectors) {
          if (document.querySelector(sel)) return true
        }
        await new Promise((r) => setTimeout(r, 200))
      }
      return false
    })()`,
    true
  )
}

/**
 * Grabs a snapshot of what's actually rendered right now — every interactive
 * element (buttons, inputs, anything with data-testid/aria-label/role) plus a
 * truncated HTML excerpt — so a selector mismatch can be fixed from the real
 * DOM instead of guessed at from a site's source (which may not even match
 * what's deployed). Never throws; failures just come back as a short note in
 * the same string so a bad snapshot never masks the original error.
 */
export async function captureDebugSnapshot(partition: string): Promise<string> {
  const view = viewPool.get(partition)
  if (!view) return 'No active view for this account.'
  try {
    const raw = await view.webContents.executeJavaScript(
      `(() => {
        function describe(el) {
          const cls = typeof el.className === 'string' ? el.className : el.className?.baseVal
          return {
            tag: el.tagName.toLowerCase(),
            id: el.id || undefined,
            testid: el.getAttribute('data-testid') || undefined,
            aria: el.getAttribute('aria-label') || undefined,
            role: el.getAttribute('role') || undefined,
            type: el.getAttribute('type') || undefined,
            class: cls ? cls.slice(0, 120) : undefined,
            text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60)
          }
        }
        const interactive = Array.from(
          document.querySelectorAll('button, [role="button"], input, a, [data-testid], [aria-label]')
        ).slice(0, 250).map(describe)
        return JSON.stringify(
          {
            url: location.href,
            title: document.title,
            interactive,
            bodyHtmlExcerpt: document.body ? document.body.outerHTML.slice(0, 30000) : ''
          },
          null,
          2
        )
      })()`,
      true
    )
    return raw as string
  } catch (err) {
    return `Failed to capture page snapshot: ${err instanceof Error ? err.message : String(err)}`
  }
}

/**
 * Navigates the account's already-attached view to a URL and waits for loading
 * to actually settle. Used for platforms with an official "compose intent" URL
 * (Bluesky, X) — the site itself reads the query param and pre-fills its own
 * composer, which is far more robust than us guessing at DOM selectors to type
 * into.
 *
 * Intent URLs commonly bounce again client-side after the first load (e.g.
 * x.com/intent/tweet lands, then routes itself to the real compose screen) —
 * resolving on the first `did-finish-load` was catching that half-loaded
 * in-between state, which is why the fill worked intermittently. Instead we
 * debounce: every finish/in-page-nav event pushes the resolution out by a
 * quiet window, so we only return once nothing has happened for a beat.
 */
export async function navigateAndWait(partition: string, url: string, timeoutMs = 12000): Promise<void> {
  const view = viewPool.get(partition)
  if (!view) throw new Error('No active view for this account. Open it first.')
  const wc = view.webContents
  const quietMs = 900

  await new Promise<void>((resolve, reject) => {
    let settleTimer: NodeJS.Timeout
    const overallTimer = setTimeout(() => {
      cleanup()
      reject(new Error('Timed out loading the compose page.'))
    }, timeoutMs)
    const scheduleSettle = (): void => {
      clearTimeout(settleTimer)
      settleTimer = setTimeout(() => {
        cleanup()
        resolve()
      }, quietMs)
    }
    const onFail = (_e: unknown, code: number, desc: string): void => {
      // -3 is Chromium's ERR_ABORTED, which fires harmlessly on client-side
      // redirects (e.g. intent URLs bouncing to a canonical route) — ignore it.
      if (code === -3) return
      cleanup()
      reject(new Error(desc || `Failed to load (code ${code})`))
    }
    const cleanup = (): void => {
      clearTimeout(overallTimer)
      clearTimeout(settleTimer)
      wc.off('did-finish-load', scheduleSettle)
      wc.off('did-navigate-in-page', scheduleSettle)
      wc.off('did-fail-load', onFail)
    }
    wc.on('did-finish-load', scheduleSettle)
    wc.on('did-navigate-in-page', scheduleSettle)
    wc.on('did-fail-load', onFail)
    wc.loadURL(url).catch((err: Error) => {
      cleanup()
      reject(err)
    })
  })
}

/**
 * Sets real files on the page's own file-input element via the Chrome DevTools
 * Protocol — the only reliable way to hand a page a "real" upload from injected
 * JS, since a `File` can't be constructed from a disk path in that sandboxed page
 * context. CDP's DOM.setFileInputFiles operates the browser's own file-picker
 * plumbing directly and fires the site's change/input listeners for us.
 *
 * Two paths, tried in order:
 *  1. `inputSelectors` — a static `<input type="file">` already sitting in the
 *     DOM (Twitter/X, Patreon). Fast, no clicking needed.
 *  2. `triggerSelectors` — for sites that build their file input on demand only
 *     when their own "add image" button is clicked (Bluesky, via a web image-
 *     picker library). We click that button ourselves, but with CDP's chooser
 *     interception on, so the click never opens a real OS file dialog — instead
 *     Chromium hands us a `Page.fileChooserOpened` event with the node to fill.
 */
export async function attachFilesToInput(
  partition: string,
  filePaths: string[],
  { inputSelectors, triggerSelectors }: { inputSelectors: string[]; triggerSelectors?: string[] }
): Promise<void> {
  const view = viewPool.get(partition)
  if (!view) throw new Error('No active view for this account. Open it first.')
  const wc = view.webContents
  const dbg = wc.debugger

  const wasAttached = dbg.isAttached()
  if (!wasAttached) dbg.attach('1.3')

  try {
    // A single querySelector attempt loses the race whenever the SPA is still
    // mounting the composer after navigation — poll instead of taking the DOM's
    // word for it on the first try. Each attempt re-fetches DOM.getDocument,
    // since CDP nodeIds are invalidated by DOM mutations, and a mounting SPA is
    // nothing but DOM mutations. Short-circuit fast when a trigger fallback
    // exists (Bluesky never has a static input, no point waiting 8s to learn
    // that); otherwise this is the only path (Twitter/Patreon), so give it room.
    const nodeId = await pollFor(() => findNode(dbg, inputSelectors), triggerSelectors?.length ? 1500 : 8000)
    if (nodeId) {
      await dbg.sendCommand('DOM.setFileInputFiles', { files: filePaths, nodeId })
      return
    }

    if (!triggerSelectors?.length) {
      throw new Error('Could not find an image upload field on the page. The site may have changed its layout.')
    }

    await dbg.sendCommand('Page.enable')
    await dbg.sendCommand('DOM.enable')
    await dbg.sendCommand('Page.setInterceptFileChooserDialog', { enabled: true })

    const chooserOpened = new Promise<{ backendNodeId: number }>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup()
        reject(new Error('Timed out waiting for the image picker to open.'))
      }, 8000)
      const onMessage = (_e: unknown, method: string, params: unknown): void => {
        if (method === 'Page.fileChooserOpened') {
          cleanup()
          resolve(params as { backendNodeId: number })
        }
      }
      const cleanup = (): void => {
        clearTimeout(timer)
        dbg.removeListener('message', onMessage)
      }
      dbg.on('message', onMessage)
    })

    // Polls in page-context JS rather than one-shot CDP lookups, for the same
    // "SPA still mounting" reason as above.
    const clicked = await wc.executeJavaScript(
      `(async () => {
        const selectors = ${JSON.stringify(triggerSelectors)}
        const deadline = Date.now() + 6000
        while (Date.now() < deadline) {
          for (const sel of selectors) {
            const el = document.querySelector(sel)
            if (el) { el.click(); return true }
          }
          await new Promise((r) => setTimeout(r, 200))
        }
        return false
      })()`,
      true
    )
    if (!clicked) {
      throw new Error('Could not find the "add image" button on the page. The site may have changed its layout.')
    }

    const chooser = await chooserOpened
    await dbg.sendCommand('DOM.setFileInputFiles', { files: filePaths, backendNodeId: chooser.backendNodeId })
  } finally {
    try {
      await dbg.sendCommand('Page.setInterceptFileChooserDialog', { enabled: false })
    } catch {
      // Fine if this fails — usually just means we never actually enabled it.
    }
    if (!wasAttached) dbg.detach()
  }
}

async function pollFor<T>(check: () => Promise<T | undefined>, timeoutMs: number, stepMs = 250): Promise<T | undefined> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const result = await check()
    if (result !== undefined) return result
    if (Date.now() >= deadline) return undefined
    await new Promise((r) => setTimeout(r, stepMs))
  }
}

async function findNode(dbg: Electron.WebContents['debugger'], selectors: string[]): Promise<number | undefined> {
  const { root } = (await dbg.sendCommand('DOM.getDocument')) as { root: { nodeId: number } }
  for (const selector of selectors) {
    try {
      const res = (await dbg.sendCommand('DOM.querySelector', {
        nodeId: root.nodeId,
        selector
      })) as { nodeId: number }
      if (res.nodeId) return res.nodeId
    } catch {
      // Selector not found in this document — try the next one.
    }
  }
  return undefined
}

export function destroyViewForPartition(partition: string): void {
  const view = viewPool.get(partition)
  if (!view) return
  if (attachedView === view) {
    hideActiveView()
  }
  ;(view.webContents as unknown as { destroy?: () => void }).destroy?.()
  viewPool.delete(partition)
}
