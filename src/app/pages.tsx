import { useEffect, useState, type ComponentType } from 'react'
import { BuildPage } from './BuildPage.tsx'
import type { IslandPage, PageName } from './island.ts'

type Page = ComponentType<IslandPage>

/** the pages of the others. a file with the right name is enough, and it gives its page as the default or under its own name */
const FILES = import.meta.glob<Record<string, unknown>>(['../idea/IdeaPage.tsx', '../paint/PaintPage.tsx', '../finish/{Finish,Spots,Game,Ocean}Page.tsx', '../finish/code/CodePage.tsx'])
const NAMES: Partial<Record<PageName, string>> = { idea: '../idea/IdeaPage.tsx', paint: '../paint/PaintPage.tsx', finish: '../finish/FinishPage.tsx', spots: '../finish/SpotsPage.tsx', game: '../finish/GamePage.tsx', code: '../finish/code/CodePage.tsx', ocean: '../finish/OceanPage.tsx' }
const got: Partial<Record<PageName, Page>> = { build: BuildPage }

declare const __BUILT__: string
const newer = async () => {
  const now = await fetch('/version.json', { cache: 'no-store' }).then((r) => r.json() as Promise<{ built: string }>).catch(() => null)
  return !!now && typeof __BUILT__ !== 'undefined' && now.built !== __BUILT__
}
/** opens the same page again when there is a newer MAPVIS, and only when everything is saved */
export async function newest(save: () => Promise<void>) {
  if (typeof __BUILT__ === 'undefined' || !(await newer())) return
  try { await save() } catch { return }
  location.reload()
}
/** gets a part of MAPVIS that isn't here yet. without internet it tries again, and when there is a newer version of MAPVIS the old parts are gone, so the page opens again with the new ones */
export async function part<T>(load: () => Promise<T>): Promise<T> {
  for (;;) {
    try { return await load() } catch {
      if (await newer()) { location.reload(); return new Promise(() => {}) }
      await new Promise((r) => setTimeout(r, 2000))
    }
  }
}
/** as soon as there's nothing else to do, the other pages come too, so going there takes no time and works without internet */
let rest = () => { rest = () => {}; const go = () => { for (const load of Object.values(FILES)) void load().catch(() => {}) }; if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 8000 }); else setTimeout(go, 3000) }

/** the component of a page. undefined while it loads, and null when there isn't one yet */
export function usePage(name: PageName): Page | null | undefined {
  const file = NAMES[name], load = file ? FILES[file] : undefined, [, again] = useState(0)
  useEffect(() => {
    if (got[name] || !load) return rest()
    let gone = false
    void part(load).then((m) => {
      got[name] = (m.default ?? m[file!.split('/').pop()!.replace('.tsx', '')]) as Page
      if (!gone) again((n) => n + 1)
      rest()
    })
    return () => { gone = true }
  }, [name, load, file])
  return got[name] ?? (load ? undefined : null)
}
