import type { IncomingMessage, ServerResponse } from 'node:http'
import { serve, type Serve } from './app.ts'
import type { Db } from './db.ts'
import { start } from './start.ts'

// the server where it runs on the internet. everything it needs comes out of the environment

let going: Promise<{ answer: Serve; db: Db }> | undefined

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    going ??= start().then((site) => ({ answer: serve(site, (l) => console.log(l)), db: site.db }))
    const { answer, db } = await going, asked = db.asked()
    await answer(req, res)
    if (db.asked() !== asked) awake(rests())
  } catch (e) {
    // the next one tries again, because a database that slept doesn't always wake up in time
    going = undefined
    console.error(`the server didn't start. ${(e as Error).name} ${(e as { code?: string }).code ?? ''} ${/can't start without/.test((e as Error).message) ? (e as Error).message : ''}`)
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'server', say: 'MAPVIS has a problem with its database. Try it again in a minute.' }))
  }
}

/** vercel stops the program between two calls, and then a line to the database stays open that nobody uses. so it stays awake until the last one closed itself, which is ten seconds after the last question (db.ts) */
const RESTS = 10_500
let last: { t: ReturnType<typeof setTimeout>; done(): void } | undefined
function rests(): Promise<void> {
  if (last) { clearTimeout(last.t); last.done() }
  return new Promise((done) => { last = { done, t: setTimeout(done, RESTS) } })
}
/** the same as waitUntil in @vercel/functions. anywhere else nobody stops it, so there's nothing to do */
const awake = (work: Promise<void>) => {
  const vercel = (globalThis as Record<symbol, { get?(): { waitUntil?(work: Promise<void>): void } | undefined } | undefined>)[Symbol.for('@vercel/request-context')]
  vercel?.get?.()?.waitUntil?.(work)
}
