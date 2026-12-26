/* node src/finish/tools/bring.mjs <the engine's folder> [<folder with pyodide and its wheels>]
 *
 * The Finish page runs the engine's own programs, so an island comes out of MAPVIS the way it comes out of the engine.
 * This brings them over: the python, the scripts that put a map together, and what draws a map that moves.
 * With --check it changes nothing and says which files the engine has changed since then.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bundle } from './pack.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.resolve(HERE, '../../../public/py'), CODE = path.resolve(HERE, '../engine')
const args = process.argv.slice(2), check = args.includes('--check'), [engine, wheels] = args.filter((a) => !a.startsWith('--'))
if (!engine) { console.error('node src/finish/tools/bring.mjs <the engine\'s folder> [<folder with pyodide and its wheels>] [--check]'); process.exit(2) }

const at = (...p) => path.join(engine, ...p), F = 'scripts/island-factory'
// only what the page loads. the words for the painter, the ocean and the pictures for checking stay in the engine
const PYTHON = [...['breathe', 'golden', 'island'].map((n) => `${F}/${n}.py`), ...['blocks', 'find', 'fit', 'light', 'move', 'paint', 'scene', 'sheet', 'snake', 'walk', 'water'].map((n) => `${F}/alive/${n}.py`), 'scripts/islands/where.py', 'src/game/pmap/repainted.json', `${F}/props/rowboat.png`]
const SCRIPTS = [`${F}/lib.mjs`, `${F}/bundle.mjs`, `${F}/check.mjs`]
const GAME = ['acts', 'alive', 'critters', 'plates', 'path', 'steps', 'walk'].map((n) => `src/game/pmap/${n}.ts`)
const sum = (f) => createHash('sha256').update(fs.readFileSync(at(f), /\.(png|webp)$/.test(f) ? undefined : 'utf8').toString().replace(/\r\n/g, '\n')).digest('hex').slice(0, 12)
const now = Object.fromEntries([...PYTHON, ...SCRIPTS, ...GAME].sort().map((f) => [f, sum(f)]))

if (check) {
  const had = JSON.parse(fs.readFileSync(path.join(OUT, 'from.json'), 'utf8')), off = Object.keys({ ...had, ...now }).filter((f) => had[f] !== now[f])
  console.log(off.length ? `the engine changed ${off.length} of the files the Finish page runs:\n  ${off.join('\n  ')}\nbring them over with node src/finish/tools/bring.mjs <the engine's folder>` : 'the Finish page runs what the engine runs')
  process.exit(off.length ? 1 : 0)
}

fs.mkdirSync(OUT, { recursive: true })
if (wheels) {
  for (const f of ['pyodide.mjs', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) fs.copyFileSync(path.join(wheels, f), path.join(OUT, f))
  execFileSync('python', [path.join(HERE, 'trim.py'), wheels, OUT, engine], { stdio: 'inherit' })
}
execFileSync('python', ['-c', `
import sys, zipfile
root, out, *files = sys.argv[1:]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as w:
    for f in files:
        with open(root + '/' + f, 'rb') as g:
            text = g.read()
        w.writestr(zipfile.ZipInfo(f, (2026, 1, 1, 0, 0, 0)), text if f.endswith('.png') else text.replace(b'\\r\\n', b'\\n'), zipfile.ZIP_DEFLATED, 9)
`, engine, path.join(OUT, 'engine.zip'), ...PYTHON], { stdio: 'inherit' })
fs.copyFileSync(at('public/art/world/alive.webp'), path.join(OUT, 'critters.webp'))
// his ship with her sail rolled up, and the pieces of land the free places on the ocean are
fs.copyFileSync(at('public/art/sea/ship-docked.webp'), path.join(OUT, 'ship.webp'))
// what splashes and flies around an island that comes up out of the water, one next to the other and nothing else of the game's sheet
execFileSync('python', ['-c', `
import json, sys
from PIL import Image
sheet, rects, out = sys.argv[1:]
names = ['splash', 'splash-wide', 'blow', 'blow-thin', 'ring-1', 'ring-2'] + ['gull-%d' % i for i in range(8)]
all_, pic = json.load(open(rects)), Image.open(sheet).convert('RGBA')
to, x, new = Image.new('RGBA', (sum(all_[n]['w'] + 1 for n in names), max(all_[n]['h'] for n in names))), 0, {}
for n in names:
    r = all_[n]
    to.paste(pic.crop((r['x'], r['y'], r['x'] + r['w'], r['y'] + r['h'])), (x, 0))
    new[n] = {**r, 'x': x, 'y': 0}
    x += r['w'] + 1
to.save(out + '/sea.webp', lossless=True, exact=True)
open(out + '/sea.json', 'w', newline='\\n').write(json.dumps(new, separators=(',', ':')) + '\\n')
`, at('public/art/sea/life.webp'), at('src/game/sea/life.json'), OUT], { stdio: 'inherit' })
// his steps, and what the sea sounds like. every one is as loud as it is in the game
const HEARD = [...['wood', 'stone', 'grass', 'sand', 'dirt', 'snow'].map((k) => `step_${k}`), 'splash_big', 'wave', 'bell', 'gull',
  // what a minigame can play, the same names as SOUNDS in src/finish/game/jobs.ts
  'note', 'cork_pop', 'digit', 'breaker', 'catch', 'kick', 'knock', 'splash', 'plop', 'glass', 'metal', 'rope', 'wheel', 'motor', 'door_open', 'page', 'whistle', 'firework', 'crowd', 'laugh', 'aww', 'gasp', 'bark', 'purr'], sounds = JSON.parse(fs.readFileSync(at('src/game/sounds.json'), 'utf8'))
for (const k of HEARD) fs.copyFileSync(at('public/sfx', sounds[k].file), path.join(OUT, sounds[k].file))
fs.writeFileSync(path.join(OUT, 'sounds.json'), JSON.stringify(Object.fromEntries(HEARD.map((k) => { const { file, gain, takes, tones } = sounds[k]; return [k, { file, gain, takes, ...(tones && { tones }) }] }))) + '\n')
// the instruments somebody can pick a note on
const TONES = ['xylophone', 'trumpet', 'flute', 'tuba'], tones = JSON.parse(fs.readFileSync(at('src/game/notes.json'), 'utf8'))
for (const k of TONES) for (const [file] of tones[k]) fs.copyFileSync(at('public/sfx/notes', file), path.join(OUT, `note-${file}`))
fs.writeFileSync(path.join(OUT, 'notes.json'), JSON.stringify(Object.fromEntries(TONES.map((k) => [k, tones[k].map(([file, note]) => [`note-${file}`, note])]))) + '\n')
fs.mkdirSync(CODE, { recursive: true })
await bundle(createRequire(path.join(path.resolve(engine), 'package.json')), path.resolve(engine), HERE, CODE)
fs.writeFileSync(path.join(OUT, 'from.json'), JSON.stringify(now, null, 1) + '\n')
console.log(`${Object.keys(now).length} files of the engine are here`)
