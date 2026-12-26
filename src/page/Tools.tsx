import { LIQUIDS } from '../blocks/nature.ts'
import type { ReactNode } from 'react'
import type { Pen } from '../blocks/pencil/land.ts'
import { PATTERNS } from '../blocks/draw/pattern.ts'
import { SOLIDS } from '../blocks/things/solids.ts'
import { Cut, Pick, Rail, Slide, Strip, Tool } from '../ui/pro.tsx'
import { SIDES, sidePic } from './Row.tsx'
import { ColorPick } from './Swatches.tsx'
import { SIGNS } from './icons.tsx'
import type { Picked, Tool as Which } from './tools.ts'
import { DRAWN, TOOLS, SHEET } from './tools.ts'

const NAMES: Record<Which, string> = { move: 'Move', land: 'Land', hill: 'Hill', water: 'Water', path: 'Path', shape: 'Shape', things: 'Things', brush: 'Brush' }
/** the letter of a tool. the numbers from 1 to 8 work too */
export const LETTERS: Record<Which, string> = { move: 'V', land: 'L', hill: 'H', water: 'W', path: 'P', shape: 'S', things: 'T', brush: 'B' }
const SOLID: Record<string, string> = { [DRAWN]: 'Rope', box: 'Box', tube: 'Can', cone: 'Cone', dome: 'Half ball', ball: 'Ball', wedge: 'Ramp', ring: 'Ring' }
const PATTERN: Record<string, string> = { plain: 'One color', checkers: 'Checkers', stripes: 'Stripes', rings: 'Rings' }
type Change = (more: Partial<Picked>) => void

/** the eight tools */
export const Tools = ({ now, pick, grabs, hand }: { now: Picked; pick: Change; /** the hand is out, so a drag only moves the view */ grabs: boolean; hand: (on: boolean) => void }) => (
  <Rail className="tools">
    <Tool className="tool" name="Hand" tip="Look around. Nothing moves." keys="Esc" on={grabs} go={() => hand(true)} pic={SIGNS.hand} />
    {TOOLS.map((t) => <Tool key={t} className="tool" name={NAMES[t]} keys={LETTERS[t]} on={now.tool === t && !grabs} go={() => (t === 'move' ? hand(false) : pick({ tool: t }))} pic={t === 'move' || t === 'brush' ? SIGNS[t] : <img src={`/icons/tool-${t}.png`} alt="" draggable={false} />} />)}
  </Rail>
)

