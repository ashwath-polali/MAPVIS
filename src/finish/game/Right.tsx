import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Swatches } from '../../page/Swatches.tsx'
import { Btn, Field, Mini, NumberField, Panel, Part, Yes } from '../../ui/pro.tsx'
import { area, around, change, grouped, intoPlace, lineUp, outOfPlace, put, repeated, shift, spread, thingOf, turnedTo, typed, ungrouped, whatIs, type Again, type Now, type Side, type Size } from './edit.ts'
import { Jobs, OUT } from './Jobs.tsx'
import { Far, intoRow, Night, Shines } from './Light.tsx'
import { ends, heartsOf, pointsIn, starsOf } from './playing.ts'
import { GAMES, sounds } from './ready.ts'
import { usesSpace, type Rules } from './jobs.ts'
import { base, called, floorOf, HIGH, LONGEST, lookOf, OFF, pieces, wideOf, type Card, type Grid, type Kept, type Thing } from './kept.ts'
import { Small } from './Left.tsx'
import { Pop } from './Pickers.tsx'
import { movesOf, tintsOf, type Pictures, type Tint } from './pictures.ts'
import { SPEED } from './walk.ts'

/** the same colors as on Build */
export const Colors = ({ now, set }: { now?: string; set: (c: string) => void }) => <Swatches hex now={now} set={(c) => set(c)} />
/** a few choices next to each other, and one of them is on */
export function Choice<T extends string | number>({ all, now, set, off }: { all: [T, string, string?][]; now: T | null; set: (v: T) => void; off?: boolean }) {
  return <div className="gp-choice">{all.map(([v, name, tip]) => <button key={v} type="button" className={v === now ? 'on' : ''} aria-pressed={v === now} disabled={off} data-tip={tip} onClick={() => set(v)}>{name}</button>)}</div>
}

type Props = {
  now: Now
  picked: string[]
  may: boolean
  painted: boolean
  art: Record<string, unknown>
  files: Parameters<typeof movesOf>[0]
  pics: Pictures
  tick: number
  size: Size
  natural: (t: Thing) => { w: number; h: number } | null
  /** same is the number somebody is still pulling at, so all of it is one step back */
  keep: (n: Now, same?: string) => void
  pick: (ids: string[]) => void
  look: (id: string, at: DOMRect) => void
  /** opens the paper to draw one of them */
  draw: (id: string) => void
  /** what somebody wrote about his game on the Idea page */
  idea: string
  paint: () => void
  /** which place it is, for the panel of the place */
  which: ReactNode
  naming: number
  /** a color of its picture turns into another one */
  tint: (id: string, from: Tint, to: string) => void
  /** plays a kind of game on the stage while somebody points at it, and puts it there for good */
  show: (kind: string | null) => void
  begin: (kind: string) => void
  /** copies nobody made yet, only to look at */
  ghosts: (n: Now | null) => void
}

const KIND: Record<string, string> = { thor: 'Thor', who: 'Somebody', box: 'Box', words: 'Words', button: 'Button', bar: 'Bar', rope: 'Line', light: 'Light', thing: 'Something' }
/** what's chosen, and every number of it */
export function Right(p: Props) {
  // which new one got its name last, so the field only takes the keys once
  const { now, picked, may, keep } = p, named = useRef(0), one = picked.length === 1 ? picked[0] : null, t = one ? thingOf(now, one) : undefined
  let what: ReactNode = null
  if (picked.length > 1) what = <Several {...p} />
  else if (one === 'place') what = <ThePlace {...p} />
  else if (one && whatIs(one) !== 'thing') what = <Flat {...p} id={one} />
  else if (t) what = <One key={t.id} {...p} t={t} named={named} />
  const title = picked.length > 1 ? `${picked.length} chosen` : one === 'place' ? 'The place' : one === 'floor' ? 'The floor' : one && whatIs(one) === 'wall' ? 'A wall' : one && whatIs(one) === 'piece' ? 'Part of the place' : t ? KIND[t.kind] ?? 'Something' : 'The game'
  if (!picked.length && now.kept.card) return <Panel right title="The game"><TheCard card={now.kept.card} /></Panel>
  if (!picked.length) what = <TheGame now={now} keep={keep} idea={p.idea} show={p.show} begin={p.begin} />
  return <Panel right title={title}><fieldset className="gp-set" disabled={!may}>{what}</fieldset></Panel>
}

