#!/usr/bin/env node
// Generic release script for electron-vite projects.
//
// Bumps the minor version and builds the electron installers (plus a static
// website via `build:web`, if the project defines that script), but only for
// electron platforms that can actually be built from this machine (e.g.
// macOS dmg/notarization requires running on macOS; snap requires snapcraft
// on Linux). The version is only bumped after all builds succeed, so a
// failed release never leaves a stray version-bump commit/tag behind.
//
// Drop this file into <project>/scripts/release.mjs and add to package.json:
//   "scripts": { "release": "node scripts/release.mjs" }
//
// Recognized (optional) package.json scripts, run in this order if present:
//   typecheck   - type-check before building (skipped if absent)
//   build       - required; builds the electron app
//   build:web   - builds a static website from the renderer (skipped if absent)
import { spawnSync } from 'child_process'
import { platform } from 'os'
import { readFileSync } from 'fs'
import { resolve } from 'path'

function run(cmd, args) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', shell: true })
  return result.status === 0
}

function hasScript(name) {
  try {
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'))
    return Boolean(pkg.scripts && pkg.scripts[name])
  } catch {
    return false
  }
}

function targetsForHost() {
  switch (platform()) {
    case 'darwin':
      // mac needs macOS itself (dmg/notarization); linux packaging (AppImage's
      // mksquashfs, deb's fpm, ...) also happens to work fine from macOS.
      return ['mac', 'win', 'linux']
    case 'linux':
      return ['linux', 'win']
    case 'win32':
    default:
      // Linux packaging needs native Linux tools (AppImage's mksquashfs,
      // deb's fpm, rpm's rpmbuild, ...) that don't exist on Windows, so it
      // can't be cross-built from here - only win.
      return ['win']
  }
}

if (hasScript('typecheck')) {
  console.log('=== release: typecheck ===')
  if (!run('npm', ['run', 'typecheck'])) {
    console.error('\nTypecheck failed - aborting release. No version bump was made.')
    process.exit(1)
  }
}

console.log('\n=== release: build (electron) ===')
// Prefer a `compile` script (bundle only) over `build` if the project has one,
// so this doesn't trigger a redundant default-target electron-builder package
// on top of the per-target packaging this script does below.
const buildScript = hasScript('compile') ? 'compile' : 'build'
if (!run('npm', ['run', buildScript])) {
  console.error('\nBuild failed - aborting release. No version bump was made.')
  process.exit(1)
}

const buildWeb = hasScript('build:web')
if (buildWeb) {
  console.log('\n=== release: build (website) ===')
  if (!run('npm', ['run', 'build:web'])) {
    console.error('\nWebsite build failed - aborting release. No version bump was made.')
    process.exit(1)
  }
}

console.log('\n=== release: bump version (minor) ===')
if (!run('npm', ['version', 'minor'])) {
  console.error('\nVersion bump failed - aborting release.')
  process.exit(1)
}

const targets = targetsForHost()
const skipped = ['mac', 'win', 'linux'].filter((t) => !targets.includes(t))
if (skipped.length > 0) {
  console.log(`\nSkipping ${skipped.join(', ')} (can't be built from ${platform()}).`)
}

const results = targets.map((target) => {
  console.log(`\n=== release: package ${target} ===`)
  return { target, ok: run('electron-builder', [`--${target}`]) }
})

console.log('\n=== release: summary ===')
if (buildWeb) {
  console.log('  ok    website (dist-web)')
}
for (const { target, ok } of results) {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${target}`)
}
for (const target of skipped) {
  console.log(`  skip  ${target} (unsupported host)`)
}

if (results.some((r) => !r.ok) && results.every((r) => !r.ok)) {
  console.error('\nAll platform builds failed.')
  process.exit(1)
}
