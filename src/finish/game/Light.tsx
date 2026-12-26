// the dark and the light of a game, and what's far away. everything somebody clicks on for it is in here
import { Btn, Mini, NumberField, Part, Yes } from '../../ui/pro.tsx'
import { change, type Now } from './edit.ts'
import { isFar } from './far.ts'
import { HIGH, LIGHT, WIDE, type Kept, type Layer, type Thing } from './kept.ts'
import { Small } from './Left.tsx'
import type { Pictures } from './pictures.ts'

type Keep = (n: Now, same?: string) => void
/** the same number while somebody still pulls at it is one step back */
const live = (key: string, on: boolean) => (on ? key : `${key} done`)
const without = <K extends keyof Kept>(k: Kept, key: K) => { const { [key]: _, ...rest } = k; return rest as Kept }
const DARK = 0.8, SLOW = 0.4
const AWAY = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4l8 8M12 4l-8 8" /></svg>

/** day or night. when nothing shines yet Thor gets a light, so nobody stares at a black screen */
export const dark = (now: Now, to?: number): Now => {
  const rest = without(now.kept, 'dark')
  return { ...now, kept: to ? { ...rest, dark: to, things: rest.things.some((t) => t.shines) ? rest.things : rest.things.map((t) => (t.kind === 'thor' ? { ...t, shines: LIGHT.shines } : t)) } : rest }
}
export function Night({ now, keep }: { now: Now; keep: Keep }) {
  const much = now.kept.dark
  return <div className="gp-rule">
    <Yes name="Dark" tip="People only see what shines" on={!!much} set={(on) => keep(dark(now, on ? DARK : undefined))} />
    {!!much && <NumberField name="%" tip="0 is day and 100 is black. Here you always see a bit, Try it shows how dark it really is" value={Math.round(much * 100)} step={5} min={5} max={100} per={2} set={(v, on) => keep({ ...now, kept: { ...now.kept, dark: v / 100 } }, live('dark', on))} />}
  </div>
}

/** how far the light of one of them goes. in the day nobody would see it */
export function Shines({ now, t, keep }: { now: Now; t: Thing; keep: Keep }) {
  const set = (shines: number | undefined, key?: string) => keep(change(now, [t.id], { shines }), key)
  if (!now.kept.dark && t.kind !== 'light') return null
  return <Part name="Light">
    <div className="gp-rule">
      {t.kind !== 'light' && <Yes name="Shines" on={!!t.shines} set={(on) => set(on ? LIGHT.shines : undefined)} />}
      {!!t.shines && <NumberField name="far" tip="How far its light goes" value={t.shines} step={5} min={4} max={WIDE} per={2} set={(v, on) => set(v, live(`${t.id} shines`, on))} />}
    </div>
    {!now.kept.dark && <Btn tip="Nobody sees a light in the day" go={() => keep(dark(now, DARK))}>Make it dark</Btn>}
  </Part>
}

/** a thing becomes a row of itself between the back and the ground */
export const intoRow = (now: Now, t: Thing, look: string, high: number, same: (o: Thing) => boolean): Now => ({ ...now, kept: { ...now.kept, layers: [...(now.kept.layers ?? []), { look, y: Math.max(-HIGH, Math.min(HIGH, Math.round(t.y - high))), slow: 0.6 }], things: now.kept.things.filter((o) => o.id !== t.id && !same(o)) } })
/** what goes slower than the ground when the view goes along: the back of the place, and rows of a picture in front of it */
export function Far({ now, keep, painted, pics, art, tick }: { now: Now; keep: Keep; painted: boolean; pics: Pictures; art: Record<string, unknown>; tick: number }) {
  const { kept } = now, layers = kept.layers ?? [], one = (i: number, more: Partial<Layer> | null) => { const all = layers.flatMap((l, j) => (j !== i ? [l] : more ? [{ ...l, ...more }] : [])); return { ...now, kept: all.length ? { ...kept, layers: all } : without(kept, 'layers') } }
  if (kept.scene) return null
  if ((kept.long ?? 1) < 2) return <Part name="Far away"><span className="dim">Only in a game that's longer than one screen</span><Btn go={() => keep({ ...now, kept: { ...kept, long: 2, far: SLOW } })}>Two screens</Btn></Part>
  return <Part name="Far away">
    <div className="gp-rule">
      <Yes name="Back goes slower" tip="Everything over the line of the ground" on={kept.far !== undefined} set={(on) => keep({ ...now, kept: on ? { ...kept, far: SLOW } : without(kept, 'far') })} />
      {kept.far !== undefined && <NumberField name="%" tip="0 stays where it is and 100 goes with the ground" value={Math.round(kept.far * 100)} step={5} min={0} max={95} per={2} set={(v, on) => keep({ ...now, kept: { ...kept, far: v / 100 } }, live('far', on))} />}
    </div>
    {layers.map((l, i) => <div key={`${i} ${l.look}`} className="gp-layer">
      <Small pics={pics} thing={{ id: '', name: l.look, kind: 'thing', look: l.look, x: 0, y: 0, w: 0, h: 0 }} art={art} size={28} tick={tick} />
      <NumberField name="y" tip="Down, to its upper edge" value={l.y} step={2} min={-HIGH} max={HIGH} per={2} set={(y, on) => keep(one(i, { y }), live(`layer ${i} y`, on))} />
      <NumberField name="%" tip="0 stays where it is and 100 goes with the ground" value={Math.round(l.slow * 100)} step={5} min={0} max={100} per={2} set={(v, on) => keep(one(i, { slow: v / 100 }), live(`layer ${i} slow`, on))} />
      <Mini tip="Take it out" pic={AWAY} go={() => keep(one(i, null))} />
    </div>)}
    {!layers.length && <span className="dim">Choose a picture on the Scene and click Far away for a row of it</span>}
    {isFar(kept) && !painted && <span className="dim">The game does it as soon as the place is painted</span>}
  </Part>
}
