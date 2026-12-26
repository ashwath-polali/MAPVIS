import { early, type Asked } from './early.ts'

self.onmessage = ({ data }: MessageEvent<Asked>) => {
  const say = (v: unknown, more: Transferable[] = []) => (self as unknown as Worker).postMessage(v, more)
  try { const e = early(data); say(e, [...(e.light ? [e.light.buffer] : []), e.levels.buffer, e.shines.buffer, e.feet.buffer, e.whose.buffer, e.grounds.buffer] as Transferable[]) } catch { say(null) }
}
