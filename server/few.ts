/** does the same thing for all of them, a few at a time. on the internet every file takes a tenth of a second to get, and one after the other a big map would take minutes. when one goes wrong no new one starts */
export async function few<T, R>(all: Iterable<T>, work: (one: T) => Promise<R>, atOnce = 24): Promise<R[]> {
  const list = [...all], out: R[] = Array(list.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(atOnce, list.length) }, async () => {
    while (next < list.length) {
      const i = next++
      try { out[i] = await work(list[i]) } catch (e) { next = list.length; throw e }
    }
  }))
  return out
}
