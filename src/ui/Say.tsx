import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { Nope } from '../../server/client.ts'

/** the sentence about something that went wrong. what the browser says about itself stays in the console, because nobody can do anything with it */
export function plain(e: unknown, say = 'Something broke. Load the page again.') {
  if (e instanceof Nope) return e.message
  console.error(e)
  return say
}

/** one line to write in, with its name over it */
export const Field = ({ label, ...more }: { label?: string } & InputHTMLAttributes<HTMLInputElement>) => (
  <label className="write">{label && <b>{label}</b>}<input className="field" spellCheck={false} autoComplete="off" {...more} /></label>
)

/** room for a few sentences, with a name over it. it grows with them, and Enter is done */
export function Sentences({ label, value, set, most }: { label: string; value: string; set: (v: string) => void; most: number }) {
  const box = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const e = box.current!
    e.style.height = 'auto'
    e.style.height = `${e.scrollHeight + e.offsetHeight - e.clientHeight}px`
  }, [value])
  return (
    <label className="write"><b>{label}</b>
      <textarea ref={box} className="field" rows={2} spellCheck={false} value={value} maxLength={most} onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit() } }} />
    </label>
  )
}

/** runs something on the server, knows if it's still going, and has the sentence when it went wrong */
export function useDo() {
  const [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), going = useRef(false)
  const run = async <T,>(f: () => Promise<T>): Promise<T | undefined> => {
    if (going.current) return undefined
    going.current = true
    setBusy(true)
    setWrong('')
    try {
      return await f()
    } catch (e) {
      setWrong(plain(e, 'Something broke. Try it again.'))
      return undefined
    } finally {
      going.current = false
      setBusy(false)
    }
  }
  return { busy, wrong, setWrong, run }
}

/** a small window over the page. Escape, a click next to it or its Close shut it.
    comes is for one that shows up by itself, so no key and no click somebody is busy with answers it by accident */
export function Over({ title, close, children, onSubmit, comes }: { title: string; close: () => void; children: ReactNode; onSubmit?: () => void; comes?: boolean }) {
  const box = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    if (!comes) box.current?.querySelector<HTMLElement>('input, textarea, .go, .button')?.focus()
    else box.current?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    addEventListener('keydown', key, true)
    return () => (removeEventListener('keydown', key, true), before?.focus?.())
  }, [])
  return (
    <div className="over" onPointerDown={(e) => e.target === e.currentTarget && !comes && close()}>
      <form className={`panel box${comes ? ' trouble' : ''}`} ref={box} tabIndex={-1} role="dialog" aria-label={title} onSubmit={(e: FormEvent) => (e.preventDefault(), onSubmit?.())}>
        <div className="head"><b className="big n">{title}</b><button type="button" className="shut" aria-label="Close" onClick={close} /></div>
        {children}
      </form>
    </div>
  )
}

/** what went wrong, or nothing */
export const Wrong = ({ say }: { say: string }) => (say ? <span className="wrong" role="alert">{say}</span> : null)
