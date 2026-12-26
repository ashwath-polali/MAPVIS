import type { Ground } from './brush.ts'
import { noteOf } from './game/jobs.ts'

/** the game's own recordings, as loud as they are in the game. tones says which note each one is, when it's an instrument */
type Sound = { file: string; gain: number; takes: [number, number][]; tones?: number[] }
let ears: AudioContext | null = null, list: Promise<Record<string, Sound>> | null = null, book: Promise<Record<string, [string, number][]>> | null = null
const had = new Map<string, Promise<AudioBuffer>>(), last = new Map<string, number>()

const load = (file: string) => { if (!had.has(file)) had.set(file, fetch(`/py/${file}`).then((r) => r.arrayBuffer()).then((b) => ears!.decodeAudioData(b))); return had.get(file)! }
/** gets a sound, so it's there right away when somebody has to hear it */
export function ready(name: string): Promise<[Sound, AudioBuffer]> {
  ears ??= new AudioContext()
  list ??= fetch('/py/sounds.json').then((r) => r.json())
  return Promise.all([list.then((l) => l[name]), list.then((l) => load(l[name].file))])
}
/** before somebody has clicked anything the browser lets nothing be heard, and then it isn't played later either */
async function awake(): Promise<AudioContext | null> {
  const on = (ears ??= new AudioContext())
  if (on.state === 'suspended') await Promise.race([on.resume(), new Promise((ok) => setTimeout(ok, 120))])
  return on.state === 'running' ? on : null
}
function start(on: AudioContext, buffer: AudioBuffer, rate: number, gain: number, from: number, long: number, wait = 0) {
  const s = new AudioBufferSourceNode(on, { buffer, playbackRate: rate }), g = new GainNode(on, { gain }), at = on.currentTime + wait
  s.connect(g).connect(on.destination)
  g.gain.setValueAtTime(gain, at + long * 0.75)
  g.gain.linearRampToValueAtTime(0.0001, at + long)
  s.start(at, from, long * rate)
}

/** plays it once, another take every time. loud is next to how loud it is in the game */
export async function hear(name: string, loud = 1) {
  const [{ gain, takes }, buffer] = await ready(name), on = await awake()
  if (!on) return
  let n = Math.floor(Math.random() * takes.length)
  if (n === last.get(name)) n = (n + 1) % takes.length
  last.set(name, n)
  const s = new AudioBufferSourceNode(on, { buffer, playbackRate: 0.95 + Math.random() * 0.1 }), g = new GainNode(on, { gain: gain * loud })
  s.connect(g).connect(on.destination)
  s.start(0, takes[n][0], takes[n][1])
}
/** the harp the game says right and wrong with */
async function harp(notes: number[], gap = 0.09, loud = 1) {
  const [{ gain, takes, tones = [] }, buffer] = await ready('note'), on = await awake()
  if (on) notes.forEach((midi, i) => { const k = tones.reduce((b, t, j) => (Math.abs(t - midi) < Math.abs(tones[b] - midi) ? j : b), 0); start(on, buffer, 2 ** ((midi - tones[k]) / 12), gain * loud, takes[k][0], 1.1, i * gap) })
}
async function tone(who: string, midi: number, secs = 0.5) {
  book ??= fetch('/py/notes.json').then((r) => r.json())
  ears ??= new AudioContext()
  const all = (await book)[who], [file, own] = all.reduce((b, t) => (Math.abs(t[1] - midi) < Math.abs(b[1] - midi) ? t : b)), buffer = await load(file), on = await awake()
  if (on) start(on, buffer, 2 ** ((midi - own) / 12), 0.35, 0, secs)
}
const SCALE = [72, 74, 76, 77, 79, 81, 83, 84]
/** a sound of a minigame, by the name the game has for it: "bell", "note flute E", "right 2", "wrong" or "win" */
export function play(say: string): void {
  const note = noteOf(say), up = /^right (\d)$/.exec(say)
  void (up ? harp([SCALE[Number(up[1])]]) : say === 'wrong' ? harp([51, 48], 0.12) : say === 'win' ? harp([72, 76, 79, 84]) : note ? tone(note.who, note.midi) : hear(say)).catch(() => {})
}

/** how a step sounds */
export const step = (on: Ground) => hear(`step_${on}`)
