import { createReadStream, existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { mapvisServer } from './server/dev.ts'

const built = new Date().toISOString()
/** the page asks for this file now and then, to know if there is a newer version of itself */
const version: Plugin = { name: 'version', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ built }) }) } }

/** a review opens the game right inside of MAPVIS. on the website vercel.json says where the game is, and here BLHS_GAME_URL does */
const GAME = process.env.BLHS_GAME_URL
/** the code of an island somebody handed in. on the website it comes from GitHub, and here out of the folder BLHS_ISLANDS */
const code: Plugin = {
  name: 'code',
  configureServer({ middlewares }) {
    const root = process.env.BLHS_ISLANDS
    if (root) middlewares.use('/code', (q, r) => {
      const at = /^\/([a-z0-9-]+)\/((?:art\/|pictures\/)?[\w-]+\.(py|json|txt|png|webp))$/.exec((q.url ?? '').split('?')[0]), got = at && path.join(root, 'practice', at[1], at[2])
      // nobody handed in this one yet, and that's nothing to complain about in the console
      if (!at || !got || !existsSync(got)) return void r.writeHead(at?.[2] === 'island.json' ? 204 : 404).end()
      r.setHeader('Content-Type', /png|webp/.test(at[3]) ? `image/${at[3]}` : 'text/plain; charset=utf-8')
      if (q.method === 'HEAD') r.end()
      else createReadStream(got).pipe(r)
    })
  },
}

/** the function on the internet starts again and again, so it only gets the code it needs, already packed. the database for a laptop is 17 MB, and up there it's never used */
const small: Plugin = {
  name: 'small', enforce: 'pre', apply: (_, { isSsrBuild }) => !!isSsrBuild,
  config: () => ({ ssr: { noExternal: true, external: ['pg-native'] }, build: { copyPublicDir: false } }),
  resolveId: (id) => (id === '@electric-sql/pglite' ? '\0no database in a folder' : null),
  load: (id) => (id === '\0no database in a folder' ? 'export const PGlite = undefined' : null),
}

export default defineConfig(({ command }) => ({
  plugins: [react(), mapvisServer(), version, code, small],
  cacheDir: '.vite-cache',
  // a build empties process.env, and the engine's own code in the Finish page looks in there for the folder it made itself. and the server gets newer.sql, because it can't read a file where it runs
  define: command === 'build' ? { __BUILT__: JSON.stringify(built), __NEWER__: JSON.stringify(readFileSync(path.join(import.meta.dirname, 'server/newer.sql'), 'utf8').replace(/\r/g, '')), 'process.env.BLHS_ISLANDS': '"/islands"' } : {},
  server: { port: 5421, strictPort: true, ...(GAME && { proxy: { '/game/': { target: GAME, changeOrigin: true, rewrite: (p: string) => p.slice(5) } } }) },
  test: { testTimeout: 60000, setupFiles: ['tests/breath.ts'], include: ['tests/**/*.test.ts'] },
}))
