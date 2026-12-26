import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Btn, Frame, InBar, Line, Panel, Row, Strip, typing } from '../../ui/pro.tsx'
import type { File } from '../game/asks.ts'
import { lines, parts, type Bit } from './python.ts'

const NOTHING: Bit[] = []
/** a hundred lines at a time, so a long file is there right away. the browser only draws the ones somebody can see */
const HUNDRED = 100, HIGH = 20

const Text = ({ bits }: { bits: Bit[] }) => <>{bits.map(([kind, s], i) => (kind ? <i key={i} className={kind}>{s}</i> : s))}</>

type Hit = { line: number; at: number }
/** every place where the words are, big or small letters */
export function find(text: string[], said: string): Hit[] {
  const q = said.toLowerCase(), out: Hit[] = []
  if (!q.trim()) return out
  text.forEach((l, i) => { const low = l.toLowerCase(); for (let at = low.indexOf(q); at >= 0 && out.length < 2000; at = low.indexOf(q, at + q.length)) out.push({ line: i + 1, at }) })
  return out
}

/** one file of python, only to read: numbers, colors, what's in it on the right, and a search. `files` is what the list on the left has */
export function Reader({ file, line, files, buttons, notes, foot, back, name }: { file: File; line?: number; files: ReactNode; buttons: ReactNode; /** lines over the code that somebody has to know */ notes?: ReactNode; foot: string; back: () => void; name: string }) {
  const [said, say] = useState(''), [nth, setNth] = useState(0), [here, setHere] = useState(line ?? 1), [lit, setLit] = useState(line), box = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), typed = useRef(false)
  const all = useMemo(() => lines(file.text), [file.text]), plain = useMemo(() => all.map((l) => l.map(([, s]) => s).join('')), [all]), inIt = useMemo(() => parts(file.text), [file.text]), hits = useMemo(() => find(plain, said), [plain, said])
  const to = (n: number, much = 0.3) => { const b = box.current; if (b) b.scrollTop = Math.max(0, (n - 1) * HIGH + 8 - b.clientHeight * much) }
  useEffect(() => { say(''); setLit(line); setHere(line ?? 1); to(line ?? 1, line ? 0.3 : 0) }, [file.name, line])
  useEffect(() => { setNth(0) }, [said])
  const hit = hits[nth]
  useEffect(() => { if (hit) to(hit.line, 0.4) }, [hit])
  // the browser marks what somebody looks for without another span around every letter
  useEffect(() => {
    const marks = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights, Mark = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight
    if (!marks || !Mark || !box.current) return
    const range = ({ line: l, at }: Hit) => {
      const row = box.current!.querySelector(`[data-line="${l}"] code`)
      if (!row) return null
      const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT), r = document.createRange()
      let gone = 0, begun = false
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const long = n.textContent!.length
        if (!begun && at < gone + long) { r.setStart(n, at - gone); begun = true }
        if (begun && at + said.length <= gone + long) { r.setEnd(n, at + said.length - gone); return r }
        gone += long
      }
      return null
    }
    marks.set('found', new Mark(...hits.slice(0, 500).map(range).filter((r): r is Range => !!r)))
    const one = hit && range(hit)
    marks.set('found-now', new Mark(...(one ? [one] : [])))
    return () => { marks.delete('found'); marks.delete('found-now') }
  }, [hits, hit, all])
  const step = (by: number) => { if (hits.length) setNth((n) => (n + by + hits.length) % hits.length) }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); field.current?.focus(); field.current?.select(); return }
      if (document.querySelector('.p-over, .over, .panel.list')) return
      if (e.key === 'F3') { e.preventDefault(); return step(e.shiftKey ? -1 : 1) }
      if (e.key === 'Escape') { if (said) { say(''); field.current?.blur() } else if (!typing(e)) back(); else field.current?.blur() }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  const inside = [...inIt].reverse().find((p) => p.line <= here), wide = String(all.length).length
  return (
    <Frame className="cp" rail={false} strip>
      <InBar>{buttons}</InBar>
      {files}
      <Strip>
        <b className="cp-file">{file.name}</b>
        <span className="cp-dim">{all.length} lines</span>
        <span className="cp-find">
          <input ref={field} value={said} placeholder="Find in this file" aria-label="Find in this file" spellCheck={false} onChange={(e) => { typed.current = true; say(e.target.value) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1) } }} />
          <em role="status">{said.trim() ? (hits.length ? `${nth + 1} of ${hits.length}` : 'Not in here') : ''}</em>
          <Btn quiet off={!hits.length} tip="The one before" keys="Shift Enter" pic={<i className="cp-up" />} go={() => step(-1)} />
          <Btn quiet off={!hits.length} tip="The next one" keys="Enter" pic={<i className="cp-down" />} go={() => step(1)} />
        </span>
      </Strip>
      <main className="p-view cp-view">
        {notes}
        <div className="cp-code" ref={box} tabIndex={0} aria-label={name} onScroll={(e) => { const b = e.currentTarget, n = Math.round((b.scrollTop + b.clientHeight * 0.3 - 8) / HIGH) + 1; setHere(b.scrollTop < 4 ? 1 : Math.min(all.length, n)) }}>
          {Array.from({ length: Math.ceil(all.length / HUNDRED) }, (_, h) => (
            <div key={h} className="cp-hundred" style={{ containIntrinsicSize: `auto ${Math.min(HUNDRED, all.length - h * HUNDRED) * HIGH}px` }}>
              {all.slice(h * HUNDRED, (h + 1) * HUNDRED).map((l, i) => { const n = h * HUNDRED + i + 1; return <div key={n} data-line={n} className={`cp-line${n === lit ? ' asked' : ''}${hit?.line === n ? ' found' : ''}`}><u style={{ width: `${wide + 2}ch` }}>{n}</u><code><Text bits={l.length ? l : NOTHING} /></code></div> })}
            </div>
          ))}
        </div>
      </main>
      <Panel right title="In this file">
        {inIt.length ? inIt.map((p) => <Row key={p.line} pic={p.kind === 'class' ? <i className="cp-class" /> : null} name={p.name} deep={p.deep} on={p === inside} go={() => { setLit(p.line); to(p.line, 0.3); setHere(p.line) }} className={p.kind === 'class' ? 'cp-a-class' : ''}><span className="cp-dim">{p.line}</span></Row>) : <p className="cp-none">No classes and no functions.</p>}
      </Panel>
      <Line left={<span>{foot}</span>} middle={<span className="cp-dim">Only to read here. You change it in VS Code.</span>} right={<span className="cp-dim cp-where">Line {here} of {all.length}</span>} />
    </Frame>
  )
}
