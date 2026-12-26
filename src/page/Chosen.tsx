import { NATURES, LIQUIDS, inNature } from '../blocks/nature.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { colorsOf } from '../blocks/dyes.ts'
import { THOR, only, type Which } from '../blocks/exact.ts'
import { oval } from '../blocks/draw/lines.ts'
import { called } from '../blocks/groups.ts'
import { cardOf } from '../blocks/painted.ts'
import type { Hands } from '../blocks/hands.ts'
import { LANDS, landOf } from '../blocks/lands/index.ts'
import { doing } from '../blocks/names.ts'
import type { Repeating } from '../blocks/repeat.ts'
import { sideOf } from '../blocks/pencil/land.ts'
import type { Block, Color, Part as Piece, Plan } from '../blocks/plan.ts'
import { NATURAL, isFloor, isThing, spotAt } from '../blocks/plan.ts'
import type { Setting } from '../blocks/settings.ts'
import { settingsOf } from '../blocks/settings.ts'
import { Btn, Field, NumberField, Part, Pick, Used, Yes, says, typing } from '../ui/pro.tsx'
import { Pic } from './Pic.tsx'
import { SIDES, sidePic } from './Row.tsx'
import { Swatches } from './Swatches.tsx'
import { SIGNS } from './icons.tsx'
import type { Ring } from './rings.ts'
import { offers } from './rings.ts'
import type { Stage } from './stage.ts'
import { Hangs } from './Hangs.tsx'
import { hexOf } from './swatches.ts'

interface Dye { name: string; now?: Color; set: (c: string) => void; grass?: boolean }

function dyesOf(hands: Hands, b: Block): Dye[] {
  const all = hands.chosen.map((i) => inNature(hands.plan.blocks[i], hands.plan))
  b = inNature(b, hands.plan)
  if (all.length > 1 || (b.parts?.length ?? 0) > 1) return colorsOf(all).slice(0, 8).map((c, i) => ({ name: `Color ${i + 1}`, now: c, set: (to) => hands.dye(c, to) }))
  if (b.kind === 'model' && b.parts?.length) {
    const [p] = b.parts, dye = (more: Partial<Piece>) => hands.set({ parts: [{ ...p, ...more }] })
    // the same color once more takes the stripes away
    return [{ name: 'Color', now: p.color ?? b.color, set: (color) => dye({ color }) }, ...(p.flat ? [{ name: 'Edge', now: p.cap ?? p.color, set: (cap: string) => dye({ cap }) }] : []), ...(p.shape && !p.line ? [{ name: 'Stripes', now: p.ribs, set: (ribs: string) => dye({ ribs: ribs === p.ribs ? undefined : ribs }) }] : [])]
  }
  return settingsOf(b).filter((s) => s.as === 'color' || (s.key === 'top' && NATURAL.includes(b.kind))).map((s) => ({ name: s.name, now: (b[s.key] ?? s.usual ?? 'grass') as Color, set: (c) => hands.set({ [s.key]: c === 'grass' && s.key === 'top' ? undefined : c }), ...(s.key === 'top' && NATURAL.includes(b.kind) ? { grass: true } : {}) }))
}

/** which color it is, and all of them under it. nothing in here moves, whatever is chosen */
function Dyes({ dyes }: { dyes: Dye[] }) {
  const [k, pick] = useState(0), d = dyes[Math.min(k, dyes.length - 1)]
  return (
    <Part className="colors">
      <div className="dyes">{dyes.map((q, i) => <button key={q.name} type="button" className={q === d ? 'on' : ''} aria-label={q.name} onClick={() => pick(i)} {...says({ tip: dyes.length > 3 ? q.name : undefined })}><i style={q.now ? { background: hexOf(q.now) } : undefined} />{dyes.length > 3 ? '' : q.name}</button>)}</div>
      {d ? <Swatches now={d.now} set={d.set} grass={d.grass} /> : <span className="none">No colors</span>}
    </Part>
  )
}

/** a painted picture in shades of one color, so a skull, its ribs and a tail can be one whale. it can always have its own ones again */
function Shades({ hands }: { hands: Hands }) {
  const all = hands.chosen.map((i) => cardOf(hands.plan.blocks[i])!), now = all.every((p) => String(p.dyed) === String(all[0].dyed)) ? all[0].dyed : null
  return (
    <Part className="colors shades">
      <Btn on={now === undefined} go={() => hands.dyeCards(null)}>Its own colors</Btn>
      <Swatches now={now ?? null} set={(c) => hands.dyeCards(c)} />
    </Part>
  )
}

