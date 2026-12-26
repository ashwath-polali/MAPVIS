import { useEffect, useRef, useSyncExternalStore, type MouseEvent, type PointerEvent as Press } from 'react'
import type { Card, Folder } from '../../server/client.ts'
import { folderOf, under, type Place } from './place.ts'

/** what somebody drags right now, where he is with it, and where it can go. TOP is the group itself, or his own maps */
export const TOP = 'all'
export interface Drag { map?: Card; folder?: Folder; x: number; y: number; over: string | null; may: Set<string> }
let held: Drag | null = null
const told = new Set<() => void>()
const set = (h: Drag | null) => { held = h; told.forEach((f) => f()) }
export const useDragged = () => useSyncExternalStore((f) => (told.add(f), () => void told.delete(f)), () => held)

/** what a folder in the list, on a card or on the way at the top looks like while something is dragged */
export const dropOn = (h: Drag | null, id: string) => (h?.may.has(id) ? (h.over === id ? ' drop' : ' open') : '')

/** a map or a folder goes into another folder by dragging it there. everything with data-folder takes it */
export function useDrag(place: Place | undefined, put: (what: { map?: Card; folder?: Folder }, to: string | null) => void) {
  const press = useRef<{ map?: Card; folder?: Folder; x: number; y: number } | null>(null), was = useRef(false)
  useEffect(() => {
    const over = (e: PointerEvent, may: Set<string>) => { const id = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-folder]')?.dataset.folder; return id && may.has(id) ? id : null }
    const move = (e: PointerEvent) => {
      const p = press.current
      if (!p || !place || (!was.current && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8)) return
      was.current = true
      // not where it is already, and never a folder into itself
      const now = (p.map ? folderOf(place, p.map.id)?.id : p.folder!.parent) ?? TOP, own = p.folder ? under(place.folders, p.folder.id) : []
      const may = held?.may ?? new Set([TOP, ...place.folders.filter((f) => !own.includes(f)).map((f) => f.id)].filter((id) => id !== now))
      set({ map: p.map, folder: p.folder, x: e.clientX, y: e.clientY, over: over(e, may), may })
    }
    const end = () => { press.current = null; set(null); setTimeout(() => (was.current = false)) }
    const up = (e: PointerEvent) => {
      const h = held, to = h && over(e, h.may)
      end()
      if (h && to) put(h, to === TOP ? null : to)
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && held) end() }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', end)
    addEventListener('keydown', key)
    return () => (removeEventListener('pointermove', move), removeEventListener('pointerup', up), removeEventListener('pointercancel', end), removeEventListener('keydown', key))
  })
  useEffect(() => () => set(null), [])
  /** goes onto the link of a map or a folder. a click right after dragging doesn't open it */
  return (what: { map?: Card; folder?: Folder }) => ({
    onPointerDown: (e: Press) => { if (e.button === 0 && place?.edits) press.current = { ...what, x: e.clientX, y: e.clientY } },
    onClick: (e: MouseEvent<HTMLAnchorElement>) => { if (was.current) e.preventDefault() },
  })
}
