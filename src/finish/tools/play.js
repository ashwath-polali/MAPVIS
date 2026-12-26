// what the Finish page needs to show an island the way the game shows it. bring.mjs packs it into engine/play.js
import { Application, Container, Graphics, ImageSource, Rectangle, Sprite, Texture } from 'pixi.js'
import { Act } from 'engine/acts'
import { Alive } from 'engine/alive'
import { loadCritters } from 'engine/critters'
import { floorNear, wayTo } from 'engine/path'
import { Plates } from 'engine/plates'
import { floorOf } from 'engine/steps'
import { canStand, canStandFrom, defaultCfg } from 'engine/walk'

export { Act, Application, Container, Graphics, ImageSource, Rectangle, Sprite, Texture, Plates, canStand, canStandFrom, defaultCfg, floorNear, floorOf, wayTo }

/** what moves on an island, out of the two files in its map folder */
export async function moving(is, sheet, quiet) {
  const [picture, animals] = await Promise.all([createImageBitmap(sheet, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), loadCritters().catch(() => null)])
  const source = new Texture({ source: new ImageSource({ resource: picture }) })
  source.source.scaleMode = 'nearest'
  return new Alive(quiet ? { ...is, homes: undefined, fireflies: [], glints: [] } : is, picture, source, animals, false)
}
