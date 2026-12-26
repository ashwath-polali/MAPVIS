declare const __BUILT__: string

/** runs `tell` once when there is a newer version of the page. the open one just goes on */
export function watchNewer(tell: () => void) {
  if (typeof __BUILT__ === 'undefined') return () => {}
  const t = setInterval(async () => {
    try {
      const now = (await (await fetch('/version.json', { cache: 'no-store' })).json()) as { built: string }
      if (now.built === __BUILT__) return
      clearInterval(t)
      tell()
    } catch {
      // the next time then
    }
  }, 15000)
  return () => clearInterval(t)
}
