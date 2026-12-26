import { GRAY, hostThere, painted, STANDS } from '../../server/gray.ts'
import type { IslandPage } from '../app/island.ts'
import { read } from '../blocks/file.ts'
import { picture } from '../blocks/picture.ts'
import type { Plan } from '../blocks/plan.ts'
import { full } from '../paint/full.ts'
import { drawn } from '../paint/pics.ts'

export { GRAY, hostThere, painted, STANDS }
type Files = IslandPage['map']['files']

/** the drawing of an island the way the painter gets it, plants at the edges and all. until there's a painting, this is the one everything gets made out of */
export async function grayPic(plan: Plan): Promise<{ pic: Blob; guide: { origin: [number, number]; paper: [number, number]; edges: 1 }; /** no painting can hold it, and it still gets a picture, so somebody sees what sticks out */ big?: true }> {
  const small = () => { const { w, h, rgba, origin } = picture(full(plan).d); return { data: new ImageData(new Uint8ClampedArray(rgba), w, h), origin, big: false } }, large = () => { const p = drawn(plan); return { data: p.sky, origin: p.origin, big: p.big } }
  let got: { data: ImageData; origin: [number, number]; big: boolean }
  try { got = small() } catch { got = large() }
  const { data, origin, big } = got, { width: w, height: h } = data, c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  c.getContext('2d')!.putImageData(data, 0, 0)
  return { pic: await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))))), guide: { origin, paper: [w, h], edges: 1 }, ...(big && { big }) }
}
export const grayOf = async (plan: Plan): Promise<Blob> => (await grayPic(plan)).pic
/** nobody painted it, and there's a drawing to work with until then */
export const isGray = (files: Files) => !!files['plan.json'] && !files['drafts/island.png'] && !painted(files)

/** the picture an island gets made out of: its painting, or its drawing as long as there's none */
export async function rawOf({ file, map }: Pick<IslandPage, 'file' | 'map'>): Promise<Blob | null> {
  const own = await file('drafts/island.png')
  if (own || !isGray(map.files)) return own
  const text = await file('plan.json').then((b) => b?.text()), plan = text ? read(text) : null
  return plan?.blocks.length ? grayOf(plan) : null
}
