import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'

const built = new Date().toISOString()
const version: Plugin = { name: 'version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ built }) }) } }
const alone: Plugin = { name: 'alone', transformIndexHtml: { order: 'pre', handler: (html) => html.replace('/src/main.tsx', '/src/page/main.tsx') } }

/** the drawing page by itself, without accounts and without a server: vite build --config scripts/page.config.ts */
export default defineConfig({
  root: new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'),
  plugins: [react(), alone, version],
  cacheDir: '.vite-cache',
  define: { __BUILT__: JSON.stringify(built) },
})
