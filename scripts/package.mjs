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
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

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

function node(script, args) {
  console.log(`\n> ${script} ${args.join(' ')}`)
  const r = spawnSync(process.execPath, [path.join(ROOT, 'node_modules', script), ...args], { cwd: ROOT, env, stdio: 'inherit' })
  if (r.status !== 0) process.exit(r.status ?? 1)
}
const electronVite = (args) => node('electron-vite/bin/electron-vite.js', args)
const electronBuilder = (args) => node('electron-builder/cli.js', [...args, '--publish', 'never'])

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
  // One-click variant: electron-builder.win-mini.yml extends the main config.
  electronBuilder(['--win', 'nsis', '--config', 'electron-builder.win-mini.yml'])
  expect(new RegExp(`-${v}-setup-mini\\.exe$`))
  electronBuilder(['--win', 'portable'])
  expect(new RegExp(`-${v}-portable\\.exe$`))
} else if (target === 'linux') {
  electronBuilder(['--linux'])
  expect(/\.AppImage$/)
  expect(/\.deb$/)
} else {
  electronBuilder(['--mac'])
  expect(/\.dmg$/)
}

const files = fs.readdirSync(OUT).filter((f) => /\.(exe|AppImage|deb|dmg|zip)$/.test(f) && !f.includes('__')).sort()
console.log('\nBuilt in dist/:')
for (const f of files) console.log(`  ${f}  (${(fs.statSync(path.join(OUT, f)).size / 1048576).toFixed(1)} MB)`)
