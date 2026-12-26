import { useState, type FormEvent, type ReactNode } from 'react'
import { mapvis } from '../../server/client.ts'
import { Field, useDo, Wrong } from '../ui/Say.tsx'
import type { With } from './App.tsx'
import { given } from './given.ts'
import { forgetGroups } from './group.ts'
import { Shell, StartGroup } from './Shell.tsx'
import { go } from './way.tsx'

/** what belongs to somebody's own account, all of it on one page */
export function SettingsPage({ home, again, group }: With & { /** somebody who wants to start a group comes here from other pages */ group: boolean }) {
  const me = home.me!
  return (
    <Shell home={home} again={again} here="settings" title="Your account" say="Only your name and your password. Everything about a group is in that group's Settings.">
      <div className="a-parts">
        <div>
          <Nick now={me.nick} again={again} />
          <Password owner={me.home} nick={me.nick} />
        </div>
        <div>
          <Out again={again} />
          <Delete again={again} />
        </div>
      </div>
      {group && <StartGroup again={again} close={() => go('/settings', true)} />}
    </Shell>
  )
}

/** one part of it */
const Part = ({ name, say, onSubmit, children }: { name: string; say?: ReactNode; onSubmit?: () => void; children: ReactNode }) => (
  <form className="a-part" aria-label={name} onSubmit={(e: FormEvent) => (e.preventDefault(), onSubmit?.())}><h2>{name}</h2>{say && <p>{say}</p>}{children}</form>
)

function Nick({ now, again }: { now: string; again: () => Promise<void> }) {
  const [nick, setNick] = useState(now), [done, setDone] = useState(false), { busy, wrong, run } = useDo()
  return (
    <Part name="Nickname" say="Everybody sees it, and you sign in with it." onSubmit={async () => { if (await run(() => mapvis.newNick(nick))) { setDone(true); forgetGroups(); await again() } }}>
      <div className="a-inline"><input className="field" aria-label="Nickname" name="username" autoComplete="username" spellCheck={false} maxLength={20} value={nick} onChange={(e) => (setDone(false), setNick(e.target.value))} /><button className="a-btn" disabled={busy || !nick.trim() || nick.trim() === now}>Change it</button></div>
      {wrong ? <Wrong say={wrong} /> : done && nick === now ? <span className="teal" role="status">Changed. Sign in as {now} next time.</span> : null}
    </Part>
  )
}

function Password({ owner, nick }: { owner: { name: string; owner: string } | null; nick: string }) {
  const [now, setNow] = useState(''), [next, setNext] = useState(''), [done, setDone] = useState(false), { busy, wrong, run } = useDo()
  return (
    <Part name="Password" say={owner?.owner === nick ? `You own ${owner.name}, so nobody else can give you a new one. Write it down.` : owner ? <>If you ever forget it, <span className="n">{owner.owner}</span> from {owner.name} can give you a new one.</> : 'Remember it well. Nobody can give you a new one until you are in a group.'} onSubmit={async () => { if (await run(() => mapvis.newPassword(now, next))) { setDone(true); setNow(''); setNext('') } }}>
      <div className="pair wide"><Field label="The old one" type="password" autoComplete="current-password" value={now} onChange={(e) => (setDone(false), setNow(e.target.value))} /><Field label="The new one" type="password" autoComplete="new-password" placeholder="8 letters or more" value={next} onChange={(e) => (setDone(false), setNext(e.target.value))} /></div>
      {wrong ? <Wrong say={wrong} /> : done ? <span className="teal" role="status">Changed. You're signed out everywhere else.</span> : null}
      <div className="many"><button className="a-btn" disabled={busy || !now || !next}>Change it</button></div>
    </Part>
  )
}

function Out({ again }: { again: () => Promise<void> }) {
  const { busy, wrong, run } = useDo(), out = async (everywhere: boolean) => { if (await run(() => mapvis.signOut(everywhere))) { forgetGroups(); go('/', true); await again() } }
  return (
    <Part name="Signing out" say="Everywhere means every computer you ever signed in on, and the game you play out of VS Code.">
      <div className="many"><button type="button" className="a-btn" disabled={busy} onClick={() => out(false)}>Sign out here</button><button type="button" className="a-btn" disabled={busy} onClick={() => out(true)}>Sign out everywhere</button></div>
      <Wrong say={wrong} />
    </Part>
  )
}

/** the key for his own maps. it lies in the settings of My maps, because every group has another one */
export function Key({ has, again }: { has: boolean; again: () => Promise<void> }) {
  const [key, setKey] = useState(''), { busy, wrong, run } = useDo(), set = async (k: string | null) => { if (await run(() => mapvis.ownKey(k))) { setKey(''); await again() } }
  return (
    <Part name="PixelLab key" say="Your own maps get painted with it. Every group has its own key, on its page Painting." onSubmit={() => set(key.trim())}>
      <div className="a-inline"><input className="field" type="password" autoComplete="off" aria-label="PixelLab key" placeholder={has ? 'You have one. Type another to change it' : 'None yet'} value={key} onChange={(e) => setKey(e.target.value)} /><button className="a-btn" disabled={busy || !key.trim()}>Keep it</button>{has && <button type="button" className="a-btn" disabled={busy} onClick={() => set(null)}>Take it out</button>}</div>
      <Wrong say={wrong} />
    </Part>
  )
}

function Delete({ again }: { again: () => Promise<void> }) {
  const [open, setOpen] = useState(false), [password, setPassword] = useState(''), { busy, wrong, run } = useDo()
  return (
    <Part name="Delete the account" say="Your own maps are gone for good then. What you made in a group stays there." onSubmit={async () => { if (await run(() => mapvis.deleteMe(password))) { go('/', true); await again() } }}>
      {open ? <><Field label="Your password" type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} /><Wrong say={wrong} /><div className="many"><button className="a-btn" disabled={busy || !password}><span className="alarm">Delete it for good</span></button><button type="button" className="a-btn quiet" onClick={() => setOpen(false)}>Keep it</button></div></> : <div className="many"><button type="button" className="a-btn" onClick={() => setOpen(true)}>Delete the account</button></div>}
    </Part>
  )
}

/** the owner gave him a new password, so he picks his own one before anything else */
export function PickPage({ again }: { again: () => Promise<void> }) {
  const [knows, setKnows] = useState(!!given.password), [now, setNow] = useState(given.password), [next, setNext] = useState(''), { busy, wrong, run } = useDo()
  const keep = async () => {
    if (await run(() => mapvis.newPassword(now, next))) { given.password = ''; go('/', true); return again() }
    if (next.length > 7) setKnows(false)
  }
  return (
    <>
      <div className="sea"><img src="/look/sea.webp" alt="" /></div>
      <div className="home">
        <form className="a-door" onSubmit={(e) => (e.preventDefault(), void keep())}>
          <h2>Pick your own password</h2>
          <p>The one you got only works once, so take one that only you know.</p>
          {!knows && <Field label="The one you got" type="password" value={now} onChange={(e) => setNow(e.target.value)} autoFocus />}
          <Field label="Your own one" type="password" autoComplete="new-password" placeholder="8 letters or more" value={next} onChange={(e) => setNext(e.target.value)} autoFocus={knows} />
          <Wrong say={wrong} />
          <button className="button go" disabled={busy}>Keep it</button>
        </form>
      </div>
    </>
  )
}
