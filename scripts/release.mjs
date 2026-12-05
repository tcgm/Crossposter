#!/usr/bin/env node
// Generic release script for electron-vite projects.
//
// Bumps the minor version and builds the electron installers (plus a static
// website via `build:web`, if the project defines that script), but only for
// electron platforms that can actually be built from this machine (e.g. mac
// dmg/notarization requires running on macOS - can't be built from Windows
// or Linux at all). Linux packaging - AppImage's mksquashfs, dpkg-deb - needs
// native Linux tools that don't exist on Windows, but a `package:linux`
// script (see scripts/build-linux.mjs in this kit) can delegate that build
// to WSL or Docker, so a Windows host still builds win + linux. The version
// is only bumped after all builds succeed, so a failed release never leaves
// a stray version-bump commit/tag behind.
//
// Also makes sure build/icon.png exists and is >=256x256 before packaging
// (electron-builder hard-errors under that size when generating .ico/.icns)
// - picks the largest icon it can find among common project locations,
// upscaling via ImageMagick if needed. See prepareIcon() below.
//
// Drop this file into <project>/scripts/release.mjs and add to package.json:
//   "scripts": {
//     "release": "node scripts/release.mjs",
//     "package": "node scripts/release.mjs --no-bump"
//   }
// `--no-bump` (used by the "package" script) runs the same build/package
// pipeline but skips the version bump entirely - so it also skips the
// commit/tag that `npm version` makes. Useful for producing installers from
// the current version without touching git history.
//
// Recognized (optional) package.json scripts, run in this order if present:
//   typecheck   - type-check before building (skipped if absent)
//   compile     - preferred; bundles the electron app without packaging
//                 installers (falls back to `build` if absent - but if
//                 `build` itself packages installers for the default host
//                 target, that's redundant with the per-target packaging
//                 this script does below, just slower, not wrong)
//   build:web   - builds a static website from the renderer (skipped if absent)
//   package:<target> - e.g. "package:win"; overrides the plain
//                 `electron-builder --<target>` packaging call for that
//                 platform, for when a platform needs more than one
//                 electron-builder invocation to produce all its installer
//                 variants (e.g. a full + mini NSIS pair - see
//                 electron-builder.win-mini.yml in this kit), or when the
//                 build itself needs to happen somewhere else (e.g.
//                 "package:linux" delegating to WSL/Docker on a non-Linux
//                 host - see scripts/build-linux.mjs in this kit).
import { spawnSync } from 'child_process'
import { platform } from 'os'
import { readFileSync, existsSync, mkdirSync, copyFileSync } from 'fs'
import { resolve, dirname } from 'path'

const MIN_ICON_SIZE = 256
const UPSCALE_TO = 512
// electron-builder reads the app icon from directories.buildResources
// (default "build") as build/icon.png, and generates .ico/.icns from it.
const BUILD_ICON_PATH = 'build/icon.png'
// Common places projects keep a source icon, checked alongside the existing
// build/icon.png; whichever candidate has the largest square dimension wins.
const ICON_CANDIDATES = [
  BUILD_ICON_PATH,
  'resources/icon.png',
  'public/icon.png',
  'assets/icon.png',
  'icon.png',
  'src/renderer/src/assets/icon.png'
]

function run(cmd, args) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', shell: true })
  return result.status === 0
}