const SAID: Record<string, string> = { ...Object.fromEntries(Object.entries(LIQUIDS).map(([k, q]) => [k, q.name])), x: 'Right', y: 'Left', null: 'None', gable: 'Pointed', hip: 'Tent', 'stripes y': 'Stripes' }, word = (v: unknown) => SAID[String(v)] ?? String(v)[0].toUpperCase() + String(v).slice(1)
/** lengths are in Thors here too, and how many of something is just a number */
const LONG = ['wide', 'gate', 'rise', 'long', 'up', 'sag', 'slab', 'gap', 'h2'], TENTH = ['lean', 'arch']
function Setting_({ s, b, set }: { s: Setting; b: Block; set: (v: unknown) => void }) {
  const v = b[s.key] ?? s.usual, words = s.words ?? []
  if (s.as === 'yes') return <Yes name={s.name} on={!!v} set={set} />
  const by = LONG.includes(s.key) ? THOR : 1
  return (
    <div className={s.as === 'words' ? 'setting tall' : 'setting'}>
      <span>{s.name}</span>
      {s.as === 'words'
        ? <div className="p-words" role="radiogroup" aria-label={s.name}>{words.map((w) => <button key={String(w)} type="button" role="radio" aria-checked={w === v || (typeof v === 'string' && w === v.split(' ')[0])} className={w === v || (typeof v === 'string' && w === v.split(' ')[0]) ? 'on' : ''} onClick={() => set(w)}>{word(w)}</button>)}</div>
        : <NumberField name="" tip={s.name} value={Number(v ?? 0) / by} min={0} step={TENTH.includes(s.key) ? 0.1 : by > 1 ? 0.25 : 1} set={(n, live) => live || set(Math.round(n * by * 100) / 100)} />}
    </div>
  )
}

/** where it is and how big, in Thors. they are always the same boxes in the same order, and one of them only ever changes itself */
function Exact({ stage }: { stage: Stage }) {
  const { hands } = stage, box = useRef<HTMLDivElement>(null), many = hands.things().length > 1, [alone, setAlone] = useState(false), each = many && alone, n = hands.numbers(each)!, held = hands.chosen.some((i) => hands.plan.blocks[i].locked)
  // while somebody pulls on it only the numbers change, so nothing else on the page has to wait for that
  useEffect(() => {
    stage.pulled = () => {
      const now = hands.numbers(each)
      if (now) for (const f of box.current?.querySelectorAll('input') ?? []) { const v = now[f.name as Which]; f.value = v === null || v === undefined || Number.isNaN(v) ? '' : String(Math.round(v * 100) / 100) }
    }
    return () => { stage.pulled = () => {} }
  }, [stage, each])
  const one = (key: Which, name: string, tip: string, more: { step?: number; min?: number; max?: number } = {}) => <NumberField key={key} name={name} tip={tip} value={n[key] === null || Number.isNaN(n[key]) ? null : n[key]} off={held || n[key] === null} step={0.25} round={100} {...more} set={(v, live) => hands.setNumber(key, v, live, each)} />
  return (
    <Part>
      <div ref={box} className="p-exact">
        <div className="p-three">{one('x', 'x', 'Down to the right')}{one('y', 'y', 'Down to the left')}{one('up', 'up', 'From the water up', { min: -30, max: 40 })}</div>
        <div className="p-three" onPointerEnter={() => stage.beside(true)} onPointerLeave={() => stage.beside(false)}>{one('wide', 'wide', '1 is as big as Thor', { min: 0.05, max: 40 })}{one('deep', 'deep', '1 is as big as Thor', { min: 0.05, max: 40 })}{one('high', 'high', '1 is as tall as Thor', { min: 0.05, max: 40 })}</div>
        <div className="p-three">{one('turn', 'turn', 'Turned, in degrees', { step: 15, min: -360, max: 360 })}{one('tilt', 'tilt', 'One end up, in degrees', { step: 5, min: -180, max: 180 })}{one('roll', 'roll', 'One side up, in degrees', { step: 5, min: -180, max: 180 })}</div>
        <div className="p-three">{one('top', 'top', '0 is a point, 100 is flat', { step: 10, min: 0, max: 300 })}{many && <Btn on={!alone} tip="Turned and sized as one thing" go={() => setAlone(false)}>Together</Btn>}{many && <Btn on={alone} tip="Every one round its own middle" go={() => setAlone(true)}>Each</Btn>}</div>
      </div>
    </Part>
  )
}

