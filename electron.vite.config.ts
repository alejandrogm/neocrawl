import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

// One value stamped into main, preload and renderer at build time, so a
// hot-reloaded renderer talking to a stale main process is visible instead of
// looking like a broken feature.
const BUILD_ID = JSON.stringify(String(Date.now()))

export default defineConfig({
  main: { define: { __BUILD_ID__: BUILD_ID }, plugins: [externalizeDepsPlugin()] },
  preload: { define: { __BUILD_ID__: BUILD_ID }, plugins: [externalizeDepsPlugin()] },
  renderer: {
    define: { __BUILD_ID__: BUILD_ID },
    resolve: { alias: { '@renderer': resolve('src/renderer/src') } },
    plugins: [react()]
  }
})
