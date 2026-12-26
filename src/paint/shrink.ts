// somebody who answers every question says more than the painter reads. so what's the same gets said once, things in the same place share a sentence, and then the smallest ones at the end go.
// what somebody wrote in own words stays, and nobody has to count letters

const PLACE = /^(At the back|On the left|On the right|In front|In the middle|All around|On it|On top)\b/, WAY = /\b(dock|landing|steps|stairs)\b/i, STANDS = /^(.*?) (stands?|lies?|is|are) ((?:an?|the|some) )?(.+?)\.?$/
const cut = (text: string) => (text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter(Boolean)
const listed = (all: string[]) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0] ?? '')
const looks = (s: string | undefined) => s?.match(/^(?:It is|They are) (.+?)[.!]*$/)?.[1]
const upper = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1)

/** things that look the same say it once, behind the last one of them */
export function once(text: string): string {
  const all = cut(text), same = new Map<string, number[]>()
  all.forEach((s, i) => { const how = i ? looks(s)?.toLowerCase() : undefined; if (how && PLACE.test(all[i - 1]) && STANDS.test(all[i - 1])) same.set(how, [...(same.get(how) ?? []), i]) })
  for (const at of same.values()) if (at.length > 1) {
    const names = at.map((i) => `the ${all[i - 1].match(STANDS)![4]}`), how = looks(all[at[0]])!
    for (const i of at) all[i] = ''
    all[at.at(-1)!] = `${upper(listed(names))} are ${how}.`
  }
  return all.filter(Boolean).join(' ')
}

/** things in the same place share a sentence, when nothing else is said about them */
export function together(text: string): string {
  const all = cut(text), by = new Map<string, number[]>()
  all.forEach((s, i) => { const m = PLACE.test(s) && !WAY.test(s) && !looks(all[i + 1]) ? s.match(STANDS) : null; if (m && !/, | and /.test(m[4])) by.set(m[1], [...(by.get(m[1]) ?? []), i]) })
  for (const [where, at] of by) if (at.length > 1) {
    const names = at.map((i) => { const m = all[i].match(STANDS)!; return `${m[3] ?? ''}${m[4]}` })
    all[at[0]] = `${where} are ${listed(names)}.`
    for (const i of at.slice(1)) all[i] = ''
  }
  return all.filter(Boolean).join(' ')
}

/** the words as they are, and then with less and less in them. whoever asks takes the first ones that fit */
export function* shrinks(text: string): Generator<string> {
  yield text
  let now = once(text)
  yield now
  yield (now = together(now))
  const all = cut(now)
  for (let i = all.length - 1; i > 0; i--) {
    if (!PLACE.test(all[i]) || WAY.test(all[i])) continue
    all.splice(i, looks(all[i + 1]) ? 2 : 1)
    yield all.join(' ')
  }
}