/** what Thor does with it. it's always exactly one of them */
function Meets({ hands }: { hands: Hands }) {
  const all = hands.chosen.map((i) => hands.plan.blocks[i])
  if (!all.every((b) => isThing(b) && !b.hole)) return null
  const card = all.every((b) => !!cardOf(b)), what = (b: Block) => (b.through ? 'through' : b.walk ? 'on' : b.solid === false ? 'past' : 'into'), now = all.every((b) => what(b) === what(all[0])) ? what(all[0]) : '', flat = all.every((b) => b.kind === 'model')
  const set = (to: string) => hands.set({ walk: to === 'on' || undefined, solid: to === 'past' ? false : undefined, ...(card && { through: to === 'through' || undefined }) })
  return <Part name="Thor"><div className="p-words" role="radiogroup" aria-label="Thor">{[['into', 'Bumps into it'], ...(flat && !card ? [['on', 'Walks on it']] : []), ['past', 'Walks past'], ...(card ? [['through', 'Walks through']] : [])].map(([k, name]) => <button key={k} type="button" role="radio" aria-checked={now === k} className={now === k ? 'on' : ''} onClick={() => set(k)}>{name}</button>)}</div></Part>
}

/** the answers of the idea that nobody has drawn yet. one click says that this is it */
function This({ stage }: { stage: Stage }) {
  const { hands } = stage, open = stage.ideas().filter((q) => !q.done && (q.r.kind === 'big' || q.r.kind === 'true')).slice(0, 4)
  if (!open.length || !hands.chosen.every((i) => isThing(hands.plan.blocks[i]))) return null
  return <Part name="Is it one of these?"><div className="p-words tall">{open.map(({ r }) => <button key={r.id} type="button" onClick={() => hands.answers(r.says)}>{r.short || r.says}</button>)}</div></Part>
}

/** one of the places of the game */
export function Place({ stage, name }: { stage: Stage; name: string }) {
  const { hands } = stage, s = hands.plan.spots?.[name], p = s && spotAt(s), t = (v: number) => Math.round((v / THOR) * 100) / 100
  if (!p) return null
  return (
    <>
      <Part>
        <div className="p-three"><NumberField name="x" tip="Down to the right" value={t(p[0])} step={0.25} round={100} set={(v, live) => live || stage.movePlace(name, v * THOR, p[1])} /><NumberField name="y" tip="Down to the left" value={t(p[1])} step={0.25} round={100} set={(v, live) => live || stage.movePlace(name, p[0], v * THOR)} /></div>
      </Part>
      <div className="p-acts"><Btn quiet pic={SIGNS.remove} tip="Take it off the map" go={() => { const { [name]: _gone, ...spots } = hands.plan.spots ?? {}; stage.place = null; hands.replan({ ...hands.plan, spots }) }}>Delete</Btn></div>
    </>
  )
}

/** the name, and under it the answers of the idea that this could be. they lie over the rest, so nothing moves */
function Name({ value, set, could, answer }: { value: string; set: (v: string) => void; could: Ring[]; answer: (r: Ring) => void }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null)
  return (
    <div className="named" ref={box} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      <Field value={value} set={set} hint="What is it?" label="Name" />
      {open && could.length > 0 && <div className="answers">{could.map((r) => <button key={r.id} type="button" tabIndex={-1} onPointerDown={(e) => { e.preventDefault(); answer(r); (document.activeElement as HTMLElement | null)?.blur() }}>{r.says}</button>)}</div>}
    </div>
  )
}

/** what the note says after something got deleted */
export const goneIs = (b: Block) => `${doing(called(b), 'is', 'are')} gone.`

