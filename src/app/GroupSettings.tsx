import { useState, type FormEvent, type ReactNode } from 'react'
import { mapvis, Nope, type Game, type Group, type Kit } from '../../server/client.ts'
import { Field, Over, useDo, Wrong } from '../ui/Say.tsx'
import type { With } from './App.tsx'
import { useGroup } from './group.ts'
import { Choice, KITS, Sure, type Asks } from './roles.tsx'
import { Key } from './SettingsPage.tsx'
import { Lost, many, Shell } from './Shell.tsx'
import { when } from './time.ts'
import { A, go } from './way.tsx'

type Of = { group: Group; set: (g: Group) => void }

/** what the maps are for, the same for a group and for somebody's own ones. only the way it's kept is different */
interface SetUp { /** null is his own maps */ group: string | null; kit: Kit; game: Game | null; program: boolean; fetched: string | null; /** our own club, where the game takes the maps by itself */ club: boolean; boss: boolean; change: (what: { kit?: Kit; game?: Game | null }) => Promise<unknown>; makeKey: () => Promise<string> }

/** one part of the page. without a button in it there's nothing to send */
const Part = ({ name, say, onSubmit, children }: { name: string; say?: ReactNode; onSubmit?: () => void; children?: ReactNode }) => (
  <form className="a-part" aria-label={name} onSubmit={(e: FormEvent) => (e.preventDefault(), onSubmit?.())}><h2>{name}</h2>{say && <p>{say}</p>}{children}</form>
)

/** what a group is, what it's connected to, and how somebody gets rid of it. who isn't the owner can read it and leave */
export function GroupSettings({ id, home, again }: With & { id: string }) {
  const { group, no, set } = useGroup(id), [asks, setAsks] = useState<Asks | null>(null), me = home.me!
  if (no) return <Lost say={no} />
  const boss = group?.role === 'owner', keep = (g: Group) => { set(g); void again() }, mine = group?.people.find((p) => p.id === me.id)
  const setUp: SetUp | undefined = group && {
    group: id, kit: group.kit, game: group.game, program: group.program, fetched: group.fetched, club: group.kit === 'ocean' && (group.free > 0 || group.maps.some((m) => m.spot)), boss, change: async (what) => keep((await mapvis.changeGroup(id, what)).group),
    makeKey: async () => { const { key } = await mapvis.programKey(id); set({ ...group, program: true }); return key },
  }
  return (
    <Shell home={home} again={again} here={`settings ${id}`} title={group && !boss ? 'About this group' : 'Settings'}>
      {group && setUp && !boss && (
        <div className="a-parts">
          <About group={group} />
          <Part name="Leave the group" say="The maps you made stay in here."><div className="many"><button type="button" className="a-btn" onClick={() => mine && setAsks({ what: 'out', who: mine })}>Leave</button></div></Part>
        </div>
      )}
      {group && setUp && boss && (
        <div className="a-parts">
          <div>
            <Name key={group.id} group={group} set={keep} />
            <Makes {...setUp} />
            <Delete group={group} gone={async () => { go('/'); await again() }} />
          </div>
          <div>
            <Gets {...setUp} />
            <Give group={group} me={me.id} over={(who) => setAsks({ what: 'over', who })} />
          </div>
        </div>
      )}
      {asks && group && <Sure asks={asks} group={group} me={me.id} close={() => setAsks(null)} done={async (g) => { setAsks(null); if (g) set(g); else go('/'); await again() }} />}
    </Shell>
  )
}

/** the same for his own maps, because nobody needs a group for a game */
export function OwnSettings({ home, again }: With) {
  const { own } = home, setUp: SetUp = {
    group: null, ...own, club: false, boss: true, change: async (what) => { await mapvis.changeOwn(what); await again() },
    makeKey: async () => { const { key } = await mapvis.ownProgramKey(); await again(); return key },
  }
  return (
    <Shell home={home} again={again} here="setup" title="Settings" say="Only for My maps. Every group has its own.">
      <div className="a-parts"><div><Makes {...setUp} /><Key has={home.me!.hasKey} again={again} /></div><div><Gets {...setUp} /></div></div>
    </Shell>
  )
}

