import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ownThings } from '../../app/mine.ts'
import { TABS } from '../../page/shelves.ts'
import { thumb } from '../../page/thumbs.ts'
import CAST from '../cast.json'
import { Btn } from '../../ui/pro.tsx'
import { Pic, type Mine } from '../Here.tsx'
import type { Piece } from './isle.ts'
import { nameFor } from '../names.ts'
import { asName, fits, found } from './tags.ts'

/** a small window next to a button. a click somewhere else only closes it and does nothing to what's under it */
export function Pop({ at, close, children, wide = 248, className = '' }: { at: DOMRect; close: () => void; children: ReactNode; wide?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const b = box.current!, put = () => {
      const left = at.left < innerWidth / 2 ? at.left : at.right - wide
      b.style.left = `${Math.max(4, Math.min(innerWidth - wide - 4, left))}px`
      b.style.top = `${Math.max(48, Math.min(innerHeight - b.offsetHeight - 4, at.bottom + 4))}px`
    }, big = new ResizeObserver(put)
    put()
    big.observe(b)
    return () => big.disconnect()
  }, [at, wide])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close() } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [close])
  return createPortal(<><div className="gp-shade" onPointerDown={(e) => { e.preventDefault(); close() }} onContextMenu={(e) => e.preventDefault()} /><div className={`p-frame p-pop gp-pop ${className}`} ref={box} style={{ width: wide }}>{children}</div></>, document.body)
}

export type Choice = { kind: 'who' | 'thing'; look: string } | { kind: 'piece'; piece: Piece; /** more than one of his island, as one thing */ many?: true } | { kind: 'box' | 'draw'; name: string } | { kind: 'thor' | 'words' | 'button' | 'wall' | 'plain' | 'bar' | 'line' | 'light' }
type One = { key: string; name: string; more?: string } & ({ is: 'who' | 'thing' | 'own'; look: string } | { is: 'piece'; piece: Piece })

/** the parts Build has on its shelf work in a game too, so a tree is a tree on both pages */
const SHELF: One[] = (() => {
  const had = new Set<string>()
  return TABS.flatMap((tab) => tab.parts.flatMap((p) => p.items)).flatMap((i): One[] => (i.blocks.length && !had.has(i.name) ? (had.add(i.name), [{ key: `shelf ${i.id}`, is: 'piece', name: i.name, more: i.about, piece: { name: i.name, blocks: i.blocks } }]) : []))
})()
const thing = (look: string): One => ({ key: `thing ${look}`, is: 'thing', name: look.replaceAll(/[_-]/g, ' '), look })

/** a small picture gets made when somebody can see it, not before */
function Tile({ one, mine, choose, on }: { one: One; mine: Mine; choose: (c: Choice) => void; on?: boolean }) {
  const at = useRef<HTMLButtonElement>(null), [seen, see] = useState(false), [, again] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (one.is !== 'piece' || seen) return
    const o = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) { see(true); o.disconnect() } })
    o.observe(at.current!)
    return () => o.disconnect()
  }, [one, seen])
  const src = one.is === 'piece' && seen ? thumb(one.piece.blocks, again) : undefined
  return <button ref={at} type="button" className={on ? `${one.is} marked` : one.is} data-tip={one.name} aria-label={one.name} onClick={() => choose(one.is === 'piece' ? { kind: 'piece', piece: one.piece } : { kind: one.is === 'who' ? 'who' : 'thing', look: one.look })}>{one.is === 'piece' ? src && <img src={src} alt="" /> : <Pic kind={one.is === 'who' ? 'who' : 'thing'} name={one.look} mine={mine} />}</button>
}

