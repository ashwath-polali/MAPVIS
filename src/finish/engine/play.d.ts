// the parts of PixiJS and of the engine that are in play.js, only what the pages here use
export type Pt = { x: number; y: number }
export type Spot = [number, number]
export type AliveJson = {
  sum: number; middle: Spot; sheet: { w: number; h: number; still: number }; cells: number[]; still: number[]; flags?: number[]
  sways: { at: Spot; parts: { cells: number[]; z?: number; plate?: number }[]; way: number[]; time: number; sheds?: unknown }[]
  flows: { parts: { cells: number[]; z?: number; plate?: number }[]; fps: number; flag?: boolean; edge?: boolean }[]
  lights: { at: Spot; like: string; glow?: number; on?: number; [more: string]: unknown }[]
  vents?: { at: Spot; kind: 'smoke' | 'steam' | 'spray' | 'mist' | 'sparks' | 'embers' | 'plume' | 'weld'; every: number }[]
  fountains?: unknown[]; loose?: unknown[]; glints?: Spot[]; fireflies?: Spot[]; homes?: unknown; snow?: number[]; drops?: number[]; stars?: number[]; mists?: number[]
}
export class Container {
  constructor(more?: Record<string, unknown>)
  children: Container[]
  x: number; y: number; alpha: number; visible: boolean; zIndex: number; sortableChildren: boolean; tint: number; rotation: number; destroyed: boolean; blendMode: string
  position: { x: number; y: number; set(x: number, y?: number): void }
  scale: { x: number; y: number; set(x: number, y?: number): void }
  pivot: { set(x: number, y?: number): void }
  skew: { set(x: number, y?: number): void }
  addChild<T extends Container>(...of: T[]): T
  addChildAt<T extends Container>(of: T, at: number): T
  removeChild(...of: Container[]): void
  removeChildren(): Container[]
  destroy(more?: unknown): void
}
export class Sprite extends Container {
  constructor(more?: unknown)
  texture: Texture
  anchor: { set(x: number, y?: number): void }
  width: number; height: number
}
export class Texture {
  constructor(more: unknown)
  static EMPTY: Texture
  static WHITE: Texture
  static from(of: unknown, skip?: boolean): Texture
  source: { scaleMode: string; update(): void; resource: unknown }
  width: number; height: number
  destroy(all?: boolean): void
}
export class ImageSource { constructor(more: { resource: unknown }) }
export class Rectangle { constructor(x: number, y: number, w: number, h: number) }
export class Graphics extends Container {
  clear(): this
  moveTo(x: number, y: number): this
  lineTo(x: number, y: number): this
  rect(x: number, y: number, w: number, h: number): this
  circle(x: number, y: number, r: number): this
  ellipse(x: number, y: number, a: number, b: number): this
  poly(p: number[] | Pt[], close?: boolean): this
  fill(how: unknown): this
  stroke(how: unknown): this
}
export class Application {
  init(more: Record<string, unknown>): Promise<void>
  stage: Container
  canvas: HTMLCanvasElement
  ticker: { add(f: (t: { deltaMS: number }) => void): void; remove(f: unknown): void; stop(): void; start(): void; maxFPS: number }
  renderer: { resize(w: number, h: number, dots?: number): void; width: number; height: number; render(of: Container): void }
  destroy(view?: unknown, more?: unknown): void
}
export type MapSize = { w: number; h: number; occluders?: { id: number; baseline: number }[] }
export class Plates {
  constructor(mask: Uint8Array, map: MapSize)
  cut(row: { id: number; baseline: number }, into: Container, colors: Uint8ClampedArray, pics: { make(c: HTMLCanvasElement): Texture }, gone?: Uint8Array): void
  alpha(id: number): number
  frame(dt: number, me: Pt, tall: number): void
}
export type WalkCfg = { speed: number; hip: number; hipDY: number; near: number; charH: number; yScale: number }
export type MaskDoc = { W: number; H: number; lvl: Uint8Array; hits: Uint8Array; spawn: Spot; idx(x: number, y: number): number; inB(x: number, y: number): boolean; lvlAt(x: number, y: number): number; markHit(x: number, y: number): void }
export const defaultCfg: () => WalkCfg
export const canStand: (doc: MaskDoc, cfg: WalkCfg, x: number, y: number) => boolean
export function canStandFrom(doc: MaskDoc, cfg: WalkCfg, x: number, y: number, from: number): boolean
/** what the ground is made of, going by its painted color */
export function floorOf(r: number, g: number, b: number): 'grass' | 'sand' | 'stone' | 'water' | 'wood'
export function floorNear(at: Pt, stands: (x: number, y: number) => boolean, flat?: number, within?: number): Pt | null
export function wayTo(doc: MaskDoc, cfg: WalkCfg, from: Pt, to: Pt, opts?: { step?: number; reach?: number; maxNodes?: number }): { pts: Pt[]; reached: boolean }
/** everything that moves by itself, the engine's own */
export interface Alive {
  is: AliveJson
  ground: Container
  air: Container
  clean(d: Uint8ClampedArray, w: number, h: number): { picture: ImageData; gone: Uint8Array } | null
  hang(things: Container, plates: Plates | null, tall?: number): void
  frame(dt: number, view: { x: number; y: number; w: number; h: number }, me?: Pt | null, moving?: boolean): void
  close(): void
}
/** quiet leaves out the birds and the fireflies */
export function moving(is: AliveJson, sheet: Blob, quiet?: boolean): Promise<Alive>
/** what somebody does all day on the spot where he stands. the numbers are in his own height */
export class Act { constructor(does: 'cheers' | 'dances' | 'jogs' | 'chats', first?: boolean); frame(dt: number, now: number): { up: number; aside: number; turn: number; beat: number | null; low: boolean } }
