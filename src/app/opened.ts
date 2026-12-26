import { useEffect, useReducer, useState } from 'react'
import type { Me } from '../../server/client.ts'
import { painted } from '../../server/gray.ts'
import { plain } from '../ui/Say.tsx'
import type { MapData, PageName } from './island.ts'
import { Keeper } from './keeper.ts'
import { SIDES, sideOf, type Side, type Step } from './steps.ts'

/** one that was finished before there was a MAPVIS has no idea or no drawing in here, and an empty page only makes people wonder */
export const has = ({ files }: MapData, page: PageName) => !(page === 'idea' || page === 'build') || !files['map/scene.png'] || !!files[page === 'idea' ? 'idea.json' : 'plan.json']

const LAST = 'mapvis.where'
export const where = (): Record<string, PageName> => {
  try {
    return JSON.parse(localStorage.getItem(LAST) ?? '{}')
  } catch {
    return {}
  }
}
export const remember = (id: string, page: PageName) => localStorage.setItem(LAST, JSON.stringify({ ...where(), [id]: page, [`${id} ${sideOf(page).id}`]: page }))
/** the steps this map has */
export const stepsOf = (map: MapData, side: Side, here?: Step) => side.steps.filter((q) => q.id === here?.id || q.pages.some((p) => has(map, p)))
/** where a side opens: where somebody was the last time. a painted one opens where he can walk on it, one with a drawing on the drawing, and a new one with its idea */
export const into = (map: MapData, side: Side): string => {
  const was = where()[`${map.id} ${side.id}`], first: PageName = side.id === SIDES[1].id ? 'game' : painted(map.files) ? 'finish' : map.files['plan.json'] ? 'build' : 'idea'
  return `/map/${map.slug}/${was && has(map, was) && side.steps.some((q) => q.pages.includes(was)) ? was : has(map, first) ? first : stepsOf(map, side)[0].pages[0]}`
}

/** an open map, for as long as the page is there. wrong is the sentence when it can't be opened */
export function useKeeper(slug: string, me: Me): { keeper?: Keeper; wrong: string } {
  const [keeper, setKeeper] = useState<Keeper>(), [wrong, setWrong] = useState(''), [, again] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    let gone = false, k: Keeper | undefined
    setKeeper(undefined)
    setWrong('')
    Keeper.open(slug, me).then((got) => {
      if (gone) return void got.end()
      k = got
      k.told = again
      setKeeper(k)
    }, (e) => gone || setWrong(plain(e)))
    return () => { gone = true; void k?.end() }
  }, [slug, me.id])
  return { keeper, wrong }
}
