// an island that gets closed still sends what isn't saved yet. whoever signs out waits for that, or it would come to the server from somebody who isn't there any more

const going = new Set<Promise<unknown>>()

export function leaves(work: Promise<unknown>) {
  going.add(work)
  void work.catch(() => {}).finally(() => going.delete(work))
}

/** when everything that's closing is done. a page without internet doesn't keep him here for long */
export async function saved(longest = 8000) {
  // the page that was open only goes away after the next picture
  await new Promise((r) => setTimeout(r, 60))
  await Promise.race([Promise.allSettled([...going]), new Promise((r) => setTimeout(r, longest))])
}
