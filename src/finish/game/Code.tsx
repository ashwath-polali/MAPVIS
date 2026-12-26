import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Btn } from '../../ui/pro.tsx'
import type { Now, Size } from './edit.ts'
import { only, whole, type Row } from './python.ts'

const WORDS = /("(?:[^"\\]|\\.)*"|#.*$|\b(?:from|import|class|def|for|in|True|False|None|pass)\b|\bself\b|\b\d+(?:\.\d+)?\b|\b[A-Z]\w*(?=\()|\b\w+(?=\())/
/** python in the colors every editor gives it */
export const colored = (line: string) => line.split(WORDS).map((p, i) => {
  if (!p) return null
  const kind = i % 2 === 0 ? '' : p[0] === '"' ? 'str' : p[0] === '#' ? 'rem' : /^\d/.test(p) ? 'num' : p === 'self' ? 'own' : /^(from|import|class|def|for|in|True|False|None|pass)$/.test(p) ? 'key' : 'fun'
  return kind ? <i key={i} className={kind}>{p}</i> : p
})

/** the python this page makes, for what's chosen or for all of it. a click on a line chooses the thing it's about */
export function Code({ now, picked, art, painted, title, size, pick, write, names, can, many, wrong, from }: { /** everything the code can do, to look it up */ can?: ReactNode; /** the list of names, and how many there are */ names: ReactNode; many: number; wrong?: boolean; /** this scene came out of the code, so the python in here would only be a second one */ from?: { file: string; go: () => void }; size?: Size; now: Now; picked: string[]; art: Record<string, unknown>; painted: boolean; title: string; pick: (ids: string[]) => void; write?: () => void }) {
  const [see, setSee] = useState<'names' | 'can' | 'one' | 'all'>('names'), [done, setDone] = useState(false), body = useRef<HTMLPreElement>(null), looks = see === 'can' && !!can, listed = !looks && (see === 'names' || !!from), few = picked.length > 0 && see !== 'all'
  const { rows, where } = useMemo(() => (few ? only(now.kept, now.place, art, painted, picked, size) : { rows: whole(now.kept, now.place, art, painted, title, size), where: '' }), [now, picked, art, painted, title, few])
  const text = rows.map((r) => r.text).join('\n'), lit = (r: Row) => !few && !!r.of?.some((id) => picked.includes(id))
  useEffect(() => setDone(false), [text])
  useEffect(() => { if (!few) body.current?.querySelector('.lit')?.scrollIntoView({ block: 'nearest' }) }, [picked.join(), few])
  const box = useRef<HTMLElement>(null)
  useEffect(() => { if (listed) box.current?.querySelector('.gp-named.on')?.scrollIntoView({ block: 'nearest' }) }, [picked.join(), listed])
  return (
    <section className="gp-code" aria-label="Python" ref={box}>
      <div className="p-head gp-codehead">
        <button type="button" className={listed ? 'on' : ''} onClick={() => setSee('names')}>Names for your code{many > 0 && <em className={wrong ? 'wrong' : ''}>{many}</em>}</button>
        {can && <button type="button" className={looks ? 'on' : ''} onClick={() => setSee('can')}>What your code can do</button>}
        {!from && <button type="button" className={!listed && !looks && few ? 'on' : ''} disabled={!picked.length} onClick={() => setSee('one')}>{picked.length > 1 ? 'These' : 'This one'}</button>}
        {!from && <button type="button" className={!listed && !looks && !few ? 'on' : ''} onClick={() => setSee('all')}>All of the Python</button>}
        <span className="gp-where">{listed || looks ? '' : where}</span>
        {from && <Btn go={from.go}>Open {from.file}</Btn>}
        {write && !listed && !looks && <Btn quiet go={write}>Where does it go?</Btn>}
        {!listed && !looks && <Btn off={!text} go={() => void navigator.clipboard.writeText(`${text}\n`).then(() => { setDone(true); setTimeout(() => setDone(false), 1600) }, () => {})}>{done ? 'Copied' : 'Copy'}</Btn>}
      </div>
      {looks ? can : listed ? names : <pre ref={body}>{rows.map((r, i) => <div key={i} className={`${lit(r) ? 'lit' : ''}${r.of ? ' of' : ''}`} onClick={r.of && (() => pick(r.of!))}>{r.text ? colored(r.text) : ' '}</div>)}</pre>}
    </section>
  )
}