function runQuiet(cmd, args) {
  const result = spawnSync(cmd, args, { stdio: 'ignore', shell: true })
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

// Reads width/height straight out of a PNG's IHDR chunk - no dependency needed.
function pngSize(path) {
  const buf = readFileSync(path)
  if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

function upscale(srcPath, destPath, size) {
  const tools = platform() === 'win32' ? ['magick'] : ['magick', 'convert']
  for (const tool of tools) {
    if (runQuiet(tool, [srcPath, '-filter', 'Lanczos', '-resize', `${size}x${size}`, destPath])) {
      return true
    }
  }
  return false
}

// Makes sure build/icon.png exists and is big enough for electron-builder to
// generate .ico/.icns from (it hard-errors under 256x256). Picks the largest
// candidate found among common icon locations, upscaling via ImageMagick
// (`magick`/`convert`) if the best one is still too small and the tool is
// available; otherwise copies it as-is and warns. Entirely non-fatal if no
// icon source exists at all - the app just keeps the default Electron icon.
function prepareIcon() {
  console.log('\n=== release: prepare icon ===')
  let best = null
  for (const candidate of ICON_CANDIDATES) {
    if (!existsSync(candidate)) continue
    let size
    try {
      size = pngSize(candidate)
    } catch {
      continue
    }
    if (size == null) continue
    const dimension = Math.min(size.width, size.height)
    if (best == null || dimension > best.dimension) {
      best = { path: candidate, dimension }
    }
  }
  if (best == null) {
    console.log(`  no icon source found (checked: ${ICON_CANDIDATES.join(', ')})`)
    console.log('  packaging will use the default Electron icon')
    return
  }
  mkdirSync(dirname(BUILD_ICON_PATH), { recursive: true })
  if (best.dimension >= MIN_ICON_SIZE) {
    if (resolve(best.path) !== resolve(BUILD_ICON_PATH)) {
      copyFileSync(best.path, BUILD_ICON_PATH)
    }
    console.log(`  ok    ${best.path} (${best.dimension}px) -> ${BUILD_ICON_PATH}`)
    return
  }
  console.log(`  ${best.path} is only ${best.dimension}px - electron-builder needs >=${MIN_ICON_SIZE}px`)
  if (upscale(best.path, BUILD_ICON_PATH, UPSCALE_TO)) {
    console.log(`  ok    upscaled to ${UPSCALE_TO}px via ImageMagick -> ${BUILD_ICON_PATH}`)
  } else {
    copyFileSync(best.path, BUILD_ICON_PATH)
    console.log('  WARN  ImageMagick (magick/convert) not found - copied as-is')
    console.log(`  WARN  packaging will likely fail on the >=${MIN_ICON_SIZE}px requirement`)
    console.log('  WARN  install ImageMagick, or replace build/icon.png with a >=256x256 source')
  }
}

function targetsForHost() {
  switch (platform()) {
    case 'darwin':
      // mac needs macOS itself (dmg/notarization); linux packaging (AppImage's
      // mksquashfs, dpkg-deb, ...) also happens to work fine from macOS.
      return ['mac', 'win', 'linux']
    case 'linux':
      return ['linux', 'win']
    case 'win32':
    default:
      // mac needs macOS itself (dmg/notarization) - can't be built from here
      // at all. linux packaging needs native Linux tools (AppImage's
      // mksquashfs, dpkg-deb, ...) that don't exist on Windows, but
      // package:linux (scripts/build-linux.mjs) delegates that build to WSL
      // or Docker if either is available, so it's still included here.
      return ['win', 'linux']
  }
}

prepareIcon()

if (hasScript('typecheck')) {
  console.log('=== release: typecheck ===')
  if (!run('npm', ['run', 'typecheck'])) {
    console.error('\nTypecheck failed - aborting release. No version bump was made.')
    process.exit(1)
  }
}

console.log('\n=== release: build (electron) ===')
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

const skipBump = process.argv.includes('--no-bump')

if (skipBump) {
  console.log('\n=== release: bump version (minor) ===')
  console.log('  skip  --no-bump passed - keeping current version, no commit/tag')
} else {
  console.log('\n=== release: bump version (minor) ===')
  if (!run('npm', ['version', 'minor'])) {
    console.error('\nVersion bump failed - aborting release.')
    process.exit(1)
  }
}

const targets = targetsForHost()
const skipped = ['mac', 'win', 'linux'].filter((t) => !targets.includes(t))
if (skipped.length > 0) {
  console.log(`\nSkipping ${skipped.join(', ')} (can't be built from ${platform()}).`)
}

const results = targets.map((target) => {
  console.log(`\n=== release: package ${target} ===`)
  // A project can define "package:<target>" (e.g. "package:win") to build
  // more than one installer variant for that platform in a single step -
  // e.g. a full + mini NSIS pair via two electron-builder invocations with
  // different --config files (electron-builder can't produce both from one
  // run: NSIS's oneClick option is a single global setting, not something
  // you can pass twice in one invocation). Falls back to the plain
  // electron-builder CLI otherwise.
  const packageScript = `package:${target}`
  const ok = hasScript(packageScript) ? run('npm', ['run', packageScript]) : run('electron-builder', [`--${target}`])
  return { target, ok }
})

console.log('\n=== release: summary ===')
console.log(skipBump ? '  skip  version bump (--no-bump)' : '  ok    version bump')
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
