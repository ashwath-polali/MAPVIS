import type { Point } from '../ui/Tour.tsx'
import type { PageName } from './island.ts'
import type { Kit } from './steps.ts'

// what somebody does on every step, in one line, and the three pointers that show him around the first time

const NEXT: Point = ['.up-next .p-btn | .up-next', "Not sure how to go on? This always says what's next, and the button takes you there."]
const VIEW = '.p-view | .pages-view | .p-frame'

export function does(page: PageName, kit: Kit): string {
  const ocean = kit === 'ocean'
  return {
    idea: ocean ? 'Say what the island is about and what happens on it, before anybody draws.' : 'Say what the map is about, before anybody draws.',
    build: 'Draw the land, hills, water and paths, and put things on them.',
    paint: 'The painter turns your drawing into a picture. Say what you want and pick the best one.',
    finish: 'Say where somebody can walk, what the ground is, and what moves.',
    spots: 'Say who stands where, and what somebody can walk up to.',
    ocean: 'Pick where the island lies on the ocean. When all of it is done, ask for a yes here.',
    game: 'Put the place together where the minigame gets played.',
    code: 'The code that makes the minigame run. You write it in VS Code and see it here.',
  }[page]
}

export function pointers(page: PageName, kit: Kit): Point[] {
  const ocean = kit === 'ocean', it = ocean ? 'island' : 'map'
  return {
    idea: [['.idea-page, .idea | .p-frame', `This page is the plan. Whoever reads it knows what your ${it} is about.`], ['.idea-page textarea, .idea-page input, .idea textarea, .idea input | .idea-page button | .p-frame', 'Start with this one. One or two sentences are enough.'], NEXT],
    build: [[VIEW, `This is your ${it}. Everything you draw shows up right here.`], ['.p-rail .p-tool:nth-child(3)', 'Start with Land. Click it, then draw a circle on the water.'], NEXT],
    paint: [[VIEW, 'Your drawing turns into a painting here.'], ['.p-slot .p-btn.go | .p-panel.right textarea | .p-panel.right .p-btn | .p-panel', 'Start here. Say what it looks like, then let it get painted.'], NEXT],
    finish: [[VIEW, 'Click somewhere and Thor walks there. So you see right away where he gets stuck.'], ['.p-rail .p-tool:nth-child(2)', "Start with Floor. It paints where he can walk and where he can't."], NEXT],
    spots: [[VIEW, `Everybody and everything with a name on your ${it} is in here.`], ['.adds-here | .p-panel', 'Start here. Press it, then click where it stands.'], NEXT],
    ocean: [[VIEW, 'This is the ocean of your group, with all of its islands.'], ['.isle-page .none | .under .none | .p-panel .p-btn | .p-panel', 'Start with a free place. Click it and your island lies there.'], ['.p-slot .p-btn.go | .up-next', 'When all of it is done, you ask for a yes up here.']],
    game: [[VIEW, 'This is the place where the minigame gets played.'], ['.p-rail .p-tool:nth-child(2) | .p-panel', 'Start here. Take something and click where it goes.'], NEXT],
    code: [['.p-frame', 'Here you see the code of your minigame.'], ['.p-frame .p-btn.go | .p-panel .p-btn | .p-frame .p-btn', 'Start here and go through the steps. You only do it once.'], NEXT],
  }[page] as Point[]
}
