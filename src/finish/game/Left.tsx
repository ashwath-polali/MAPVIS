import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Stage } from '../../paint/stage.ts'
import { Mini, Panel, Row } from '../../ui/pro.tsx'
import { areaOf, change, thingOf, whatIs, type Now, type Size } from './edit.ts'
import { HIGH, lookOf, offOf, pieces, wideOf, type Thing } from './kept.ts'
import { listed, moved, order } from './order.ts'
import type { Pictures } from './pictures.ts'

/** the eye and the lock at the end of a line */
export const EYE = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M1.2 8S3.6 3.6 8 3.6 14.8 8 14.8 8 12.4 12.4 8 12.4 1.2 8 1.2 8Z" /><circle cx="8" cy="8" r="2" fill="currentColor" /></svg>
export const SHUT = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M1.2 7.4S3.6 11.4 8 11.4s6.8-4 6.8-4M3.4 10.2 2 12M8 11.6v2.2M12.6 10.2 14 12" /></svg>
export const LOCK = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="3.4" y="7.2" width="9.2" height="6.4" fill="currentColor" /><path d="M5.4 7V5a2.6 2.6 0 0 1 5.2 0v2" /></svg>
const FREE = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="3.4" y="7.2" width="9.2" height="6.4" /><path d="M5.4 7V4.6a2.6 2.6 0 0 1 5-.9" /></svg>
const PLUS = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 2.5v11M2.5 8h11" /></svg>
const DOWN = <svg viewBox="0 0 16 16" fill="currentColor"><path d="M3.5 5.5h9L8 11z" /></svg>
const SIDE = <svg viewBox="0 0 16 16" fill="currentColor"><path d="M5.5 3.5v9L11 8z" /></svg>

