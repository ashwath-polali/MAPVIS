// this is src/game/pmap/walk.ts of the game, taken over by scripts/steps.ts
/* the same step rules MAPVIS uses, so the editor and the game agree on where a foot can go */

export interface MaskDoc {
  W: number
  H: number
  lvl: Uint8Array
  hits: Uint8Array
  spawn: [number, number]
  idx(x: number, y: number): number
  inB(x: number, y: number): boolean
  lvlAt(x: number, y: number): number
  /** how high the floor is there with nobody standing on it */
  bareAt?(x: number, y: number): number
  /** a dent in the edge of the floor that he'd hang in */
  tight?(x: number, y: number): boolean
  markHit(x: number, y: number): void
}

export interface WalkCfg {
  speed: number
  hip: number
  hipDY: number
  near: number
  charH: number
  yScale: number
}

export const defaultCfg = (): WalkCfg => ({
  speed: 34,
  hip: 2,
  hipDY: 1,
  near: 10,
  charH: 18,
  yScale: 0.72,
})

export const near = (cfg: WalkCfg, a: number, b: number) => Math.abs(a - b) <= cfg.near

export function canStandFrom(doc: MaskDoc, cfg: WalkCfg, x: number, y: number, fromLvl: number) {
  const f = doc.lvlAt(x, y)
  if (f === 0 || !near(cfg, f, fromLvl)) return false
  const h1 = doc.lvlAt(x - cfg.hip, y - cfg.hipDY)
  const h2 = doc.lvlAt(x + cfg.hip, y - cfg.hipDY)
  return h1 > 0 && h2 > 0 && near(cfg, h1, f) && near(cfg, h2, f) && !doc.tight?.(x, y)
}

export const canStand = (doc: MaskDoc, cfg: WalkCfg, x: number, y: number) =>
  canStandFrom(doc, cfg, x, y, doc.lvlAt(x, y))

export function dirFrom(dx: number, dy: number) {
  const a = (Math.atan2(dy, dx) * 180) / Math.PI
  if (a >= -22.5 && a < 22.5) return 'east'
  if (a >= 22.5 && a < 67.5) return 'south-east'
  if (a >= 67.5 && a < 112.5) return 'south'
  if (a >= 112.5 && a < 157.5) return 'south-west'
  if (a >= -67.5 && a < -22.5) return 'north-east'
  if (a >= -112.5 && a < -67.5) return 'north'
  if (a >= -157.5 && a < -112.5) return 'north-west'
  return 'west'
}
