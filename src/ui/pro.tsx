// the parts of an editor page. every one of them looks and works the same on all pages. what there is, one line each: pro.css has the looks
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { SIGNS } from '../page/icons.tsx'
import { bright, useBright, type Time } from './bright.ts'
import './pro.css'

/** what comes up when the mouse rests on something: a word or two, and the keys that do the same */
export interface Says { tip?: string; keys?: string }
export const says = ({ tip, keys }: Says) => ({ 'data-tip': tip, 'data-keys': keys })
export const typing = (e: Event) => e.target instanceof HTMLElement && !!e.target.closest('input:not([type=color]):not([type=checkbox]), textarea, select, [contenteditable=true]')

/** Ctrl and \ hide both side panels, on every page at once. Tab only goes to the next box */
const bare = { now: false, all: new Set<() => void>() }
export const hidePanels = (now = !bare.now) => { bare.now = now; document.body.classList.toggle('p-bare', now); for (const f of bare.all) f() }
export const usePanels = () => !useSyncExternalStore((f) => (bare.all.add(f), () => void bare.all.delete(f)), () => bare.now)

/** the key for a new name: the name of whatever is chosen is ready to type over, on every page that has one */
const rename = () => { const f = document.querySelector<HTMLInputElement>('.p-panel.right .p-field'); f?.focus(); f?.select(); return !!f }
/** the whole page under the bar. `strip` leaves room for what the tool can do, and without a rail, a list or a side the picture gets bigger */
export function Frame({ children, className = '', rail = true, list = true, side = true, strip = false }: { children: ReactNode; className?: string; rail?: boolean; list?: boolean; side?: boolean; strip?: boolean }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'F2' && !typing(e) && !document.querySelector('.p-over, .over') && rename()) return e.preventDefault()
      if (e.key !== '\\' || !(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector('.p-over, .over')) return
      e.preventDefault()
      hidePanels()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  return <div className={`p-frame ${strip ? 'has-strip ' : ''}${rail ? '' : 'no-rail '}${list ? '' : 'no-list '}${side ? '' : 'no-side '}${className}`}>{children}</div>
}

/** whatever a page wants in the bar on top, on the right. the bar itself belongs to the island (app/Island.tsx) */
export function InBar({ children }: { children: ReactNode }) {
  const [at, setAt] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => setAt(document.getElementById('in-bar')), [])
  useEffect(() => { if (!at) setAt(document.getElementById('in-bar')) })
  return at ? createPortal(children, at) : null
}

interface Press extends Says { on?: boolean; off?: boolean; go: (e: MouseEvent<HTMLButtonElement>) => void; pic?: ReactNode; className?: string }
/** a button, 32 high. `gold` is only for what comes next, once on a page. without a word it needs a tip */
export const Btn = ({ children, on, off, go, pic, tip, keys, gold, quiet, className = '' }: Press & { children?: ReactNode; gold?: boolean; quiet?: boolean }) => (
  <button type="button" className={`p-btn ${on ? 'on ' : ''}${gold ? 'go ' : ''}${quiet ? 'quiet ' : ''}${className}`} aria-pressed={on} aria-label={children ? undefined : tip} disabled={off} onClick={go} {...says({ tip, keys })}>{pic}{children}</button>
)

/** one step back and one forward. the first thing in the bar on every page where somebody changes something, and gray while there is nothing to take back */
export const Undos = ({ undo, redo }: { undo: (() => void) | false | null; redo: (() => void) | false | null }) => (
  <>
    <Btn quiet tip="Undo" keys="Ctrl Z" pic={SIGNS.undo} off={!undo} go={() => undo && undo()} />
    <Btn quiet tip="Redo" keys="Ctrl Y" pic={SIGNS.redo} off={!redo} go={() => redo && redo()} />
  </>
)
/** which way somebody wants to go with this key: Ctrl Z, and Ctrl Y or Ctrl Shift Z */
export const backOrOn = (e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): 'undo' | 'redo' | null => {
  const k = e.key.toLowerCase()
  return e.altKey || !(e.ctrlKey || e.metaKey) ? null : k === 'y' || (k === 'z' && e.shiftKey) ? 'redo' : k === 'z' ? 'undo' : null
}
/** the gold button to the next page, with the name of its tab on it */
export const Next = ({ to, go, off, tip }: { to: string; go: () => void; off?: boolean; tip?: string }) => <Btn gold off={off} tip={tip} go={go}>Next: {to}</Btn>

