import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

// main/preload dependencies are externalized by default (build.externalizeDeps).
// electron-store is ESM-only, so it's bundled into the CommonJS main output instead.
export default defineConfig({
  main: {
    build: {
      externalizeDeps: { exclude: ['electron-store'] }
    }
  },
  preload: {},
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@shared': resolve('src/shared')
      }
    },
    plugins: [react()]
  }
})