/** what the tool that is picked can do */
export function Ways({ words, asking, now, pick, draw, children, flows }: { /** opens the panel for a thing out of somebody's words */ words?: () => void; asking?: boolean; /** what runs in a river on this island */ flows?: string; now: Picked; pick: Change; draw?: () => void; children?: ReactNode }) {
  const { tool, pen, cut } = now, line = tool === 'path' || tool === 'water', draws = tool !== 'move' && tool !== 'things' && tool !== 'shape' && tool !== 'brush'
  const pens: [Pen, string, string][] = [['free', 'Any line', line ? 'line' : 'free'], ['square', 'Square', 'square'], ['circle', 'Circle', 'circle']], land = tool === 'land' || tool === 'hill' ? tool : null
  const wide = (key: 'water' | 'path', all: readonly (readonly [string, string, number])[], more: (w: number) => Partial<Picked> = () => ({})) => all.map(([name, sign, w]) => <Pick key={name} pic={SIGNS[sign]} on={now.wide[key] === w && !(key === 'path' && (now.fill || now.pier))} go={() => pick({ wide: { ...now.wide, [key]: w }, ...more(w) })}>{name}</Pick>)
  return (
    <Strip>
      {draws && !now.pier && pens.map(([p, name, sign]) => <Pick key={p} pic={SIGNS[sign]} on={pen === p && !cut} go={() => pick({ pen: p, cut: false })}>{name}</Pick>)}
      {draws && <Pick pic={SIGNS.cut} on={cut} keys="Alt + drag" tip="Take away" go={() => pick({ cut: !cut })}>Take away</Pick>}
      {draws && <Cut />}
      {land && SIDES.filter(([name]) => name !== 'peak' || land === 'hill').map(([name, side, says]) => <Pick key={name} pic={sidePic(name)} tip={says} on={now.side[land] === side && !cut} go={() => pick({ side: { ...now.side, [land]: side }, cut: false })}>{SIDE[name]}</Pick>)}
      {tool === 'water' && wide('water', [['Thin', 'thin', 0.9], ['Middle', 'middle', 1.6], ['Wide', 'thick', 3]])}
      {tool === 'water' && <Cut />}
      {tool === 'water' && Object.entries(LIQUIDS).map(([k, q]) => <Pick key={k} pic={<i className="p-dye" style={{ background: q.colors[1] }} />} tip={q.name} on={(now.flows ?? flows) === k} go={() => pick({ flows: k, cut: false })}>{q.name}</Pick>)}
      {tool === 'path' && (
        <>
          {wide('path', [['Line', 'thin', 0.3], ['Path', 'middle', 2], ['Wide', 'thick', 3.5]], (w) => ({ fill: false, pier: false, ...(w < 1 && now.way === 'sand' ? { way: 'white' } : {}) }))}
          <Pick pic={SIGNS.pier} tip="Planks on posts, over any water" on={now.pier && !cut} go={() => pick({ pier: true, fill: false, pen: 'free', cut: false })}>Pier</Pick>
          <Pick pic={SIGNS.fill} tip="Color a floor" on={now.fill} go={() => pick({ fill: true, pier: false })}>Fill</Pick>
          {now.fill && <><Cut />{[null, ...PATTERNS].map((q) => <Pick key={q ?? 'plain'} pic={SIGNS[q ?? 'plain']} tip={PATTERN[q ?? 'plain']} on={now.pattern === q} go={() => pick({ pattern: q })} />)}</>}
          <Cut />
          <ColorPick now={now.way} set={(way) => pick({ way })} />
        </>
      )}
      {tool === 'shape' && (
        <>
          {words && <Pick pic={<img src="/icons/shape-words.png" alt="" draggable={false} />} tip="Type what it is, and the painter makes it" on={asking} go={words}>From words</Pick>}
          {draw && <Pick pic={<img src="/icons/shape-drawn.png" alt="" draggable={false} />} tip="Draw it on paper, then it stands here" on={now.shape === SHEET} go={draw}>Draw it</Pick>}
          {[...SOLIDS, DRAWN].map((s) => <Pick key={s} pic={<img src={`/icons/${s === DRAWN ? 'line' : `shape-${s}`}.png`} alt="" draggable={false} />} tip={s === DRAWN ? 'Draw a line. A closed one gets filled' : SOLID[s]} on={now.shape === s} go={() => pick({ shape: s })}>{SOLID[s] ?? s}</Pick>)}
          <Pick pic={SIGNS.cut} on={cut} keys="Alt + drag" tip="Drag it on a wall, a cliff or the ground, and there's a hole" go={() => pick({ cut: !cut, ...(!cut && (!now.shape || now.shape === SHEET || now.shape === DRAWN) ? { shape: 'box' } : {}) })}>Take away</Pick>
          <Cut />
          <ColorPick now={now.color} set={(color) => pick({ color })} />
        </>
      )}
      {tool === 'brush' && (
        <>
          <Slide name="Size" value={Math.log(now.brush.size)} min={Math.log(0.25)} max={Math.log(4)} says={`${Math.round(now.brush.size * 100)}%`} set={(v) => pick({ brush: { ...now.brush, size: Math.round(Math.exp(v) * 20) / 20 } })} />
          <Slide name="Width" value={now.brush.wide} min={0} max={20} step={1} says={now.brush.wide ? `${now.brush.wide}` : 'one'} keys="[ ]" tip="How far the brush goes" set={(wide) => pick({ brush: { ...now.brush, wide } })} />
          <Slide name="Amount" value={now.brush.many} min={1} max={5} step={1} set={(many) => pick({ brush: { ...now.brush, many } })} />
          <Cut />
          <Pick pic={SIGNS.cut} on={cut} keys="Alt + drag" tip="Take away" go={() => pick({ cut: !cut })}>Take away</Pick>
        </>
      )}
      {children}
    </Strip>
  )
}
const SIDE: Record<string, string> = { cliff: 'Cliff', peak: 'Mountain', soft: 'Slope', round: 'Round', wall: 'Wall' }