/** what somebody can change about the things that are chosen. `gone` hears what was thrown away, and `keep` puts it on the shelf */
export function Chosen({ stage, keep, gone, children }: { stage: Stage; keep: (name: string, blocks: Block[]) => void; gone: (what: string) => void; children?: ReactNode }) {
  const { hands } = stage, { plan, chosen, group } = hands, [i] = chosen, many = chosen.length > 1, b = plan.blocks[i]
  // Thor goes away with the numbers
  useEffect(() => () => stage.beside(false), [stage])
  // what was chosen when Repeat opened. the copies get chosen too, and the panel would start over with every one of them
  const before = useRef('')
  if (!hands.circle && !stage.repeats) before.current = chosen.join()
  if (!b) return null
  const one = many ? null : only(b), rows = settingsOf(b).filter((s) => s.as !== 'color' && s.key !== 'solid' && !(s.key === 'walk' && isThing(b)) && chosen.every((k) => settingsOf(plan.blocks[k]).some((q) => q.key === s.key && q.as === s.as))), name = group ? (/^(Thing|Group)( \d+)?$/.test(plan.groups![group].name) ? '' : plan.groups![group].name) : many ? '' : b.name ?? '', could = offers(many ? { ...b, name: name || undefined } : b, stage.view.rings)
  const call = (v: string, answers?: string) => { if (group) hands.call(group, v, answers); else if (many) hands.toGroup(v.trim() || undefined, answers); else hands.call(i, v, answers) }
  const remove = () => {
    const n = plan.blocks.length, what = many ? `${name || 'All of that'} is gone.` : goneIs(b)
    hands.remove()
    if (hands.plan.blocks.length < n) gone(what)
  }
  const side = (to: (typeof SIDES)[number][1]) => {
    // another edge never changes a color
    if (to === sideOf(b)) return
    const { side: _s, rock, wall, top, ...rest } = b, high = ['hill', 'ledge', 'plaza'].includes(b.kind), usual = top === (high ? 'cream' : 'stone') ? undefined : top
    hands.all(plan.blocks.map((q, k) => (k !== i ? q : to === 'wall' ? { ...rest, kind: high ? 'plaza' : 'quay', top: top ?? (high ? 'cream' : 'stone'), ...(rock ?? wall ? { wall: rock ?? wall } : {}), ...(b.shape ? { soft: b.soft ?? true } : {}), walk: b.walk } as Block : { ...rest, kind: NATURAL.includes(b.kind) ? b.kind : high ? 'hill' : 'land', ...(NATURAL.includes(b.kind) ? (top ? { top } : {}) : usual ? { top: usual } : {}), ...(rock ?? wall ? { rock: rock ?? wall } : {}), ...(to ? { side: to } : {}) } as Block)))
    hands.choose([i])
  }
  const piece = (more: Partial<Piece>) => hands.set({ parts: [{ ...one!, ...more }] })
  return (
    <>
      <Part className="head"><i className="p-pic"><Pic blocks={chosen.map((k) => plan.blocks[k])} /></i><Name key={group ?? i} value={name} set={(v) => call(v)} could={could} answer={(r) => call(r.says, r.says)} /></Part>
      <This stage={stage} />
      <Exact stage={stage} />
      {!cardOf(b) && <Dyes key={many ? 'many' : `colors ${i}`} dyes={dyesOf(hands, b)} />}
      {hands.chosen.every((k) => cardOf(hands.plan.blocks[k])) && <Shades hands={hands} />}
      {/* DRAW ON IT: page/Side.tsx comes in here, right under the colors */}
      {children}
      {!many && b.kind === 'land' && !plan.blocks.some((q) => q.kind === 'hill') && <Part><Btn tip="Rock along the back of it" go={() => hands.raise()}>Raise the back</Btn></Part>}
      {!many && isFloor(b) && <Part><div className="p-two">{SIDES.filter(([n]) => n !== 'peak' || b.kind !== 'land').map(([n, to, tip]) => <Pick key={n} pic={sidePic(n)} tip={tip} on={sideOf(b) === to} go={() => side(to)}>{SIDE[n]}</Pick>)}</div></Part>}
      <Meets hands={hands} />
      {(rows.length > 0 || one) && (
        <Part className="settings">
          {rows.map((s) => <Setting_ key={s.key} s={s} b={b} set={(v) => hands.set({ [s.key]: v })} />)}
          {one && !one.painted && <Yes name="It shines" on={!!one.lit} set={(on) => piece({ lit: on || undefined })} />}
          <Hangs hands={hands} />
          {one?.line && !one.painted && <Yes name="It lies down" on={!!one.lies} set={(on) => piece({ lies: on || undefined, tilt: undefined, size: [one.size![0], one.size![2], one.size![1]] })} />}
          {one?.shape === 'drawn' && !one.painted && <Yes name="Flat like a board" on={!!one.flat} set={(on) => piece({ flat: on || undefined })} />}
        </Part>
      )}
      {hands.things().length > 1 && <Part name="Line up"><div className="p-three"><Btn tip="One row, down to the right" go={() => hands.lineUp('x')}>Row \</Btn><Btn tip="One row, down to the left" go={() => hands.lineUp('y')}>Row /</Btn><Btn tip="The same way between them" off={hands.things().length < 3} go={() => hands.spaceOut()}>Space</Btn><Btn go={() => hands.lineUpTo('left')}>Left</Btn><Btn go={() => hands.lineUpTo('middle')}>Middle</Btn><Btn go={() => hands.lineUpTo('right')}>Right</Btn><Btn tip="All of them stand as high" go={() => hands.lineUpTo('feet')}>Feet</Btn><Btn tip="All of them end as high" go={() => hands.lineUpTo('tops')}>Tops</Btn><Btn tip="Their middles are as high" go={() => hands.lineUpTo('hearts')}>Hearts</Btn></div></Part>}
      <Mirrors hands={hands} />
      {chosen.some((k) => isThing(plan.blocks[k]) || isFloor(plan.blocks[k])) && <Repeat key={before.current} stage={stage} />}
      <div className="p-acts">
        <Btn quiet pic={SIGNS.copy} tip="Another one" keys="Ctrl D" go={() => (hands.copy(), hands.paste())}>Copy</Btn>
        <Btn quiet pic={SIGNS.turn} tip="A quarter further" keys="R" go={() => hands.turn()}>Turn</Btn>
        {group ? <Btn quiet pic={SIGNS.ungroup} tip="Into its pieces" keys="Ctrl Shift G" go={() => hands.ungroup()}>Ungroup</Btn> : !many && (b.parts?.length ?? 0) > 1 ? <Btn quiet pic={SIGNS.apart} tip="Into its pieces" go={() => hands.split()}>Apart</Btn> : <Btn quiet pic={SIGNS.group} tip="Make one thing out of them" keys="Ctrl G" off={!many} go={() => hands.toGroup()}>Group</Btn>}
        <Btn quiet pic={SIGNS.keep} tip="Put it in Mine, for other maps" go={() => keep(name.trim() || called(b), chosen.map((k) => { const { group: _g, ...q } = plan.blocks[k]; return q }))}>Keep</Btn>
        <Btn quiet pic={SIGNS.remove} tip="Delete" keys="Del" go={remove}>Delete</Btn>
      </div>
    </>
  )
}
const SIDE: Record<string, string> = { cliff: 'Cliff', peak: 'Mountain', soft: 'Slope', round: 'Round', wall: 'Wall' }

