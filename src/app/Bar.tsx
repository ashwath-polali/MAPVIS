import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { mapvis, type Home, type Me } from '../../server/client.ts'
import { plain } from '../ui/Say.tsx'
import '../ui/app.css'
import { dropOn, useDragged } from './drag.ts'
import { forgetGroups } from './group.ts'
import { saved } from './leaving.ts'
import { A, go } from './way.tsx'

/** where somebody is, from left to right. one with an address is a link, and one that's a folder takes what he drags onto it */
export type Way = [name: string, to?: string, folder?: string][]

/** the bar on top of every page: MAPVIS at the left, then where he is, and his nickname at the right.
    an island, the ocean and a review draw the middle by themselves (.p-bar), and leave room for the two ends with --brand and --you */
export function Bar({ home, again, at }: { home: Home; again: () => Promise<void>; /** null when the page has a bar of its own for the middle */ at: Way | null }) {
  const last = at?.[at.length - 1]?.[0], held = useDragged()
  useEffect(() => { if (at) document.title = last ? `${last} · MAPVIS` : 'MAPVIS' }, [last, !at])
  return (
    <>
      {at && <header className="a-bar">{at.map(([name, to, folder], i) => <Fragment key={to ?? name}>{i > 0 && <i />}{to && i < at.length - 1 ? <A className={`n${folder ? dropOn(held, folder) : ''}`} to={to} data-folder={folder}>{name}</A> : <b className="n">{name}</b>}</Fragment>)}</header>}
      <A className="a-brand" to="/"><img src="/look/compass.webp" alt="" />MAPVIS</A>
      {home.me && <You me={home.me} again={again} />}
    </>
  )
}

/** his nickname, and behind it everything that belongs to him and to no island */
function You({ me, again }: { me: Me; again: () => Promise<void> }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null)
  // the pages leave exactly as much room as the name needs
  useLayoutEffect(() => {
    const root = document.documentElement.style, e = box.current!, fit = () => root.setProperty('--you', `${e.offsetWidth}px`), o = new ResizeObserver(fit)
    fit()
    o.observe(e)
    return () => { o.disconnect(); root.setProperty('--you', '0px') }
  }, [])
  useEffect(() => {
    if (!open) return
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('pointerdown', out, true)
    addEventListener('blur', out)
    box.current!.querySelector<HTMLElement>('[role=menuitem]')?.focus()
    return () => { removeEventListener('pointerdown', out, true); removeEventListener('blur', out) }
  }, [open])
  const key = (e: KeyboardEvent) => {
    if (!open) return
    const all = [...box.current!.querySelectorAll<HTMLElement>('[role=menuitem]')], i = all.indexOf(document.activeElement as HTMLElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key]
    if (e.key === 'Tab') setOpen(false)
    if (e.key === 'Escape') { setOpen(false); button.current?.focus() }
    if (to !== undefined || e.key === 'Escape') { e.preventDefault(); e.stopPropagation() }
    if (to !== undefined) all[(to + all.length) % all.length]?.focus()
  }
  const out = async () => {
    setOpen(false)
    setBusy(true)
    try {
      // an open island saves first, and only then he's out
      go('/')
      await saved()
      await mapvis.signOut()
      forgetGroups()
      await again()
    } catch (e) {
      setBusy(false)
      setWrong(plain(e))
    }
  }
  const to = (name: string, way: string) => <A role="menuitem" tabIndex={-1} to={way} onClick={() => setOpen(false)}>{name}</A>
  return (
    <div className="a-you" ref={box} onKeyDown={key}>
      <button ref={button} type="button" className={open ? 'open' : ''} aria-haspopup="menu" aria-expanded={open} aria-label={`${me.nick}, your account and signing out`} disabled={busy} onClick={() => { setWrong(''); setOpen(!open) }}><span className="n">{busy ? 'Signing out' : me.nick}</span></button>
      {open && <div className="a-menu" role="menu" aria-label="You">{to('Your account', '/settings')}{to('Things you made', '/things')}<hr /><button type="button" role="menuitem" tabIndex={-1} onClick={() => void out()}>Sign out</button></div>}
      {wrong && <button type="button" className="a-menu a-wrong" onClick={() => setWrong('')}>{wrong}</button>}
    </div>
  )
}
