/** the dents in the edge of a floor: spots so tight that he only fits on one pixel of them and would hang in there. src/game/pmap/ground.ts in the game has the same rule */
export function dents(can: Uint8Array, w: number, step: (i: number, k: number) => boolean): Uint8Array {
  const out = new Uint8Array(can.length)
  for (let i = w + 1; i < can.length - w - 1; i++) {
    if (!can[i]) continue
    const on = (k: number) => can[k] === 1 && step(i, k), left = on(i - 1), right = on(i + 1)
    if (![-w, w].some((up) => on(i + up) && ((left && on(i + up - 1)) || (right && on(i + up + 1))))) out[i] = 1
  }
  return out
}
