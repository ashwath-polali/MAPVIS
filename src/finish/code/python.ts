// python in the colors every editor gives it, and what's in a file. nothing in here knows a browser

export type Kind = '' | 'key' | 'str' | 'rem' | 'num' | 'fun' | 'def' | 'own'
export type Bit = [Kind, string]

const KEY = new Set('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield True False None'.split(' '))
const TOKEN = /(?:[rbfuRBFU]{1,2})?("""|''')[\s\S]*?(?:\1|$)|(?:[rbfuRBFU]{1,2})?"(?:[^"\\\n]|\\[\s\S])*"?|(?:[rbfuRBFU]{1,2})?'(?:[^'\\\n]|\\[\s\S])*'?|#[^\n]*|@[A-Za-z_][\w.]*|\b\d[\d_]*(?:\.\d+)?(?:[eE][-+]?\d+)?\b|[A-Za-z_]\w*|\n|[^\S\n]+|[\s\S]/g

/** every piece of a file, one after the other. put together they're the file again */
export function bits(text: string): Bit[] {
  const out: Bit[] = []
  let named = false
  for (const m of text.matchAll(TOKEN)) {
    const s = m[0], c = s[0]
    let kind: Kind = ''
    if (c === '#') kind = 'rem'
    else if (/["']/.test(s) && (c === '"' || c === "'" || /^[rbfu]{1,2}["']/i.test(s))) kind = 'str'
    else if (c === '@') kind = 'fun'
    else if (/\d/.test(c)) kind = 'num'
    else if (/[A-Za-z_]/.test(c)) {
      kind = named ? 'def' : KEY.has(s) ? 'key' : s === 'self' ? 'own' : text[m.index + s.length] === '(' ? 'fun' : ''
      named = s === 'def' || s === 'class'
    }
    out.push([kind, s])
  }
  return out
}

/** the same, line by line. a long string goes over many of them */
export function lines(text: string): Bit[][] {
  const out: Bit[][] = [[]]
  for (const [kind, s] of bits(text.replace(/\r\n?/g, '\n').replace(/\n$/, ''))) s.split('\n').forEach((p, i) => { if (i) out.push([]); if (p) out[out.length - 1].push([kind, p]) })
  return out
}

export interface Part { name: string; kind: 'class' | 'def'; /** it counts from 1, like every editor */ line: number; deep: number }
/** the classes and functions, in the order they're in */
export function parts(text: string): Part[] {
  const out: Part[] = [], inside: number[] = []
  lines(text).forEach((l, i) => {
    const at = l.findIndex(([k, s]) => k === 'key' && (s === 'def' || s === 'class'))
    if (at < 0 || l.slice(0, at).some(([k, s]) => s.trim() && !(k === 'key' && s === 'async'))) return
    const name = l.find(([k]) => k === 'def')?.[1], wide = l[0][0] === '' && !l[0][1].trim() ? l[0][1].length : 0
    if (!name) return
    while (inside.length && inside[inside.length - 1] >= wide) inside.pop()
    out.push({ name, kind: l[at][1] as Part['kind'], line: i + 1, deep: inside.length })
    inside.push(wide)
  })
  return out
}

/** the text without its long strings and its comments, and every line stays where it was. an example in a comment is nothing the game asks for */
export const bare = (text: string) => bits(text.replace(/\r\n?/g, '\n')).map(([k, s]) => (k === 'rem' || (k === 'str' && /^[a-z]{0,2}("""|''')/i.test(s)) ? s.replace(/[^\n]/g, ' ') : s)).join('')
