import { WAYS, type Order } from '../src/paint/orders.ts'
import { pixels, png } from './png.ts'

// the only file that talks to PixelLab. a key goes into the header of a request to api.pixellab.ai and nowhere else

/** a request that's on its way over there. person is the number of somebody who gets painted from eight sides */
export interface Sent { job: string; person?: string }
export type Came =
  | { state: 'painting'; job: string; person?: string }
  | { state: 'done'; pictures: Buffer[] }
  /** busy means nothing got sent and it can be tried again in a moment. refused costs nothing, and with lost nobody knows */
  | { state: 'busy' | 'refused' | 'lost'; say: string }

export interface Painter {
  /** false on a laptop, where nothing gets painted and nothing costs anything */
  real: boolean
  send(key: string, order: Order): Promise<Came>
  /** how far it is, or null when there's no useful answer right now. it's free */
  look(key: string, sent: Sent): Promise<Came | null>
}

const NEVER = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT', 'CERT_HAS_EXPIRED'])
type Said = Record<string, any>

export function pixelLab(address = 'https://api.pixellab.ai', patience = 280_000): Painter {
  const ask = async (key: string, way: string, body?: string) => {
    const r = await fetch(new URL(way, address), {
      method: body ? 'POST' : 'GET', body, headers: { Authorization: `Bearer ${key}`, ...(body && { 'Content-Type': 'application/json' }) },
      // the key must never follow an answer to another website
      redirect: 'error', signal: AbortSignal.timeout(body ? patience : 20_000),
    })
    const text = (await r.text()).replaceAll(key, '(the key)')
    let said: Said | null = null
    try { said = JSON.parse(text) } catch { /* whoever asked sees that there's none */ }
    return { status: r.status, said }
  }
  const why = (status: number, said: Said | null) => {
    if (status === 401 || status === 403) return "PixelLab doesn't take this key."
    if (status === 402) return 'The PixelLab account has nothing left this month.'
    const d = said?.detail ?? said?.error ?? said?.message
    return `PixelLab didn't take it. ${Array.isArray(d) ? d.map((x) => x.msg).join('. ') : typeof d === 'string' ? d : `It answered ${status}.`}`.slice(0, 300)
  }
  /** a finished picture that lies somewhere else. these addresses need no key, so they don't get one */
  const fetched = async (at: string): Promise<Buffer | null> => {
    const url = new URL(at, address)
    if (url.protocol !== 'https:' && url.origin !== new URL(address).origin) return null
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20_000) })
      return r.ok ? picture(Buffer.from(await r.arrayBuffer())) : null
    } catch { return null }
  }
  return {
    real: true,
    async send(key, o) {
      try {
        const { status, said } = await ask(key, `/v2/${o.route}`, JSON.stringify(o.body))
        if (status === 429 || status === 529) return { state: 'busy', say: 'Others are painting right now, so this one waits a little.' }
        if (status >= 400 && status < 500 && status !== 408) return { state: 'refused', say: why(status, said) }
        if (status >= 200 && status < 300 && said) {
          if (said.background_job_id) return { state: 'painting', job: String(said.background_job_id), ...(said.character_id && { person: String(said.character_id) }) }
          const p = picture(said.image)
          if (p) return { state: 'done', pictures: [p] }
        }
        return { state: 'lost', say: `PixelLab answered ${status}, so nobody knows if it got painted.` }
      } catch (e) {
        const code = String((e as { cause?: { code?: unknown } }).cause?.code ?? '')
        if (NEVER.has(code)) return { state: 'refused', say: "PixelLab can't be reached right now, so nothing was sent and it cost nothing." }
        return { state: 'lost', say: 'The connection to PixelLab broke off, so nobody knows if it got painted.' }
      }
    },
    async look(key, { job, person }) {
      try {
        const { status, said } = await ask(key, `/v2/background-jobs/${encodeURIComponent(job)}`)
        if (status !== 200 || !said) return null
        if (said.status === 'failed') return { state: 'lost', say: "PixelLab couldn't finish this one." }
        if (said.status !== 'completed') return { state: 'painting', job, person }
        const a: Said = said.last_response ?? {}
        const urls: Said | undefined = person ? (await ask(key, `/v2/characters/${encodeURIComponent(person)}`)).said?.rotation_urls : a.storage_urls
        const came: unknown[] = person ? WAYS.map((w) => urls?.[w]) : urls ? Object.entries(urls).sort(([x], [y]) => x.localeCompare(y, 'en', { numeric: true })).map(([, u]) => u) : a.images ?? (a.image ? [a.image] : [null])
        const pictures = await Promise.all(came.map(async (p, i) => (typeof p === 'string' ? await fetched(p) : picture(p)) ?? (person ? null : await fetched(`/mcp/images/${job}/download?index=${i}`))))
        return pictures.every((p) => p) ? { state: 'done', pictures: pictures as Buffer[] } : null
      } catch { return null }
    },
  }
}

/** a picture out of an answer as a png that opens, or null when it's broken */
function picture(p: unknown): Buffer | null {
  try {
    if (Buffer.isBuffer(p)) { pixels(p); return p }
    const { base64, type, width: w, height: h } = (p ?? {}) as Said
    if (typeof base64 !== 'string') return null
    const b = Buffer.from(base64.replace(/^data:image\/\w+;base64,/, ''), 'base64')
    if (type === 'rgba_bytes') return w > 0 && h > 0 && b.length === w * h * 4 ? png({ w, h, rgba: b }) : null
    pixels(b)
    return b
  } catch { return null }
}
export { pretend } from './pretend.ts'