/** the tools on the left */
export const Rail = ({ children, className = '' }: { children: ReactNode; className?: string }) => <nav className={`p-rail ${className}`}>{children}</nav>
/** one tool: a picture and its word */
export const Tool = ({ name, pic, on, off, go, tip, keys, className = '' }: Press & { name: string }) => <button type="button" className={`p-tool ${on ? 'on ' : ''}${className}`} aria-pressed={on} disabled={off} onClick={go} data-side="right" {...says({ tip: tip ?? name, keys })}>{pic}<span>{name}</span></button>
/** what the tool can do, in one line over the picture */
export const Strip = ({ children }: { children?: ReactNode }) => <div className="p-strip">{children}</div>
/** one choice in the strip: a small picture with its word */
export const Pick = ({ children, pic, on, off, go, tip, keys, className = '' }: Press & { children?: ReactNode }) => <button type="button" className={`p-pick ${on ? 'on ' : ''}${className}`} aria-pressed={on} aria-label={children ? undefined : tip} disabled={off} onClick={go} {...says({ tip, keys })}>{pic}{children}</button>
/** a thin line between two groups of choices */
export const Cut = () => <i className="p-cut" />

/** a panel at the side, with a title or with tabs */
export function Panel({ right, title, tabs, now, pick, children, className = '', foot }: { right?: boolean; title?: ReactNode; tabs?: [string, string][]; now?: string; pick?: (id: string) => void; children?: ReactNode; className?: string; foot?: ReactNode }) {
  return (
    <aside className={`p-panel ${right ? 'right ' : ''}${className}`}>
      {(title || tabs) && <div className="p-head">{tabs ? tabs.map(([id, name]) => <button key={id} type="button" className={id === now ? 'on' : ''} aria-pressed={id === now} onClick={() => pick?.(id)}>{name}</button>) : <span>{title}</span>}</div>}
      <div className="p-body">{children}</div>
      {foot}
    </aside>
  )
}
/** a part of a panel with a thin line under it */
export const Part = ({ name, children, className = '' }: { name?: string; children: ReactNode; className?: string }) => <div className={`p-part ${className}`}>{name && <h4>{name}</h4>}{children}</div>

/** one line of a list, 28 high: a small picture, the name, and little buttons at the end. with `rename` a double click writes another name */
export function Row({ pic, name, on, off, go, deep = 0, rename, children, className = '', ...more }: { pic?: ReactNode; name: string; on?: boolean; off?: boolean; go?: (e: MouseEvent) => void; deep?: number; rename?: (name: string) => void; children?: ReactNode; className?: string } & Omit<React.HTMLAttributes<HTMLDivElement>, 'onClick'>) {
  const [writes, write] = useState<string | null>(null), done = (keep: boolean) => { if (keep && writes !== null && writes.trim() && writes.trim() !== name) rename!(writes.trim()); write(null) }
  return (
    <div role="option" aria-selected={!!on} className={`p-row ${on ? 'on ' : ''}${off ? 'off ' : ''}${className}`} style={deep ? { paddingLeft: 10 + deep * 14 } : undefined} onClick={go} onDoubleClick={rename && ((e) => { if (!(e.target as HTMLElement).closest('.p-mini')) write(name) })} {...more}>
      {pic !== undefined && <span className="p-pic">{pic}</span>}
      {writes === null ? <span className="p-word">{name}</span> : <input className="p-word" autoFocus spellCheck={false} value={writes} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onChange={(e) => write(e.target.value)} onBlur={() => done(true)} onKeyDown={(e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false) }} />}
      {children}
    </div>
  )
}
/** the little buttons at the end of a line. they show up with the mouse, and stay when they're on */
export const Mini = ({ pic, tip, keys, on, go }: Press) => <button type="button" className={`p-mini ${on ? 'on' : ''}`} aria-label={tip} aria-pressed={on} onClick={(e) => { e.stopPropagation(); go(e) }} {...says({ tip, keys })}>{pic}</button>

