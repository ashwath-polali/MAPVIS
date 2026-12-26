// draws every plan here and in the island factory of the game, and compares the two. node scripts/same.ts <folder of the factory> [picture.png]
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Drawing } from '../src/blocks/drawing.ts'
import { picture } from '../src/blocks/picture.ts'
import type { Plan } from '../src/blocks/plan.ts'
import { savePng } from './png.ts'
import { SAMPLES } from './samples.ts'

const [factory = join(import.meta.dirname, '../../AdventureGame/scripts/island-factory'), save] = process.argv.slice(2)
const read = (p: string): Plan => JSON.parse(readFileSync(p, 'utf8'))
const islands = readdirSync(join(factory, 'islands')).map((n) => join(factory, 'islands', n, 'plan.json')).filter((p) => existsSync(p)).map(read)
const plans = [...islands, read(join(factory, 'alive', 'starter.json')), ...SAMPLES]

const at = mkdtempSync(join(tmpdir(), 'same-'))
writeFileSync(join(at, 'plans.json'), JSON.stringify(plans))
execFileSync('python', [join(import.meta.dirname, 'guide.py'), factory, join(at, 'plans.json'), at], { stdio: 'inherit' })

const drawing = new Drawing(), shots: { w: number; h: number; mine: Uint8ClampedArray; theirs: Uint8ClampedArray }[] = []
let worst = 1000, bad = 0
plans.forEach((plan, i) => {
  const b = readFileSync(join(at, `${i}.rgb`)), w = b.readUInt32LE(0), h = b.readUInt32LE(4), p = picture(drawing.draw(plan))
  const theirs = new Uint8ClampedArray(w * h * 4).fill(255)
  let off = 0, land = 0, seen = 0
  if (p.w !== w || p.h !== h) return void (bad++, console.log(`${plan.id}: ${p.w}x${p.h} here and ${w}x${h} there`))
  for (let k = 0; k < w * h; k++) {
    let far = 0
    for (let z = 0; z < 3; z++) {
      theirs[4 * k + z] = b[8 + 3 * k + z]
      far = Math.max(far, Math.abs(p.rgba[4 * k + z] - theirs[4 * k + z]))
    }
    if (theirs[4 * k] !== 26 || theirs[4 * k + 1] !== 92) land++
    if (far) off++
    if (far > 24) seen++
  }
  const same = 1000 * (1 - off / land)
  worst = Math.min(worst, same)
  if (same < 995) bad++
  console.log(`${same.toFixed(2).padStart(8)}  ${plan.id}, ${land} pixels of island, ${off} not the same, ${seen} of them easy to see${drawing.problems.length ? '. ' + drawing.problems[0].text : ''}`)
  if (i < 3) shots.push({ w, h, mine: p.rgba, theirs })
})
rmSync(at, { recursive: true })
console.log(`${plans.length} plans. the worst one has ${worst.toFixed(2)} of 1000 pixels of its island the same`)

if (save) {
  const w = shots.reduce((s, q) => s + q.w, 0), h = Math.max(...shots.map((q) => q.h)), out = new Uint8ClampedArray(w * h * 8).fill(255)
  let x0 = 0
  for (const q of shots) {
    for (const [pic, y0] of [[q.theirs, 0], [q.mine, h]] as const) for (let y = 0; y < q.h; y++) out.set(pic.subarray(y * q.w * 4, (y + 1) * q.w * 4), ((y + y0) * w + x0) * 4)
    x0 += q.w
  }
  savePng(save, w, h * 2, out)
}
process.exit(bad ? 1 : 0)
