import { picture } from './sea.ts'

/** the painting of one of our finished islands, 640 wide at most. only the server has them, because anybody can read this repo.
    a server without them gives nothing, and then a page shows an empty frame */
export const shown = (name: string): Promise<HTMLImageElement | null> => picture(`/api/show/${name}`).catch((e) => {
  if (!navigator.onLine) throw e
  return null
})