/** 12, 12.5, 4+2 and 9/2 all work */
export function sum(text: string): number | null {
  const all = text.replace(/,/g, '.').replace(/\s/g, '').match(/^-?\d*\.?\d+(?:[-+*/]-?\d*\.?\d+)*$/) && text.replace(/,/g, '.').replace(/\s/g, '').match(/^-?\d*\.?\d+|[-+*/]-?\d*\.?\d+/g)
  if (!all) return null
  const n = all.slice(1).reduce((v, p) => { const k = Number(p.slice(1)); return p[0] === '+' ? v + k : p[0] === '-' ? v - k : p[0] === '*' ? v * k : v / k }, Number(all[0]))
  return Number.isFinite(n) ? n : null
}
/** a number somebody types or pulls sideways. arrow up and down work too, with shift ten times as much.
    `set` gets `live` while somebody is still pulling, and once without it at the end. a value of null means several things have different ones */
/** something between a little and a lot. the number stands behind it when it says more than the bar does */
export const Slide = ({ name, value, set, min, max, step = 0.01, says, tip, keys }: { name: string; value: number; set: (v: number) => void; min: number; max: number; step?: number; says?: string; tip?: string; keys?: string }) => (
  <label className="p-slide" data-tip={tip} data-keys={keys}>
    <span>{name}</span>
    <input type="range" aria-label={name} aria-valuetext={says} {...{ min, max, step, value }} style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as CSSProperties} onChange={(e) => set(Number(e.target.value))} onPointerUp={(e) => e.currentTarget.blur()} />
    {says && <i>{says}</i>}
  </label>
)

export function NumberField({ name, value, set, step = 0.5, min = -Infinity, max = Infinity, tip, off, per = 4, round = 10 }: { name: string; value: number | null; set: (v: number, live: boolean) => void; step?: number; min?: number; max?: number; tip?: string; off?: boolean; per?: number; round?: number }) {
  const [text, write] = useState<string | null>(null), field = useRef<HTMLInputElement>(null), pull = useRef<{ x: number; from: number; moved: boolean; last: number } | null>(null)
  const show = value === null ? (off ? '' : '...') : String(Math.round(value * round) / round), fit = (v: number) => Math.max(min, Math.min(max, Math.round(v * 1000) / 1000))
  const done = () => { const v = text === null || text === show ? null : sum(text); write(null); if (v !== null && fit(v) !== value) set(fit(v), false) }
  const down = (e: PointerEvent) => {
    if (off || e.button || document.activeElement === field.current) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    pull.current = { x: e.clientX, from: value ?? 0, moved: false, last: value ?? 0 }
  }
  const move = (e: PointerEvent) => {
    const p = pull.current
    if (!p || (!p.moved && Math.abs(e.clientX - p.x) < 4)) return
    p.moved = true
    const v = fit(Math.round((p.from + Math.round((e.clientX - p.x) / per) * step * (e.shiftKey ? 10 : 1)) / step) * step)
    if (v !== p.last) write(String(Math.round(v * round) / round)), set((p.last = v), true)
  }
  const up = () => {
    const p = pull.current
    pull.current = null
    if (!p) return
    if (p.moved) write(null)
    if (p.moved) return p.last !== p.from ? set(p.last, false) : undefined
    field.current?.focus()
    field.current?.select()
  }
  return (
    <label className={off ? 'p-num off' : 'p-num'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={(e) => e.preventDefault()} {...says({ tip })}>
      {name && <span>{name}</span>}
      <input ref={field} name={name} aria-label={tip ?? name} inputMode="decimal" spellCheck={false} readOnly={off} aria-disabled={off} value={text ?? show} onFocus={() => { if (!off) write(show) }} onChange={(e) => write(e.target.value)} onBlur={done} onKeyDown={(e) => {
        const way = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') { write(null); requestAnimationFrame(() => field.current?.blur()) }
        if (way && !off) { e.preventDefault(); const v = fit((sum(text ?? show) ?? value ?? 0) + way * step * (e.shiftKey ? 10 : 1)); write(String(Math.round(v * round) / round)); set(v, false) }
      }} />
    </label>
  )
}
/** words somebody types. it counts when he's done */
export function Field({ value, set, hint, live, label }: { value: string; set: (v: string) => void; hint?: string; live?: (v: string) => void; label?: string }) {
  const [text, write] = useState(value)
  useEffect(() => write(value), [value])
  return <input className="p-field" value={text} placeholder={hint} aria-label={label ?? hint} spellCheck={false} onFocus={(e) => e.currentTarget.select()} onChange={(e) => { write(e.target.value); live?.(e.target.value) }} onBlur={() => text !== value && set(text)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { write(value); requestAnimationFrame(() => (document.activeElement as HTMLElement)?.blur()) } }} />
}
/** yes or no */
export const Yes = ({ name, on, set, tip }: { name: string; on: boolean; set: (on: boolean) => void; tip?: string }) => <button type="button" role="checkbox" aria-checked={on} className={on ? 'p-yes on' : 'p-yes'} onClick={() => set(!on)} {...says({ tip })}><i />{name}</button>

