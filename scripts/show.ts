// draws every piece of land, every group, or some plans, all on one picture. node scripts/show.ts <picture.png> lands|groups|<plan.json> ...
import { readFileSync } from 'node:fs'
import { Drawing } from '../src/blocks/drawing.ts'
import { picture } from '../src/blocks/picture.ts'
import type { Plan } from '../src/blocks/plan.ts'
import { Walk } from '../src/blocks/walk/walk.ts'
import { savePng } from './png.ts'

const [to, ...what] = process.argv.slice(2)
const plans: Plan[] = []
for (const w of what) {
  if (w === 'lands') plans.push(...(await import('../src/blocks/start/lands.ts')).LANDS)
  else if (w === 'groups') {
    const { GROUPS, shown } = await import('../src/blocks/start/groups.ts')
    plans.push(...GROUPS.map(shown))
  }
  else if (w.startsWith('land:')) plans.push((await import('../src/blocks/start/lands.ts')).LANDS.find((q) => q.id === w.slice(5))!)
  else plans.push(JSON.parse(readFileSync(w, 'utf8')))
}
const shots = plans.map((p) => {
  const d = new Drawing().draw(p), w = new Walk(d)
  console.log(`${p.id}: ${[...d.problems.map((q) => q.text), ...w.problems.map((q) => q.text), ...w.goals.filter((g) => !g.ok).map((g) => `${g.name}: ${g.why}`)].join(' | ') || 'works'}`)
  try {
    return picture(d, [46, 120, 140])
  } catch (e) {
    console.log(`  ${(e as Error).message}`)
    return picture(new Drawing().draw({ ...p, origin: [256, 256], paper: [512, 512] }), [46, 120, 140])
  }
})
const across = Math.min(shots.length, what.length === 1 && shots.length > 9 ? 5 : 4), rows: (typeof shots)[] = []
for (let i = 0; i < shots.length; i += across) rows.push(shots.slice(i, i + across))
const w = Math.max(...rows.map((r) => r.reduce((s, q) => s + q.w, 0))), h = rows.reduce((s, r) => s + Math.max(...r.map((q) => q.h)), 0), out = new Uint8ClampedArray(w * h * 4)
for (let i = 0; i < w * h; i++) out.set([46, 120, 140, 255], i * 4)
let y0 = 0
for (const r of rows) {
  let x0 = 0
  for (const q of r) {
    for (let y = 0; y < q.h; y++) out.set(q.rgba.subarray(y * q.w * 4, (y + 1) * q.w * 4), ((y + y0) * w + x0) * 4)
    x0 += q.w
  }
  y0 += Math.max(...r.map((q) => q.h))
}
savePng(to, w, h, out)
console.log(`${w} x ${h}`)
