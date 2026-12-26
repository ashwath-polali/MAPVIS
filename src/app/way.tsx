import { useEffect, useRef, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'

// the addresses. /maps is Your maps, /map/robotics/build is an island, and the arrow back of the browser always works

const told = new Set<() => void>()
const tell = () => told.forEach((f) => f())
addEventListener('popstate', tell)
const here = () => location.pathname + location.search

export function go(to: string, instead = false) {
  if (to === here()) return
  history[instead ? 'replaceState' : 'pushState'](null, '', to)
  tell()
}

export const useWay = () => useSyncExternalStore((f) => (told.add(f), () => void told.delete(f)), here)

/** does something again when somebody comes back to the page, because the others go on in the meantime */
export function useBack(again: () => unknown) {
  const now = useRef(again)
  now.current = again
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') void now.current() }
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])
}

type Link = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string }

/** a link that doesn't load everything again. with ctrl it still opens a new tab */
export const A = ({ to, onClick, ...more }: Link) => (
  <a href={to} draggable={false} {...more} onClick={(e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return
    e.preventDefault()
    go(to)
  }} />
)
