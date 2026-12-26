import { useMemo, useState } from 'react'
import { Box, Btn } from '../ui/pro.tsx'
import { alone, words, type Saw } from './guess.ts'
import type { Look } from './look.ts'
import { canvasOf, type Drawn } from './pics.ts'

/** one big thing after the other, alone and without its name. somebody who hasn't seen the island says what it is */
export function Guess({ all, pic, said, close }: { all: Look[]; pic: Drawn; said: (name: string, saw: Saw) => void; close: () => void }) {
  const [n, setN] = useState(0), s = all[Math.min(n, all.length - 1)]
  const src = useMemo(() => canvasOf(alone(pic, s)).toDataURL(), [pic, s]), four = useMemo(() => words(s.name, s.box), [s])
  const big = Math.min(2, 300 / (s.box[3] - s.box[1]), 420 / (s.box[2] - s.box[0]))
  return (
    <Box title="What is this?" close={close}>
      <div className="guess">
        <p>Let somebody pick who hasn't seen your map.</p>
        <div className="thing"><img src={src} width={Math.round((s.box[2] - s.box[0]) * big)} alt="" /></div>
        <div className="p-two">{four.map((w) => <Btn key={w} go={() => { said(s.name, { saw: w, px: s.px }); if (n + 1 < all.length) setN(n + 1); else close() }}>{w}</Btn>)}</div>
      </div>
      <div className="p-yesno">{all.length > 1 && <span className="of">{n + 1} of {all.length}</span>}<Btn go={close}>Not now</Btn></div>
    </Box>
  )
}
