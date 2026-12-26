import type { Plan } from '../blocks/plan.ts'
import { before, repairedBy, type Spot } from './before.ts'
import { flats } from './empty.ts'
import type { Idea } from './first.ts'
import { looks } from './look.ts'
import { drawn } from './pics.ts'

/** looks at the drawing next to the page, because that takes a second or two on a Chromebook. a repair is worked out here too */
export type Ask = { n: number; plan: Plan; idea: Idea; fix?: { id: string; said?: string } }
export type Told = { n: number; spots?: (Omit<Spot, 'fix'> & { can: boolean; side?: string })[]; plan?: Plan }

self.onmessage = ({ data: { n, plan, idea, fix } }: MessageEvent<Ask>) => {
  try {
    const pic = drawn(plan), all = before(plan, pic, idea), one = fix && all.find((s) => s.id === fix.id)
    if (fix) return self.postMessage({ n, plan: one && repairedBy(plan, one, fix.said) } satisfies Told)
    // a big side with nothing on it comes back as a plain side. it's the last thing to say, and only one of them
    const [flat] = flats(plan, looks(plan, pic, idea)).filter((f) => !all.some((s) => s.blocks.includes(f.block))), side = flat && all.length < 4 ? [{ id: `side ${flat.block} ${flat.part} ${flat.id}`, say: `${flat.name}, ${flat.side} is empty`, button: 'Draw on it', name: flat.name, at: flat.at, blocks: [flat.block], can: false, side: flat.side }] : []
    self.postMessage({ n, spots: [...all.map(({ fix: f, ...s }) => ({ ...s, can: !!f })), ...side] } satisfies Told)
  } catch (e) { console.warn(e); self.postMessage({ n } satisfies Told) }
}
