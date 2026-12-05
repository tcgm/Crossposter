#!/usr/bin/env node
// Builds the Linux release (AppImage + deb) for Crossposter.
//
// electron-builder's Linux targets shell out to native Linux tools
// (AppImage's mksquashfs, deb's dpkg-deb) that don't exist on Windows or
// macOS, and electron-builder itself needs Linux-native node_modules to
// package against - not just a packaging tool. So if we're not already on
// Linux, auto-detect WSL or Docker and delegate the whole build (a fresh
// npm ci plus the compile+package step) to whichever is available.
//
// Wired up as "package:linux" in package.json, which release.mjs picks up
// automatically for the "linux" target.
import { spawnSync } from 'child_process'

const RAW_BUILD_CMD = 'npm ci && npm run dist:linux'

function run(cmd, args, opts = {}) {
  console.log(`$ ${cmd} ${args.join(' ')}`)
  return spawnSync(cmd, args, { stdio: 'inherit', shell: true, ...opts })
}

function silent(cmd, args) {
  return spawnSync(cmd, args, { shell: true, encoding: 'utf8' })
}

function hasWsl() {
  if (process.platform !== 'win32') return false
  const result = spawnSync('wsl', ['--list', '--quiet'], { shell: true, encoding: 'utf16le' })
  return result.status === 0 && result.stdout && result.stdout.trim().length > 0
}

function hasDocker() {
  return silent('docker', ['info']).status === 0
}

function buildNative() {
  console.log('Running natively on Linux.')
  return run('npm', ['run', 'dist:linux']).status ?? 1
}

function buildViaWsl() {
  console.log('Found WSL - building inside it...')
  const winPath = process.cwd()
  const pathResult = spawnSync('wsl', ['wslpath', '-a', winPath], { shell: true, encoding: 'utf8' })
  if (pathResult.status !== 0 || !pathResult.stdout.trim()) {
    console.warn('Could not translate the repo path into WSL (is it on a drive WSL can see?). Falling back...')
    return null
  }
  const wslRepoPath = pathResult.stdout.trim()
  const script = `cd '${wslRepoPath}' && ${RAW_BUILD_CMD}`
  const result = run('wsl', ['-e', 'bash', '-lc', script])
  return result.status
}

function buildViaDocker() {
  console.log('Found Docker - building inside electronuserland/builder...')
  const winPath = process.cwd()
  const result = run('docker', [
    'run', '--rm',
    '-v', `${winPath}:/project`,
    '-v', '/project/node_modules', // isolate installs from the host node_modules
    '-w', '/project',
    'electronuserland/builder:20',
    'bash', '-lc', `"${RAW_BUILD_CMD}"`
  ])
  return result.status
}

let status

if (process.platform === 'linux') {
  status = buildNative()
} else {
  if (hasWsl()) {
    status = buildViaWsl()
  }
  if (status === undefined || status === null || status !== 0) {
    if (hasDocker()) {
      status = buildViaDocker()
    } else if (status === undefined || status === null) {
      console.error(
        'No Linux build environment found. Install WSL (wsl --install) or Docker Desktop, then retry.'
      )
      status = 1
    }
  }
}

process.exit(status ?? 1)