const KEYS: Record<string, string> = { arrows: 'Arrows', space: 'Space', mouse: 'Mouse', enter: 'Enter' }
/** a game that's made in code says here what it's about, the same as on its card in the game */
const TheCard = ({ card: { title, how, keys, goals, school } }: { card: Card }) => (
  <div className="gp-about">
    <h2>{title}</h2>
    <p>{how}</p>
    {keys.length > 0 && <Part name="Keys"><dl>{keys.map(([key, does]) => <div key={key + does}><dt>{KEYS[key] ?? key.replace(/^./, (c) => c.toUpperCase())}</dt><dd>{does}</dd></div>)}</dl></Part>}
    {goals.length > 0 && <Part name="Stars"><ul>{goals.map((g, i) => <li key={i}><span className="gp-stars" aria-label={i ? `${i + 1} stars` : '1 star'}>{goals.map((_, n) => <i key={n} className={n <= i ? 'on' : ''} />)}</span><span>{typeof g === 'number' ? `${g.toLocaleString('en-US')} points` : g}</span></li>)}</ul></Part>}
    {school && <Part name="About the school"><p>{school}</p>{/\{[\w ]+\}/.test(school) && <p className="dim">The game knows this year's words for what's in {'{ }'}.</p>}</Part>}
  </div>
)

const live = (key: string, on: boolean) => (on ? key : `${key} done`)

