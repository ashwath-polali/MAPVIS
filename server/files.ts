import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

export interface Found { key: string; bytes: number; /** when it got there */ at: number }

/** where the bytes are. a file of a map is called after what's in it, so it never changes once it's there */
export interface Files {
  put(key: string, body: Buffer): Promise<void>
  get(key: string): Promise<Buffer | null>
  drop(keys: string[]): Promise<void>
  list(prefix: string): Promise<string[]>
  /** every file of ours there is. what somebody else has in there isn't in the list */
  all(): Promise<Found[]>
  /** nothing leaves before the night looked at it, so nobody has to find out what could go */
  stays?: boolean
}

// style/ has the pictures of the game that show the painter how everything has to look, and show/ has the ones of finished islands that the pages show.
// they aren't in this repo, because everybody can read it. backups/ has the ones of every night, but only on the internet
const KEY = /^(?:(?:maps|things)\/[0-9a-f-]{36}\/[0-9a-f]{64}|style\/[a-z0-9][a-z0-9-]{0,60}\.png|show\/[a-z0-9][a-z0-9-]{0,60}\.webp|backups\/\d{4}-\d\d-\d\d-\d{6}\.(?:rows|files)\.gz)$/
const right = (key: string) => { if (!KEY.test(key)) throw new Error('that is not the name of a file in the storage') }

export function disk(folder: string): Files {
  const at = (key: string) => { right(key); return path.join(folder, ...key.split('/')) }
  let n = 0
  return {
    async put(key, body) {
      const to = at(key), next = `${to}.${process.pid}.${n++}`
      await mkdir(path.dirname(to), { recursive: true })
      // written next to it and then moved, so nobody ever reads half a file
      await writeFile(next, body)
      await rename(next, to)
    },
    get: (key) => readFile(at(key)).catch((e) => { if (e.code === 'ENOENT') return null; throw e }),
    async drop(keys) { for (const k of keys) await rm(at(k), { force: true }) },
    async list(prefix) {
      const names = await readdir(path.join(folder, prefix)).catch(() => [])
      return names.map((f) => prefix + f).filter((k) => KEY.test(k))
    },
    async all() {
      const out: Found[] = []
      for (const e of await readdir(folder, { recursive: true, withFileTypes: true }).catch((e) => { if (e.code === 'ENOENT') return []; throw e })) {
        const to = path.join(e.parentPath, e.name), key = path.relative(folder, to).replaceAll(path.sep, '/')
        if (e.isFile() && KEY.test(key)) { const s = await stat(to); out.push({ key, bytes: s.size, at: s.mtimeMs }) }
      }
      return out
    },
  }
}

export interface Bucket { endpoint: string; bucket: string; id: string; secret: string; region?: string; /** the folder in there that's ours, when somebody else keeps things in it too */ prefix?: string }

