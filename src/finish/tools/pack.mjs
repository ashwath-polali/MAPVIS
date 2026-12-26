// makes play.js, maps.js and floor.js out of the engine's own files. the page and the worker load them, nobody writes them
import fs from 'node:fs'
import path from 'node:path'

const NOTHING = {
  ambience: 'export const playAt = () => {}',
  audio: 'export const isUnlocked = () => false, play = () => {}, preload = () => {}, output = () => null',
  'member-islands': 'export const islandOfMap = () => null',
  bundle: `export const loadBitmap = async (url) => createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
export const pixelsOf = (img, w, h) => { const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0); return c.getImageData(0, 0, w, h).data }`,
  breathing: 'export default {}',
}

/** the files of the game that a page without the game can't have */
const quiet = {
  name: 'quiet',
  setup(b) {
    b.onResolve({ filter: /(\/ambience|\/audio|\/member-islands|\/bundle|\/breathing\.json)$/ }, (a) => (a.importer.replace(/\\/g, '/').includes('/src/game/') ? { path: path.basename(a.path).replace('.json', ''), namespace: 'quiet' } : undefined))
    b.onLoad({ filter: /.*/, namespace: 'quiet' }, (a) => ({ contents: NOTHING[a.path], loader: 'js' }))
    b.onLoad({ filter: /critters\.ts$/ }, (a) => ({ contents: fs.readFileSync(a.path, 'utf8').replace('/art/world/alive.webp?v=2', '/py/critters.webp'), loader: 'ts' }))
  },
}

/** node's own modules, the way the worker has them: its files are python's files */
const files = (here) => ({
  name: 'files',
  setup(b) {
    b.onResolve({ filter: /^(node:(fs|path|url|crypto)|pngjs)$/ }, () => ({ path: path.join(here, 'node.js') }))
    // check.mjs is a program. here it's a function that gives its words back
    b.onLoad({ filter: /check\.mjs$/ }, (a) => {
      const text = fs.readFileSync(a.path, 'utf8'), cut = text.indexOf('\n', text.indexOf("from './lib.mjs'")) + 1
      return { contents: `${text.slice(0, cut)}
export function check(...argv) {
  const out = [], done = {}, console = { log: (s) => out.push(s), error: (s) => out.push(s) }, process = { argv: [0, 0, ...argv], exit: () => { throw done } }
  try {
    ${text.slice(cut)}
  } catch (e) { if (e !== done) throw e }
  return out
}`, loader: 'js' }
    })
  },
})

/** the check of the floor packs the game's own walking every time it runs. here that's done once, right now */
const walking = (engine) => ({
  name: 'walking',
  setup(b) {
    const pmap = path.join(engine, 'src/game/pmap'), of = 'const walking = () => (code ??= build({'
    b.onResolve({ filter: /^(esbuild|walking|\.\/(lock|where)\.mjs)$/ }, (a) => ({ path: a.path, namespace: 'walking' }))
    b.onLoad({ filter: /.*/, namespace: 'walking' }, (a) => ({ resolveDir: pmap, loader: 'ts', contents: a.path === 'walking' ? ['walk', 'path', 'ground', 'room', 'feet'].map((n) => `export * from './${n}'`).join('\n') : "export const opened = (b) => b, build = null, ROOT = '/'" }))
    b.onLoad({ filter: /islands[\\/]floor\.mjs$/ }, (a) => {
      const text = fs.readFileSync(a.path, 'utf8').replaceAll('\r\n', '\n').split('\nif (process.argv[1]')[0], from = text.indexOf(of), to = text.indexOf('\n\n', from)
      if (from < 0 || to < 0) throw new Error('floor.mjs gets the walking of the game in another way now, so look at walking() in pack.mjs')
      return { contents: `import * as game from 'walking'\n${text.slice(0, from)}const walking = async () => game${text.slice(to)}`, loader: 'js' }
    })
  },
})

export async function bundle(require, engine, here, out) {
  const { build } = require('esbuild'), pixi = require.resolve('pixi.js'), mit = "/*! Made by src/finish/tools/bring.mjs, so don't change it here. PixiJS is MIT, see public/py/LICENSES.txt */"
  const one = { bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'none', absWorkingDir: engine, logLevel: 'warning', nodePaths: [path.join(engine, 'node_modules')], define: { 'process.env.NODE_ENV': '"production"' } }
  await build({ ...one, entryPoints: [path.join(here, 'play.js')], outfile: path.join(out, 'play.js'), banner: { js: mit }, plugins: [quiet], alias: { engine: path.join(engine, 'src/game/pmap') } })
  await build({ ...one, entryPoints: [path.join(here, 'maps.js')], outfile: path.join(out, 'maps.js'), banner: { js: mit.replace(' PixiJS is MIT, see public/py/LICENSES.txt', '') }, plugins: [files(here)], alias: { engine: path.join(engine, 'scripts/island-factory') } })
  await build({ ...one, entryPoints: [path.join(here, 'floor.js')], outfile: path.join(out, 'floor.js'), banner: { js: mit.replace(' PixiJS is MIT, see public/py/LICENSES.txt', '') }, plugins: [walking(engine), files(here)], alias: { engine: path.join(engine, 'scripts/islands') } })
  for (const f of ['play.js', 'maps.js', 'floor.js']) console.log(`${f}, ${Math.round(fs.statSync(path.join(out, f)).size / 1024)} KB`)
  void pixi
}