/** the line at the bottom: what a click does, how full something is, how close he looks, and at its end the shortcuts */
export const Line = ({ left, middle, right, help }: { left?: ReactNode; middle?: ReactNode; right?: ReactNode; help?: () => void }) => (
  <footer className="p-line"><div>{left}</div><div>{middle}</div><div>{right}{help && <button type="button" className="p-help" aria-label="Shortcuts" onClick={help} {...says({ tip: 'Shortcuts', keys: '?' })}>?</button>}</div></footer>
)
/** a small bar for how much of something is used, from 0 to 1 and over it */
export const Used = ({ part, near, children }: { part: number; near?: boolean; children?: ReactNode }) => <><i className={`p-used ${part > 1 ? 'over' : near ? 'near' : ''}`}><i style={{ width: `${Math.min(100, Math.max(0, part * 100))}%` }} /></i><span className={part > 1 ? 'p-alarm' : undefined}>{children}</span></>
export const Zoom = ({ now, by, all, name, time }: { now: number; by: (way: 1 | -1) => void; all: () => void; name: string; /** a dark island gets the switch for it */ time?: Time }) => (
  <>
    {time && <Bright />}
    <button type="button" aria-label="Smaller" onClick={() => by(-1)} {...says({ tip: 'Smaller', keys: '-' })}>-</button>
    <span className="p-now">{Math.round(now * 100)}%</span>
    <button type="button" aria-label="Bigger" onClick={() => by(1)} {...says({ tip: 'Bigger', keys: '+' })}>+</button>
    <button type="button" onClick={all} {...says({ tip: 'Show all of it', keys: '0' })}>{name}</button>
  </>
)

/** an island that's dark, bright for a while. it looks the same and has the same key on every page */
function Bright() {
  const on = useBright()
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !typing(e) && !document.querySelector('.p-over, .over')) bright.set(!bright.on) }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  return <button type="button" className={on ? 'on' : undefined} aria-pressed={on} onClick={() => bright.set(!on)} {...says({ tip: 'Only on your screen', keys: 'E' })}>Bright</button>
}

