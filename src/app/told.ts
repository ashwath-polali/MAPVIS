import type { FileInfo, Lighthouse } from '../../server/client.ts'
import { asSentence, asThing, FILE, read, type Idea } from '../idea/idea.ts'

/** the idea an island was sent with */
export const ideaIn = async (files: Record<string, FileInfo>): Promise<Idea | null> => (files[FILE] ? read(await (await fetch(files[FILE].url)).text()) : null)

/** how far somebody is with the lighthouse he builds before his first own island. nothing where the ocean of the group doesn't ask for one */
export const litUp = (l: Lighthouse | null | undefined) => (l === undefined ? '' : !l ? 'no lighthouse yet' : l.done < l.of ? `lighthouse ${l.done} of ${l.of}` : 'lighthouse finished')

/** the same in two sentences, for the list */
export const inShort = ({ big, game }: Idea): string[] => [big && `From far away you see ${asThing(big)}.`, game && asSentence(game)].filter(Boolean)
