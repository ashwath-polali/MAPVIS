// how long it takes to drag things around. node scripts/fast.ts <plan.json> [the names of some blocks]
import { readFileSync } from 'node:fs'
import { Drawing } from '../src/blocks/drawing.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { isThing } from '../src/blocks/plan.ts'

const [file, ...names] = process.argv.slice(2)
let plan: Plan = JSON.parse(readFileSync(file, 'utf8'))
const drawing = new Drawing()
let t = performance.now()
drawing.draw(plan)
console.log(`the first time takes ${(performance.now() - t).toFixed(0)} ms`)

const some = names.length ? names : plan.blocks.filter((b) => isThing(b) && b.at && b.name).map((b) => b.name!)
const all: number[] = []
let cpu = 0, many = 0
for (const name of some) {
  const i = plan.blocks.findIndex((b) => b.name === name), from = plan.blocks[i], took: number[] = []
  for (let k = 0; k < 40; k++) {
    const d = [Math.round(6 * Math.sin(k / 6)) / 2, Math.round(6 * Math.cos(k / 5)) / 2]
    const b: Block = from.at ? { ...from, at: [from.at[0] + d[0], from.at[1] + d[1]] } : from.box ? { ...from, box: from.box.map((v, n) => v + d[n % 2]) as Block['box'] } : { ...from, along: from.along?.map((p) => [p[0] + d[0], p[1] + d[1]]), shape: from.shape?.map((p) => [p[0] + d[0], p[1] + d[1]]) }
    plan = { ...plan, blocks: plan.blocks.map((q, n) => (n === i ? b : q)) }
    const busy = process.cpuUsage()
    t = performance.now()
    drawing.draw(plan, true)
    if (k <= 4) continue
    took.push(performance.now() - t)
    cpu += process.cpuUsage(busy).user / 1000
    many++
  }
  plan = { ...plan, blocks: plan.blocks.map((q, n) => (n === i ? from : q)) }
  took.sort((a, b) => a - b)
  all.push(...took)
  console.log(`${name} (${from.kind}): ${took[took.length >> 1].toFixed(1)} ms in the middle, ${took[Math.floor(took.length * 0.95)].toFixed(1)} ms at worst`)
}
all.sort((a, b) => a - b)
console.log(`all of them: ${all[all.length >> 1].toFixed(1)} ms in the middle, ${all[Math.floor(all.length * 0.95)].toFixed(1)} at worst, and ${(cpu / many).toFixed(1)} ms of the processor each`)