function One({ now, t, may, keep, art, files, pics, tick, size, natural, look, draw, pick, naming, named, tint, ghosts, painted }: Props & { t: Thing; named: { current: number } }) {
  const { w, h } = size(t), real = natural(t), set = (more: Partial<Thing>, key?: string) => keep(change(now, [t.id], more), key), num = (key: string, on: boolean) => live(`${t.id} ${key}`, on), shown = lookOf(t, art), moves = movesOf(files, shown), text = t.kind === 'words' || t.kind === 'button', rope = t.kind === 'rope', bar = t.kind === 'bar', light = t.kind === 'light', mid = light ? t.h / 2 : 0, ties = (t.tied ?? []).filter(Boolean).map((id) => thingOf(now, id)?.name).filter(Boolean)
  const wide = (v: number, on: boolean) => set(real ? { scale: Math.max(0.05, Math.round((v / real.w) * 100) / 100) } : { w: v }, num('w', on)), high = (v: number, on: boolean) => set(real ? { scale: Math.max(0.05, Math.round((v / real.h) * 100) / 100) } : { h: v }, num('h', on))
  return <>
    <Part name={t.kind === 'thor' ? undefined : 'Name'}>
      {t.kind === 'thor' ? <span className="gp-who"><Small pics={pics} thing={t} art={art} size={32} tick={tick} />Thor</span> : <Naming key={naming} on={text ? 0 : naming} named={named} value={t.name} set={(name) => set({ name }, undefined)} />}
    </Part>
    {text && <Part name="What it says"><Says key={`${t.id} ${naming}`} on={naming} named={named} value={t.text ?? t.name} set={(text) => set({ text, ...follows(now, t, text) }, `${t.id} text`)} /></Part>}
    <Part>
      <div className="p-two">
        <NumberField name="x" tip="Across, to its middle" value={t.x} step={1} per={2} set={(x, on) => keep(shift(now, [t.id], x - t.x, 0), num('x', on))} />
        <NumberField name="y" tip={light ? 'Down, to its middle' : 'Down, to its feet'} value={t.y - mid} step={1} per={2} set={(y, on) => keep(shift(now, [t.id], 0, y + mid - t.y), num('y', on))} />
        {rope && <><NumberField name="thick" value={t.w} step={1} min={1} max={40} per={6} set={(w, on) => set({ w }, num('w', on))} /><NumberField name="hangs" tip="How far its middle hangs down" value={t.sag ?? 0} step={2} min={-300} max={300} per={2} set={(v, on) => set({ sag: v || undefined }, num('sag', on))} /></>}
        {!text && !rope && !light && t.kind !== 'thor' && <>
          <NumberField name="wide" value={Math.round(w)} step={1} min={2} max={1280} per={2} set={wide} />
          <NumberField name="high" value={Math.round(h)} step={1} min={2} max={600} per={2} set={high} />
        </>}
        {t.kind === 'thor' ? <NumberField name="fast" tip="How far he goes in a second" value={t.speed ?? SPEED} step={10} min={10} max={900} set={(v, on) => set({ speed: v === SPEED ? undefined : v }, num('speed', on))} />
          : t.kind !== 'button' && !bar && !rope && !light && <NumberField name="turn" value={t.angle ?? 0} step={5} min={-360} max={360} set={(v, on) => set({ angle: v || undefined }, num('angle', on))} />}
        {t.kind === 'words' && <><Choice all={[[1, 'S'], [2, 'M'], [3, 'L']]} now={t.size ?? 1} set={(size) => set({ size: size === 1 ? undefined : (size as 2 | 3) })} /><Yes name="On a plate" on={!!t.plate} set={(on) => set({ plate: on || undefined })} /></>}
        {real && <Btn off={(t.scale ?? 1) === 1} tip="As big as it was painted" go={() => set({ scale: undefined })}>1 : 1</Btn>}
      </div>
      {t.kind === 'thor' && (usesSpace(now.kept.things) ? null : <Yes name="Jumps with Space" on={!t.still} set={(on) => set({ still: on ? undefined : true })} />)}
      {t.kind === 'thor' && now.kept.grid && <Yes name="From square to square" on={!!t.squares} set={(on) => set({ squares: on || undefined })} />}
      {rope && (ties.length ? <Btn go={() => set({ tied: undefined })}>{`Untie from ${ties.join(' and ')}`}</Btn> : <span className="dim">Pull an end onto something to tie it</span>)}
    </Part>
    {!text && !bar && !rope && <Shines now={now} t={t} keep={keep} />}
    <Jobs now={now} all={[t]} keep={keep} art={art} pics={pics} tick={tick} />
    {(t.kind === 'box' || t.kind === 'who' || t.kind === 'thing') && <Part name="Picture">
      <button type="button" className="gp-look" data-tip="Another picture" onClick={(e) => look(t.id, e.currentTarget.getBoundingClientRect())}><Small pics={pics} thing={t} art={art} size={32} tick={tick} /><span>{shown ? shown.replaceAll(/[_-]/g, ' ') : 'Plain box'}</span></button>
      <Btn go={() => draw(t.id)}>{shown ? 'Draw on it' : 'Draw it'}</Btn>
      {t.kind === 'thing' && shown && !painted && !now.kept.scene && <Btn tip="Side by side, from one end to the other" go={() => { keep({ ...now, kept: { ...now.kept, ground: { look: shown, ...(t.scale && { scale: t.scale }) }, things: now.kept.things.filter((o) => o.kind !== 'thing' || base(o.name) !== base(t.name) || lookOf(o, art) !== shown) } }); pick(['place']) }}>All over the ground</Btn>}
      {(t.kind === 'thing' || t.kind === 'box') && shown && real && !now.kept.scene && (now.kept.long ?? 1) > 1 && <Btn tip="A row of it goes by slowly behind the game" go={() => { keep(intoRow(now, t, shown, real.h, (o) => o.kind === t.kind && base(o.name) === base(t.name) && lookOf(o, art) === shown)); pick(['place']) }}>Far away</Btn>}
      {shown && <Tints key={shown} pics={pics} kind={t.kind === 'who' ? 'who' : 'thing'} look={shown} set={(from, to) => tint(t.id, from, to)} tick={tick} />}
      {!shown && <Colors now={t.color} set={(color) => set({ color })} />}
      {shown && <Yes name="Looks the other way" on={!!t.flip} set={(on) => set({ flip: on || undefined })} />}
    </Part>}
    {(t.kind === 'words' || bar || rope) && <Part name="Color"><Colors now={t.color} set={(color) => set({ color })} /></Part>}
    {moves.length > 0 && <Part name="Plays"><Choice all={[['', 'nothing'], ...moves.map((m): [string, string] => [m, m.replaceAll('_', ' ')])]} now={t.move ?? ''} set={(m) => set({ move: m || undefined })} /></Part>}
    {t.kind !== 'thor' && may && <Repeat now={now} ids={[t.id]} wide={size(t).w} keep={keep} pick={pick} ghosts={ghosts} />}
    {!text && !bar && !light && t.kind !== 'thor' && <Part name="In front or behind">
      <Choice all={rope ? [['', 'Front', 'In front of everybody'], ['floor', 'Behind', 'Behind everybody']] : [['', 'By feet', 'Whoever is further down is in front'], ['air', 'Front', 'In front of everybody'], ['floor', 'Behind', 'Behind everybody']]} now={t.depth ?? ''} set={(d) => set({ depth: d === '' ? undefined : (d as Thing['depth']) })} />
      {t.kind === 'box' && !shown && may && !now.kept.scene && <Yes name="Part of the place" tip="Painted with it, and it never moves" on={false} set={() => { const n = intoPlace(now, t.id); keep(n.now); pick([n.id]) }} />}
      <Yes name="Not there at first" tip="Something else has to show it" on={!!t.later} set={(on) => set({ later: on || undefined })} />
    </Part>}
  </>
}
/** words and buttons are called what they say, until somebody gives them a name of their own */
function follows(now: Now, t: Thing, text: string): { name?: string } {
  const own = base(t.name), was = base((t.text ?? '').slice(0, 24))
  if (own !== base(t.kind) && own !== was) return {}
  return { name: called(text.slice(0, 24).trim() || t.kind, now.kept.things.filter((o) => o.id !== t.id).map((o) => o.name)) }
}
const Says = ({ on, named, value, set }: { on: number; named: { current: number }; value: string; set: (v: string) => void }) => {
  const [text, write] = useState(value)
  useEffect(() => write(value), [value])
  return <input className="p-field gp-name" value={text} aria-label="What it says" maxLength={120} spellCheck={false} ref={(el) => ready(el, on, named)} onChange={(e) => { write(e.target.value); set(e.target.value) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }} />
}
/** what somebody types right after putting something new in goes straight into its field */
const ready = (el: HTMLInputElement | null, on: number, named: { current: number }) => { if (el && on > named.current) { named.current = on; requestAnimationFrame(() => { el.focus(); el.select() }) } }
/** the name of a new one is chosen already, so somebody only has to type */
const Naming = ({ on, named, value, set }: { on: number; named: { current: number }; value: string; set: (v: string) => void }) => (
  <input className="p-field gp-name" defaultValue={value} key={value} aria-label="Name" maxLength={40} spellCheck={false} ref={(el) => ready(el, on, named)}
    onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== value) set(v); else e.target.value = value }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = value; e.currentTarget.blur() } }} />
)

