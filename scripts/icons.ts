// draws the small pictures for the buttons out of the blocks themselves: npm run icons
import { mkdirSync } from 'node:fs'
import { Drawing } from '../src/blocks/drawing.ts'
import type { Pt } from '../src/blocks/draw/lines.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { GROUPS, shown } from '../src/blocks/start/groups.ts'
import { LANDS } from '../src/blocks/start/lands.ts'
import { SHELVES } from '../src/blocks/start/singles.ts'
import { SOLIDS } from '../src/blocks/things/solids.ts'
import { fileOf, small } from './small.ts'

const OUT = new URL('../public/icons/', import.meta.url), d = new Drawing(), plan = (blocks: Block[], more: Partial<Plan> = {}): Plan => ({ id: 'icon', name: 'icon', blocks, rocks: false, ...more })
mkdirSync(OUT, { recursive: true })

const save = (name: string, p: Plan, w: number, h: number) => small(new URL(`${name}.png`, OUT), d.draw(p), w, h)

const isle = (h: number): Block => ({ kind: 'land', shape: [[-6, -4], [-1, -6.5], [5, -5.5], [7, 0], [5, 5], [-1, 6.5], [-6.5, 4]], h })
save('tool-land', plan([isle(2.5)]), 88, 48)
save('tool-hill', plan([isle(1.5), { kind: 'hill', shape: [[-5, -4], [0, -5.5], [3.5, -4], [3, 0], [-1, 1.5], [-5, 0]], h: 7 }]), 88, 48)
save('tool-water', plan([isle(4), { kind: 'stream', along: [[-5, -4], [-1, -2], [0, 2], [4, 4], [8, 5]], wide: 3 }]), 88, 48)
save('tool-path', plan([isle(2), { kind: 'hill', shape: [[-5, -4], [0, -5.5], [3, -3], [2, 1], [-1, 1.5], [-5, 0]], h: 5.5 }, { kind: 'path', along: [[-1, -1], [-4, -3]], wide: 2.4 }, { kind: 'path', along: [[4, 3.5], [6, 0.5]], wide: 2.4 }, { kind: 'stairs', from: [0.5, 1], to: [3.5, 4], wide: 2.6 }], {}), 88, 48)
const solid = (shape: string, color: string, at: [number, number], size: [number, number, number], more = {}): Block => ({ kind: 'model', at, parts: [{ shape, at: [0, 0, 0], size, color, ...more }] })
save('tool-shape', plan([solid('cone', 'teal', [-3, -1], [4, 4, 5.5]), solid('box', 'red', [1.6, -1.6], [3.4, 3.4, 3.2]), solid('ball', 'gold', [1, 2.4], [3, 3, 3])]), 88, 48)
save('tool-things', plan([{ kind: 'house', at: [-1, -3], size: [4.5, 4.5], h: 3.4 }, { kind: 'tree', at: [-3.4, 2.4] }, { kind: 'lamp', at: [2.6, 1.6] }]), 88, 48)
save('side-cliff', plan([{ kind: 'land', round: [0, 0, 4.5, 4.5], h: 4 }], { beach: false }), 56, 44)
save('side-soft', plan([{ kind: 'land', round: [0, 0, 2.6, 2.6], h: 4, side: 'soft' }], { beach: false }), 56, 44)
save('side-round', plan([{ kind: 'land', round: [0, 0, 4.5, 4.5], h: 4, side: 'round' }], { beach: false }), 56, 44)
save('side-wall', plan([{ kind: 'plaza', round: [0, 0, 4.5, 4.5], h: 4, top: 'cream' }], { beach: false }), 56, 44)
const HORSE: Pt[] = [[0.23, 0], [0.25, 0.16], [0.36, 0.31], [0.42, 0.43], [0.37, 0.49], [0.23, 0.45], [0.1, 0.41], [0, 0.47], [0.01, 0.56], [0.15, 0.68], [0.26, 0.8], [0.37, 0.89], [0.41, 1], [0.51, 0.92], [0.67, 0.89], [0.84, 0.78], [0.95, 0.62], [0.99, 0.41], [0.97, 0.21], [1, 0]]
save('shape-drawn', plan([solid('drawn', 'cream', [0, 0], [4.2, 2.6, 5.4], { turn: 315, line: HORSE })]), 52, 48)
for (const s of SOLIDS) save(`shape-${s}`, plan([solid(s, 'cream', [0, 0], s === 'ring' ? [6, 6, 1.2] : s === 'dome' ? [5, 5, 3] : [4.4, 4.4, 4.4])]), 52, 48)

for (const p of LANDS) save(fileOf(p.id), p, 130, 90)
for (const g of GROUPS) save(fileOf(g.id), shown(g), 100, 80)
const LINKED: Record<string, Block[]> = {
  stairs: [{ kind: 'land', round: [0, 0, 5], h: 1 }, { kind: 'plaza', box: [-4, -3.5, 0, 3.5], h: 4, top: 'cream' }, { kind: 'stairs', from: [-0.3, 0], to: [3.2, 0], wide: 3 }],
  dock: [{ kind: 'land', shape: [[-6, -5], [-1, -5], [0, 0], [-1, 5], [-6, 5], [-7, 0]], h: 1.6 }, { kind: 'dock', from: [-1, 0], to: [6, 0], wide: 2.8 }],
}
const onLand = ['stairs', 'bridge', 'stream', 'dock', 'path', 'patch', 'line', 'pool']
for (const s of SHELVES.flatMap((q) => q.singles)) if (s.block.kind === 'closed') save(fileOf(s.name), plan([{ kind: 'land', round: [0, 0, 5], h: 1 }, { kind: 'line', box: [-3, -3, 3, 3], color: 'red', wide: 0.6 }], { beach: false }), 100, 80)
else save(fileOf(s.name), plan(LINKED[s.block.kind] ?? (onLand.includes(s.block.kind) ? [{ kind: 'land', round: [0, 0, 5], h: 1 }, s.block] : [s.block]), { beach: false }), 100, 80)
