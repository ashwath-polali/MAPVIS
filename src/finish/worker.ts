import type { Plan } from '../blocks/plan.ts'
import { brushed, forPython, laidOver, pixelsOf, type Brushed } from './behind.ts'
import { check, make, mount } from './engine/maps.js'
import { handOver } from './hand.ts'
import type { Stairs, Walk } from './wrong.ts'
import finish from './py/finish.py?raw'
import handed from './py/handed.py?raw'

// the engine's own python, in the browser. it lives in a worker, so the page never waits for it

/** what the page asks for */
export type Ask =
  | { do: 'open'; id: string; plan: Plan; guide: { origin?: [number, number]; paper?: [number, number] } | null; raw: Blob; drawn: Blob | null; host: Record<string, Blob>; /** how far it got the last time, zipped */ was: Blob | null }
  /** an island that was made before. only what moves gets made again, so python doesn't look for the floor */
  | { do: 'back'; id: string; plan: Plan; files: Record<string, Blob> }
  | { do: 'floor'; plan: Plan }
  | { do: 'life'; plan: Plan; /** what hides him, when somebody brushed over something that sways */ files?: Record<string, Blob> }
  | { do: 'one'; place: object; no: number }

/** a thing that moves or shines, and which parts of alive.json are its own */
export type Named = { name: string; kind: string; box: [number, number, number, number]; sways?: number[]; flows?: number[]; lights?: number[]; vents?: number[]; fountains?: number[]
  /** leaves, snow and the animals */ loose?: number[]; snow?: number[]; gulls?: number[]; cats?: number[]; pigeons?: number[] }
export type Found = { say: string[]; note: string[]; narrow: [number, number][]; stairs?: Stairs; /** comes a bit later, out of floor.worker.ts */ walk?: Walk }

/** what it says, as soon as there is something */
export type Say =
  | { is: 'loading'; part: number }
  | { is: 'python'; ms: number }
  | { is: 'painting'; w: number; h: number; png: Blob }
  | { is: 'floor'; levels: Uint8Array; spots: Record<string, [number, number]> }
  /** everything it knows so far, so somebody who closes the page doesn't start over */
  | { is: 'kept'; state: Uint8Array<ArrayBuffer> }
  | { is: 'hides'; plane: Uint8Array; rows: number[] }
  | { is: 'map'; files: Record<string, Blob>; places: string; found: Found; ms: number }
  | { is: 'alive'; json: string; sheet: Blob; names: Named[]; ms: number; heap: number }
  | { is: 'one'; no: number; json: string; sheet: Blob; many: number }
  | { is: 'wrong'; why: 'memory' | 'offline' | 'python'; say: string; of?: Ask['do'] }

type Py = any
const FACTORY = '/engine/scripts/island-factory', LIBS = ['numpy', 'scipy', 'pillow', 'opencv', 'skimage']
/** how big everything is, for the line that fills up while it loads */
const SIZES: Record<string, number> = { 'pyodide.asm.wasm': 8.65, 'pyodide.asm.js': 1.07, 'python_stdlib.zip': 2.42, 'numpy.zip': 2.6, 'scipy.zip': 0.32, 'pillow.zip': 1.05, 'opencv.zip': 10.1, 'skimage.zip': 0.1, 'engine.zip': 0.1 }
const tell = (s: Say, move: Transferable[] = []) => (self as unknown as Worker).postMessage(s, move)
const bytes = (v: Py): Uint8Array<ArrayBuffer> => { const a = v.toJs ? v.toJs() : v; return new Uint8Array(a) }
const png = (v: Py) => new Blob([bytes(v)], { type: 'image/png' })

class Offline extends Error {}

async function get(name: string, part: (n: number) => void): Promise<ArrayBuffer> {
  const r = await fetch(`/py/${name}`).catch(() => { throw new Offline() })
  if (!r.ok || !r.body) throw new Offline()
  const all: Uint8Array[] = [], reader = r.body.getReader()
  let n = 0
  for (;;) {
    const { done, value } = await reader.read().catch(() => { throw new Offline() })
    if (done) break
    all.push(value)
    part((n += value.length) / 1e6)
  }
  const out = new Uint8Array(n)
  n = 0
  for (const a of all) { out.set(a, n); n += a.length }
  return out.buffer
}

let py: Py, work: Py, name = '', his: Brushed = {}
/** pictures out of a file and into one, with python */
let read: Py, write: Py