/** the floor, a wall or a piece of the place: a corner and a size, the way the code has them */
function Flat({ now, id, keep, pick, painted }: Props & { id: string }) {
  const what = whatIs(id), a = area(now, id, () => ({ w: 0, h: 0 }))
  if (!a) return null
  // x and y are the middle of its lower edge, the same spot as for a thing
  const all = wideOf(now.kept), set = (more: Parameters<typeof typed>[2], key: string, on: boolean) => keep(put(now, id, typed(a, what, more, all)), live(`${id} ${key}`, on)), most = what === 'piece' ? {} : { x: { min: 2, max: all - 2 }, y: { min: 4, max: HIGH }, w: { max: Math.round(2 * Math.min(a.x + a.w / 2, all - a.x - a.w / 2)) }, h: { max: a.y + a.h } }, i = Number(id.slice(1)), piece = what === 'piece' ? now.place.shapes[i] : undefined
  const shape = (more: object) => keep({ ...now, place: { ...now.place, shapes: now.place.shapes.map((s, j) => (j === i ? { ...s, ...more } : s)) } })
  return <>
    {piece && <Part name="Name"><Field label="Name" hint="What is it?" value={piece.name ?? ''} set={(name) => shape({ name: name.trim().slice(0, 40) || undefined })} /></Part>}
    <Part>
      <div className="p-two">
        <NumberField name="x" tip="Across, to its middle" value={Math.round(a.x + a.w / 2)} step={1} {...most.x} per={2} set={(x, on) => set({ x }, 'x', on)} />
        <NumberField name="y" tip="Down, to its feet" value={a.y + a.h} step={1} {...most.y} per={2} set={(y, on) => set({ y }, 'y', on)} />
        <NumberField name="wide" value={a.w} step={1} min={4} {...most.w} per={2} set={(w, on) => set({ w }, 'w', on)} />
        <NumberField name="high" value={a.h} step={1} min={4} {...most.h} per={2} set={(h, on) => set({ h }, 'h', on)} />
        {piece && <NumberField name="turn" value={piece.turn ?? 0} step={5} min={-360} max={360} per={2} set={(v, on) => keep(turnedTo(now, id, v), live(`${id} turn`, on))} />}
      </div>
      {what === 'floor' && <Btn off={!now.kept.floor} go={() => keep({ ...now, kept: { ...now.kept, floor: null } })}>All of the ground</Btn>}
    </Part>
    {piece && <Part name="Color"><Colors now={piece.color} set={(color) => shape({ color })} /><Choice all={[['box', 'Box'], ['round', 'Round']]} now={piece.kind} set={(kind) => shape({ kind })} /></Part>}
    {piece && !painted && <Part><Yes name="Part of the place" tip="Painted with it, and it never moves" on set={() => { const n = outOfPlace(now, id); keep(n.now); pick([n.id]) }} /></Part>}
  </>
}

