import { useEffect, useMemo, useState } from 'react'
import type { IslandPage } from '../../app/island.ts'
import { codeOf } from '../../app/play.ts'
import type { File } from '../game/asks.ts'
import { read, type Kept } from '../game/kept.ts'

// the code of an island, to read. the real one always stays in the islands repo

/** games.json: one line for every school year that has a minigame */
export interface Round { year: number; title: string; what: string; file: string; line?: number; class?: string; picture?: string }
export interface Code {
  files: File[]
  /** its folder in the islands repo, like islands/soccer */
  folder: string
  /** it's in the game, or somebody still writes it */
  done: boolean
}

type Of = Pick<IslandPage, 'map' | 'file'>
const had = new Map<string, Promise<Code | null>>()
const sumOf = ({ map }: Of) => Object.entries(map.files).filter(([n]) => n.startsWith('code/')).map(([n, f]) => `${n} ${f.sha}`).join()

async function get({ map, file }: Of): Promise<Code | null> {
  const names = Object.keys(map.files).filter((n) => /^code\/[\w-]+\.py$/.test(n)).sort()
  if (names.length) return { files: await Promise.all(names.map(async (n) => ({ name: n.slice(5), text: (await (await file(n))?.text()) ?? '' }))), folder: `islands/${map.slug}`, done: true }
  const at = await codeOf(map).catch(() => null)
  if (!at) return null
  const load = async (name: string) => { const r = await fetch(`${at.at}${name}`).catch(() => null); return r?.ok && r.status !== 204 ? { name, text: await r.text() } : null }
  const files = (await Promise.all(['game.py', 'island.py'].map(load))).filter((f): f is File => !!f?.text && !/^\s*</.test(f.text))
  // a game somebody put into files of its own
  const more = [...new Set(files.flatMap((f) => [...f.text.matchAll(/^from (\w+) import/gm)].map((m) => `${m[1]}.py`)))].filter((n) => !['grape.py', 'vine.py', 'minigame.py', 'random.py', 'math.py', 'game.py', 'island.py'].includes(n))
  files.push(...(await Promise.all(more.slice(0, 8).map(load))).filter((f): f is File => !!f?.text && !/^\s*</.test(f.text)))
  return files.length ? { files, folder: `practice/${at.folder}`, done: false } : null
}

/** what somebody writes changes all the time, so that one gets asked for again when it's older than a few seconds */
export function codeFor(of: Of): Promise<Code | null> {
  const sum = sumOf(of), key = `${of.map.id} ${sum || Math.floor(Date.now() / 20_000)}`
  if (!had.has(key)) { for (const k of [...had.keys()]) if (k.startsWith(of.map.id)) had.delete(k); had.set(key, get(of).catch(() => null)) }
  return had.get(key)!
}
/** undefined as long as nobody knows. whoever comes back from VS Code sees what he wrote there */
export function useCodeFiles(of: Of): Code | null | undefined {
  const [code, set] = useState<Code | null>(), sum = sumOf(of)
  useEffect(() => {
    let gone = false
    const look = () => { if (document.visibilityState === 'visible') void codeFor(of).then((c) => gone || set((was) => (JSON.stringify(was) === JSON.stringify(c) ? was : c))) }
    look()
    addEventListener('focus', look)
    document.addEventListener('visibilitychange', look)
    return () => { gone = true; removeEventListener('focus', look); document.removeEventListener('visibilitychange', look) }
  }, [of.map.id, sum])
  return code
}

/** the minigames this island has in the game, in the order of the years */
export function useRounds({ map, file }: Of): Round[] | undefined {
  const [all, set] = useState<Round[]>(), sha = map.files['games.json']?.sha
  useEffect(() => {
    let gone = false
    if (!sha) return set([])
    void file('games.json').then((b) => b?.text()).then((t) => {
      const got = JSON.parse(t ?? '[]') as unknown
      if (!gone) set((Array.isArray(got) ? got : []).filter((g): g is Round => !!g && Number.isFinite(g.year) && typeof g.file === 'string').map((g) => ({ ...g, title: String(g.title ?? `Year ${g.year}`), what: String(g.what ?? '') })).sort((a, b) => a.year - b.year))
    }).catch(() => gone || set([]))
    return () => { gone = true }
  }, [map.id, sha])
  return all
}

/** how many school years the minigames of an island go over. nobody knows it before it has a place, and most of them have four */
export const yearsOf = (map: IslandPage['map']) => Math.max(1, Math.min(4, map.years ?? 4))
/** the scene of a school year. the first one has the name every scene had before there were four */
export const sceneOf = (year: number) => (year > 1 ? `tool/stage-${year}.json` : 'tool/stage.json')

/** the scene of every school year that has one, and which year that is */
export interface Scene { year: number; kept: Kept }
export function useYears({ map, file }: Of): Scene[] {
  const [all, set] = useState<Scene[]>([]), years = [1, 2, 3, 4].filter((y) => map.files[sceneOf(y)]), sums = years.map((y) => `${y} ${map.files[sceneOf(y)].sha}`).join()
  useEffect(() => {
    let gone = false
    void Promise.all(years.map(async (year) => ({ year, kept: read((await (await file(sceneOf(year)))?.text()) ?? null) }))).then((k) => gone || set(k), () => {})
    return () => { gone = true }
  }, [map.id, sums])
  return all
}
/** the scenes of all school years. one file of code can play all of them, so a name is fine when it stands on any of them */
export function useScenes(of: Of): Kept[] {
  const all = useYears(of)
  return useMemo(() => all.map((s) => s.kept), [all])
}
