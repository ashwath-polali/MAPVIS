import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { mapvis } from '../../../server/client.ts'
import { computer, folderIn, inCode, isFolder, lacks, openGame, setComputer, typedIn } from '../../app/computer.ts'
import type { IslandPage } from '../../app/island.ts'
import { go } from '../../app/way.tsx'
import { Box, Btn, Frame, InBar, Line, Panel, Row } from '../../ui/pro.tsx'
import { apart, type File } from '../game/asks.ts'
import { Copy, Lines } from '../game/Names.tsx'
import { mineOf } from '../Here.tsx'
import { useInTheGame } from '../NowWrite.tsx'
import css from './code.css?inline'
import { useCodeFiles, useRounds, useScenes, type Code, type Round } from './files.ts'
import { Reader } from './Reader.tsx'
import SMALL from './small.json'

// the second step of a minigame. one that's in the game shows what it is and its code to read, and a new one says how the code gets onto somebody's computer

type Small = { name: string; title: string; what: string; lines: number; first?: string }
const GAMES = SMALL as Small[], NUMBERS = ['no', 'one', 'two', 'three', 'four']
/** the file that says which small game his folder starts with. play.py gets it together with the name of the island */
export const START = 'tool/start.json'
/** VS Code clones it with this, and asks where it goes */
const CLONE = 'vscode://vscode.git/clone?url=https%3A%2F%2Fgithub.com%2FBLHS-CS-Club%2FBLHS-Island-Explorer'
/** what a file is about: the first sentence at its top */
const about = (f: File) => /^\s*(?:"""|''')\s*([\s\S]*?)(?:"""|'''|\n\n)/.exec(f.text)?.[1].replace(/\s+/g, ' ').trim() ?? ''

export default function CodePage(props: IslandPage) {
  const { map } = props, ask = new URLSearchParams(location.search), rounds = useRounds(props), code = useCodeFiles(props), live = useInTheGame(map), [asks, setAsks] = useState<{ path: string; line?: number } | null>(null), [old, setOld] = useState(false)
  const here = `/map/${map.slug}/code`, open = (more: Record<string, string | number> = {}) => go(`${here}${Object.keys(more).length ? `?${new URLSearchParams(Object.entries(more).map(([k, v]) => [k, String(v)]))}` : ''}`)
  /** straight into VS Code, or first the question where the folder is */
  const vs = (path: string, line?: number) => { if (lacks(path)) setOld(true); else if (computer().islands) location.href = inCode(path, line); else setAsks({ path, line }) }
  const box = old ? <Box title={`${map.title} isn't in your folder yet`} close={() => setOld(false)}>
    <div className="cp-folder"><p>{computer().islands} is from before this island. Get the newest islands with git first, and then it opens.</p><div className="p-yesno"><Btn go={() => { setOld(false); setAsks({ path: '' }) }}>Another folder</Btn><Btn gold go={() => setOld(false)}>Okay</Btn></div></div>
  </Box> : asks && <Folder close={() => setAsks(null)} done={() => { const { path, line } = asks; setAsks(null); location.href = inCode(path, line) }} />
  const other = typedIn() && <Btn quiet tip={`Right now it's ${computer().islands}`} go={() => setAsks({ path: '' })}>Another folder</Btn>
  if (!rounds || code === undefined) return <Frame rail={false} list={false} side={false}><style>{css}</style></Frame>

  const small = GAMES.find((g) => g.name === ask.get('small'))
  if (small) return <><style>{css}</style><SmallOne {...props} own={!!code} game={small} back={() => open()} /></>

  const round = rounds.find((r) => r.year === Number(ask.get('year'))), file = code?.files.find((f) => f.name === (ask.get('file') ?? round?.file))
  if (code && file) {
    const line = Number(ask.get('line')) || (round?.file === file.name ? round.line : undefined), play = round ?? rounds.find((r) => r.file === file.name)
    return (
      <>
        <style>{css}</style>
        <Reader file={file} line={line} name={`${file.name} of ${map.title}`} back={() => open()} foot={`${code.folder}/${file.name}`}
          files={<Files code={code} rounds={rounds} now={file.name} year={play?.year} open={open} />}
          notes={<Apart {...props} code={code} open={(name, at) => open({ file: name, line: at })} />}
          buttons={<>
            {other}
            <Btn gold tip="The real one, where you can change it" go={() => vs(`${code.folder}/${file.name}`, line)}>Open in VS Code</Btn>
          </>} />
        {box}
      </>
    )
  }
  return (
    <Frame className="cp" rail={false} list={false} side={false}>
      <style>{css}</style>
      {rounds.length ? <Games {...props} rounds={rounds} code={code} open={open} vs={vs} other={other} /> : live ? <Empty title={map.title} back={() => props.go('finish')} /> : <Begin {...props} code={code} open={open} vs={vs} />}
      {box}
    </Frame>
  )
}

const Empty = ({ title, back }: { title: string; back: () => void }) => <main className="p-view cp-all"><div className="cp-in"><h1>No minigame on this one</h1><p className="cp-dim">{title} is in the game, but you don't play anything on it.</p><p><Btn go={back}>Back to the island</Btn></p></div></main>

/** all files of an island. the ones with a minigame come first, by the school year */
function Files({ code, rounds, now, year, open }: { code: Code; rounds: Round[]; now: string; year?: number; open: (more: Record<string, string | number>) => void }) {
  const rest = code.files.filter((f) => !rounds.some((r) => r.file === f.name))
  return (
    <Panel title="Files" foot={<div className="cp-foot"><Btn go={() => open({})}>All the games</Btn></div>}>
      {rounds.map((r) => <button key={r.year} type="button" className={`cp-row${r.file === now && r.year === (year ?? r.year) ? ' on' : ''}`} aria-current={r.file === now ? 'true' : undefined} onClick={() => open({ year: r.year })}><b>{r.title}</b><span>Year {r.year}, {r.file}</span></button>)}
      {rounds.length > 0 && rest.length > 0 && <hr className="cp-cut" />}
      {rest.map((f) => <Row key={f.name} name={f.name} on={f.name === now} go={() => open({ file: f.name })} />)}
    </Panel>
  )
}

/** a name that's only on one side says so here too */
function Apart({ code, open, ...props }: IslandPage & { code: Code; open: (file: string, line: number) => void }) {
  const scenes = useScenes(props), art = useMemo(() => mineOf(props.map.files) as Record<string, unknown>, [props.map.files])
  const odd = useMemo(() => (code.done || !scenes.length ? null : apart(code.files, scenes, art)), [code, scenes, art])
  if (!odd || (!odd.missing.length && !odd.unused.length)) return null
  return <div className="cp-apart"><Lines apart={odd} show={(a) => open(a.file, a.line)} /><Btn go={() => props.go('game')}>Open the Scene</Btn></div>
}

/** how much Python a game is, with whatever only it needs */
const sizeOf = (code: Code | null, r: Round) => { const f = code?.files.find((f) => f.name === r.file); return f ? `${f.text.trimEnd().split('\n').length} lines of Python in ${r.file}` : r.file }

/** the minigames of an island that's in the game */
function Games({ map, rounds, code, open, vs, other, go: to }: IslandPage & { /** the button for another islands folder */ other: ReactNode; rounds: Round[]; code: Code | null; open: (more: Record<string, string | number>) => void; vs: (path: string, line?: number) => void }) {
  const rest = (code?.files ?? []).filter((f) => !rounds.some((r) => r.file === f.name)), folder = code?.folder ?? `islands/${map.slug}`
  return (
    <main className="p-view cp-all">
      <InBar>{other}<Btn go={() => vs(`${folder}/`)}>Open the folder in VS Code</Btn></InBar>
      <div className="cp-in">
        <header><h1>{rounds.length === 1 ? 'The minigame' : `${NUMBERS[rounds.length] ?? rounds.length} minigames`.replace(/^./, (c) => c.toUpperCase())}</h1><p className="cp-dim">{rounds.length === 1 ? 'You play it in the year you pick this one.' : 'One for every school year.'}</p></header>
        <div className="cp-cards" style={{ ['--many' as string]: rounds.length }}>
          {rounds.map((r) => (
            <article key={r.year} className="cp-card">
              <button type="button" className="cp-pic" aria-label={`Play ${r.title}`} onClick={() => openGame(map.slug, r.year)}>{r.picture && map.files[r.picture] ? <img src={map.files[r.picture].url} alt="" draggable={false} /> : <span>No picture yet</span>}{rounds.length > 1 && <b>Year {r.year}</b>}</button>
              <h2>{r.title}</h2>
              <p>{r.what}</p>
              <small>{sizeOf(code, r)}</small>
              <div><Btn go={() => openGame(map.slug, r.year)}>Play it</Btn><Btn off={!code?.files.some((f) => f.name === r.file)} go={() => open({ year: r.year })}>The code</Btn><Btn quiet go={() => go(`/map/${map.slug}/game${r.year > 1 ? `?year=${r.year}` : ''}`)}>The Scene</Btn></div>
            </article>
          ))}
        </div>
        {rest.length > 0 && <section className="cp-rest">
          <h3>What else is in its folder</h3>
          <div>{rest.map((f) => <button key={f.name} type="button" className="cp-more" onClick={() => open({ file: f.name })}><b>{f.name}</b><span>{f.name === 'island.py' ? 'Who is on the island and what everybody says' : about(f) || 'A part of the games'}</span></button>)}</div>
        </section>}
        <p className="cp-dim cp-truth">The real code is in <b>{folder}</b> in the islands folder. This is a copy to read, and it changes when the game gets built again.</p>
      </div>
      <Line left={<span>{map.title}</span>} right={<Btn quiet go={() => to('game')}>Open the Scene</Btn>} />
    </main>
  )
}

/** a new island: how the folder gets onto the computer, and the small game it starts with */
function Begin({ code, open, vs, ...props }: IslandPage & { code: Code | null; open: (more: Record<string, string | number>) => void; vs: (path: string, line?: number) => void }) {
  const { map, file, change } = props, may = props.may.includes('build'), [has, setHas] = useState(false), [pick, setPick] = useState<string | null>(null), [asks, setAsks] = useState(false), sha = map.files[START]?.sha, idea = map.reviews.find((r) => r.what === 'idea')
  useEffect(() => { void mapvis.home().then((h) => setHas(!!h.me?.hasKey), () => {}) }, [])
  useEffect(() => { let gone = false; void file(START).then((b) => b?.text()).then((t) => { const g = t ? (JSON.parse(t) as { game?: string }).game : null; if (!gone) setPick(GAMES.some((q) => q.name === g) ? g! : null) }).catch(() => {}); return () => { gone = true } }, [map.id, sha])
  const choose = (name: string) => { const next = pick === name ? null : name; setPick(next); change({ [START]: next && JSON.stringify({ game: next }) }) }
  const said = !map.group ? 'It has to be in a group first, so somebody can say yes to it.' : idea?.answer === 'yes' ? null : idea && !idea.answer ? 'It works as soon as your idea has its yes.' : 'Your idea needs a yes first.'
  const now = computer().islands
  return (
    <main className="p-view cp-all">
      <div className="cp-in">
        {code
          ? <section><header><h1>Your code</h1><p className="cp-dim">{code.folder} in the islands folder</p></header>
            <Apart {...props} code={code} open={(name, at) => open({ file: name, line: at })} />
            <div className="cp-own">{code.files.map((f) => <button key={f.name} type="button" className="cp-more" onClick={() => open({ file: f.name })}><b>{f.name}</b><span>{f.name === 'island.py' ? 'Who is on the island and what everybody says' : about(f) || 'The game'}</span></button>)}<Btn gold go={() => vs(`${code.folder}/${code.files[0].name}`)}>Open in VS Code</Btn></div></section>
          : <section><header><h1>Get your folder</h1><p className="cp-dim">You write the code in VS Code on your computer. It takes three steps, and only once.</p></header>
            <ol className="cp-steps">
              <Do nth={1} done={!!now} title="Get the islands folder"><p>VS Code asks where to put it. Open it when it's there. Your computer needs Git for this.</p><div><a className="p-btn" href={CLONE}>Get it with VS Code</a><Btn quiet go={() => setAsks(true)}>{now ? 'I moved it' : 'I have it'}</Btn></div></Do>
              <Do nth={2} done={has} title="Say it's your computer"><p>Type this into the terminal of VS Code. A page of MAPVIS opens, and one click is enough.</p><Types line=".\play connect" /></Do>
              <Do nth={3} done={false} title={`Get the folder for ${map.title}`}>{said ? <p>{said}</p> : <p>Type this into the same terminal. The game opens your island right away.</p>}{said ? <div><Btn go={() => props.go('idea')}>Go to Idea</Btn></div> : <Types line={`new ${map.slug}`} />}</Do>
            </ol></section>}
        <section>
          <header><h1>{code ? 'Small games to look into' : 'Start from a small game that works'}</h1><p className="cp-dim">{code ? 'How does somebody else throw, hide or race? Open one and read it.' : pick ? `${GAMES.find((g) => g.name === pick)!.title} is in your folder as game.py when you type new.` : 'Pick the one that moves the most like yours. It comes along when you type new, and then you change it.'}</p></header>
          <div className="cp-small">
            {GAMES.map((g) => (
              <article key={g.name} className={`cp-one${pick === g.name && !code ? ' on' : ''}`}>
                <button type="button" className="cp-pic" aria-label={`Read ${g.title}`} onClick={() => open({ small: g.name })}><img src={`/small/${g.name}.webp`} alt="" draggable={false} loading="lazy" /></button>
                <h2>{g.title}</h2>
                <p>{g.what}</p>
                <div>{code ? <Btn go={() => open({ small: g.name })}>Read it</Btn> : <Btn on={pick === g.name} off={!may} go={() => choose(g.name)}>{pick === g.name ? 'Picked' : 'Pick it'}</Btn>}{code ? <span className="cp-dim">{g.lines} lines</span> : <Btn quiet go={() => open({ small: g.name })}>{g.lines} lines</Btn>}</div>
              </article>
            ))}
          </div>
        </section>
      </div>
      {asks && <Folder close={() => setAsks(false)} done={() => { setAsks(false); location.href = inCode('') }} />}
    </main>
  )
}

const Do = ({ nth, done, title, children }: { nth: number; done: boolean; title: string; children: ReactNode }) => <li className={done ? 'done' : ''}><u>{done ? '' : nth}</u><h2>{title}</h2>{children}</li>
const Types = ({ line }: { line: string }) => <div className="cp-types"><code>{line}</code><Copy text={line} /></div>

/** the code of a small game, before somebody picks it */
function SmallOne({ game, back, own, ...props }: IslandPage & { game: Small; back: () => void; /** he has a folder already, so it's only something to read */ own: boolean }) {
  const [text, setText] = useState<string>(), may = props.may.includes('build')
  useEffect(() => { let gone = false; setText(undefined); void fetch(`/small/${game.name}.py`).then((r) => r.text()).then((t) => gone || setText(t), () => gone || setText('')); return () => { gone = true } }, [game.name])
  if (text === undefined) return <Frame rail={false} strip>{null}</Frame>
  return <Reader file={{ name: `${game.name}.py`, text }} name={game.title} back={back} foot={`games/${game.name} in the islands folder`}
    files={<Panel title="Small games" foot={<div className="cp-foot"><Btn go={back}>All of them</Btn></div>}>{GAMES.map((g) => <Row key={g.name} name={g.title} on={g === game} go={() => go(`/map/${props.map.slug}/code?small=${g.name}`)}><span className="cp-dim">{g.lines}</span></Row>)}</Panel>}
    buttons={may && !own && <Btn gold go={() => { props.change({ [START]: JSON.stringify({ game: game.name }) }); back() }}>Start with this one</Btn>} />
}

/** where the islands folder is. nobody hears about it before he needs it, and every computer has its own, so it stays in this browser */
function Folder({ close, done }: { close: () => void; done: () => void }) {
  const [at, setAt] = useState(computer().islands), good = isFolder(at)
  return (
    <Box title="Where's the islands folder?" close={close}>
      <form className="cp-folder" onSubmit={(e) => { e.preventDefault(); if (!good) return; setComputer({ islands: folderIn(at) }); done() }}>
        <p>That's the folder with the code of every island, and <a href={CLONE}>VS Code gets it</a> from GitHub.</p>
        <p>Open it, copy the line on top of the window and paste it here.</p>
        <input className="p-field" autoFocus spellCheck={false} value={at} placeholder="C:\Users\maya\BLHS-Island-Explorer" aria-label="The islands folder" onChange={(e) => setAt(e.target.value)} />
        <div className="p-yesno"><Btn go={close}>Not now</Btn><button type="submit" className="p-btn go" disabled={!good}>Open VS Code</button></div>
      </form>
    </Box>
  )
}