/** left and right, or along one side of the ground. with the check a second one comes on the other side */
function Mirrors({ hands }: { hands: Hands }) {
  const [copy, setCopy] = useState(!!hands.inside)
  return (
    <Part name="Mirror">
      <div className="p-three"><Btn tip="Left becomes right on the screen" keys={copy ? 'Shift M' : 'M'} go={() => hands.flip(copy)}>Screen</Btn><Btn tip="Along the row down to the right" go={() => hands.flip(copy, 'x')}>Row \</Btn><Btn tip="Along the row down to the left" go={() => hands.flip(copy, 'y')}>Row /</Btn></div>
      <Yes name="Make a second one" on={copy} set={setCopy} />
    </Part>
  )
}

/** more of the same. all of them are on the island while somebody still changes the numbers */
function Repeat({ stage }: { stage: Stage }) {
  const { hands } = stage, [now, put] = useState<Repeating | null>(null), ref = useRef(now)
  const set = (more: Partial<Repeating> | null) => { const next = more && { ...(ref.current ?? hands.repeating()), ...more }; ref.current = next; stage.repeats = !!next; stage.middled = next ? (m) => set(m) : null; hands.tries(next); put(next) }
  // whoever does something else instead doesn't want them
  useEffect(() => () => { if (ref.current) { ref.current = null; stage.repeats = false; stage.middled = null; hands.tries(null) } }, [])
  // enter makes them wherever the mouse just was
  const makes = useRef(() => {})
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && ref.current && !typing(e) && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); e.stopImmediatePropagation(); makes.current() } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [])
  if (!now) return <Part><Btn tip="A row, a circle, a wheel or stairs of them" go={() => set({})}>Repeat</Btn></Part>
  const one = (key: 'many' | 'x' | 'y' | 'up' | 'turn' | 'size' | 'cx' | 'cy' | 'cz', name: string, tip: string, step: number, min: number, max: number) => <NumberField key={key} name={name} tip={tip} value={now[key]} step={step} min={min} max={max} round={100} set={(v) => set({ [key]: v })} />
  const make = () => { const o = ref.current; ref.current = null; stage.repeats = false; stage.middled = null; if (o) hands.repeat(o); put(null) }, round = now.way !== 'row', stands = now.way === 'x' || now.way === 'y'
  makes.current = make
  return (
    <Part name="Repeat">
      <form onSubmit={(e) => { e.preventDefault(); make() }} onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.target.blur(); e.preventDefault(); requestAnimationFrame(make) } }}>
        <div className="p-three" onClick={() => (document.activeElement as HTMLElement | null)?.blur()}><Btn on={!round} go={() => set({ way: 'row' })}>Row</Btn><Btn on={now.way === 'flat'} go={() => set({ way: 'flat', turns: true })}>Circle</Btn><Btn on={stands} tip="A circle that stands up. Once more for the other side" go={() => set({ way: now.way === 'x' ? 'y' : 'x' })}>Wheel</Btn></div>
        <div className="p-three">{one('many', 'many', 'How many in the end', 1, 2, 60)}{round ? <>{one('cx', 'x', 'The middle. Drag it on the map', 0.25, -40, 40)}{one('cy', 'y', 'The middle. Drag it on the map', 0.25, -40, 40)}</> : <>{one('x', 'x', 'How far, down to the right', 0.25, -20, 20)}{one('y', 'y', 'How far, down to the left', 0.25, -20, 20)}</>}</div>
        <div className="p-three">{stands ? one('cz', 'up', 'How high the middle is', 0.25, -5, 40) : one('up', 'up', 'Each one so much higher', 0.25, -10, 10)}{!round && one('turn', 'turn', 'Each one so much further round', 5, -180, 180)}{one('size', 'size', 'Each one so many percent of the last', 5, 20, 200)}</div>
        {round && <Yes name="They turn with it" on={now.turns} set={(turns) => set({ turns })} />}
        {!stands && <Yes name="All at one height" on={now.level} set={(level) => set({ level })} />}
        <div className="p-two"><Btn quiet go={() => set(null)}>Never mind</Btn><Btn go={make}>Make them</Btn></div>
      </form>
    </Part>
  )
}

