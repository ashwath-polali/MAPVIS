import { Drawing } from '../blocks/drawing.ts'
import { picture } from '../blocks/picture.ts'
import type { Block, Plan } from '../blocks/plan.ts'

// builds an island the way somebody does it on the Build page, step by step, and sends every step as a picture

/** which part of the island a picture belongs to: the land, the hills and the water, or the things on it */
export type Part = 'land' | 'hills' | 'things'
export interface Step { part: Part; last: boolean; pic: ImageBitmap }

const FLOOR = ['land', 'hill', 'ledge', 'quay', 'plaza', 'beach', 'lake', 'pool', 'stream', 'river', 'bridge', 'stairs', 'path', 'patch', 'line', 'closed', 'ramp']
const RISES = [0.12, 0.3, 0.5, 0.7, 0.86, 1]

function* steps(plan: Plan): Generator<[Part, Block[]]> {
  const { blocks } = plan, land = blocks.filter((b) => b.kind === 'land'), floor = blocks.filter((b) => b.kind !== 'land' && FLOOR.includes(b.kind)), rest = blocks.filter((b) => !FLOOR.includes(b.kind))
  for (const k of RISES) yield ['land', land.map((b) => ({ ...b, h: (b.h ?? 2) * k }))]
  const there = [...land]
  for (const b of floor) {
    if (b.kind === 'closed') { there.push(b); continue }
    if (b.kind === 'hill' && b.h) for (const k of RISES.slice(1, -1)) yield ['hills', [...there, { ...b, h: 3.5 + (b.h - 3.5) * k }]]
    there.push(b)
    yield ['hills', [...there]]
  }
  for (const b of rest) {
    there.push(b)
    yield ['things', [...there]]
  }
}

let going: Generator<[Part, Block[]]>, plan: Plan, d: Drawing, next: [Part, Block[]] | undefined

const one = async () => {
  if (!next) return void postMessage(null)
  const [part, blocks] = next
  next = going.next().value as [Part, Block[]] | undefined
  d.draw({ ...plan, since: 2, blocks })
  const p = picture(d, null), pic = await createImageBitmap(new ImageData(p.rgba as Uint8ClampedArray<ArrayBuffer>, p.w, p.h))
  postMessage({ part, last: next?.[0] !== part, pic } satisfies Step, { transfer: [pic] })
}

onmessage = ({ data }: MessageEvent<{ plan: Plan } | { more: true }>) => {
  if ('plan' in data) {
    plan = data.plan
    d = new Drawing()
    going = steps(plan)
    next = going.next().value as [Part, Block[]] | undefined
  } else void one()
}