/** what somebody sees who can't change it: what the group is for, who runs it, and the game its maps go into */
const About = ({ group }: { group: Group }) => (
  <Part name={group.name} say={<span className="n">{group.about || 'Nobody wrote down yet what it is for.'}</span>}>
    <dl className="a-to"><dt>Owner</dt><dd className="n">{group.owner.nick}</dd>{group.game && <><dt>Game</dt><dd className="n">{group.game.name}</dd></>}</dl>
    {group.game?.url && <div className="many"><a className="a-btn" href={group.game.url} target="_blank" rel="noreferrer">Open the game</a></div>}
  </Part>
)

function Name({ group, set }: Of) {
  const [name, setName] = useState(group.name), [about, setAbout] = useState(group.about), { busy, wrong, run } = useDo(), same = name.trim() === group.name && about.trim() === group.about
  const save = async () => { const r = await run(() => mapvis.changeGroup(group.id, { name: name.trim(), about: about.trim() })); if (r) { setName(r.group.name); setAbout(r.group.about); set(r.group) } }
  return (
    <Part name="The group" onSubmit={() => void save()}>
      <Field label="Name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <Field label="What it's for" value={about} maxLength={200} onChange={(e) => setAbout(e.target.value)} />
      <Wrong say={wrong} />
      <div className="many"><button className="a-btn" disabled={busy || !name.trim() || same}>Save</button></div>
    </Part>
  )
}

/** a group that makes islands gets the ocean, the minigames and the words that go with them. everybody else just makes maps */
function Makes({ group, kit, club, boss, change }: SetUp) {
  const { busy, wrong, setWrong, run } = useDo(), [put, setPut] = useState(0), now = KITS.find(([k]) => k === kit)!, name = group ? 'What this group makes' : 'What My maps are'
  if (!boss) return <Part name={name} say={now[1]} />
  const places = async (f?: File) => {
    if (!f) return
    const r = await run(async () => {
      let what: object
      try { what = JSON.parse(await f.text()) } catch { throw new Nope(422, 'json', "That file can't be read.") }
      return mapvis.setPlaces(group!, what)
    })
    if (r) setPut(r.places)
  }
  return (
    <Part name={name}>
      <Choice name={name} all={KITS} now={kit} busy={busy} pick={(k) => { setPut(0); void run(() => change({ kit: k })) }} />
      {group && kit === 'ocean' && !club && <div className="a-state"><span>{put ? `${many(put, 'place')} on the ocean now` : 'Places on the ocean come out of a places.json'}</span><label className="a-btn">Pick the file<input type="file" accept=".json" hidden onClick={() => setWrong('')} onChange={(e) => { void places(e.target.files?.[0]); e.target.value = '' }} /></label></div>}
      <Wrong say={wrong} />
    </Part>
  )
}

const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

const Told = ({ game, children }: { game: Game; children?: ReactNode }) => <>
  <dl className="a-to" style={FULL}><dt>Name</dt><dd className="n">{game.name}</dd>{game.url && <><dt>Address</dt><dd className="n">{short(game.url)}</dd></>}{game.code && <><dt>Code</dt><dd><a className="n" href={game.code} target="_blank" rel="noreferrer">{short(game.code)}</a></dd></>}</dl>
  <div className="many" style={FULL}>{(game.url || game.code) && <a className="a-btn" href={game.url || game.code} target="_blank" rel="noreferrer">Open</a>}{children}</div>
</>
/** a step has its sentence first, and everything under it goes over the whole width */
const FULL = { flex: '1 0 100%', minWidth: 0 } as const

