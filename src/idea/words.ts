import type { Ask } from './idea.ts'

/** every question and the line under it */
const WORDS: Record<Ask, [string, string]> = {
  about: ['What is it about?', 'A club, class or sport.'],
  big: ['What is the giant thing?', 'As big as a house.'],
  game: ['What do you do there?', 'With something that can go wrong.'],
  true: ['What does only our school have?', 'Ask somebody who’s in it.'],
  host: ['Who talks to you there?', 'Somebody you asked, or made up.'],
}
/** somebody's own map isn't about the school, so these sound different there */
const OWN: Partial<typeof WORDS> = {
  about: ['What is it about?', 'One thing you love.'],
  true: ['What else is there?', 'Small things people can find.'],
  host: ['Who talks to you there?', 'If it’s somebody real, ask them first.'],
}
/** how often people come back. somebody who knows that before he starts doesn't make up four games for a class that people take once */
export const rounds = (years: number) => (years === 1 ? '1 game' : `${years} games`)
export const wordsOf = (ask: Ask, school: boolean) => (!school && OWN[ask]) || WORDS[ask]
