import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { mapvis, Nope, type Home } from '../../server/client.ts'
import { useDo, Wrong } from '../ui/Say.tsx'
import { Lost, MAY } from './Shell.tsx'
import { picture, SEA, water } from '../ui/sea.ts'
import { shown } from '../ui/shown.ts'
import { A, go } from './way.tsx'

/** where the middle of each one lies on the sea, and how wide it is. the last ones are the closest */
const OURS = [['geography', 560, 170, 230], ['track', 1000, 150, 270], ['robotics', 1470, 160, 280], ['cs-club', 800, 350, 310], ['spanish', 1240, 400, 370], ['band', 1622, 590, 470]] as const

/** some of the islands that are in the game already, so he sees what this is about */
function Ours() {
  const lake = useRef<HTMLCanvasElement>(null), [pics, setPics] = useState<(HTMLImageElement | null)[]>([])
  useEffect(() => void Promise.all([picture('/look/shallow.webp'), Promise.all(OURS.map(([name]) => shown(name)))]).then(([shallow, pics]) => {
    const c = lake.current?.getContext('2d')
    if (!c) return
    water(c, shallow, OURS.flatMap(([, x, y, w], i) => (pics[i] ? [{ pic: pics[i], w, h: w, x: x - w / 2, y: y - w / 2, s: 1 }] : [])), 70)
    setPics(pics)
  }).catch(() => {}), [])
  return (
    <>
      <canvas ref={lake} className="lake" width={SEA.w} height={SEA.h} />
      {OURS.map(([name, x, y, w], i) => pics[i] && <img key={name} className="at sized ours" src={pics[i].src} alt="" style={{ '--x': x, '--y': y, '--w': w } as CSSProperties} />)}
    </>
  )
}

type Invited = Awaited<ReturnType<typeof mapvis.invited>>

/** what somebody sees who opened the link of a group. it says what the group is before he makes an account */
export function JoinPage({ code, home, again }: { code: string; home: Home; again: () => Promise<void> }) {
  const [got, setGot] = useState<Invited>(), [no, setNo] = useState<Nope>(), { busy, wrong, run } = useDo(), me = home.me
  useEffect(() => void mapvis.invited(code).then(setGot, (e) => setNo(e as Nope)), [code, me?.id])
  if (no) return <div className="around"><Lost say={no.status === 404 ? "This link doesn't work any more. Ask the one who sent it for a new one." : no.message} {...(!me && { to: '/', name: 'Go to the first page' })} /></div>
  if (!got) return <div className="sea"><img src="/look/sea.webp" alt="" /></div>
  const { group, role, as } = got, inside = role && role !== 'asked', then = `?then=${encodeURIComponent(`/join/${code}`)}`
  const join = async () => { if (await run(() => mapvis.join(code))) { go(`/group/${group.id}`); await again() } }
  return (
    <>
      <div className="sea"><img src="/look/sea.webp" alt="" /><Ours /></div>
      <div className="home">
        <h2 className="huge n">{group.name}</h2>
        {group.about && <p className="n">{group.about}</p>}
        <p>{inside ? `You're in this group already. ${role === 'owner' ? 'You own it' : role === 'helper' ? "You're an admin" : `You ${MAY[role]} the maps`}.` : <><span className="n">{group.owner}</span> asked you in. You {MAY[as]} the maps.</>}</p>
        {inside ? <button className="button go" onClick={() => go(`/group/${group.id}`)}>Open the group</button>
          : me ? <button className="button go" disabled={busy} onClick={join}>Join as {me.nick}</button>
          : <div className="many"><A className="button go" to={`/start${then}`}>Make an account</A><A className="button" to={`/signin${then}`}>Sign in</A></div>}
        <Wrong say={wrong} />
      </div>
    </>
  )
}
