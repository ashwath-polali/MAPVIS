import { SHADE } from '../blocks/draw/evening.ts'
import { PAPER } from '../blocks/draw/space.ts'
import type { Time } from '../ui/bright.ts'

const K = 8, W = Math.ceil(PAPER.w / K), H = Math.ceil(PAPER.h / K)
const make = () => Object.assign(document.createElement('canvas'), { width: W, height: H })

/** the light water round the island, small and soft */
export class Halo {
  readonly picture = make()
  private one = make()

  of(paper: HTMLCanvasElement, time?: Time) {
    const a = this.one.getContext('2d')!, c = this.picture.getContext('2d')!
    a.globalCompositeOperation = 'source-over'
    a.clearRect(0, 0, W, H)
    a.drawImage(paper, 0, 0, W, H)
    a.globalCompositeOperation = 'source-in'
    a.fillStyle = `rgb(${[124, 196, 180].map((c, i) => Math.round(c * (time ? SHADE[time][i] / 255 : 1)))})`
    a.fillRect(0, 0, W, H)
    c.clearRect(0, 0, W, H)
    c.globalAlpha = 0.045
    for (const far of [1.5, 3.5, 6, 8.5]) for (let i = 0; i < 8; i++) c.drawImage(this.one, Math.cos(i * 0.785) * far, Math.sin(i * 0.785) * far * 0.6)
  }
}