function ThePlace({ now, keep, painted, paint, which, pics, art, tick }: Props) {
  const { kept, place } = now, own = !kept.scene, set = (more: object, key?: string) => keep({ ...now, place: { ...place, ...more } }, key)
  return <>
    <Floors kept={kept} set={(k, key) => keep({ ...now, kept: k }, key)} />
    <Part name="Light"><Night now={now} keep={keep} /></Part>
    <Far now={now} keep={keep} painted={painted} pics={pics} art={art} tick={tick} />
    {which}
    {own && <>
      {!painted && <><Part name="Wall"><Colors now={place.wall} set={(wall) => set({ wall })} /></Part>
      <Part name="Ground">{kept.ground && <div className="gp-look gp-tile"><Small pics={pics} thing={{ id: '', name: kept.ground.look, kind: 'thing', look: kept.ground.look, x: 0, y: 0, w: 0, h: 0 }} art={art} size={32} tick={tick} /><span>{kept.ground.look.replaceAll(/[_-]/g, ' ')}</span><Mini pic={OUT} tip="Take it off the ground" go={() => { const { ground: _, ...rest } = kept; keep({ ...now, kept: rest }) }} /></div>}<Colors now={place.floor} set={(floor) => set({ floor })} /><NumberField name="starts at" value={place.line - OFF.y} step={1} min={0} max={290} per={2} set={(v, on) => set({ line: v + OFF.y }, live('line', on))} /></Part></>}
      <Part><span className="dim">{painted ? 'Painted' : 'Not painted yet'}</span><Btn go={paint}>{painted ? 'Paint it again' : 'Paint it'}</Btn></Part>
    </>}
  </>
}

