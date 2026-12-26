import type { Pt } from '../blocks/draw/lines.ts'
import type { Plan } from '../blocks/plan.ts'

// the first time somebody makes an island he builds a small one himself, in six steps. each step knows when he did it and where he has to click next

/** what a step looks at. a Stage has all of it */
export interface Seen {
  hands: { plan: Plan; chosen: readonly number[]; drawing?: { problems: readonly { who?: number }[] } }
  picked: { tool: string; thing: { id: string } | null }
  view: { thor: { at: Pt } | null }
}
/** how it was when the step started, and when its first half was done */
export interface Was { plan: Plan; thor: Pt | null; half?: Plan | null }
/** what the line stands next to: a tool, something on the shelf, the button for walking, or a spot on the island */
export type Next = 'move' | 'land' | 'hill' | 'path' | 'things' | 'dock on the shelf' | 'shelf' | 'walk' | 'the water' | 'the island' | 'the hill' | 'the knob' | 'the dock' | 'thor'
export interface Step { half?: (s: Seen, was: Was) => boolean; did: (s: Seen, was: Was) => boolean; now: (s: Seen, was: Was) => [say: string, next: Next] }

const HIGH = ['land', 'hill'], WAY = ['path', 'line', 'patch', 'stairs', 'pier', 'bridge'], REST = [...HIGH, ...WAY, 'dock', 'beach', 'stream', 'pool']
const of = (p: Plan, kinds: string[]) => p.blocks.filter((b) => kinds.includes(b.kind))
const tall = (p: Plan) => of(p, ['hill']).reduce((all, b) => all + (b.h ?? 0), 0), docks = (p: Plan) => of(p, ['dock']).map((b) => `${b.from} ${b.to}`)
const things = (p: Plan) => p.blocks.filter((b) => !REST.includes(b.kind)).length
const click = (tool: 'move' | 'land' | 'hill' | 'path' | 'things'): [string, Next] => [`Click ${tool[0].toUpperCase()}${tool.slice(1)}.`, tool]

/** a dock out in the water, so nobody gets from it onto the island */
const loose = ({ hands: { plan, drawing } }: Seen) => plan.blocks.some((b, i) => b.kind === 'dock' && drawing?.problems.some((p) => p.who === i))

export const STEPS: Step[] = [
  {
    did: (s, was) => of(s.hands.plan, ['land']).length > of(was.plan, ['land']).length,
    now: (s) => s.picked.tool !== 'land' ? click('land') : s.hands.plan.blocks.length ? ['Drag a circle where you want more land.', 'the island'] : ['Draw a circle in the water. Stay inside the corners.', 'the water'],
  },
  {
    // the land itself stays as high as it is, because its stairs would end in the air
    half: (s, was) => of(s.hands.plan, ['hill']).length > of(was.plan, ['hill']).length,
    did: (s, was) => !!was.half && tall(s.hands.plan) >= tall(was.half) + 1,
    now: (s, was) => {
      if (!was.half) return s.picked.tool === 'hill' ? ['Draw a small circle on your land.', 'the island'] : click('hill')
      if (s.hands.chosen.length === 1 && s.hands.plan.blocks[s.hands.chosen[0]]?.kind === 'hill') return ['Now pull the round knob up.', 'the knob']
      return s.picked.tool === 'move' ? ['Click your hill.', 'the hill'] : click('move')
    },
  },
  {
    did: (s, was) => { const now = docks(s.hands.plan), old = docks(was.plan); return now.length >= Math.max(1, old.length) && now.some((d) => !old.includes(d)) && !loose(s) },
    now: (s) => {
      if (docks(s.hands.plan).length) return s.picked.tool !== 'move' ? click('move') : [loose(s) ? 'It has to touch the land. Drag it closer.' : 'Boats stop here. Drag the dock along the shore.', 'the dock']
      if (s.picked.tool !== 'things') return click('things')
      return s.picked.thing?.id === 'Dock' ? ['Click where the land meets the water.', 'the island'] : ['Take the dock.', 'dock on the shelf']
    },
  },
  {
    did: (s, was) => of(s.hands.plan, WAY).length > of(was.plan, WAY).length,
    now: (s) => s.picked.tool !== 'path' ? click('path') : docks(s.hands.plan).length ? ['Start at the dock and drag a path over your land.', 'the dock'] : ['Drag a path over your land.', 'the island'],
  },
  {
    did: (s, was) => things(s.hands.plan) > things(was.plan),
    now: (s) => s.picked.tool !== 'things' ? click('things') : s.picked.thing && s.picked.thing.id !== 'Dock' ? ['Now click where it goes.', 'the island'] : ['Take anything you like.', 'shelf'],
  },
  {
    did: (s, was) => { const at = s.view.thor?.at; return !!at && !!was.thor && Math.hypot(at[0] - was.thor[0], at[1] - was.thor[1]) > 14 },
    now: (s) => s.view.thor ? ['Click on the land and Thor walks there.', 'thor'] : ['Click Walk.', 'walk'],
  },
]
/** what it says at the end */
export const END: [string, Next] = ["That's all you need. Stop takes you back.", 'walk']