/** a small island of each kind, to pick from */
const SAMPLE = (nature: string): Block[] => ([{ kind: 'land', shape: [[-4, -2], [-1, -4], [4, -3], [4, 2], [1, 4], [-4, 3]], h: 3 }, { kind: 'tree', at: [-1.5, -1], h: 4.5, of: NATURES[nature].tree }] as Block[]).map((b) => inNature(b, { nature } as Plan))
const SAMPLES = Object.fromEntries(Object.keys(NATURES).map((k) => [k, SAMPLE(k)]))
/** a small round line, and what it becomes as each kind of land. the pictures come out of the same functions as the island, so they show what somebody gets */
const LINE: Block = { kind: 'land', shape: oval(0, 0, 14, 14, 24), h: 2 }
const KINDS = new Map<string, Block[]>()
const kindOf = (id: string): Block[] => KINDS.get(id) ?? KINDS.set(id, landOf(id, LINE, {})).get(id)!
/** what the first line on the ocean becomes */
export const Lands = ({ stage }: { stage: Stage }) => (
  <div className="p-four natures">{LANDS.map((k) => <Pick key={k.id} pic={<Pic blocks={kindOf(k.id)} />} tip={k.tip} on={stage.picked.lands === k.id} go={() => stage.pick({ lands: k.id })}>{k.name}</Pick>)}</div>
)
/** what an island is made of. rock, ground, shore, trees and rivers come out of it */
export const Natures = ({ stage }: { stage: Stage }) => {
  const now = stage.hands.plan.nature ?? stage.guess
  return <div className="p-three natures">{Object.entries(NATURES).map(([k, n]) => <Pick key={k} pic={<Pic blocks={SAMPLES[k]} />} on={now === k} go={() => stage.hands.nature(k)}>{n.name}</Pick>)}</div>
}
const SHORE: Record<string, string> = { sand: 'Sand', rocks: 'Rocks', ice: 'Ice', none: 'None' }