/** how long the game is, and the squares on its floor */
function Floors({ kept, set }: { kept: Kept; set: (k: Kept, key?: string) => void }) {
  const g = kept.grid, one = (more: Partial<Grid>, key = '') => set({ ...kept, grid: { ...g!, ...more } }, key), bare = (k: 'grid' | 'long') => { const { [k]: _, ...rest } = kept; return rest as Kept }
  return <Part name="Size">
    <div className="p-two"><NumberField name="screens" tip="How many screens long it is. The view goes along with Thor" value={kept.long ?? 1} step={1} min={1} max={LONGEST} per={14} set={(n, on) => set(n > 1 ? { ...kept, long: n } : bare('long'), live('long', on))} /></div>
    <Yes name="Squares on the floor" tip="What falls and jumps keeps to them" on={!!g} set={(on) => set(on ? { ...kept, grid: { across: 8, down: 4 } } : { ...bare('grid'), things: kept.things.map(({ squares: _, ...t }) => t) })} />
    {g && <><div className="p-two"><NumberField name="across" value={g.across} step={1} min={1} max={40} per={8} set={(across, on) => one({ across }, live('across', on))} /><NumberField name="down" value={g.down} step={1} min={1} max={20} per={8} set={(down, on) => one({ down }, live('down', on))} /></div>
      <Yes name="Two colors, like a board" on={!!g.colors} set={(on) => one({ colors: on ? ['#efe6d2', '#343046'] : undefined })} />
      {g.colors && <Pair now={g.colors} set={(colors) => one({ colors })} />}</>}
  </Part>
}
function Pair({ now, set }: { now: [string, string]; set: (c: [string, string]) => void }) {
  const [on, turn] = useState(0)
  return <><div className="gp-tints">{now.map((c, i) => <button key={i} type="button" className={i === on ? 'on' : ''} aria-label={i ? 'Second color' : 'First color'} style={{ background: c }} onClick={() => turn(i)} />)}</div><Colors now={now[on]} set={(c) => set(on ? [now[0], c] : [c, now[1]])} /></>
}
/** the colors of a picture. one click on the coat and another color, and it's a coat in that color */
function Tints({ pics, kind, look, set, tick }: { pics: Pictures; kind: 'who' | 'thing'; look: string; set: (from: Tint, to: string) => void; tick: number }) {
  const pic = pics.of(kind, look)?.pic, all = useMemo(() => (pic instanceof HTMLCanvasElement ? tintsOf(pic) : []), [pic, tick]), [at, open] = useState<{ at: DOMRect; from: Tint } | null>(null)
  if (!all.length) return null
  return <><div className="gp-tints" aria-label="Its colors">{all.map((t) => <button key={t.key} type="button" data-tip="Another color" aria-label="Another color" style={{ background: t.color }} onClick={(e) => open({ at: e.currentTarget.getBoundingClientRect(), from: t })} />)}</div>
    {at && <Pop at={at.at} close={() => open(null)} wide={244} className="gp-sounds"><Colors now={at.from.color} set={(c) => { set(at.from, c); open(null) }} /></Pop>}</>
}
/** a row or a circle of the same, and all of them are there to look at before somebody makes them */
function Repeat({ now, ids, wide, keep, pick, ghosts }: { now: Now; ids: string[]; wide: number; keep: Props['keep']; pick: Props['pick']; ghosts: Props['ghosts'] }) {
  const [open, setOpen] = useState(false), step = Math.max(8, Math.round((wide + 8) / 4) * 4), [r, set] = useState<Again>({ many: 5, x: step, y: 0, circle: false, far: Math.max(40, step) }), made = open ? repeated(now, ids, r) : null
  useEffect(() => { ghosts(made?.now ?? null); return () => ghosts(null) }, [open, r, now])
  if (!open) return <Part><Btn tip="A row or a circle of them" go={() => setOpen(true)}>Repeat</Btn></Part>
  const make = () => { if (!made) return; keep(made.now); setOpen(false); pick([...ids, ...made.ids]) }, one = (key: 'many' | 'x' | 'y' | 'far', name: string, tip: string, by: number, min: number, max: number) => <NumberField name={name} tip={tip} value={r[key]} step={by} min={min} max={max} per={key === 'many' ? 8 : 2} set={(v) => set((o) => ({ ...o, [key]: v }))} />
  return <Part name="Repeat">
    <div className="p-two"><Btn on={!r.circle} go={() => set({ ...r, circle: false })}>Row</Btn><Btn on={r.circle} go={() => set({ ...r, circle: true })}>Circle</Btn></div>
    <div className="p-two">{one('many', 'many', 'How many in the end', 1, 2, 60)}{r.circle ? one('far', 'far', 'From the middle', 4, 4, 600) : <>{one('x', 'x', 'Across', 4, -640, 640)}{one('y', 'y', 'Down', 4, -300, 300)}</>}</div>
    <Btn go={make}>Make them</Btn>
  </Part>
}

