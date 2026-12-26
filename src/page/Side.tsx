import { inside } from '../blocks/draw/lines.ts'
import type { PointerEvent as Mouse } from 'react'
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Board, Spot } from '../blocks/boards.ts'
import { boardOf, colorsIn, groundOf, onGround, spotUnder, spotsOn, withBoard } from '../blocks/boards.ts'
import { cleanSheet, cutout, recut, uncut } from '../blocks/cutout.ts'
import { PAPER, atX, atY } from '../blocks/draw/space.ts'
import type { Hands } from '../blocks/hands.ts'
import { called } from '../blocks/groups.ts'
import { inserted } from '../blocks/order.ts'
import { isFloor } from '../blocks/plan.ts'
import { Btn, Frame, Line, Panel, Part, Zoom, says, typing, Field } from '../ui/pro.tsx'
import { Swatches } from './Swatches.tsx'
import { hexOf } from './swatches.ts'
import { PadView } from './padview.ts'
import { PENCIL, PaperTools, paperSays } from './Paper.tsx'
import './side.css'

/** what somebody draws on: a side of a thing, or the ground around a spot. block is a drawing that lies there already */
export type Onto = Spot | { x: number; y: number; h: number; block: number } | Sheet
/** a sheet of its own. what somebody draws on it stands on the island as a board, and block is one that stands there already */
interface Sheet { sheet: true; block: number; at: [number, number]; called?: string; /** how wide and high the frame on the island is, in steps. the sheet is exactly that */ size?: [number, number]; /** the line somebody pulled over the island. the thing starts with that shape */ outline?: [number, number][] }
/** so many cells a sheet has for a frame of that size */
const sheetFor = ([w, h]: [number, number]): [number, number] => { const k = Math.max(4, Math.min(16, 96 / Math.max(w, h))); return [Math.max(16, Math.round(w * k)), Math.max(16, Math.round(h * k))] }

const isSide = (o: Onto): o is Spot => 'id' in o, isSheet = (o: Onto): o is Sheet => 'sheet' in o
const SHORT: Record<string, string> = { 'left side': 'Left', front: 'Front', 'right side': 'Right', top: 'Top' }, ORDER = Object.keys(SHORT)

/** what somebody could draw on when these things are chosen: the side he clicked last, or the ground there */
export function ontoOf(hands: Hands): Onto | null {
  const { chosen, touched, drawing, plan } = hands, all = touched ? hands.at(...touched) : [], i = all.find((k) => chosen.includes(k)) ?? chosen[0], b = plan.blocks[i]
  if (!b) return null
  if (isFloor(b) || b.kind === 'patch') {
    const spot = touched && all[0] === i ? drawing.spotAt(...touched) : null, p = drawing.plates.find((q) => q.b.who === drawing.blocks[i]?.who), mine = b.kind === 'patch' && b.box ? b.box : null
    if (b.kind === 'patch' && !(b.box && b.art)) return null
    if (mine) { const x = (mine[0] + mine[2]) / 2, y = (mine[1] + mine[3]) / 2; return { x, y, h: b.h ?? drawing.floor(x, y) ?? 0, block: i } }
    if (!p) return null
    const mid = p.p.reduce(([x, y], q) => [x + q[0] / p.p.length, y + q[1] / p.p.length], [0, 0])
    return spot && Math.abs(spot.h - p.h) < 0.3 ? { x: spot.x, y: spot.y, h: p.h, block: -1 } : { x: mid[0], y: mid[1], h: p.h, block: -1 }
  }
  if (b.parts?.some((p) => p.painted)) return null
  if (uncut(b)) return { sheet: true, block: i, at: b.at! }
  return spotUnder(drawing, i, ...(all[0] === i && touched ? touched : ([] as unknown as [number, number])))
}

/** the button in the panel of a chosen thing. D does the same */
export function DrawOn({ hands }: { hands: Hands }) {
  const [on, set] = useState<Onto | null>(null), key = hands.chosen.slice(0, 4).map((i) => { const b = hands.plan.blocks[i]; return `${i}${b?.kind}${b?.hidden}${b?.parts?.map((p) => `${p.shape}${p.flat}`)}` }).join(), could = useMemo(() => !!ontoOf(hands), [hands, key]), go = () => set(ontoOf(hands))
  useEffect(() => {
    if (on || !could) return
    const press = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'd' || e.ctrlKey || e.metaKey || e.altKey || typing(e) || hands.busy || document.querySelector('.p-over, .over')) return
      e.preventDefault()
      go()
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [on, could, hands])
  if (!could && !on) return null
  return <><Btn className="draw-on" keys="D" pic={PENCIL} go={go}>Draw on it</Btn>{on && <Side hands={hands} onto={on} close={() => set(null)} />}</>
}

