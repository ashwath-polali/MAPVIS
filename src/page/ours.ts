import { useEffect, useState } from 'react'
import { read } from '../blocks/file.ts'
import type { Block } from '../blocks/plan.ts'

/** an island of the game and what can be taken from it. npm run ours makes the files */
export interface Isle { id: string; name: string; things: { id: string; name: string; blocks: Block[] }[] }

let asked: Promise<Isle[]> | null = null
const ask = () => (asked ??= fetch('/ours/things.json').then((r) => r.json() as Promise<Isle[]>).catch(() => ((asked = null), [])))

export function useOurs(): Isle[] {
  const [isles, set] = useState<Isle[]>([])
  useEffect(() => void ask().then(set), [])
  return isles
}

/** the whole drawing of one of them */
export const islandOf = async (id: string) => read(await (await fetch(`/ours/${id}.json`)).text())
