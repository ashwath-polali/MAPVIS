import { useMemo, useState } from 'react'
import { CAN, find, lineFor, readIt, WANTS, type Can as One } from './can.ts'
import { colored } from './Code.tsx'

/** what the code can do, by what somebody wants. a click on one copies its line, and with something chosen on the Scene its name is in it already */
export function Can({ name }: { name?: string }) {
  const [said, setSaid] = useState(''), [want, setWant] = useState<string>(), [done, setDone] = useState<One | null>(null), all = useMemo(() => find(said, want), [said, want]), looks = !!said.trim()
  const copy = (c: One) => void navigator.clipboard.writeText(`${lineFor(c, name)}\n`).then(() => { setDone(c); setTimeout(() => setDone((d) => (d === c ? null : d)), 1600) }, () => {})
  const row = (c: One) => { const way = readIt(c), line = lineFor(c, name), from = c.game ? `${c.island}, ${c.game}` : c.island; return (
    <div key={`${c.at} ${c.row} ${c.say}`} role="listitem" className={`gp-canone${done === c ? ' done' : ''}`}>
      <button type="button" data-tip={line.includes('\n') ? line : undefined} aria-label={`Copy: ${c.say}`} onClick={() => copy(c)}><span>{c.say}</span><code>{line.split('\n').map((l, i) => <div key={i}>{colored(l)}</div>)}</code><em>{done === c ? 'Copied' : 'Copy'}</em></button>
      {way ? <a className="gp-at" href={way} target="_blank" rel="noreferrer" data-tip={`Line ${c.row} of ${c.at.split('/')[1]}`}>{from}</a> : <span className="gp-at" data-tip={`${c.at} in your folder of the islands`}>{from}</span>}
    </div>
  ) }
  return (
    <div className="gp-can">
      <div className="gp-canhead">
        <input className="p-field" type="search" value={said} placeholder="Find timer, dark, jump" aria-label="Find something your code can do" spellCheck={false} onChange={(e) => setSaid(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && all[0]) copy(all[0]); if (e.key === 'Escape') setSaid('') }} />
        <nav aria-label="What you want">{WANTS.map((w) => <button key={w} type="button" className={w === want ? 'on' : ''} aria-pressed={w === want} onClick={() => setWant(w === want ? undefined : w)}>{w}</button>)}</nav>
      </div>
      <div className="gp-cans" role="list">
        {looks ? all.map(row) : WANTS.map((w) => { const of = all.filter((c) => c.want === w); return of.length > 0 && <section key={w}><h5>{w}</h5>{of.map(row)}</section> })}
        {!all.length && <p className="gp-none">{want && find(said).length ? <>Nothing here, but in <button type="button" onClick={() => setWant(undefined)}>all {CAN.length}</button></> : 'Nothing with that word. Try another one.'}</p>}
      </div>
    </div>
  )
}