/** anything that talks like S3 */
export function bucket(b: Bucket): Files {
  // csc, csc/ and /csc/ all mean the same folder. it stands in front of every name in there, and nobody out here ever sees it
  const ours = (b.prefix ?? '').trim().replace(/^\/+|\/+$/g, ''), top = ours && `${ours}/`
  const start = async () => {
    const s3 = await import('@aws-sdk/client-s3')
    return {
      s3,
      // one try and a time limit, or one line that hangs holds everything up
      to: new s3.S3Client({
        region: b.region || 'auto', endpoint: b.endpoint, forcePathStyle: true, maxAttempts: 1, credentials: { accessKeyId: b.id, secretAccessKey: b.secret },
        requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED', requestHandler: { connectionTimeout: 10_000, requestTimeout: 30_000, socketTimeout: 30_000, throwOnRequestTimeout: true },
      }),
    }
  }
  let started: ReturnType<typeof start> | undefined
  const on = () => (started ??= start())
  async function walk(prefix: string): Promise<Found[]> {
    const { s3, to } = await on(), out: Found[] = []
    for (let next: string | undefined, more = true; more;) {
      const got = await to.send(new s3.ListObjectsV2Command({ Bucket: b.bucket, Prefix: top + prefix, ContinuationToken: next }))
      for (const o of got.Contents ?? []) out.push({ key: o.Key!.slice(top.length), bytes: o.Size ?? 0, at: +(o.LastModified ?? Date.now()) })
      next = got.NextContinuationToken
      more = !!got.IsTruncated
    }
    return out.filter((f) => KEY.test(f.key))
  }
  return {
    async put(key, body) {
      right(key)
      const { s3, to } = await on()
      await to.send(new s3.PutObjectCommand({ Bucket: b.bucket, Key: top + key, Body: body, ContentType: 'application/octet-stream' }))
    },
    async get(key) {
      right(key)
      const { s3, to } = await on()
      try {
        const got = await to.send(new s3.GetObjectCommand({ Bucket: b.bucket, Key: top + key }))
        return Buffer.from(await got.Body!.transformToByteArray())
      } catch (e) {
        if ((e as { name?: string }).name === 'NoSuchKey') return null
        throw e
      }
    },
    async drop(keys) {
      keys.forEach(right)
      const { s3, to } = await on()
      // one by one, because the way to send a whole list isn't the same in every storage
      await crew(keys, 20, (key) => to.send(new s3.DeleteObjectCommand({ Bucket: b.bucket, Key: top + key })))
    },
    list: async (prefix) => (await walk(prefix)).map((f) => f.key),
    all: () => walk(''),
  }
}

/** keeps what was read last in the memory. nothing in there can be old, because a file of a map never changes */
export function remembering(files: Files, most = 32 * 1024 * 1024): Files {
  const kept = new Map<string, Buffer>()
  let size = 0
  const out = (key: string) => { const b = kept.get(key); if (b) { kept.delete(key); size -= b.length } }
  const keep = (key: string, b: Buffer) => {
    out(key)
    if (b.length > most / 8) return
    kept.set(key, b)
    size += b.length
    for (const k of kept.keys()) { if (size <= most) break; out(k) }
  }
  return {
    async put(key, body) { await files.put(key, body); keep(key, body) },
    async get(key) {
      const had = kept.get(key)
      if (had) { keep(key, had); return had }
      const got = await files.get(key)
      if (got) keep(key, got)
      return got
    },
    async drop(keys) { keys.forEach(out); await files.drop(keys) },
    list: (prefix) => files.list(prefix),
    all: () => files.all(),
  }
}

/** the same storage, but whatever goes wrong gets another try. a storage has a hiccup now and then, and with ten thousand files there's always one. after long ms it stops trying */
export function patient(files: Files, tries: number, long = Infinity): Files {
  const again = <A extends unknown[], T>(ask: (...a: A) => Promise<T>) => async (...a: A): Promise<T> => {
    const began = Date.now()
    for (let i = 1; ; i++) try { return await ask(...a) } catch (e) {
      // a wrong key or a wrong name stays wrong
      const said = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode ?? 0
      if (i >= tries || Date.now() - began > long || (said >= 400 && said < 500 && said !== 408 && said !== 429)) throw e
      await new Promise((go) => setTimeout(go, 125 * 2 ** i))
    }
  }
  return { ...files, put: again(files.put), get: again(files.get), drop: again(files.drop), list: again(files.list), all: again(files.all) }
}

/** everything whose name starts like that is gone, now or in one of the next nights */
export async function clear(files: Files, starts: string[]): Promise<void> {
  if (!files.stays) for (const s of starts) await files.drop(await files.list(s))
}

/** does something with all of them, so many at once. when one goes wrong the others stop too */
export async function crew<T>(all: T[], hands: number, work: (one: T) => Promise<unknown>): Promise<void> {
  let i = 0, stop = false
  await Promise.all(Array.from({ length: Math.min(hands, all.length) }, async () => {
    while (i < all.length && !stop) try { await work(all[i++]) } catch (e) { stop = true; throw e }
  }))
}