/** how a game gets the maps, in three steps somebody can do without any help: its name, a key, and one line for the terminal. the key is only in here right after it was made */
function Gets({ game, program, fetched, club, change, makeKey }: SetUp) {
  const [more, setMore] = useState(false), rest = more || !club, [open, setOpen] = useState(false), [name, setName] = useState(''), [url, setUrl] = useState(''), [code, setCode] = useState(''), [key, setKey] = useState(''), [sure, setSure] = useState(false), [copied, setCopied] = useState<'key' | 'line' | ''>(''), { busy, wrong, run } = useDo()
  const start = () => { setName(game?.name ?? ''); setUrl(game?.url ?? ''); setCode(game?.code ?? ''); setOpen(true) }
  const save = async (to: Game | null) => { if (await run(async () => { await change({ game: to }); return true })) setOpen(false) }
  const make = async () => { const k = await run(makeKey); if (k) { setKey(k); setCopied(''); setSure(false) } }
  const copy = async (what: 'key' | 'line', text: string) => { await navigator.clipboard?.writeText(text).catch(() => {}); setCopied(what) }
  // it works the same in every terminal. curl is something else in the one that comes with windows
  const line = club ? 'npm run maps' : `node -e "fetch('${location.origin}/api/v1/get-maps.mjs').then(r=>r.text()).then(t=>{require('fs').writeFileSync('get-maps.mjs',t);import('./get-maps.mjs')})" ${key || 'YOUR_KEY'}`
  return (<>
    <Part name={rest ? 'How your game gets the maps' : 'Your game'} say={rest ? undefined : 'Every map you approve goes into this game.'} onSubmit={() => open && void save({ name: name.trim(), url: url.trim(), code: code.trim() })}>
      <ul className="a-list">
        <li>{rest && <b>1. Name your game and where it runs</b>}
          {open ? <>
            <div style={FULL}><Field label="Name" value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} /></div>
            <div style={FULL}><Field label="Its address" placeholder="example.com" value={url} maxLength={300} onChange={(e) => setUrl(e.target.value)} /></div>
            <div style={FULL}><Field label="Where its code is" placeholder="github.com/you/your-game" value={code} maxLength={300} onChange={(e) => setCode(e.target.value)} /></div>
            <div className="many" style={FULL}><button className="a-btn a-yes" disabled={busy || !name.trim()}>Save</button><button type="button" className="a-btn quiet" onClick={() => setOpen(false)}>Cancel</button></div>
          </> : game ? <Told game={game}><button type="button" className="a-btn" onClick={start}>Change</button><button type="button" className="a-btn quiet" disabled={busy} onClick={() => void save(null)}>Disconnect</button></Told>
            : <button type="button" className="a-btn" onClick={start}>Name it</button>}
        </li>
        {rest && <><li><b>{club ? '2. The key is in the folder of MAPVIS already' : key ? '2. Copy the key now, you only see it once' : program ? "2. There's a key" : '2. Make a key for it'}</b>
          {key ? <div className="a-copy" style={FULL}><input className="field" readOnly value={key} aria-label="The key" onFocus={(e) => e.target.select()} /><button type="button" className="a-btn" onClick={() => void copy('key', key)}>{copied === 'key' ? 'Copied' : 'Copy the key'}</button></div>
            : <button type="button" className={`a-btn${program ? ' quiet' : ''}`} disabled={busy} onClick={() => (program ? setSure(true) : void make())}>{program ? 'Make a new one' : 'Make a key'}</button>}
        </li>
        <li><b>{club ? "3. Run this in the game's folder" : "3. Open a terminal in your game's folder and run this line"}</b><button type="button" className="a-btn" onClick={() => void copy('line', line)}>{copied === 'line' ? 'Copied' : 'Copy the line'}</button>
          <div className="write" style={FULL}><textarea className="field" rows={club ? 1 : 5} readOnly spellCheck={false} aria-label="The line" value={line} onFocus={(e) => e.target.select()} /></div>
          <span style={FULL}>{club ? 'It takes every approved map.' : 'Every live map lands in the folder maps, as a picture and a json with the floor, the people and the things. After that it\'s only node get-maps.mjs, and it takes what changed.'}</span>
          {!club && <span className="dim" style={FULL}>It needs Node 18 or newer, from <a className="a-word" href="https://nodejs.org" target="_blank" rel="noreferrer">nodejs.org</a>.</span>}
        </li>
        <li><b className={fetched ? 'teal' : 'dim'} role="status">{fetched ? `Last fetched ${when(fetched)}` : 'Nothing has fetched maps yet'}</b></li></>}
      </ul>
      {!sure && <Wrong say={wrong} />}
      {club && !open && <div className="many"><button type="button" className="a-btn quiet" onClick={() => setMore(!more)}>{more ? 'Less' : 'For whoever builds the game'}</button></div>}
    </Part>
    {sure && <Over title="Make a new key?" close={() => setSure(false)} onSubmit={() => void make()}><p>The one from before stops working right away, so your game needs the new one.</p><Wrong say={wrong} /><div className="many"><button className="button go" disabled={busy}>Make it</button><button type="button" className="button" onClick={() => setSure(false)}>Not now</button></div></Over>}
  </>)
}

