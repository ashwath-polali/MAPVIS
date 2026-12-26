import { useEffect, useState } from 'react'

/** how big the window is, also after somebody pulled at it. dots is how many pixels of the screen one of its pixels has */
export function useWindow() {
  const now = () => ({ w: innerWidth, h: innerHeight, dots: devicePixelRatio || 1 }), [win, set] = useState(now)
  useEffect(() => { const on = () => set(now()); addEventListener('resize', on); return () => removeEventListener('resize', on) }, [])
  return win
}
