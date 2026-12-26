import { mapvis, type Me } from '../../server/client.ts'
import { Over, useDo, Wrong } from '../ui/Say.tsx'
import { Sorry } from './Island.tsx'

const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d+\//

/** play.py on somebody's own computer asks if it may see his maps */
export function PlayPage({ me, ask }: { me: Me; ask: URLSearchParams }) {
  const back = ask.get('back') ?? '', state = ask.get('state') ?? '', { busy, wrong, run } = useDo()
  // anybody could send people anywhere with this address if it took every way back
  if (!LOCAL.test(back) || !state) return <Sorry say="This link is broken. Start play.py again." />
  const yes = async () => { const r = await run(() => mapvis.playKey(back, state)); if (r) location.replace(r.go) }
  const no = () => location.replace(`${back}?state=${encodeURIComponent(state)}`)
  return (
    <>
      <div className="sea"><img src="/look/sea.webp" alt="" className="calm" /></div>
      <Over title={me.nick} close={no} onSubmit={yes}>
        <p>Can the game on your computer show your islands?</p>
        <Wrong say={wrong} />
        <div className="many"><button className="button go" disabled={busy}>Show them</button><button type="button" className="button" onClick={no}>Not now</button></div>
      </Over>
    </>
  )
}
