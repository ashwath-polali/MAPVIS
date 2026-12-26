/** the closest name that works in Python. the server makes them the same way */
export function nameFor(said: string, taken: string[] = []) {
  const n = said.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^([0-9])/, 'a$1').slice(0, 45).replace(/_+$/, '') || 'spot'
  let out = n, i = 2
  while (taken.includes(out)) out = `${n}_${i++}`
  return out
}
/** the same name for somebody who only looks. the host and the game are called that on every page, and what the code needs stands in the box next to it */
export const shown = (name: string, label?: string) => (name === 'host' ? 'Host' : name === 'game' ? 'Game' : label ?? name.replaceAll('_', ' '))
