#!/usr/bin/env node
// Compiles the app and packages it for one platform into dist/.
//
//   node scripts/package.mjs [win|linux|mac]   (default: this OS)
//
// win    crossposter-<v>-setup.exe (full), -setup-mini.exe (one-click), -portable.exe
// linux  AppImage, deb                 (needs Linux: see scripts/build-linux.mjs)
// mac    dmg + zip, x64 and arm64      (needs a Mac)
//
// electron-builder is started directly with node, never through npm or a
// node_modules/.bin shim, and without npm's npm_* environment variables: on
// GitHub's Windows runners, electron-builder started from inside `npm run`
// (npm 11) exits immediately with code 0 and builds nothing. It also fails
// loudly if a step produced no installer, so CI can't "succeed" empty-handed.
//
// The release feed (where an installed copy looks for newer versions, see
// src/main/updates.ts) is the repository being built: on GitHub/Gitea Actions
// the one the runner is building, otherwise the "origin" git remote.
//   CROSSPOSTER_RELEASE_FEED=<url>   that feed instead (several: spaces or commas),
//                                    or "none" for no update check
// Alongside the installers, electron-builder writes latest.yml /
// latest-linux.yml / latest-mac.yml and *.blockmap: what installed copies
// update from. CI uploads them to the release with everything else.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { allowedUrl, feedForRepo, releaseDownloads } from '../src/shared/release-feed.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'dist')
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))

const target = process.argv[2] || { win32: 'win', darwin: 'mac', linux: 'linux' }[process.platform]
if (!['win', 'linux', 'mac'].includes(target)) {
  console.error('usage: node scripts/package.mjs [win|linux|mac]')
  process.exit(2)
}

const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^npm_/i.test(k)))
delete env.ELECTRON_RUN_AS_NODE // breaks Electron tooling when a host sets it
// CI passes unset secrets as empty strings; electron-builder reads an empty
// CSC_LINK as a path (the project folder) and fails.
for (const k of ['CSC_LINK', 'CSC_KEY_PASSWORD', 'WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD', 'APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID'])
  if (env[k] !== undefined && !env[k].trim()) delete env[k]
// No certificate configured: build unsigned instead of searching for one.
if (!env.CSC_LINK && !env.WIN_CSC_LINK) env.CSC_IDENTITY_AUTO_DISCOVERY = 'false'

function releaseFeed() {
  const set = (env.CROSSPOSTER_RELEASE_FEED || '').trim() // CI passes an unset variable as ""
  if (set) return set
  // GitHub's and Gitea's runners both say which server and repository they run for
  if (env.GITHUB_ACTIONS === 'true' && env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY)
    return feedForRepo(`${env.GITHUB_SERVER_URL.replace(/\/$/, '')}/${env.GITHUB_REPOSITORY}`) ?? 'none'
  const origin = spawnSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8' })
  return (origin.status === 0 && feedForRepo(origin.stdout)) || 'none'
}
const feed = releaseFeed()
if (feed !== 'none' && !feed.split(/[\s,]+/).every(allowedUrl)) {
  console.error(`The release feed must be https:// URLs (http only on your own network), or "none": ${feed}`)
  process.exit(2)
}
console.log(feed === 'none' ? "No release feed: built copies won't check for updates." : `Release feed: ${feed}`)
// the update files' home: this version's release on the same server
const downloads = feed === 'none' ? null : releaseDownloads(feed.split(/[\s,]+/)[0], `v${pkg.version}`)
const feedArgs = [`-c.extraMetadata.crossposter.releaseFeed=${feed}`, ...(downloads ? [`-c.publish.url=${downloads}`] : [])]

function node(script, args) {
  console.log(`\n> ${script} ${args.join(' ')}`)
  const r = spawnSync(process.execPath, [path.join(ROOT, 'node_modules', script), ...args], { cwd: ROOT, env, stdio: 'inherit' })
  if (r.status !== 0) process.exit(r.status ?? 1)
}
const electronVite = (args) => node('electron-vite/bin/electron-vite.js', args)
const electronBuilder = (args) => node('electron-builder/cli.js', [...args, '--publish', 'never', ...feedArgs])

function expect(pattern) {
  const found = fs.existsSync(OUT) && fs.readdirSync(OUT).some((f) => pattern.test(f))
  if (!found) {
    console.error(`\nelectron-builder finished but produced nothing matching ${pattern} in dist/.`)
    process.exit(1)
  }
}
const v = pkg.version.replace(/\./g, '\\.')

electronVite(['build'])

if (target === 'win') {
  electronBuilder(['--win', 'nsis'])
  expect(new RegExp(`-${v}-setup\\.exe$`))
  expect(/^latest\.yml$/)
  // latest.yml (what installed copies update from) names the full setup; the
  // two builds below would replace it with their own
  const latest = path.join(OUT, 'latest.yml')
  const keep = fs.readFileSync(latest)
  // One-click variant: electron-builder.win-mini.yml extends the main config.
  electronBuilder(['--win', 'nsis', '--config', 'electron-builder.win-mini.yml'])
  expect(new RegExp(`-${v}-setup-mini\\.exe$`))
  electronBuilder(['--win', 'portable'])
  expect(new RegExp(`-${v}-portable\\.exe$`))
  fs.writeFileSync(latest, keep)
} else if (target === 'linux') {
  electronBuilder(['--linux'])
  expect(/\.AppImage$/)
  expect(/\.deb$/)
  expect(/^latest-linux\.yml$/)
  // installed copies update from it: the AppImage replaces itself, the .deb reinstalls with dpkg
  const linuxInfo = fs.readFileSync(path.join(OUT, 'latest-linux.yml'), 'utf8')
  for (const ext of ['AppImage', 'deb'])
    if (!new RegExp(`url: .*\\.${ext}\\s`).test(linuxInfo)) {
      console.error(`\nlatest-linux.yml doesn't list the .${ext}, so ${ext} installs couldn't update:\n${linuxInfo}`)
      process.exit(1)
    }
} else {
  electronBuilder(['--mac'])
  expect(/\.dmg$/)
  expect(/^latest-mac\.yml$/)
}

// installers, archives and the update files (not the unpacked folders or builder metadata)
const files = fs
  .readdirSync(OUT)
  .filter((f) => (/\.(exe|AppImage|deb|dmg|zip|blockmap)$/.test(f) || /^latest.*\.yml$/.test(f)) && !f.includes('__'))
  .sort()
console.log('\nBuilt in dist/:')
for (const f of files) console.log(`  ${f}  (${(fs.statSync(path.join(OUT, f)).size / 1048576).toFixed(1)} MB)`)
