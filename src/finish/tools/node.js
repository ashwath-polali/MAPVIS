// fs, path, url and pngjs for the engine's scripts inside of the worker. its files are the ones python sees, and python reads and writes the pictures
let FS, png
/** the file system of pyodide, and two functions of python for pictures */
export function mount(files, pictures) { FS = files; png = pictures }

const parts = (p) => String(p).split('/').reduce((out, k) => (k === '..' ? out.pop() : k && k !== '.' && out.push(k), out), [])
const resolve = (...all) => `/${parts(all.reduce((p, q) => (String(q).startsWith('/') ? q : `${p}/${q}`), '/')).join('/')}`
const join = (...all) => { const p = all.filter(Boolean).join('/'); return `${p.startsWith('/') ? '/' : ''}${parts(p).join('/')}` }
const dirname = (p) => p.slice(0, Math.max(1, p.lastIndexOf('/')))
const basename = (p, end = '') => { const n = p.slice(p.lastIndexOf('/') + 1); return end && n.endsWith(end) ? n.slice(0, -end.length) : n }
const relative = (a, b) => {
  const x = parts(a), y = parts(b)
  while (x.length && x[0] === y[0]) { x.shift(); y.shift() }
  return [...x.map(() => '..'), ...y].join('/')
}
const path = { resolve, join, dirname, basename, relative, sep: '/', isAbsolute: (p) => p.startsWith('/') }

const existsSync = (p) => FS.analyzePath(p).exists
const isDir = (p) => FS.isDir(FS.stat(p).mode)
const readdirSync = (p, how) => FS.readdir(p).filter((n) => n !== '.' && n !== '..').map((n) => (how?.withFileTypes ? { name: n, isDirectory: () => isDir(`${p}/${n}`) } : n))
const rmSync = (p) => {
  if (!existsSync(p)) return
  if (!isDir(p)) return FS.unlink(p)
  for (const n of readdirSync(p)) rmSync(`${p}/${n}`)
  FS.rmdir(p)
}
const buffer = (b) => Object.assign(b, { equals: (o) => b.length === o.length && b.every((v, i) => v === o[i]) })
const fs = {
  existsSync, readdirSync, rmSync,
  readFileSync: (p, how) => (how ? new TextDecoder().decode(FS.readFile(p)) : buffer(FS.readFile(p))),
  writeFileSync: (p, v) => FS.writeFile(p, v),
  mkdirSync: (p) => FS.mkdirTree(p),
  copyFileSync: (a, b) => FS.writeFile(b, FS.readFile(a)),
  statSync: (p) => ({ isDirectory: () => isDir(p), size: FS.stat(p).size }),
}

/** the scripts only want to know if two pictures are the same one, so it doesn't have to be the real thing */
export const createHash = () => {
  let a = 0xdeadbeef, b = 0x41c6ce57
  const h = {
    update(d) { for (const v of typeof d === 'string' ? new TextEncoder().encode(d) : d) { a = Math.imul(a ^ v, 2654435761); b = Math.imul(b ^ v, 1597334677); a ^= b >>> 15 } return h },
    digest: () => `${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`,
  }
  return h
}

class PNG {
  constructor({ width, height }) { this.width = width; this.height = height; this.data = new Uint8Array(width * height * 4) }
  static sync = { read: (b) => png.read(b), write: (p) => png.write(p.width, p.height, p.data) }
}

export default Object.assign({}, fs, path, { PNG })
export const fileURLToPath = () => '/engine/scripts/island-factory/lib.mjs'

// the scripts only ever take a Buffer for the bytes of a picture
globalThis.Buffer ??= { from: (of, at, long) => (at === undefined ? new Uint8Array(of) : new Uint8Array(of, at, long)) }
globalThis.process ??= { env: { BLHS_ISLANDS: '/islands' }, argv: [], cwd: () => '/engine' }
