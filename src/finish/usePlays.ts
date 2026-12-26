import { useEffect } from 'react'
import type { IslandPage } from '../app/island.ts'
import { movers, moving } from './plays.ts'

/** what moves all day is in the files of the map, and more than one page can change it: People puts it down and pulls it around, and Paint gives it another move or takes it away.
    so the island itself keeps an eye on it. only for whoever builds it right now or did it last, because somebody who just looks never changes anything */
export function usePlays(held: IslandPage, nick: string) {
  const { map } = held, { files } = map, all = movers(map.spots, files), mine = map.may.includes('build') && (map.hand ? map.hand.mine : !map.group || map.changed.by === nick)
  // without any of them there's only something to do when one was there before, and those leave their pictures behind
  const due = all.length || Object.keys(files).some((f) => /^map\/assets\/[^/]+\/\d+\.png$/.test(f)) ? JSON.stringify([all, ...['map.json', 'assets.json', 'atlas.png'].map((n) => files[`map/${n}`]?.sha)]) : ''
  useEffect(() => {
    if (!due || !mine) return
    let gone = false
    const t = setTimeout(() => void moving(held.file, files, map.spots).then((made) => { if (made && !gone) held.change(made) }, () => {}), 120)
    return () => { gone = true; clearTimeout(t) }
  }, [map.id, due, mine])
}
