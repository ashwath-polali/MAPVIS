/** an answer that isn't a yes. say is a sentence the page can show the way it is */
export class No extends Error {
  status: number
  code: string
  more: object
  constructor(status: number, code: string, say: string, more: object = {}) {
    super(say)
    this.status = status
    this.code = code
    this.more = more
  }
}

export const missing = (what = 'That') => new No(404, 'missing', `${what} isn't there, or you can't see it.`)
export const broken = (say: string, more?: object) => new No(400, 'broken', say, more)
export const cant = (say: string, more?: object) => new No(403, 'not yours', say, more)

/** a line of text out of a request, cleaned and not longer than it may be */
export function line(v: unknown, most: number, what: string, need = false): string {
  if (v === undefined || v === null) v = ''
  if (typeof v !== 'string') throw broken(`${what} has to be text.`)
  // half a letter breaks the database, and control letters and the ones that turn text around have no business in a name
  const text = Buffer.from(v).toString().replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').trim()
  if (need && !text) throw new No(422, 'empty', `${what} is still empty.`)
  if (text.length > most) throw new No(422, 'long', `${what} can have ${most} letters at most.`)
  return text
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)
export function id(v: unknown, what = 'That'): string {
  if (!isId(v)) throw missing(what)
  return v.toLowerCase()
}