/** the side lies flat and big, and what somebody draws on it is on the island right away */
export function Side({ hands, onto, close }: { hands: Hands; onto: Onto; close: (again?: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), [at, open] = useState(onto), [pad, setPad] = useState<PadView | null>(null), [, again] = useReducer((n: number) => n + 1, 0), steps = useRef(0), last = useRef<PadView | null>(null), /** the number of a block that is only there because of the drawing */ loose = useRef(-1)
  const start = useMemo(() => colorsIn(hands.plan.blocks), [hands]), places = useRef<string[]>([])
  // a color keeps its place, so nobody has to look for it again after every line
  const stay = (all: string[]) => { for (const c of all) if (!places.current.includes(c) && places.current.length < 20) places.current.push(c); return places.current }
  const [word, setWord] = useState(isSheet(onto) ? onto.called ?? (onto.block >= 0 ? hands.plan.blocks[onto.block]?.name ?? '' : '') : ''), asks = isSheet(at), names = useRef<HTMLDivElement>(null), asked = useRef(false)
  const done = (again = false) => {
    last.current?.typed()
    // nothing goes on the island without a name, because the painter has to know what it is. he asks once
    if (asks && loose.current >= 0 && !word.trim() && !asked.current) { asked.current = true; names.current?.querySelector('input')?.focus(); names.current?.classList.add('asks'); return }
    if (asks && loose.current >= 0 && word.trim() && hands.plan.blocks[loose.current]?.name !== word.trim()) hands.call(loose.current, word.trim()), steps.current++
    hands.asOne(steps.current)
    if (loose.current >= 0) hands.choose([loose.current])
    close(again)
  }
  const finish = useRef(done)
  finish.current = done

  useEffect(() => {
    const { drawing, plan } = hands, board = isSide(at) ? boardOf(drawing, plan, at) : isSheet(at) ? ((at.block >= 0 && uncut(plan.blocks[at.block])) || cleanSheet(...(at.size ? sheetFor(at.size) : []))) : groundOf(drawing, at.x, at.y, at.h, at.block)
    if (!board) return close()
    loose.current = isSide(at) ? -1 : at.block
    const shape = isSheet(at) && at.block < 0 && !last.current ? at.outline : undefined
    if (shape) {
      for (let i = 0; i < board.cells.length; i++) if (inside(shape, ((i % board.w) + 0.5) / board.w, (Math.floor(i / board.w) + 0.5) / board.h)) board.cells[i] = 1
      board.colors = ['#e6c896']
    }
    const p = new PadView(canvas.current!, board), old = last.current, past: number[] = [], later: number[] = []
    let held = false
    if (old) Object.assign(p, { tool: old.tool, size: old.size, full: old.full, color: old.color })
    else p.color = board.colors[0] ?? hexOf(lightOf(board) < 0.42 ? 'white' : 'black')
    p.changed = again
    p.drew = (cells, colors, more, rough) => {
      // the whole ground takes longer than a side, so the island hears about it when the mouse goes up
      if (rough && !isSide(at)) return void (held = true)
      if (held) more = held = false
      const all = hands.plan.blocks
      if (!more) { steps.current++; later.length = 0; past.push(loose.current) }
      if (isSide(at)) return hands.draws(all.map((b, i) => (i === board.spot!.block ? withBoard(b, board, cells, colors) : b)), more, rough)
      const was = all[loose.current], { w, h } = board, made = !isSheet(at) ? onGround(board, cells, colors, was) : was ? recut(was, cells, w, h, colors, at.block < 0) : cutout(cells, w, h, colors, at.at, at.called, at.size ? w / at.size[0] : undefined)
      if (made && was) return hands.draws(all.map((b) => (b === was ? made : b)), more, rough)
      const next = made ? inserted(all, [made]) : all.filter((b) => b !== was)
      loose.current = made ? next.indexOf(made) : -1
      hands.draws(next, more, rough)
    }
    if (shape && board.cells.some((c) => c > 0)) p.drew(board.cells, board.colors, false, false)
    p.went = (way) => {
      const [from, to] = way === 'undo' ? [past, later] : [later, past]
      steps.current += way === 'undo' ? -1 : 1
      to.push(loose.current)
      loose.current = from.pop() ?? -1
      hands[way]()
    }
    last.current = p
    if (import.meta.env.DEV) (window as unknown as { pad: PadView }).pad = p
    setPad(p)
    p.whole()
    if (!isSide(at) && !isSheet(at) && p.zoom < 6) p.near(...(at.block < 0 ? [(at.x - board.ground!.x) * 8, (at.y - board.ground!.y) * 8] as const : middleOf(p)), 6)
    const el = canvas.current!, wheel = (e: WheelEvent) => { e.preventDefault(); p.wheel(e); again() }, size = new ResizeObserver(() => p.again())
    el.addEventListener('wheel', wheel, { passive: false })
    size.observe(el)
    again()
    return () => { p.stop(); el.removeEventListener('wheel', wheel); size.disconnect() }
  }, [at])

  useEffect(() => {
    document.body.classList.add('pad-open')
    const press = (e: KeyboardEvent) => {
      const p = last.current
      if (typing(e) || !p) return
      if (e.key === 'Tab' || /^F\d+$/.test(e.key) || ((e.ctrlKey || e.metaKey) && ['r', 's'].includes(e.key.toLowerCase()))) return
      e.stopImmediatePropagation()
      if (e.key === ' ' && !p.typing) { p.space = true; e.preventDefault(); return again() }
      if (p.key(e)) return e.preventDefault()
      if (e.key === 'Escape') { e.preventDefault(); finish.current(true) }
    }, lift = (e: KeyboardEvent) => { if (e.key === ' ' && last.current) { last.current.space = false; again() } }
    addEventListener('keydown', press, true)
    addEventListener('keyup', lift, true)
    return () => { document.body.classList.remove('pad-open'); removeEventListener('keydown', press, true); removeEventListener('keyup', lift, true) }
  }, [])

  const board = pad?.board, spot = board?.spot, name = !board ? '' : isSheet(at) ? word || 'Your picture' : spot && hands.plan.blocks[spot.block] ? called(hands.plan.blocks[spot.block]) : 'Ground', sides = useMemo(() => (spot ? spotsOn(hands.drawing, spot.block, spot.part).sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name)) : []), [board])
  const hold = (e: Mouse) => pad?.pointermove(e.nativeEvent), size = pad?.pulled, own = colorsIn(hands.plan.blocks), used = stay([...(pad?.colors ?? []), ...own, ...start])
  return createPortal(
    <div className="pad-over">
      <Frame className="pad" list={false} strip>
        <PaperTools pad={pad} again={again} />
        <div className={`p-view ${pad?.space || pad?.tool === 'text' ? pad.space ? 'grabs' : 'types' : ''}`}>
          <canvas ref={canvas} onPointerDown={(e) => pad?.pointerdown(e.nativeEvent)} onPointerMove={hold} onPointerUp={() => pad?.pointerup()} onPointerCancel={() => pad?.pointerup()} onPointerLeave={() => pad?.leave()} onContextMenu={(e) => e.preventDefault()} />
        </div>
        <Panel right title={<>{name}{board && spot && <em>{SHORT[board.name]}</em>}</>} foot={<div className="pad-foot"><Btn off={!pad || pad.empty} go={() => pad?.clear()}>Clear</Btn><Btn gold go={() => done()} tip="Back to the map" keys="Esc">Done</Btn></div>}>
          <Part><Peek hands={hands} pad={pad} block={spot?.block ?? (isSheet(at) ? loose.current : -1)} from={isSheet(at) ? at.at : null} go={(o) => { pad?.typed(); open(o) }} />{spot && <div className="pad-sides">{sides.map((s, i) => <Btn key={s.id} on={s.id === spot.id} go={() => { if (s.id !== spot.id) { pad?.typed(); open({ block: spot.block, part: s.part, id: s.id }) } }}>{SHORT[s.name]}{sides.findIndex((q) => q.name === s.name) < i ? ' 2' : ''}</Btn>)}</div>}</Part>
          {asks && <Part><div className="named pad-name" ref={names}><Field value={word} set={setWord} hint="What is it?" label="Name" /></div></Part>}
          <Part name="On this map"><div className="p-colors pad-own">{Array.from({ length: 20 }, (_, i) => used[i] ? <button key={i} type="button" className={pad?.color === used[i] ? 'on' : ''} aria-label={used[i]} style={{ background: used[i] }} onClick={() => pad?.dye(used[i])} /> : <i key={i} />)}</div></Part>
          <Part name="All colors"><Swatches hex now={pad?.color} set={(c) => pad?.dye(c)} /></Part>
        </Panel>
        <Line left={paperSays(pad)} middle={size ? `${size[0]} x ${size[1]}` : board ? `${board.w} x ${board.h}` : ''} right={<Zoom name="All of it" now={(pad?.zoom ?? 8) / 8} by={(way) => { pad?.zoomBy(way > 0 ? 1.25 : 0.8); again() }} all={() => { pad?.whole(); again() }} />} />
      </Frame>
    </div>,
    document.body,
  )
}

