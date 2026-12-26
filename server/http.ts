import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Row } from './db.ts'
import { No } from './no.ts'

/** what a host takes in one request is 4.5 MB, so this stays under it */
export const MOST = 4 * 1024 * 1024 + 256 * 1024

export interface Call {
  req: IncomingMessage
  res: ServerResponse
  url: URL
  at: Record<string, string>
  body: Row
}

export type Answer = object | void
export type Handler = (c: Call) => Promise<Answer>
interface Road { method: string; parts: string[]; run: Handler }

/** the list of addresses. ':map' in one stands for anything, and '*' at the end for all the rest */
export class Roads {
  private all: Road[] = []

  on(method: string, path: string, run: Handler) {
    this.all.push({ method, parts: path.split('/').slice(1), run })
    return this
  }

  names() { return this.all.map((r) => `${r.method} /${r.parts.join('/')}`) }

  find(method: string, path: string): { run: Handler; at: Record<string, string>; name: string } | 'method' | null {
    const got = path.split('/').slice(1)
    let known = false
    for (const r of this.all) {
      const rest = r.parts.at(-1) === '*', n = r.parts.length
      if (rest ? got.length < n : got.length !== n) continue
      const at: Record<string, string> = {}
      const fits = r.parts.every((p, i) => {
        if (p === '*') { at.rest = got.slice(i).map(decode).join('/'); return true }
        if (p.startsWith(':')) { at[p.slice(1)] = decode(got[i]); return got[i] !== '' }
        return p === got[i]
      })
      if (!fits) continue
      if (r.method === method) return { run: r.run, at, name: `/${r.parts.join('/')}` }
      known = true
    }
    return known ? 'method' : null
  }
}

/** the database can't hold a zero letter, and nothing here has one in its name */
function decode(s: string) {
  try { const t = decodeURIComponent(s); return t.includes('\0') ? '' : t } catch { return '' }
}

export function json(res: ServerResponse, status: number, what: object, headers: Record<string, string> = {}) {
  const body = Buffer.from(JSON.stringify(what))
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers })
  res.end(body)
}

/** the json somebody sent. a request that's too big stops here and doesn't fill the memory */
export async function read(req: IncomingMessage): Promise<Row> {
  const said = Number(req.headers['content-length'] ?? 0), big = () => new No(413, 'big', "That's more than 4 MB. Send big pictures one at a time.")
  if (said > MOST) throw big()
  // some hosts have read it already, and theirs throws when it's broken
  let had: unknown
  try { had = (req as { body?: unknown }).body } catch { throw new No(400, 'broken', "The server couldn't read that.") }
  let raw: Buffer
  if (had !== undefined) raw = Buffer.isBuffer(had) ? had : Buffer.from(typeof had === 'string' ? had : JSON.stringify(had))
  else {
    const parts: Buffer[] = []
    let n = 0
    for await (const p of req) {
      n += p.length
      if (n > MOST) throw big()
      parts.push(p)
    }
    raw = Buffer.concat(parts)
  }
  if (raw.length > MOST) throw big()
  if (!raw.length) return {}
  let got: unknown
  try { got = JSON.parse(raw.toString('utf8')) } catch { throw new No(400, 'broken', "The server couldn't read that.") }
  if (!got || typeof got !== 'object' || Array.isArray(got)) throw new No(400, 'broken', "The server couldn't read that.")
  return got as Row
}

export function cookie(req: IncomingMessage, name: string): string {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=')
  }
  return ''
}

/** a page of ours says so in Origin, and no other website can write that line */
export function ours(req: IncomingMessage, also: string[]): boolean {
  let from: URL
  try { from = new URL(String(req.headers.origin)) } catch { return false }
  const here = [req.headers.host, req.headers['x-forwarded-host']].filter((h) => typeof h === 'string')
  return here.includes(from.host) || also.includes(from.origin)
}
