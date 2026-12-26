import { useEffect, useState } from 'react'
import { mapvis, type Group, type Link } from '../../server/client.ts'
import { Over, useDo, Wrong } from '../ui/Say.tsx'
import type { With } from './App.tsx'
import { useGroup } from './group.ts'
import { Choice, RolePick, ROLES, Sure, type Asks, type Person, type Pickable } from './roles.tsx'
import { Lost, many, Shell } from './Shell.tsx'
import { day, when } from './time.ts'
import { A, go } from './way.tsx'

/** everybody in the group, their roles and what they work on. the owner changes the roles in here, and asks new people in */
export function MembersPage({ id, home, again, invite }: With & { id: string; /** right after he started the group */ invite: boolean }) {
  const { group, no, load, set } = useGroup(id), [open, setOpen] = useState(invite), [asks, setAsks] = useState<Asks | null>(null), { busy, wrong, run } = useDo(), me = home.me!
  if (no) return <Lost say={no} />
  const boss = group?.role === 'owner', alone = group?.people.length === 1
  const role = async (p: Person, to: Pickable) => { const r = await run(() => mapvis.setRole(id, p.id, to)); if (r) set(r.group) }
  const ask = <button type="button" className="a-btn gold" onClick={() => setOpen(true)}>Invite people</button>
  return (
    <Shell home={home} again={again} here={`members ${id}`} title="Members" count={group && many(group.people.length, 'person', 'people')} tools={boss && !alone && ask}>
      <Wrong say={wrong} />
      {group && (
        <div className={`a-table a-folk${boss ? ' boss' : ''}`} role="table" aria-label="Members">
          <div className="a-row a-cols" role="row"><span role="columnheader">Nickname</span><span role="columnheader">Role</span><span role="columnheader">Working on</span><span role="columnheader">In since</span></div>
          {group.people.map((p) => (
            <div className="a-row" role="row" key={p.id}>
              <b role="cell" className="n">{p.nick}{p.id === me.id && <span className="dim"> (you)</span>}</b>
              {boss && p.role !== 'owner' ? <div role="cell"><RolePick who={p.nick} role={p.role as Pickable} busy={busy} pick={(r) => void role(p, r)} own={() => setAsks({ what: 'over', who: p })} /></div> : <span role="cell" className="a-is">{ROLES[p.role as Pickable | 'owner'][0]}</span>}
              <span role="cell" className="a-maps">{p.maps.length ? <>{p.maps.slice(0, 2).map((m) => <A key={m.id} to={`/map/${m.slug}`} className="n">{m.title}</A>)}{p.maps.length > 2 && <A className="dim" to={`/group/${id}`}>and {p.maps.length - 2} more</A>}</> : <span className="dim">nothing right now</span>}</span>
              <span role="cell" className="dim">{day(p.since)}</span>
              {boss && p.role !== 'owner' && <span className="a-does"><button type="button" className="a-btn quiet" data-tip={`${p.nick} forgot it`} onClick={() => setAsks({ what: 'password', who: p })}>New password</button><button type="button" className="a-btn quiet" onClick={() => setAsks({ what: 'out', who: p })}>Take out</button></span>}
            </div>
          ))}
        </div>
      )}
      {group && boss && alone && (
        <div className="a-empty a-alone"><p>It's only you so far. Everybody you invite gets one of these roles.</p>
          <dl>{Object.values(ROLES).map(([name, line]) => <div key={name}><dt>{name}</dt><dd>{line}</dd></div>)}</dl>
          {ask}
        </div>
      )}
      {open && group?.link && <Invite group={group} close={() => { setOpen(false); if (invite) go(`/group/${id}/members`, true) }} again={load} />}
      {asks && group && <Sure key={asks.what} asks={asks} group={group} me={me.id} close={() => setAsks(null)} done={async (g) => { setAsks(null); if (g) set(g); await again() }} />}
    </Shell>
  )
}

type Days = 0 | 1 | 7 | 30
const LONG: [Days, string][] = [[1, 'A day'], [7, 'A week'], [30, 'A month'], [0, 'Until I turn it off']]
const COMES = (['member', 'viewer'] as const).map((r) => [r, ...ROLES[r]] as const)

/** one link for everybody. it's on as soon as this opens, and it says how long it works and what somebody may do who comes in with it */
function Invite({ group, close, again }: { group: Group; close: () => void; again: () => Promise<unknown> }) {
  const [link, setLink] = useState<Link>(group.link!), [copied, setCopied] = useState(false), { busy, wrong, run } = useDo(), way = `${location.origin}/join/${link.code}`
  /** what he picked last time. a link that's running shows how much of it is left */
  const [days, setDays] = useState(() => (link.until ? [1, 7, 30].find((d) => +new Date(link.until!) - Date.now() <= d * 86_400_000) ?? 30 : link.on ? 0 : 7) as Days)
  const set = async (what: Parameters<typeof mapvis.groupLink>[1]) => { const r = await run(() => mapvis.groupLink(group.id, what)); if (r) { setLink(r.link); setCopied(false); await again() } }
  useEffect(() => { if (!link.on) void set({ on: true, days }) }, [])
  const copy = async () => {
    await navigator.clipboard?.writeText(way).catch(() => {})
    document.querySelector<HTMLInputElement>('.a-link')?.select()
    setCopied(true)
  }
  return (
    <Over title="Invite people" close={close} onSubmit={() => (link.on ? copy() : set({ on: true, days }))}>
      {link.on ? <>
        <div className="a-copy"><input className="field a-link" readOnly value={way} aria-label="The link" onFocus={(e) => e.target.select()} /><button className="button go">{copied ? 'Copied' : 'Copy the link'}</button></div>
        <p>Whoever opens it signs in and is in {group.name}.{location.hostname === 'localhost' && ' MAPVIS only runs on this computer right now, so the link only opens here.'}</p>
        <Choice name="What they may do" all={COMES} now={link.role} busy={busy} pick={(role) => void set({ role })} two />
        <label className="write"><b>How long the link works</b><select className="field" value={days} disabled={busy} onChange={(e) => { const d = Number(e.target.value) as Days; setDays(d); void set({ days: d }) }}>{LONG.map(([n, says]) => <option key={n} value={n}>{says}</option>)}</select></label>
        <div className="a-last"><span className="dim">{link.until ? `It stops ${when(link.until)}.` : 'It works until you turn it off.'}</span><button type="button" className="a-btn quiet" data-tip="The old one stops right away" disabled={busy} onClick={() => set({ on: true, fresh: true })}>New link</button><button type="button" className="a-btn quiet" disabled={busy} onClick={() => set({ on: false })}>Turn it off</button></div>
      </> : <><p>The link is off, so nobody can come in with it.</p><button className="button go" disabled={busy}>Turn it on</button></>}
      <Wrong say={wrong} />
    </Over>
  )
}
