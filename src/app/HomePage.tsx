import { useState } from 'react'
import { mapvis, type Me } from '../../server/client.ts'
import { Field, useDo, Wrong } from '../ui/Say.tsx'
import { Grow } from './Grow.tsx'
import { given } from './given.ts'
import { A, go } from './way.tsx'

export type Door = 'home' | 'start' | 'signin'

/** the first page. it shows what somebody can make here, and there's one thing to press. making an account and signing in happen on it too */
export const HomePage = ({ me, door, then, again }: { me: Me | null; door: Door; then: string; again: () => Promise<void> }) => {
  const more = then === '/' ? '' : `?then=${encodeURIComponent(then)}`
  return (
    <>
      <Grow />
      {door === 'home' || me
        ? <div className="home"><h1>MAPVIS</h1><p>Draw your own island and put it in a game.</p>{me ? <A className="button go" to="/">Your groups</A> : <div className="many"><A className="button go" to="/start">Make an account</A><A className="button" to="/signin">Sign in</A></div>}</div>
        : <div className="home"><Sign key={door} fresh={door === 'start'} then={then} more={more} again={again} /></div>}
    </>
  )
}

/** a nickname and a password, and nothing else */
function Sign({ fresh, then, more, again }: { fresh: boolean; then: string; more: string; again: () => Promise<void> }) {
  const [nick, setNick] = useState(''), [password, setPassword] = useState(''), [no, setNo] = useState(''), { busy, wrong, run, setWrong } = useDo(), link = /^\/join\/([\w-]+)$/.exec(then)?.[1]
  const enter = async () => {
    const empty = !nick.trim() ? 'username' : !password ? 'password' : ''
    setNo(empty === 'username' ? 'Type your nickname first.' : empty ? 'Type your password first.' : '')
    if (empty) return document.querySelector<HTMLElement>(`.a-door [name=${empty}]`)?.focus()
    if (fresh && /\s/.test(nick.trim())) return setWrong("A nickname can't have a space in it.")
    if (!(await run(() => (fresh ? mapvis.signUp : mapvis.signIn)(nick.trim(), password)))) return
    given.password = fresh ? '' : password
    // whoever comes with a link is in the group with the same press
    const group = link && (await mapvis.join(link).then(() => mapvis.invited(link)).catch(() => null))?.group.id
    go(group ? `/group/${group}` : then, true)
    await again()
  }
  return (
    <form className="a-door" onSubmit={(e) => (e.preventDefault(), void enter())}>
      <h2>{fresh ? 'Make an account' : 'Sign in'}</h2>
      {fresh && <p>Pick any nickname. No email, no real name.</p>}
      <Field label="Nickname" value={nick} onChange={(e) => setNick(e.target.value)} name="username" autoComplete="username" maxLength={20} autoFocus />
      <Field label="Password" value={password} onChange={(e) => setPassword(e.target.value)} name="password" type="password" placeholder={fresh ? '8 letters or more' : undefined} autoComplete={fresh ? 'new-password' : 'current-password'} />
      <Wrong say={wrong || no} />
      {/* nobody gave us an address to write to, so the owner is the only one who can help */}
      {wrong && !fresh && <p>Try it once more. If you forgot it, the owner of your group can give you a new one.</p>}
      <button className="button go" disabled={busy}>{fresh ? 'Make the account' : 'Sign in'}</button>
      <p className="dim">{fresh ? 'You have one already?' : 'New here?'} <A to={(fresh ? '/signin' : '/start') + more}>{fresh ? 'Sign in' : 'Make an account'}</A></p>
    </form>
  )
}