async function load() {
  const t = performance.now(), had: Record<string, number> = {}, whole = Object.values(SIZES).reduce((a, b) => a + b)
  const part = (f: string) => (n: number) => { had[f] = Math.min(n, SIZES[f]); tell({ is: 'loading', part: Object.values(had).reduce((a, b) => a + b, 0) / whole }) }
  const files = ['engine', ...LIBS].map((n) => get(`${n}.zip`, part(`${n}.zip`)))
  // the three big files of pyodide land in the browser's own store here, and pyodide takes them out of it
  const own = ['pyodide.asm.wasm', 'python_stdlib.zip'].map((n) => get(n, part(n)))
  await Promise.all([...files, ...own])
  const { loadPyodide } = await (new Function('u', 'return import(u)') as (u: string) => Promise<Py>)(`${self.location.origin}/py/pyodide.mjs`)
  py = await loadPyodide({ indexURL: `${self.location.origin}/py/`, stdout: () => {}, stderr: (s: string) => console.warn(s) })
  const [engine, ...libs] = await Promise.all(files)
  for (const f of libs) py.unpackArchive(f, 'zip', { extractDir: '/lib/python3.13/site-packages' })
  py.FS.mkdirTree('/engine')
  py.unpackArchive(engine, 'zip', { extractDir: '/engine' })
  for (const at of ['/islands/islands', '/one', '/ours/shapely']) py.FS.mkdirTree(at)
  // the engine only needs it to cut stairs into a floor, and the page has done that already
  py.FS.writeFile('/ours/shapely/__init__.py', '')
  py.FS.writeFile('/ours/shapely/geometry.py', 'MultiPolygon = Point = Polygon = None\n')
  // what the engine does with the painter, the ocean and its pictures for checking stays in the engine
  for (const [n, text] of [['ask', ''], ['launch', ''], ['show', 'check_picture = compared = grid_picture = None\n'], ['handed', handed], ['finish', finish]]) py.FS.writeFile(`/ours/${n}.py`, text)
  py.runPython(`import os, sys
os.environ['BLHS_ISLANDS'] = '/islands'
sys.dont_write_bytecode = True
sys.path[:0] = ['/ours', '${FACTORY}', '${FACTORY}/alive']
import finish`)
  ;[read, write] = py.runPython('finish.pictures()').toJs()
  mount(py.FS, {
    read(b: Uint8Array) {
      const [width, height, data] = read(b).toJs()
      return { width, height, data: new Uint8Array(data) }
    },
    write: (w: number, h: number, data: Uint8Array) => bytes(write(w, h, data)),
  })
  tell({ is: 'python', ms: performance.now() - t })
}

/** python calls this after every step */
function step(what: string, ...v: Py[]) {
  if (what === 'painting') tell({ is: 'painting', w: v[0], h: v[1], png: png(v[2]) })
  if (what === 'floor') { const levels = bytes(v[0]); tell({ is: 'floor', levels, spots: JSON.parse(v[1]) }, [levels.buffer]) }
  if (what === 'kept') { const state = v[0].toJs() as Uint8Array<ArrayBuffer>; tell({ is: 'kept', state }, [state.buffer]) }
  if (what === 'hides') { const plane = bytes(v[0]); tell({ is: 'hides', plane, rows: JSON.parse(v[1]) }, [plane.buffer]) }
}

/** what somebody brushed lies over what python found, before anything that sways gets cut along it */
function lay(out: string) {
  if (!his.hide?.length && !his.front?.length) return
  const at = `${out}/map.json`, pic = `${out}/occluders.png`, info = JSON.parse(py.FS.readFile(at, { encoding: 'utf8' })), { w, h } = info, rows: number[] = (info.occluders ?? []).map((o: { baseline: number }) => o.baseline)
  const had: Uint8Array | null = rows.length ? new Uint8Array(read(py.FS.readFile(pic)).toJs()[2]) : null, plane = Uint8Array.from({ length: w * h }, (_, i) => had?.[i * 4] ?? 0)
  const [now, feet] = laidOver(plane, rows, brushed(his, w, h), pixelsOf(his.front ?? [], w, h), w), out4 = new Uint8Array(w * h * 4).fill(255)
  if (now === plane) return
  for (let i = 0; i < now.length; i++) out4.fill(now[i], i * 4, i * 4 + 3)
  py.FS.writeFile(pic, bytes(write(w, h, out4)))
  py.FS.writeFile(at, JSON.stringify({ ...info, occluders: feet.map((baseline, i) => ({ id: i + 1, baseline })) }))
}

/** the files of the map, the way npm run island makes them */
function files(found: Found, t: number) {
  const out = `/islands/islands/${name}/map`, spec = `${FACTORY}/islands/${name}/spec.json`
  make(spec, out)
  lay(out)
  // something he brushed over completely has no pixels of its own any more, and nobody misses it
  for (const s of check(spec)) if (/^\s*FAULT/.test(s) && !/occluder \d+ has no pixels/.test(s)) found.say.push(s.replace(/^\s*FAULT\s*/, ''))
  tell({ is: 'map', files: collect(out), places: py.FS.readFile(`${FACTORY}/islands/${name}/places.json`, { encoding: 'utf8' }), found, ms: performance.now() - t })
}

