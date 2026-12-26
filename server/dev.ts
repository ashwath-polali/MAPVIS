import type { Plugin } from 'vite'
import type { Serve } from './app.ts'

/** the server inside of npm run dev, so the pages and everything they ask for are on one port */
export function mapvisServer(): Plugin {
  return {
    name: 'mapvis-server',
    apply: 'serve',
    configureServer(vite) {
      let going: Promise<Serve> | undefined
      const go = async (): Promise<Serve> => {
        const { start } = await vite.ssrLoadModule('/server/start.ts'), { serve } = await vite.ssrLoadModule('/server/app.ts')
        const site = await start()
        vite.httpServer?.once('close', () => void site.db.close())
        return serve(site, (l: string) => vite.config.logger.info(l, { timestamp: true }))
      }
      vite.middlewares.use((req, res, next) => {
        if (!/^\/api(\/|$|\?)/.test(req.url ?? '')) return next()
        // it starts with the first question, so a test that only wants vite doesn't open a database
        going ??= go()
        going.then((answer) => answer(req, res)).catch((e) => {
          going = undefined
          vite.config.logger.error(String(e?.stack ?? e))
          res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'server', say: String(e?.message ?? e) }))
        })
      })
    },
  }
}
