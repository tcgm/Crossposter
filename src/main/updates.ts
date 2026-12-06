// "A new version is out" check, and installing it. Ported from Humbler.
//
// The check reads the latest release from the release feed: the repository
// the app was built from (GitHub, or a Gitea server), worked out by
// scripts/package.mjs and written into the built app's package.json
// ("crossposter.releaseFeed"). Running from source, it's the "origin" git
// remote. CROSSPOSTER_RELEASE_FEED overrides either; "none" turns it off.
//
// A feed is a "latest release" API URL; GitHub and Gitea answer the same
// shape ({ tag_name, name, html_url, draft, prerelease }):
//   https://api.github.com/repos/<owner>/<repo>/releases/latest
//   https://<gitea>/api/v1/repos/<owner>/<repo>/releases/latest
// Several can be given, separated by spaces or commas; the first that answers
// wins. http is allowed only on your own network (see release-feed.ts).
//
// Installing uses electron-updater on the files of the release the check
// found (its latest.yml / latest-linux.yml, checksummed), from the same
// server: Windows copies installed by either setup, Linux AppImages, and
// Linux .deb installs (dpkg, after the system's password prompt). Other
// copies (the portable exe, unsigned macOS) can't replace themselves, so
// they get the release page.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { BrowserWindow, app, ipcMain, net } from 'electron'
import { autoUpdater } from 'electron-updater'
import { IPC } from '../shared/ipc'
import { allowedUrl, feedForRepo, releaseDownloads } from '../shared/release-feed'
import type { UpdateStatus } from '../shared/types'

function builtFeed(): string {
  if (!app.isPackaged) {
    try {
      const origin = execFileSync('git', ['remote', 'get-url', 'origin'], {
        cwd: app.getAppPath(),
        encoding: 'utf8',
        windowsHide: true
      })
      return feedForRepo(origin) ?? ''
    } catch {
      return ''
    }
  }
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(app.getAppPath(), 'package.json'), 'utf8'))
    return typeof pkg?.crossposter?.releaseFeed === 'string' ? pkg.crossposter.releaseFeed : ''
  } catch {
    return ''
  }
}

function releaseFeeds(): string[] {
  const feed = (process.env.CROSSPOSTER_RELEASE_FEED || builtFeed()).trim()
  if (feed === 'none') return []
  return feed.split(/[\s,]+/).filter(allowedUrl)
}

/** How this copy can update itself, if it can. */
function selfInstall(): 'nsis' | 'appimage' | 'deb' | null {
  if (!app.isPackaged) return null
  // both setups leave their uninstaller next to the exe; the portable exe doesn't
  if (process.platform === 'win32')
    return fs.existsSync(path.join(path.dirname(process.execPath), `Uninstall ${app.getName()}.exe`)) ? 'nsis' : null
  if (process.platform === 'linux') {
    if (process.env.APPIMAGE) return 'appimage'
    // the .deb leaves resources/package-type ("deb") for electron-updater, which
    // then installs the new .deb with dpkg (asking for the password via pkexec)
    try {
      if (fs.readFileSync(path.join(process.resourcesPath, 'package-type'), 'utf8').trim() === 'deb') return 'deb'
    } catch {
      // not installed from the .deb
    }
    return null
  }
  return null // macOS: needs a signed build
}

/** "v1.2.3" / "1.2.3-beta.1" -> [1, 2, 3]; null if not a version. */
function parseVersion(v: string): number[] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(v.trim())
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate)
  const b = parseVersion(current)
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

// ---- state, pushed to the renderer whenever it changes ---------------------
const status: UpdateStatus = {
  version: app.getVersion(),
  feed: null,
  available: null,
  checking: false,
  checkedAt: null,
  error: null,
  install: null
}
// where the files of the release the last check found are (what to install)
let foundAt: string | null = null

function push(): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.updateStatusChanged, status)
}

async function check(): Promise<void> {
  if (status.checking || (status.install && 'percent' in status.install)) return // installing what was found
  const feeds = releaseFeeds()
  status.feed = feeds[0] ?? null
  if (!feeds.length) return
  status.checking = true
  push()
  let lastErr: unknown = null
  let answered = false
  for (const feed of feeds) {
    try {
      const r = await net.fetch(feed, {
        headers: { Accept: 'application/json', 'User-Agent': `Crossposter/${status.version}` },
        redirect: 'error'
      })
      if (r.status === 404) throw new Error('HTTP 404: no release yet, or the repository is private')
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const rel = (await r.json()) as {
        tag_name?: unknown
        name?: unknown
        html_url?: unknown
        draft?: unknown
        prerelease?: unknown
      }
      answered = true
      foundAt = null
      status.available = null
      if (rel.draft || rel.prerelease || typeof rel.tag_name !== 'string') break
      const version = rel.tag_name.replace(/^v/, '')
      if (!isNewer(version, status.version)) break
      foundAt = releaseDownloads(feed, rel.tag_name)
      status.available = {
        version,
        name: typeof rel.name === 'string' && rel.name ? rel.name : `Crossposter ${version}`,
        url: typeof rel.html_url === 'string' && allowedUrl(rel.html_url) ? rel.html_url : feed,
        installable: !!(foundAt && selfInstall())
      }
      break
    } catch (err) {
      lastErr = err
    }
  }
  status.checking = false
  status.checkedAt = Date.now()
  // offline, or no release yet: shown on the version label, tried again later
  status.error = answered ? null : lastErr instanceof Error ? lastErr.message : String(lastErr)
  push()
}

/**
 * Downloads the update found by the last check (verifying its checksum), then
 * quits, installs it silently and starts the new version.
 */
async function install(): Promise<void> {
  const found = status.available
  if (!found?.installable || !foundAt) throw new Error("this copy can't install updates itself; get it from the release page")
  if (status.install && 'percent' in status.install) return
  status.install = { percent: 0 }
  push()
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.allowPrerelease = false
  autoUpdater.allowDowngrade = false
  autoUpdater.logger = null
  autoUpdater.setFeedURL({ provider: 'generic', url: foundAt })
  let shown = 0
  const progress = (p: { percent: number }): void => {
    status.install = { percent: p.percent }
    if (p.percent - shown >= 1 || p.percent >= 100) {
      shown = p.percent
      push()
    }
  }
  autoUpdater.on('download-progress', progress)
  try {
    const r = await autoUpdater.checkForUpdates()
    if (!r?.isUpdateAvailable) throw new Error('the release has no installer for this system')
    await autoUpdater.downloadUpdate()
  } catch (err) {
    status.install = { error: err instanceof Error ? err.message : String(err) }
    push()
    return
  } finally {
    autoUpdater.off('download-progress', progress)
  }
  // silent install, then start the new version (before-quit lets the hidden-to-tray window close)
  setImmediate(() => autoUpdater.quitAndInstall(true, true))
}

export function initUpdates(): void {
  status.feed = releaseFeeds()[0] ?? null
  ipcMain.handle(IPC.updateStatus, () => status)
  ipcMain.handle(IPC.updateCheck, () => check())
  ipcMain.handle(IPC.updateInstall, () => install())
  // installed builds only (or CROSSPOSTER_CHECK_UPDATES=1 to try it from source)
  if (!app.isPackaged && process.env.CROSSPOSTER_CHECK_UPDATES !== '1') return
  setTimeout(() => void check(), 15_000)
  setInterval(() => void check(), 12 * 60 * 60 * 1000)
}
