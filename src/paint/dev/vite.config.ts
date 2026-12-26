import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'
import { mapvisServer } from '../../../server/dev.ts'

// npx vite --config src/paint/dev/vite.config.ts     the whole of MAPVIS on port 5463
// PAINTED=<folder> has paintings we already have, and the pretend painter gives them back (see server/pretend.ts)

export default defineConfig({
  root: path.resolve(import.meta.dirname, '../../..'), plugins: [react(), mapvisServer()], cacheDir: '.vite-cache/paint', server: { port: 5463, strictPort: true },
})
