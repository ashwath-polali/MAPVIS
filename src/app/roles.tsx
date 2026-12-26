import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { mapvis, type Group } from '../../server/client.ts'
import { Field, Over, useDo, Wrong } from '../ui/Say.tsx'

export type Role = keyof typeof ROLES
export type Pickable = Exclude<Role, 'owner'>
export type Person = Group['people'][number]

/** the four roles in a group, and one line about each. the database still says helper to an admin */
export const ROLES = {
  owner: ['Owner', 'Everything, also members, painting and settings'],
  helper: ['Admin', "Edits every map and approves other people's work"],
  member: ['Can edit', 'Edits every map, an admin approves it'],
  viewer: ['Can only look', 'Sees everything, changes nothing'],
} as const

/** the role of somebody, and the list to pick another one from. making him the owner is in there too */
export function RolePick({ who, role, busy, pick, own }: { who: string; role: Pickable; busy: boolean; pick: (r: Pickable) => void; own: () => void }) {
  const [open, setOpen] = useState(false), [up, setUp] = useState(false), box = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null)
  const shut = () => { setOpen(false); box.current?.querySelector<HTMLElement>('button')?.focus() }
  // at the end of a long list it opens to the top
  useLayoutEffect(() => {
    if (!open) return
    const r = box.current!.getBoundingClientRect()
    setUp(r.bottom + list.current!.offsetHeight + 12 > innerHeight && r.top > list.current!.offsetHeight + 60)
    list.current!.querySelector<HTMLElement>('[aria-checked=true]')?.focus()
  }, [open])
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    addEventListener('pointerdown', away, true)
    return () => removeEventListener('pointerdown', away, true)
  }, [open])
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); return shut() }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step || !open) return
    e.preventDefault()
    const all = [...list.current!.querySelectorAll<HTMLElement>('button')], at = all.indexOf(document.activeElement as HTMLElement)
    all[(at + step + all.length) % all.length].focus()
  }
  return (
    <div className="a-role" ref={box} onKeyDown={key}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`${who}: ${ROLES[role][0]}`} disabled={busy} onClick={() => setOpen(!open)}>{ROLES[role][0]}</button>
      {open && (
        <div className={`a-roles${up ? ' up' : ''}`} role="menu" ref={list} aria-label={`What ${who} may do`}>
          {(['helper', 'member', 'viewer'] as const).map((r) => <button type="button" key={r} role="menuitemradio" aria-checked={r === role} onClick={() => { shut(); if (r !== role) pick(r) }}><b>{ROLES[r][0]}</b><span>{ROLES[r][1]}</span></button>)}
          <button type="button" role="menuitem" className="own" onClick={() => { setOpen(false); own() }}><b>Make owner</b><span>The group is theirs, and you become an admin</span></button>
        </div>
      )}
    </div>
  )
}

/** what the maps of a group are, or somebody's own ones. islands get the ocean, the minigames and the words that go with them */
export const KITS = [['plain', 'Maps of any kind', 'For a game, a website, a story or a class'], ['ocean', 'Islands on an ocean for a game', 'Every map is an island, and all of them share one ocean']] as const

/** a few things to pick one from, with a line about each */
export const Choice = <T extends string>({ name, all, now, busy, pick, two }: { name: string; all: readonly (readonly [T, string, string])[]; now: T; busy?: boolean; pick: (t: T) => void; two?: boolean }) => (
  <fieldset className={`a-pick${two ? ' a-two' : ''}`} disabled={busy}><legend>{name}</legend>
    {all.map(([id, says, line]) => <label key={id}><input type="radio" name={name} checked={id === now} onChange={() => pick(id)} /><b>{says}</b><span>{line}</span></label>)}
  </fieldset>
)

export type Asks = { what: 'password' | 'out' | 'over'; who: Person }

/** for things nobody should do by accident. the owner types his own password for the big ones. done gets nothing when he isn't in the group any more */
export function Sure({ asks: { what, who }, group, me, close, done }: { asks: Asks; group: Group; me: string; close: () => void; done: (g: Group | null) => Promise<void> }) {
  const [mine, setMine] = useState(''), [fresh, setFresh] = useState(''), [copied, setCopied] = useState(false), { busy, wrong, run } = useDo(), left = who.id === me
  const go = async () => {
    if (what === 'out') { const r = await run(() => mapvis.takeOut(group.id, who.id)); if (r) await done(r.group) }
    if (what === 'over') { const r = await run(() => mapvis.handOver(group.id, who.id, mine)); if (r) await done(r.group) }
    if (what === 'password') { const r = await run(() => mapvis.passwordFor(group.id, who.id, mine)); if (r) setFresh(r.password) }
  }
  if (fresh) return (
    <Over title={`A password for ${who.nick}`} close={close} onSubmit={async () => { await navigator.clipboard?.writeText(fresh).catch(() => {}); setCopied(true) }}>
      <b className="a-code">{fresh}</b>
      <p>Give it to {who.nick}. It works once, and then {who.nick} picks a new one. You can't see it here again.</p>
      <div className="many"><button className="button go">{copied ? 'Copied' : 'Copy it'}</button><button type="button" className="button" onClick={close}>Done</button></div>
    </Over>
  )
  const [title, says, word] = what === 'out'
    ? left ? ['Leave the group?', `The maps you made stay in ${group.name}. You need a new link to get back in.`, 'Leave'] : [`Take ${who.nick} out?`, 'The maps they made stay here. The invite link stops working too, so nobody gets back in with the old one.', 'Take out']
    : what === 'over' ? [`Make ${who.nick} the owner?`, `The group belongs to ${who.nick} then, and you become an admin.`, 'Make owner'] : [`Did ${who.nick} forget the password?`, 'You get a new one to pass on. The old one stops working right away.', 'Make a new password']
  return (
    <Over title={title} close={close} onSubmit={() => void go()}>
      <p>{says}</p>
      {what !== 'out' && <Field label="Your own password" type="password" autoComplete="current-password" value={mine} onChange={(e) => setMine(e.target.value)} />}
      <Wrong say={wrong} />
      <div className="many"><button className="button go" disabled={busy || (what !== 'out' && !mine)}>{word}</button><button type="button" className="button" onClick={close}>Not now</button></div>
    </Over>
  )
}
