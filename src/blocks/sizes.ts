import type { Pt } from './draw/lines.ts'
import type { Block } from './plan.ts'
import { TREES } from './things/plants.ts'

/** how big things are when their block doesn't say so */
const SIZE: Record<string, Pt> = { house: [6, 5], tower: [2.8, 2.8], roof: [6, 5], table: [2.6, 1.6], stall: [4, 2.6] }
const TALL: Record<string, number> = { house: 4, tower: 12, roof: 6.5, lamp: 2.6, lights: 6.5, bunting: 6.5, floodlight: 12, flag: 6, banner: 6, screen: 4, board: 4.6, table: 1.2, hedge: 0.9, stall: 3.8, fence: 1.4 }
const WIDE: Record<string, number> = {
  path: 2, patch: 2, stream: 1.6, land: 2, hill: 2, ledge: 2, plaza: 2, quay: 2, stairs: 3, bridge: 3, dock: 2.4, bush: 2, flowers: 2.6, hedge: 0.9, rock: 1.8, floodlight: 2.6, flag: 1.9, banner: 2.4, screen: 5,
  board: 3.8, bench: 2.8, crate: 1.2, barrel: 1, fountain: 4, beach: 2.2,
}

export const sizeOf = (b: Block): Pt | undefined => (b.kind === 'roof' && typeof b.round === 'number' ? undefined : b.size ?? SIZE[b.kind])
/** how wide a thing is with all of its parts */
export function across(b: Block): number {
  const out = (v?: number[], more = 0) => Math.max(Math.abs(v?.[0] ?? 0), Math.abs(v?.[1] ?? 0)) + more
  const far = (b.parts ?? []).map((p) => {
    const round = p.cylinder ?? p.cone ?? p.dome ?? p.ball ?? p.ring
    return p.size ? out(p.at, Math.max(p.size[0], p.size[1]) / 2) : Math.max(out(p.box), out(p.box?.slice(3)), out(round, round?.[3]), ...(p.beam ?? p.panel ?? []).map((q) => out(q)))
  })
  return far.length ? 2 * Math.max(...far) : Math.max(...(sizeOf(b) ?? [wideOf(b) ?? 1]))
}
export const tallOf = (b: Block): number | undefined => b.h ?? (b.kind === 'tree' ? TREES[b.of ?? 'round']?.h : TALL[b.kind])
export const wideOf = (b: Block): number | undefined => {
  if (b.kind === 'tree') return b.wide ?? (tallOf(b) ?? 5) * 0.62
  if (['path', 'patch', 'land', 'hill', 'ledge', 'plaza', 'quay', 'line'].includes(b.kind) && !b.along) return undefined
  return b.wide ?? WIDE[b.kind]
}
