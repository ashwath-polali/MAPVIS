// an open page asks the server again when somebody comes back to it or does something on it, and never on a clock.
// every question wakes the database up, and it only has so many hours a month to be awake

/** asks again when somebody comes back to the page, and when he moves his mouse and what he sees is older than this. a page that nobody touches never asks */
export function everyNow(ask: () => void, ms: number) {
  let last = Date.now()
  const now = () => { if (document.visibilityState === 'visible') { last = Date.now(); ask() } }
  // nothing changes under his hand while he drags something
  const moved = (e: Event) => { if (Date.now() - last > ms && !(e as PointerEvent).buttons) now() }
  for (const what of MOVES) addEventListener(what, moved, { capture: true, passive: true })
  document.addEventListener('visibilitychange', now)
  return () => {
    for (const what of MOVES) removeEventListener(what, moved, { capture: true })
    document.removeEventListener('visibilitychange', now)
  }
}
const MOVES = ['pointermove', 'pointerup', 'keydown', 'wheel']