type Props = { at: DOMRect; close: () => void; mine: Mine; island: Piece[]; people?: boolean; thor?: boolean; adds?: boolean; choose: (c: Choice) => void; /** the drawings nobody needs, and how one goes away for good */ spare?: string[]; toss?: (look: string) => void }
/** everything that can be in a game: what's yours, what's on your island, and what's ready. a word nothing fits is something new to draw */
export function Pictures_({ at, close, mine, island, people, thor, adds, choose, spare = [], toss }: Props) {
  const [marked, mark] = useState<string[]>([]), [who, setWho] = useState(!!people), [said, setSaid] = useState(''), [kept, setKept] = useState<One[]>([]), stop = useCallback(close, []), name = asName(said)
  useEffect(() => { let gone = false; void ownThings().then((all) => { if (!gone) setKept(all.map((k) => ({ key: `kept ${k.id}`, is: 'piece', name: k.name, piece: { name: k.name, blocks: k.blocks } }))) }, () => {}); return () => { gone = true } }, [])
  const parts = useMemo((): [string, One[]][] => {
    if (who) return ([['Students', CAST.students], ['Grown ups, family and dancers', CAST.family]] as [string, string[]][]).map(([title, all]) => [title, all.map((look) => ({ key: look, is: 'who', name: look.replaceAll(/[_-]/g, ' '), look }))])
    const own = Object.keys(mine).filter((n) => n !== 'stage' && !/-\d+$/.test(n))
    // what somebody took once keeps its place, or the next click hits its neighbor
    const isle = new Set(island.map((p) => nameFor(p.name)))
    return [['From my island', island.map((p, i) => ({ key: `isle ${i} ${p.name}`, is: 'piece', name: p.name, piece: p }))], ['Yours', own.filter((n) => !isle.has(n)).map((look) => ({ key: `own ${look}`, is: 'own', name: look.replaceAll('_', ' '), look }))], ['Kept', kept], ['Ready', [...(CAST.things as string[]).filter((n) => !own.includes(n)).map(thing), ...SHELF]]]
  }, [who, mine, island, kept])
  // somebody who types a word wants everything it fits, wherever it comes from
  const list = name && !who ? found(parts.flatMap(([, all]) => all), name, (o) => o.is === 'thing' ? o.look : o.name, (o) => o.more ?? '') : null, exact = !!list?.some((o) => fits(o.is === 'thing' ? o.look : o.name, name) === 3)
  const first = () => { const o = list?.[0]; if (o) choose(o.is === 'piece' ? { kind: 'piece', piece: o.piece } : { kind: 'thing', look: o.look }); else if (name) choose({ kind: 'draw', name }) }
  // with shift he picks a few pieces of his island, and they come over as one thing
  const pieces = parts.flatMap(([, all]) => all).flatMap((o) => (o.is === 'piece' && marked.includes(o.key) ? [o.piece] : [])), shift = useRef(false)
  const tile = (o: One) => <Tile key={o.key} one={o} mine={mine} on={marked.includes(o.key)} choose={(c) => (c.kind === 'piece' && (shift.current || marked.length) ? mark((m) => (m.includes(o.key) ? m.filter((k) => k !== o.key) : [...m, o.key])) : choose(c))} />
  return (
    <Pop at={at} close={stop} wide={344} className="gp-pics">
      {adds && <div className="gp-basics">
        {thor && <button type="button" onClick={() => choose({ kind: 'thor' })}><i className="gp-thor" />Thor</button>}
        <button type="button" data-keys="B" data-tip="Box" onClick={() => choose({ kind: 'plain' })}><img src="/icons/crate.png" alt="" />Box</button>
        <button type="button" data-keys="T" data-tip="Words" onClick={() => choose({ kind: 'words' })}><img src="/icons/notice-board.png" alt="" />Words</button>
        <button type="button" onClick={() => choose({ kind: 'button' })}><i className="gp-butt" />Button</button>
        <button type="button" data-tip="It fills and empties, like a line that gets tight" onClick={() => choose({ kind: 'bar' })}><i className="gp-bar" />Bar</button>
        <button type="button" data-keys="L" data-tip="Line" onClick={() => choose({ kind: 'line' })}><i className="gp-rope" />Line</button>
        <button type="button" data-tip="For a lamp or a window that's painted, when it's dark" onClick={() => choose({ kind: 'light' })}><i className="gp-bulb" />Light</button>
        <button type="button" data-keys="W" data-tip="Wall" onClick={() => choose({ kind: 'wall' })}><img src="/icons/wall.png" alt="" />Wall</button>
        <button type="button" onClick={() => choose({ kind: 'draw', name: '' })}><img src="/icons/shape-drawn.png" alt="" />Draw it</button>
      </div>}
      <div className="gp-choice"><button type="button" className={who ? '' : 'on'} onClick={() => setWho(false)}>Things</button><button type="button" className={who ? 'on' : ''} onClick={() => setWho(true)}>People</button></div>
      {!who && <input className="p-field" autoFocus placeholder="Find or name it" value={said} spellCheck={false} onChange={(e) => setSaid(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); first() } }} />}
      {marked.length > 0 && <Btn gold go={() => choose({ kind: 'piece', many: true, piece: { name: pieces[0].name, blocks: pieces.flatMap((p) => p.blocks) } })}>{marked.length === 1 ? 'Take it' : `Take these ${marked.length} as one`}</Btn>}
      <div className={`gp-all ${who ? 'who' : ''}`} onClickCapture={(e) => { shift.current = e.shiftKey }}>
        {list ? <>
          {!exact && <div className="gp-new"><button type="button" onClick={() => choose({ kind: 'draw', name })}><img src="/icons/shape-drawn.png" alt="" /><span>Draw {name}</span></button><button type="button" onClick={() => choose({ kind: 'box', name })}><i /><span>A box for now</span></button></div>}
          {list.map(tile)}
        </> : parts.map(([title, all]) => all.length > 0 && <div key={title} className="gp-group-of">
          {title && <h5>{title}{title === 'From my island' && all.length > 1 && <small>Shift for a few at once</small>}</h5>}
          {!adds && title === 'Ready' && <button type="button" className="gp-plain" data-tip="Plain box" onClick={() => choose({ kind: 'plain' })}><i /></button>}
          {all.map((o) => (toss && o.is === 'own' && spare.includes(o.look) ? <span key={o.key} className="gp-one">{tile(o)}<button type="button" className="gp-throw" aria-label={`Throw ${o.name} away`} data-tip="Throw it away" onClick={() => toss(o.look)}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4l8 8M12 4l-8 8" /></svg></button></span> : tile(o)))}
        </div>)}
      </div>
    </Pop>
  )
}