function Several({ now, picked, keep, size, natural, art, pics, tick, pick, ghosts }: Props) {
  const line = (how: Side) => () => keep(lineUp(now, picked, how, size)), all = picked.map((id) => thingOf(now, id)).filter((t): t is Thing => !!t), boxes = all.filter((t) => t.kind === 'box'), few = picked.length < 3
  const areas = picked.flatMap((id) => { const a = area(now, id, size); return a ? [{ id, a }] : [] }), box = around(areas.map((o) => o.a)), one = (v: number[]) => (v.every((n) => Math.round(n) === Math.round(v[0])) ? Math.round(v[0]) : null), key = (k: string, on: boolean) => live(`many ${picked.length} ${k}`, on)
  const big = areas.filter(({ id }) => { const t = thingOf(now, id); return !t || t.kind === 'box' || t.kind === 'who' || t.kind === 'thing' })
  /** a number counts for every one of them, and each one stays on its own feet */
  const sizes = (v: number, way: 'w' | 'h', on: boolean) => keep(big.reduce((n, { id, a }) => { const t = thingOf(n, id), real = t && natural(t); return real ? change(n, [id], { scale: Math.max(0.05, Math.round((v / real[way]) * 100) / 100) }) : put(n, id, way === 'w' ? { ...a, x: a.x + (a.w - v) / 2, w: v } : { ...a, y: a.y + a.h - v, h: v }) }, now), key(way, on))
  const same = all.length === picked.length && all.every((t) => t.kind !== 'thor' && t.kind !== 'words' && t.kind !== 'button' && t.kind === all[0].kind), group = all[0]?.group && picked.every((id) => (thingOf(now, id) ?? now.kept.walls.find((w) => w.id === id))?.group === all[0].group)
  return <>
    <Part><div className="p-two">
      <NumberField name="x" tip="Across, to the middle of all of it" value={Math.round(box.x + box.w / 2)} step={1} per={2} set={(x, on) => keep(shift(now, picked, x - Math.round(box.x + box.w / 2), 0), key('x', on))} />
      <NumberField name="y" tip="Down, to the feet" value={Math.round(box.y + box.h)} step={1} per={2} set={(y, on) => keep(shift(now, picked, 0, y - Math.round(box.y + box.h)), key('y', on))} />
      {big.length > 0 && <><NumberField name="wide" tip="Every one of them" value={one(big.map((o) => o.a.w))} step={1} min={2} max={1280} per={2} set={(v, on) => sizes(v, 'w', on)} /><NumberField name="high" tip="Every one of them" value={one(big.map((o) => o.a.h))} step={1} min={2} max={600} per={2} set={(v, on) => sizes(v, 'h', on)} /></>}
      <Btn keys={group ? 'Ctrl Shift G' : 'Ctrl G'} go={() => keep(group ? ungrouped(now, picked) : grouped(now, picked))}>{group ? 'Ungroup' : 'Group'}</Btn>
    </div></Part>
    <Part name="Line up"><div className="p-three"><Btn go={line('left')}>Left</Btn><Btn go={line('center')}>Middle</Btn><Btn go={line('right')}>Right</Btn><Btn go={line('top')}>Tops</Btn><Btn go={line('middle')}>Middles</Btn><Btn go={line('bottom')}>Feet</Btn></div></Part>
    <Part name="Space"><div className="p-two"><Btn off={few} tip="The same room between them" go={() => keep(spread(now, picked, 'x', size))}>Across</Btn><Btn off={few} tip="The same room between them" go={() => keep(spread(now, picked, 'y', size))}>Down</Btn></div></Part>
    <Repeat key={picked.join()} now={now} ids={picked.filter((id) => thingOf(now, id)?.kind !== 'thor')} wide={box.w} keep={keep} pick={pick} ghosts={ghosts} />
    {same && <Jobs now={now} all={all} keep={keep} art={art} pics={pics} tick={tick} />}
    {boxes.length > 0 && <Part name="Color"><Colors now={boxes.every((b) => b.color === boxes[0].color) ? boxes[0].color : undefined} set={(color) => keep(change(now, boxes.map((b) => b.id), { color }))} /></Part>}
  </>
}

