import { useEffect, useMemo, useRef, useState } from 'react'
import type { IslandPage } from '../app/island.ts'
import { Board } from '../finish/game/board.ts'
import type { Now } from '../finish/game/edit.ts'
import { sceneOf } from '../finish/code/files.ts'
import { pieces, read as readGame } from '../finish/game/kept.ts'
import { drawn, Pictures } from '../finish/game/pictures.ts'
import { mineOf } from '../finish/Here.tsx'
import { readStage, START } from './stage.ts'
import { inYear } from './years.ts'

/** the game exactly the way it lies on the Game page. the painter gets the place out of it, and a click on something goes there */
export function Place({ map, file, year = 1, lit = [], open }: { map: IslandPage['map']; file: IslandPage['file']; /** the school year it's about */ year?: number; /** ids or names of what the question is about */ lit?: string[]; open?: (id: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), board = useRef<Board>(undefined), [now, setNow] = useState<Now | null>(null), [pics] = useState(() => new Pictures(file, map.files)), opens = useRef(open)
  opens.current = open
  const SCENE = sceneOf(year), its = now?.kept.stage, kept = map.files[SCENE]?.sha, place = map.files[inYear('drafts/stage.json', its)]?.sha, own = map.files[inYear('art/stage.png', its)]?.sha
  useEffect(() => {
    let gone = false
    const text = async (n: string) => (await file(n))?.text() ?? null
    void text(SCENE).then(async (k) => { const kept = readGame(k), p = await text(inYear('drafts/stage.json', kept.stage)); if (!gone) setNow({ kept, place: readStage(p) ?? START }) }).catch(() => {})
    return () => { gone = true }
  }, [map.id, SCENE, kept, place])
  useEffect(() => {
    if (!canvas.current || !now) return
    const no = () => {}, b = new Board(canvas.current, pics, { now: no, pick: (ids) => ids[0] && opens.current?.(ids[0]), drew: no, menu: no, open: no, view: no, over: no, into: no, ended: no })
    board.current = b
    b.may = false
    b.now = now
    b.fit()
    return () => { b.close(); board.current = undefined }
  }, [!!now, pics])
  const ground = useMemo(() => now && drawn(now.place), [now?.place]), b = board.current
  useEffect(() => {
    const b = board.current
    if (!b || !now) return
    const ids = lit.map((l) => now.kept.things.find((t) => t.id === l || t.name === l)?.id ?? pieces(now.place).find((p) => p.name === l)?.id).filter((id): id is string => !!id)
    pics.now(file, map.files)
    Object.assign(b, { now, art: mineOf(map.files), painted: false, back: (own ? pics.painting(own, its) : null) ?? ground, picked: ids })
    b.draw()
  }, [now, ground, own, lit.join(), b, map.files])
  return <canvas ref={canvas} className={`as-game${open ? ' opens' : ''}`} aria-label="The game" />
}
