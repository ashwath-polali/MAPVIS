import { useState } from 'react'
import type { Card, Home } from '../../server/client.ts'
import { Field, Over, Wrong } from '../ui/Say.tsx'
import './places.css'
import type { With } from './App.tsx'
import { Look, Pic } from './Card.tsx'
import { Band, Empty, many, StartGroup } from './Shell.tsx'
import { A, go } from './way.tsx'

type In = Home['groups'][number]
/** what he is in a group, in plain words */
export const YOU = { owner: "You're the owner", helper: "You're an admin", member: 'You can edit', viewer: 'You can only look', asked: "You asked to join. The owner hasn't said yes yet." } as const

/** the first page of somebody who's signed in: his groups, and his own maps after them */
export function GroupsPage({ home, again }: With) {
  const [open, setOpen] = useState<'group' | 'link' | null>(null), mine = home.maps.filter((m) => !m.group), none = !home.groups.length
  const buttons = <><button type="button" className="a-btn" onClick={() => setOpen('link')}>Join with a link</button><button type="button" className="a-btn gold" onClick={() => setOpen('group')}>New group</button></>
  return (
    <>
      <div className="a-back" />
      <main className="a-main g-main">
        <Band />
        <header className="a-head"><div><h1>Your groups</h1></div>{!none && <div className="a-tools">{buttons}</div>}</header>
        {none && <Empty say="You're in no group yet. Make one, or join one with the link somebody sent you."><div className="a-tools">{buttons}</div></Empty>}
        <div className="g-cards">
          {home.groups.map((g) => <Group key={g.id} group={g} />)}
          <article className="g-card">
            <A to="/maps"><Pictures maps={mine.slice(0, 4)} /><span className="g-foot"><b>My maps</b><em>Only you see these</em><span>{many(mine.length, 'map')}</span></span></A>
          </article>
        </div>
      </main>
      {open === 'group' && <StartGroup again={again} close={() => setOpen(null)} />}
      {open === 'link' && <JoinLink close={() => setOpen(null)} />}
    </>
  )
}

function Group({ group: g }: { group: In }) {
  const foot = <span className="g-foot"><b className="n">{g.name}</b><em>{YOU[g.role]}</em>{g.role !== 'asked' && <span>{many(g.maps, 'map')}, {many(g.people, 'member')}</span>}</span>
  if (g.role === 'asked') return <article className="g-card"><div><Pictures urls={[]} />{foot}</div></article>
  return (
    <article className="g-card">
      <A to={`/group/${g.id}`}><Pictures urls={g.pictures} />{foot}</A>
      {g.waiting > 0 && <A className="g-wants" to={`/group/${g.id}/yes`}>{g.waiting} {g.waiting === 1 ? 'needs' : 'need'} your yes</A>}
    </article>
  )
}

/** up to four of its maps. with fewer than four there's one big one */
function Pictures({ urls, maps }: { urls?: string[]; maps?: Card[] }) {
  const all = maps ? maps.map((m, i) => <Pic key={m.id} map={m} i={i} />) : urls!.map((u, i) => <Look key={u} url={u} i={i} />)
  return <span className={`g-pics${all.length === 4 ? ' g-four' : ''}`}>{all.length === 4 ? all.map((p) => <span key={p.key}>{p}</span>) : <span className={all.length ? undefined : 'g-none'}>{all[0]}</span>}</span>
}

/** the link somebody sent him. the code in it is all it needs */
function JoinLink({ close }: { close: () => void }) {
  const [link, setLink] = useState(''), [wrong, setWrong] = useState('')
  const open = () => {
    const code = /(?:^|\/join\/)([\w-]{6,})\/?(?:[?#].*)?$/.exec(link.trim())?.[1]
    if (!code) return setWrong("That's not a link into a group. It looks like this: mapvis/join/abc123.")
    close()
    go(`/join/${code}`)
  }
  return (
    <Over title="Join with a link" close={close} onSubmit={open}>
      <Field label="Paste the link here" value={link} autoFocus spellCheck={false} onChange={(e) => { setLink(e.target.value); setWrong('') }} />
      <Wrong say={wrong} />
      <button className="button go" disabled={!link.trim()}>Open it</button>
    </Over>
  )
}