/** what counts for all of the game: how long, how many hearts, when it's over. and as long as it's empty, the games somebody can start from */
function TheGame({ now, keep, idea, show, begin }: { now: Now; keep: Props['keep']; idea: string; show: Props['show']; begin: Props['begin'] }) {
  const { kept } = now, r = kept.rules ?? {}, empty = kept.things.every((t) => t.kind === 'thor' && !t.does), hearts = heartsOf(kept), stars = starsOf(kept), points = pointsIn(kept), [more, setMore] = useState(false)
  const set = (more: Rules, key = '') => { const next = { ...r, ...more }; for (const k of Object.keys(next) as (keyof Rules)[]) if (next[k] === undefined) delete next[k]; const { rules: _, ...rest } = kept; keep({ ...now, kept: Object.keys(next).length ? { ...rest, rules: next } : rest }, key) }, num = (k: string, on: boolean) => live(`rules ${k}`, on)
  const like = useMemo(() => sounds(idea), [idea])
  useEffect(() => () => show(null), [])
  // whoever points at one sees it play with his own things. what somebody put in himself stays when he takes another one
  const kinds = <div className="gp-kinds" onPointerLeave={() => show(null)}>{[...GAMES].sort((a, b) => Number(b.id === like) - Number(a.id === like)).map((g) => <button key={g.id} type="button" className={`p-btn ${g.id === like ? 'on' : ''}`} onPointerEnter={() => show(g.id)} onFocus={(e) => { if (e.target.matches(':focus-visible')) show(g.id) }} onBlur={() => show(null)} onClick={() => { show(null); begin(g.id); setMore(false) }}>{g.name}</button>)}</div>
  return <>
    {empty && idea && <Part name="Your idea"><span className="gp-idea">{idea}</span></Part>}
    {empty ? <Part name="Start with">{kinds}</Part> : more ? <Part name="Another kind">{kinds}</Part> : null}
    {!empty && <Part>
      <div className="gp-rule"><Yes name="Time" on={!!r.clock} set={(on) => set({ clock: on ? 45 : undefined })} />{r.clock && <NumberField name="s" tip="Seconds" value={r.clock} step={5} min={5} max={600} set={(clock, on) => set({ clock }, num('clock', on))} />}</div>
      <div className="gp-rule"><Yes name="Hearts" on={hearts !== null} set={(on) => set({ lives: on ? 3 : undefined })} />{hearts !== null && <NumberField name="" tip="Hearts" value={hearts} step={1} min={1} max={9} per={8} set={(lives, on) => set({ lives }, num('lives', on))} />}</div>
      <div className="gp-rule"><Yes name="Done at" on={!!r.done} set={(on) => set({ done: on ? 10 : undefined })} />{r.done && <NumberField name="" tip="So many points and it's over" value={r.done} step={1} min={1} max={9999} per={8} set={(done, on) => set({ done }, num('done', on))} />}</div>
      <Night now={now} keep={keep} />
      {!ends(kept) && <span className="gp-warn">It never ends</span>}
    </Part>}
    {!empty && points && <Part name="Points for a star"><div className="p-three">{stars.map((n, i) => <NumberField key={i} name="" tip={['One star', 'Two stars', 'Three stars'][i]} value={n} step={1} min={1} max={9999} per={8} set={(v, on) => set({ stars: stars.map((s, j) => (j === i ? v : j > i ? Math.max(s, v) : Math.min(s, v))) as [number, number, number] }, num('stars', on))} />)}</div></Part>}
    {!empty && <Part name="How to play"><Field label="How to play" hint="One sentence" value={r.how ?? ''} set={(how) => set({ how: how.trim() || undefined })} /></Part>}
    {!empty && !more && <Part><Btn tip="What you put in stays" go={() => setMore(true)}>Another kind of game</Btn></Part>}
  </>
}
export { floorOf, pieces }