/** how light a side is, from 0 to 1 */
function lightOf({ back }: Board) {
  let sum = 0, n = 0
  for (let i = 0; i < back.length; i += 4) if (back[i + 3]) (sum += back[i] * 0.3 + back[i + 1] * 0.59 + back[i + 2] * 0.11), n++
  return n ? sum / n / 255 : 1
}
/** the middle of what's drawn already */
function middleOf({ cells, board: { w } }: PadView): [number, number] {
  let x = 0, y = 0, n = 0
  for (let i = 0; i < cells.length; i++) if (cells[i]) (x += i % w), (y += Math.floor(i / w)), n++
  return n ? [x / n, y / n] : [w / 2, w / 2]
}

const WIDE = 240, HIGH = 164
/** the thing the way it stands on the island. a click on another side of it goes there */
function Peek({ hands, pad, block, from, go }: { hands: Hands; pad: PadView | null; block: number; from: [number, number] | null; go: (to: Onto) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), view = useRef({ x: 0, y: 0, k: 1 }), { drawing } = hands
  useEffect(() => {
    if (!pad) return
    const { ground, w, h } = pad.board, ctx = canvas.current!.getContext('2d')!, dots = devicePixelRatio || 1, all = block >= 0 ? drawing.pieces.filter((p) => p.who === drawing.blocks[block]?.who).map((p) => p.s) : []
    let k = 2, x = 0, y = 0
    if (all.length) {
      const [s] = all, wide = s.x1 - s.x0 + 16, high = s.y1 - s.y0 + 16
      k = Math.max(1, Math.min(4, Math.floor(Math.min(WIDE / wide, HIGH / high))))
      ;[x, y] = [(s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2]
    } else if (from) [x, y] = [atX(...from), atY(...from, 2)]
    else if (ground) {
      const { width, height } = pad.canvas, [gx, gy] = pad.empty ? [(width / 2 - pad.x) / pad.zoom, (height / 2 - pad.y) / pad.zoom] : middleOf(pad), mx = ground.x + Math.max(0, Math.min(w, gx)) / 8, my = ground.y + Math.max(0, Math.min(h, gy)) / 8
      ;[x, y] = [atX(mx, my), atY(mx, my, ground.h)]
      k = 1
    }
    const W = Math.ceil(WIDE / k), H = Math.ceil(HIGH / k), x0 = Math.round(x - W / 2), y0 = Math.round(y - H / 2), pic = document.createElement('canvas'), image = new ImageData(W, H)
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const px = i + x0, py = j + y0; if (px < 0 || py < 0 || px >= PAPER.w || py >= PAPER.h) continue; const p = 4 * (py * PAPER.w + px), q = 4 * (j * W + i); for (let z = 0; z < 4; z++) image.data[q + z] = drawing.pixels[p + z] }
    pic.width = W
    pic.height = H
    pic.getContext('2d')!.putImageData(image, 0, 0)
    view.current = { x: x0, y: y0, k }
    canvas.current!.width = WIDE * dots
    canvas.current!.height = HIGH * dots
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(pic, 0, 0, W * k * dots, H * k * dots)
  }, [hands.plan, drawing, pad, block])
  const click = (e: Mouse) => {
    const r = canvas.current!.getBoundingClientRect(), { x, y, k } = view.current, px = x + (e.clientX - r.left) / k, py = y + (e.clientY - r.top) / k, [i] = hands.at(px, py), b = hands.plan.blocks[i]
    if (!b || isFloor(b) || !pad?.board.spot) return
    const to = b.kind === 'patch' ? null : spotUnder(drawing, i, px, py), now = pad.board.spot
    if (to && !(now && now.block === to.block && now.part === to.part && now.id === to.id)) go(to)
  }
  return <canvas className="pad-peek" ref={canvas} style={{ width: WIDE, height: HIGH }} onPointerDown={click} {...says({ tip: 'Click another side' })} />
}