function collect(dir: string, at = ''): Record<string, Blob> {
  const all: Record<string, Blob> = {}
  for (const n of py.FS.readdir(dir)) {
    if (n === '.' || n === '..') continue
    const p = `${dir}/${n}`
    if (py.FS.isDir(py.FS.stat(p).mode)) Object.assign(all, collect(p, `${at}${n}/`))
    else all[`map/${at}${n}`] = new Blob([new Uint8Array(py.FS.readFile(p))], { type: n.endsWith('.png') ? 'image/png' : n.endsWith('.webp') ? 'image/webp' : 'application/json' })
  }
  return all
}

const plain = (p: Plan) => { const { fix } = p as { fix?: Brushed & Record<string, unknown> }; his = { hide: fix?.hide, front: fix?.front }; return py.toPy(JSON.parse(JSON.stringify({ ...p, id: name, ...(fix && { fix: forPython(fix) }) }))) }

async function open(a: Extract<Ask, { do: 'open' }>) {
  if (!py) await load()
  const t = performance.now(), hand = handOver(a.plan, a.guide), buf = async (b: Blob) => new Uint8Array(await b.arrayBuffer())
  name = a.id
  work = py.globals.get('finish').Work(plain(a.plan), step)
  work.put('raw.png', await buf(a.raw))
  if (a.drawn) work.put('guide.png', await buf(a.drawn))
  else work.put('guide.png', bytes(py.globals.get('finish').png(py.runPython('import numpy as np; lambda d, w, h: np.frombuffer(d.to_py(), np.uint8).reshape(h, w, 4)[..., :3]')(hand.picture.rgba, hand.picture.w, hand.picture.h))))
  work.put('guide.json', new TextEncoder().encode(JSON.stringify({ by: 'mapvis', origin: hand.middle, paper: hand.size })))
  for (const [f, b] of Object.entries(a.host)) work.put(f, await buf(b))
  const got = py.runPython(`import numpy as np
KINDS = {'part': np.uint8, 'who': np.int16, 'near': np.float32, 'flag': np.uint8}
def got(js, w, h, more):
    out = {k: np.frombuffer(v, KINDS[k.split(' ')[-1]]).reshape(h, w).copy() for k, v in js.to_py().items()}
    return {**out, **more.to_py()}
got`)(hand.arrays, ...hand.size, { joins: hand.joins, docks: hand.docks, solid: hand.solid, over: hand.over })
  // undefined is None in python, and null isn't
  const was = a.was ? new Uint8Array(await new Response(a.was.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : undefined
  const found = JSON.parse(work.fit(py.toPy(hand.size), py.toPy(hand.middle), got, (x: number, y: number) => hand.drawing.floor(x, y) ?? undefined, was))
  files(found, t)
  alive()
}

async function back(a: Extract<Ask, { do: 'back' }>) {
  if (!py) await load()
  name = a.id
  for (const [f, b] of Object.entries(a.files)) {
    const at = f.startsWith('map/') ? `/islands/islands/${name}/${f}` : `${FACTORY}/islands/${name}/${f}`
    py.FS.mkdirTree(at.slice(0, at.lastIndexOf('/')))
    py.FS.writeFile(at, new Uint8Array(await b.arrayBuffer()))
  }
  work = py.globals.get('finish').Work(plain(a.plan), step)
  alive()
}

function alive() {
  const t = performance.now(), names = JSON.parse(work.breathe()), at = `/islands/islands/${name}/map/alive`
  tell({ is: 'alive', json: py.FS.readFile(`${at}.json`, { encoding: 'utf8' }), sheet: new Blob([new Uint8Array(py.FS.readFile(`${at}.webp`))], { type: 'image/webp' }), names, ms: performance.now() - t, heap: py._module.HEAP8.length })
}

async function answer(a: Ask) {
  if (a.do === 'open') return open(a)
  if (a.do === 'back') return back(a)
  if (!work) return
  if (a.do === 'floor') {
    const t = performance.now()
    files(JSON.parse(work.again(plain(a.plan))), t)
    alive()
  } else if (a.do === 'life') {
    for (const [f, b] of Object.entries(a.files ?? {})) py.FS.writeFile(`/islands/islands/${name}/${f}`, new Uint8Array(await b.arrayBuffer()))
    work.plan(plain(a.plan))
    alive()
  } else {
    const [json, sheet, many] = work.one(JSON.stringify(a.place)).toJs()
    tell({ is: 'one', no: a.no, json: new TextDecoder().decode(json), sheet: new Blob([new Uint8Array(sheet)], { type: 'image/webp' }), many })
  }
}

let line: Promise<unknown> = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<Ask>) => {
  line = line.then(() => answer(data)).catch((e: Error) => {
    const text = String(e?.message ?? e)
    console.error(e)
    if (e instanceof Offline) return tell({ is: 'wrong', why: 'offline', say: '' })
    if (/memory|allocation failed|RangeError: (Array buffer|Invalid typed array)/i.test(text)) return tell({ is: 'wrong', why: 'memory', say: '' })
    tell({ is: 'wrong', why: 'python', say: text.trim().split('\n').pop() ?? '', of: data.do })
  })
}
