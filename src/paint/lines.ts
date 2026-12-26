import type { Part } from './words.ts'

/** a piece of the words that is about one thing, by the letters it starts and ends at */
export interface Line { from: number; to: number; text: string }

/** these have one line for everything already */
const LISTS: Part[] = ['THINGS', 'MOVES', 'TROPHY']
/** a sentence that goes on about what the one before it was about */
const GOES_ON = /^(?:it|its|it's|they|their|there (?:is|are) only|(?:on|in|around|behind|under|over|next to) (?:it|them)|one of them|both|all of them)\b/i
const END = /(?<=[.!?]["']?)(?<!\b(?:Mr|Mrs|Ms|Dr|St)\.)\s+/g

/** the words as a list. a tower and the three sentences about it are one line */
export function linesOf(text: string, part: Part): Line[] {
  const out: Line[] = []
  let from = 0
  const cut = (to: number) => {
    const piece = text.slice(from, to), start = from + (piece.length - piece.trimStart().length), said = piece.trim()
    if (said) {
      const last = out.at(-1)
      if (last && (part === 'ISLAND' || part === 'GAME') && GOES_ON.test(said)) { last.to = start + said.length; last.text = text.slice(last.from, last.to) } else out.push({ from: start, to: start + said.length, text: said })
    }
    from = to
  }
  for (const m of text.matchAll(LISTS.includes(part) ? /\n+/g : END)) cut(m.index + m[0].length)
  cut(text.length)
  return out
}

const WHERE = /^(?:across|on|at|in|near|behind|next to|between|along|around|under|over|above|below|beside|by|right|far|close|from|all|out)\b.*?\s(?:stands?|is|are|lies?|hangs?|sits?|grows?|runs?|leads?|goes|go|rises?|waits?|floats?)\s+(?=(?:an?|the|some|two|three|four|five|six|many|lots|\d+)\b)/i

/** "a tree stands at the back" is about the tree, and "the hut is made of bricks" says more than where it is */
const THERE = /\s(?:stands?|is|are|lies?|hangs?|sits?|grows?|runs?|leads?|waits?|floats?)\s(?:at|on|in|near|behind|next to|between|by|along|over|under|all)\b.*$/i
/** the thing a line is about, short enough for a list: "On the left stands a giant bone. It is white." is "Giant bone" */
export function nameOf(line: string, part: Part): [name: string, more: string] {
  const colon = LISTS.includes(part) ? line.indexOf(':') : -1
  if (colon > 0) return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()]
  const first = line.split(END)[0].replace(/[.!?]+$/, ''), bare = first.replace(WHERE, '').replace(THERE, '').replace(/^there (?:is|are) /i, '').replace(/^(?:an?|the)\s+/i, '') || first
  return [bare[0].toUpperCase() + bare.slice(1), '']
}

/** what stays of the words when one line gets emptied */
export const without = (before: string, after: string, part: Part) => [before.trimEnd(), after.trimStart()].filter(Boolean).join(LISTS.includes(part) ? '\n' : ' ')
export const between = (part: Part) => (LISTS.includes(part) ? '\n' : ' ')