/** the word under the mouse. there is one of these for the whole site, and anything with a data-tip gets it */
export function Tip() {
  const [at, setAt] = useState<{ tip: string; keys?: string; x: number; y: number; side: string } | null>(null), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let timer = 0, on: Element | null = null, last = 0
    const hide = () => { clearTimeout(timer); if (on) last = performance.now(); on = null; setAt(null) }
    const over = (e: globalThis.PointerEvent) => {
      const el = e.pointerType === 'mouse' ? (e.target as Element).closest?.('[data-tip]') ?? null : null
      if (el === on) return
      const quick = performance.now() - last < 300 || !!document.querySelector('.p-tip')
      hide()
      if (!el || e.buttons) return
      on = el
      timer = window.setTimeout(() => {
        const r = el.getBoundingClientRect(), { tip, keys, side } = (el as HTMLElement).dataset
        if (!el.isConnected || !tip) return
        const to = side ?? (r.top > innerHeight - 80 ? 'top' : 'bottom')
        setAt({ tip, keys, side: to, x: to === 'right' ? r.right + 6 : r.left + r.width / 2, y: to === 'right' ? r.top + r.height / 2 : to === 'top' ? r.top - 6 : r.bottom + 6 })
      }, quick ? 40 : 420)
    }
    addEventListener('pointerover', over)
    for (const n of ['pointerdown', 'keydown', 'wheel', 'blur'] as const) addEventListener(n, hide, true)
    return () => { clearTimeout(timer); removeEventListener('pointerover', over); for (const n of ['pointerdown', 'keydown', 'wheel', 'blur'] as const) removeEventListener(n, hide, true) }
  }, [])
  useLayoutEffect(() => {
    const b = box.current
    if (!b || !at) return
    const w = b.offsetWidth, h = b.offsetHeight, x = at.side === 'right' ? at.x : at.x - w / 2, y = at.side === 'right' ? at.y - h / 2 : at.side === 'top' ? at.y - h : at.y
    b.style.left = `${Math.round(Math.max(4, Math.min(innerWidth - w - 4, x)))}px`
    b.style.top = `${Math.round(Math.max(4, Math.min(innerHeight - h - 4, y)))}px`
  }, [at])
  return at && <div className="p-tip" ref={box} role="tooltip">{at.tip}{at.keys && <i>{at.keys}</i>}</div>
}

/** the menu of the right mouse button. null is a thin line */
export function Menu({ at: [x, y], rows, close }: { at: [number, number]; rows: ({ name: string; keys?: string; off?: boolean; go: () => void } | null)[]; close: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const b = box.current!
    b.style.left = `${Math.max(4, Math.min(innerWidth - b.offsetWidth - 4, x))}px`
    b.style.top = `${Math.max(4, Math.min(innerHeight - b.offsetHeight - 4, y))}px`
  }, [x, y])
  useEffect(() => {
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) close() }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close() } }
    addEventListener('pointerdown', out, true)
    addEventListener('wheel', out, true)
    addEventListener('keydown', key, true)
    return () => { removeEventListener('pointerdown', out, true); removeEventListener('wheel', out, true); removeEventListener('keydown', key, true) }
  }, [close])
  return createPortal(<div className="p-menu" ref={box} role="menu" onContextMenu={(e) => e.preventDefault()}>{rows.map((r, i) => (r ? <button key={r.name} type="button" role="menuitem" disabled={r.off} onClick={() => { close(); r.go() }}>{r.name}{r.keys && <i>{r.keys}</i>}</button> : <hr key={i} />))}</div>, document.body)
}

/** a box in the middle of the screen */
export function Box({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close() } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [close])
  return createPortal(<div className="p-over" onPointerDown={(e) => e.target === e.currentTarget && close()}><div className="p-box" role="dialog" aria-label={title}><h3>{title}<button type="button" aria-label="Close" onClick={close} /></h3>{children}</div></div>, document.body)
}
export type Keys = [string, [string, string][]]
/** the page behind the question mark: every shortcut of a page, in groups */
export const Shortcuts = ({ all, close }: { all: Keys[]; close: () => void }) => (
  <Box title="Shortcuts" close={close}><div className="p-keys">{all.map(([name, rows]) => <div key={name}><h4>{name}</h4>{rows.map(([what, keys]) => <p key={what}>{what}<i>{keys}</i></p>)}</div>)}</div></Box>
)
/** opens that page, and the page itself. the key ? does the same everywhere */
export function useKeys(all: Keys[]) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { if (e.key === '?' && !typing(e) && !document.querySelector('.p-over, .over')) setOpen(true) }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  return [() => setOpen(true), open && <Shortcuts all={all} close={() => setOpen(false)} />] as const
}