function Give({ group, me, over }: { group: Group; me: string; over: (who: Group['people'][number]) => void }) {
  const [next, setNext] = useState(''), others = group.people.filter((p) => p.id !== me), who = others.find((p) => p.id === next)
  return (
    <Part name="Give it to somebody else" say={others.length ? 'They own the group then, and you become an admin.' : <>Only somebody who's in the group can own it. <A className="a-word" to={`/group/${group.id}/members?invite`}>Invite people</A></>} onSubmit={() => who && over(who)}>
      {others.length > 0 && <div className="a-inline"><select className="field" aria-label="The new owner" value={next} onChange={(e) => setNext(e.target.value)}><option value="">Pick the new owner</option>{others.map((p) => <option key={p.id} value={p.id}>{p.nick}</option>)}</select><button className="a-btn" disabled={!who}>Make owner</button></div>}
    </Part>
  )
}

/** the name has to be typed, because this one can't be taken back */
function Delete({ group, gone }: { group: Group; gone: () => Promise<void> }) {
  const [open, setOpen] = useState(false), [name, setName] = useState(''), [mine, setMine] = useState(''), { busy, wrong, setWrong, run } = useDo(), others = group.people.length - 1
  const shut = () => { setOpen(false); setName(''); setMine(''); setWrong('') }
  return (<>
    <Part name="Delete the group" say={others ? <>There {others === 1 ? 'is 1 other person' : `are ${others} other people`} in it. Take them out on <A className="a-word" to={`/group/${group.id}/members`}>Members</A> first, or give the group to one of them.</> : 'Every map in it is gone too, and nobody can bring it back.'} onSubmit={() => setOpen(true)}>
      <div className="many"><button className="a-btn" disabled={others > 0}><span className="alarm">Delete the group</span></button></div>
    </Part>
    {open && (
      <Over title={`Delete ${group.name}?`} close={shut} onSubmit={async () => { if (name.trim() === group.name && await run(() => mapvis.deleteGroup(group.id, mine))) await gone() }}>
        <p>{group.maps.length ? `${many(group.maps.length, 'map')} ${group.maps.length === 1 ? 'goes' : 'go'} with it, and nobody can bring ${group.maps.length === 1 ? 'it' : 'them'} back.` : "Nobody can bring it back."}</p>
        <Field label={`Type ${group.name}`} value={name} autoFocus onChange={(e) => setName(e.target.value)} />
        <Field label="Your own password" type="password" autoComplete="current-password" value={mine} onChange={(e) => setMine(e.target.value)} />
        <Wrong say={wrong} />
        <div className="many"><button className="button go" disabled={busy || name.trim() !== group.name || !mine}>Delete it for good</button><button type="button" className="button" onClick={shut}>Keep it</button></div>
      </Over>
    )}
  </>)
}
