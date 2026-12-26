import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'

export interface Vault {
  /** about is what it belongs to, so a sealed key that gets moved to another line doesn't open */
  seal(text: string, about: string): string
  open(sealed: string, about: string): string
  sign(text: string): string
  signed(text: string, by: string): boolean
}

export function vault(secret: string): Vault {
  const main = Buffer.from(secret, 'base64')
  if (main.length < 32) throw new Error('MAPVIS_SECRET has to be 32 bytes in base64')
  const part = (use: string) => Buffer.from(hkdfSync('sha256', main, 'mapvis', use, 32))
  const lock = part('keys'), pen = part('addresses')
  const sign = (text: string) => createHmac('sha256', pen).update(text).digest('base64url').slice(0, 27)
  return {
    seal(text, about) {
      const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', lock, iv).setAAD(Buffer.from(about))
      return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64')
    },
    open(sealed, about) {
      const b = Buffer.from(sealed, 'base64'), d = createDecipheriv('aes-256-gcm', lock, b.subarray(0, 12)).setAAD(Buffer.from(about)).setAuthTag(b.subarray(-16))
      return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8')
    },
    sign,
    signed(text, by) {
      const want = Buffer.from(sign(text)), got = Buffer.from(String(by))
      return want.length === got.length && timingSafeEqual(want, got)
    },
  }
}

/** two words are the same, and how long that takes says nothing about how close somebody was */
export const sameWord = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())
export const sha256 = (what: string | Uint8Array) => createHash('sha256').update(what).digest('hex')
export const token = () => randomBytes(32).toString('base64url')