/** the photo somebody draws after */
export function Photo({ stage }: { stage: Stage }) {
  const t = stage.view.trace!
  return (
    <>
      <Part>
        <div className="p-two"><NumberField name="wide" value={t.wide / 16} step={0.5} min={1} max={60} set={(v) => stage.photo({ wide: v * 16 })} /><NumberField name="seen" tip="How well it can be seen, in percent" value={Math.round(t.see * 100)} step={5} min={10} max={100} set={(v) => stage.photo({ see: v / 100 })} /></div>
        <Yes name="Over the map" on={t.over} set={(over) => stage.photo({ over })} />
      </Part>
      <div className="p-acts two"><Btn quiet go={() => stage.tracing(false)}>Done</Btn><Btn quiet pic={SIGNS.remove} go={() => stage.photo(null)}>Take it away</Btn></div>
    </>
  )
}

/** one number everywhere: it is over 100 exactly when it's too big */
export const percent = (part: number) => (part > 1 ? Math.max(101, Math.round(part * 100)) : Math.min(100, Math.floor(part * 100)))

/** nothing is chosen, so this is about the whole island: what the idea still needs, how big it is, and turning it */
export function Whole({ stage, fit }: { stage: Stage; fit: (way: 'all' | 'land') => void }) {
  const { hands } = stage, all = stage.ideas(), used = hands.used(), much = used.part > 1 ? Math.max(1.004, hands.tooMuch) : 1
  return (
    <>
      {all.length > 0 && (
        <Part name="From your idea" className="ideas">
          {all.map(({ r, at, done }) => (
            <div key={r.id} className={done ? 'wish done' : stage.naming?.id === r.id ? 'wish on' : 'wish'}>
              <button type="button" onClick={() => (at.length ? (hands.choose(at), stage.bring(at)) : done ? stage.atPlace(r.id) : r.kind === 'big' || r.kind === 'true' ? stage.names(r) : stage.start(r))} {...says({ tip: done ? 'Show it' : r.kind === 'big' || r.kind === 'true' ? 'It\'s there already? Press this, then click it' : 'Put it down' })}><i />{r.kind === 'dock' ? 'A dock' : r.kind === 'game' ? 'Where the game starts' : r.says}</button>
              {!done && <Btn quiet tip="Make it" go={() => stage.start(r)}>+</Btn>}
            </div>
          ))}
        </Part>
      )}
      <Part name="Made of"><Natures stage={stage} /></Part>
      {hands.plan.blocks.some(isFloor) && (
        <Part name="Shore">
          <div className="p-words">{Object.entries(SHORE).map(([k, name]) => <button key={k} type="button" className={hands.drawing.coast.of === k ? 'on' : ''} onClick={() => hands.shore({ of: k })}>{name}</button>)}</div>
          <h4>Comes by itself</h4>
          <div className="p-two yes">{([['trees', 'Trees'], ['plants', 'Plants'], ['stones', 'Stones'], ['lamps', 'Lamps']] as const).map(([k, name]) => <Yes key={k} name={name} on={hands.plan.edges !== 'bare' && hands.plan.grows?.[k] !== false} set={(on) => hands.comesUp(k, on)} />)}</div>
        </Part>
      )}
      {hands.plan.blocks.some(isFloor) && (
        <Part name="Light">
          <div className="p-words">{([['Golden hour', undefined], ['Evening', 'evening'], ['Night', 'night']] as const).map(([name, t]) => <button key={name} type="button" className={hands.plan.time === t ? 'on' : ''} onClick={() => hands.light(t)}>{name}</button>)}</div>
        </Part>
      )}
      {hands.plan.blocks.length > 0 && (
        <Part name="Size">
          <div className="sized"><Used part={used.part} near={used.near}>{percent(used.part)}%</Used></div>
          {much > 1 && <div className="p-two"><Btn tip="The edge comes in, and everything on it stays as big" go={() => fit('land')}>Less land</Btn><Btn tip="Everything gets smaller" go={() => fit('all')}>All of it, {Math.floor(99 / much)}%</Btn></div>}
        </Part>
      )}
    </>
  )
}