/** the small picture of somebody or something, drawn as soon as it's there */
export function Small({ pics, thing, art, size = 24, tick }: { pics: Pictures; thing: Thing; art: Record<string, unknown>; size?: number; tick: number }) {
  const at = useRef<HTMLCanvasElement>(null), look = lookOf(thing, art)
  useEffect(() => {
    const c = at.current!, dots = devicePixelRatio || 1, g = c.getContext('2d')!
    c.width = c.height = Math.round(size * dots)
    g.scale(dots, dots)
    g.imageSmoothingEnabled = false
    if (thing.kind === 'thor') { if (pics.thor.naturalWidth) g.drawImage(pics.thor, 18, 2 * 78 + 4, 36, 40, 1, 0, size - 2, size) }
    else if (thing.kind === 'bar') { g.fillStyle = '#20232b'; g.fillRect(1, size / 2 - 5, size - 2, 10); g.fillStyle = thing.color ?? '#8fdcc6'; g.fillRect(3, size / 2 - 3, (size - 6) * 0.6, 6) }
    else if (thing.kind === 'light') { const m = size / 2; g.fillStyle = '#ffe08a'; for (const [x, y, w, h] of [[-3, -3, 6, 6], [-1, -8, 2, 3], [-1, 5, 2, 3], [-8, -1, 3, 2], [5, -1, 3, 2]]) g.fillRect(m + x, m + y, w, h) }
    else if (thing.kind === 'rope') { g.strokeStyle = thing.color ?? '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(2, 6); g.quadraticCurveTo(size / 2, size - 2, size - 2, 6); g.stroke() }
    else if (thing.kind === 'words' || thing.kind === 'button') { g.fillStyle = thing.kind === 'button' ? '#f0bd5c' : '#0b1a22'; g.fillRect(1, 4, size - 2, size - 8); g.fillStyle = thing.kind === 'button' ? '#2b1a0b' : thing.color ?? '#ffffff'; g.font = '16px Deckhand'; g.textAlign = 'center'; g.fillText('Ab', size / 2, size / 2 + 5) }
    else {
      const p = look ? pics.of(thing.kind === 'who' ? 'who' : 'thing', look) : null
      if (p) { const k = Math.min(size / p.w, size / p.h, 1); g.imageSmoothingEnabled = k < 1; g.drawImage(p.pic, (size - p.w * k) / 2, (size - p.h * k) / 2, p.w * k, p.h * k) }
      else { const k = Math.min((size - 4) / thing.w, (size - 4) / thing.h, 1), w = Math.max(5, thing.w * k), h = Math.max(5, thing.h * k); g.fillStyle = thing.color ?? '#9aa0aa'; g.fillRect((size - w) / 2, (size - h) / 2, w, h) }
    }
  }, [thing, look, tick, size])
  return <canvas ref={at} style={{ width: size, height: size }} />
}
const Dye = ({ color, round }: { color: string; round?: boolean }) => <i className="gp-dye" style={{ background: color, borderRadius: round ? 9 : 0 }} />

type Props = {
  now: Now
  picked: string[]
  may: boolean
  painted: boolean
  art: Record<string, unknown>
  pics: Pictures
  tick: number
  size: Size
  lent: string | null
  pick: (ids: string[]) => void
  keep: (n: Now) => void
  rename: (id: string, name: string) => void
  light: (id: string | null) => void
  add: (at: DOMRect) => void
  menu: (x: number, y: number, id: string) => void
}

/** something nobody can see, because it's all behind a box or off the screen */
function lost(all: Thing[], size: Size, screen: number): Map<string, 'behind' | 'off'> {
  const out = new Map<string, 'behind' | 'off'>(), at = all.map((t) => areaOf(t, size))
  all.forEach((t, i) => {
    if (t.off) return
    const a = at[i]
    if (a.x > screen - 4 || a.x + a.w < 4 || a.y > HIGH - 4 || a.y + a.h < 4) out.set(t.id, 'off')
    else if (all.some((o, j) => j < i && !o.off && !o.later && o.kind === 'box' && !o.angle && at[j].x <= a.x && at[j].y <= a.y && at[j].x + at[j].w >= a.x + a.w && at[j].y + at[j].h >= a.y + a.h)) out.set(t.id, 'behind')
  })
  return out
}

/** everything that's in the game. what's further up in the list is in front, like in every program that draws */
export function Left({ now, picked, may, painted, art, pics, tick, size, lent, pick, keep, rename, light, add, menu }: Props) {
  const { kept, place } = now, [open, setOpen] = useState<string[]>(['place']), [drag, setDrag] = useState<{ id: string; over: string | null } | null>(null), hold = useRef<{ id: string; y: number } | null>(null), last = useRef<string | null>(null), body = useRef<HTMLDivElement>(null)
  const parts = lent || painted ? [] : pieces(place, offOf(kept)), front = listed(kept.things), hid = lost(order(kept.things).reverse(), size, wideOf(kept)), wide = (id: string) => open.includes(id), toggle = (id: string) => setOpen(wide(id) ? open.filter((o) => o !== id) : [...open, id])
  // a group is one line, where the first of it is
  const members = (g: string) => [...front, ...kept.walls].filter((o) => o.group === g).map((o) => o.id), lines: { id: string; deep: number }[] = [], had = new Set<string>()
  for (const t of front) {
    if (!t.group || !kept.groups?.[t.group]) lines.push({ id: t.id, deep: 0 })
    else if (!had.has(t.group)) { had.add(t.group); lines.push({ id: `group ${t.group}`, deep: 0 }); if (wide(t.group)) for (const id of members(t.group)) lines.push({ id, deep: 1 }) }
  }
  const walls = kept.walls.filter((w) => !w.group || !had.has(w.group)), rows = [...lines.map((l) => l.id), ...walls.map((w) => w.id), 'floor', 'place', ...(wide('place') ? parts.map((p) => p.id) : [])], ids = (id: string) => (id.startsWith('group ') ? members(id.slice(6)) : [id])
  const isOn = (id: string) => ids(id).every((i) => picked.includes(i)), choose = (e: React.MouseEvent, id: string) => {
    if (e.shiftKey && rows.length) {
      // it starts at what's chosen right now, wherever that got chosen
      const from = last.current && isOn(last.current) ? last.current : rows.find(isOn)
      if (from) { const [a, b] = [rows.indexOf(from), rows.indexOf(id)].sort((x, y) => x - y); return pick([...new Set(rows.slice(a, b + 1).filter((r) => r !== 'place').flatMap(ids))]) }
    }
    last.current = id
    if (e.ctrlKey || e.metaKey) return pick(isOn(id) ? picked.filter((p) => !ids(id).includes(p)) : [...new Set([...picked.filter((p) => p !== 'place'), ...ids(id)])])
    pick(ids(id))
  }
  // a new one may be further down than somebody can see
  useEffect(() => { if (picked.length === 1) body.current?.querySelector('.p-row.on')?.scrollIntoView({ block: 'nearest' }) }, [picked.join()])

  // pulling a line to another place in the list
  const press = (e: React.PointerEvent, id: string) => { if (!e.button && may && whatIs(id) === 'thing' && !id.startsWith('group ') && !(e.target as HTMLElement).closest('button, input')) hold.current = { id, y: e.clientY } }
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const h = hold.current
      if (!h || Math.abs(e.clientY - h.y) < 5) return
      const row = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n instanceof HTMLElement && n.dataset.row) as HTMLElement | undefined, id = row?.dataset.row, things = front.map((t) => t.id).filter((i) => i !== h.id), i = id ? things.indexOf(ids(id).find((o) => things.includes(o)) ?? '') : -1
      if (!row || !id || i < 0) return setDrag({ id: h.id, over: id && rows.indexOf(id) >= lines.length ? things.at(-1) ?? null : null })
      const r = row.getBoundingClientRect(), up = e.clientY < r.top + r.height / 2
      setDrag({ id: h.id, over: up ? things[i - 1] ?? null : things[i] })
    }
    const up = () => { const h = hold.current; hold.current = null; setDrag((d) => { if (h && d) queueMicrotask(() => keep({ ...now, kept: moved(now.kept, h.id, d.over) })); return null }) }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
  }, [now, keep, open])

  const all = [...kept.things, ...kept.walls], flag = (id: string, key: 'off' | 'held') => {
    const which = ids(id), on = !which.every((i) => all.find((o) => o.id === i)?.[key]), more = <T extends { id: string; off?: boolean; held?: boolean }>(list: T[]) => list.map((o) => { if (!which.includes(o.id)) return o; const n = { ...o, [key]: on }; if (!on) delete n[key]; return n })
    keep({ ...now, kept: { ...kept, things: more(kept.things), walls: more(kept.walls) } })
  }
  const caret = (id: string, tip: string) => <button type="button" className="p-mini on" aria-label={wide(id) ? 'Close' : 'Open'} data-tip={wide(id) ? 'Close' : tip} onClick={(e) => { e.stopPropagation(); toggle(id) }}>{wide(id) ? DOWN : SIDE}</button>
  const row = (id: string, name: string, pic: ReactNode, more: { deep?: number; off?: boolean; held?: boolean; end?: ReactNode; can?: boolean } = {}) => (
    <Row key={id} data-row={id} pic={pic} name={name} deep={more.deep} on={isOn(id)} off={more.off} className={drag && drag.over === id && drag.id !== id ? 'under' : ''} go={(e) => choose(e, id)}
      rename={may && more.can ? (said) => rename(id, said) : undefined} onPointerDown={(e: React.PointerEvent) => press(e, id)} onPointerEnter={() => light(ids(id)[0])} onPointerLeave={() => light(null)}
      onContextMenu={(e: React.MouseEvent) => { e.preventDefault(); if (!isOn(id)) pick(ids(id)); if (may) menu(e.clientX, e.clientY, ids(id)[0]) }}>
      {more.end}
      {may && (whatIs(id) === 'thing' || whatIs(id) === 'wall') && <>
        <Mini pic={more.held ? LOCK : FREE} on={more.held} tip={more.held ? 'Unlock' : 'Lock'} go={() => flag(id, 'held')} />
        <Mini pic={more.off ? SHUT : EYE} on={more.off} tip={more.off ? 'Show' : 'Hide'} go={() => flag(id, 'off')} />
      </>}
    </Row>
  )
  /** it's there and nobody sees it. one click and somebody does */
  const seen = (t: Thing) => { const why = hid.get(t.id); return why && may ? <button type="button" className="p-mini on gp-lost" aria-label="Show it" data-tip={why === 'off' ? "It's off the screen. Bring it back" : "Something covers it. Bring it to the front"} onClick={(e) => { e.stopPropagation(); keep(why === 'off' ? change(now, [t.id], { x: 320, y: Math.round(HIGH * 0.7) }) : { ...now, kept: moved({ ...kept, things: kept.things.map((o) => (o.id === t.id ? { ...o, depth: 'air' as const } : o)) }, t.id, null) }); pick([t.id]) }}>!</button> : null }
  const thing = (t: Thing, deep: number) => row(t.id, t.name, <Small pics={pics} thing={t} art={art} tick={tick} />, { deep, off: t.off || t.later, held: t.held, can: t.kind !== 'thor', end: seen(t) })
  const wall = (id: string, deep: number) => { const i = kept.walls.findIndex((w) => w.id === id); return row(id, `Wall ${i + 1}`, <i className="gp-wall" />, { deep, off: kept.walls[i].off, held: kept.walls[i].held }) }
  return (
    <Panel title={<><span className="gp-in">In the game</span>{may && <button type="button" className="p-mini gp-plus" aria-label="Add something" data-tip="Add something" data-keys="A" onClick={(e) => add(e.currentTarget.getBoundingClientRect())}>{PLUS}</button>}</>}>
      <div ref={body} role="listbox" aria-label="In the game" aria-multiselectable="true">
        {drag && drag.over === null && <i className="gp-end" />}
        {lines.map(({ id, deep }) => {
          if (!id.startsWith('group ')) { const t = kept.things.find((o) => o.id === id); return t ? thing(t, deep) : wall(id, deep) }
          const g = id.slice(6), mine = all.filter((o) => o.group === g)
          return row(id, kept.groups![g], <i className="gp-group" />, { can: true, held: mine.every((o) => o.held), off: mine.every((o) => o.off), end: caret(g, `${mine.length} things`) })
        })}
        <hr className="gp-line" />
        {walls.map((w) => wall(w.id, 0))}
        {row('floor', 'The floor', <i className="gp-floor" />)}
        {row('place', lent ?? 'The place', <Dye color={place.wall} />, { end: parts.length > 0 && caret('place', 'What stands in it') })}
        {wide('place') && parts.map((p) => row(p.id, p.name, <Dye color={p.color} round={p.kind === 'round'} />, { deep: 1, can: true }))}
      </div>
    </Panel>
  )
}
export const nameOf = (now: Now, id: string): string => { const what = whatIs(id); return id === 'place' ? 'The place' : what === 'floor' ? 'The floor' : what === 'wall' ? `Wall ${now.kept.walls.findIndex((w) => w.id === id) + 1}` : what === 'piece' ? pieces(now.place).find((p) => p.id === id)?.name ?? '' : thingOf(now, id)?.name ?? '' }
export type { Stage }
