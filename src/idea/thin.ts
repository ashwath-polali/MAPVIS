import type { Ask, Idea } from './idea.ts'

// what counts as a thin answer, and the one sentence that helps. these are only rules about words, so everybody can read them.
// nobody gets stopped by them: the page says the sentence once, and then he can go on anyway

/** the sentence, and the field it's about */
export interface Thin { says: string; field: string }

const words = (s: string) => s.toLowerCase().replace(/[’`]/g, "'").match(/[\p{L}\d']+/gu) ?? []
const has = (s: string, list: RegExp) => list.test(` ${words(s).join(' ')} `)
/** the words that say something. "it's a really big pot" is only a pot */
const SMALL = new Set("a an the it it's its is are was there there's this that some of on in at with and or very really just our my your one big giant huge large small little tall high old new nice cool".split(' '))
const meat = (s: string) => words(s).filter((w) => !SMALL.has(w))

// ---- what it's about ----

const ANY = new Set('my our the a an new first second cool test school island map place club class sport team game something idk stuff thing untitled'.split(' '))
/** "my island" or "a club" */
export const noName = (s: string) => words(s).every((w) => ANY.has(w) || /^\d+$/.test(w))

// ---- the giant thing ----

const BUILDINGS = 'building house home school schoolhouse gym classroom room hall tower office library cafeteria commons shop store hut cabin castle field court stadium stage theater theatre kitchen lab museum church barn garage'.split(' ')
/** the building, when that's all somebody wrote: "a gym" or "our big school building" */
export function onlyBuilding(s: string): string | null {
  const m = meat(s).map((w) => (w.endsWith('s') ? w.slice(0, -1) : w))
  return m.length && m.length < 3 && m.every((w) => BUILDINGS.includes(w)) ? m.at(-1)! : null
}
export const tooShort = (s: string, least: number) => words(s).length < least

// ---- the game ----

export const isQuiz = (s: string) => has(s, / (?:quiz|quizzes|trivia|kahoot|flash ?cards?|worksheets?|multiple choice|exams?|(?:a|the|take|pass) tests?|answer(?:s|ing)? (?:\S+ ){0,3}questions?|questions? (?:about|on)) /)
/** the words that come along when something can go wrong: the time runs out, it falls, somebody else is faster */
const RISK = new RegExp(` (?:${[
  "before|until|till|without|unless|but|while|only|exactly|enough|or (?:else|you|your|it|he|she|they|thor|the)|just in time|right (?:time|moment|second|spot|one)|on (?:time|cue|the beat)|too \\S+|about to|the right \\S+|let go (?:when|at)|balance|holds",
  "so (?:it|its|your|every\\S*|nobody|nothing|they)|nothing|nobody|as \\S+ (?:\\S+ )?as|don't|dont|doesn't|never|not|can't|cannot|no|avoid|dodge|watch out|careful|carefully|wrong|mistakes?",
  'miss(?:es|ed)?|los(?:e|es|ing)|fails?|falls?|falling|drops?|dropping|breaks?|burns?|crash(?:es)?|spills?|sinks?|explodes?|dies?|hits? (?:a|the|you)|gets? (?:hit|caught)',
  'catch(?:es)?|caught|steals?|chas(?:e|es|ing)|attacks?|escapes?|hides?|survives?|protects?|saves?|guards?|enem(?:y|ies)|monsters?|zombies?|sharks?|storms?',
  'time|timer|clock|seconds?|minutes?|fast(?:er|est)?|quick(?:ly)?|hurry|runs? out|gives? up|late|speed',
  'beats?|against|race|pass|past|rivals?|other (?:team|side|boats?|people)|(?:be|get there) (?:the )?first|last one|aren\'t',
].join('|')}) `)
export const nothingGoesWrong = (s: string) => !has(s, RISK)

// ---- the true things ----

const PRAISE = new Set('fun funny good great best better awesome amazing friendly super interesting epic lit fire family community spirit place people everybody everyone teacher teachers student students kid kids friend friends club class team sport school learn learning lot lots love like you we they i have has make makes do does be so all always can get for to about'.split(' '))
/** "it's really fun and the people are nice" is true at every school */
export const anySchool = (s: string) => meat(s).every((w) => PRAISE.has(w))

const NOT_STUDENTS = /^(?:mr|mrs|ms|miss|mx|dr|coach|chef|captain|principal|professor|sergeant|sgt|major|colonel|officer|se[nñ]ora?|madame|monsieur|the|a|an|my|our|some|somebody|someone|everybody|everyone|school|website|internet|instagram|google|yearbook|blhs|mom|dad|myself|i|me)(?![\p{L}\d])/iu
/** a first name, or a first and a last one, without a mr. or a coach in front of it */
export const maybeStudent = (s: string) => !NOT_STUDENTS.test(s.trim()) && /^\p{Lu}[\p{Ll}'’-]+(?: \p{Lu}[\p{L}'’-]*\.?){0,2}$/u.test(s.trim())

// ---- the five questions ----

/** what's thin about one answer, or null. an empty one isn't thin, because that's something to go and find out.
    without a school it's somebody's own map, and nobody has to tell who told him */
export function thin(ask: Ask, idea: Idea, school = true): Thin | null {
  const say = (field: string, says: string) => ({ field, says })
  if (ask === 'about') return idea.about.trim() && noName(idea.about) ? say('about', school ? 'Which club, class or sport is it?' : 'What would you call it?') : null
  if (ask === 'big') {
    if (!idea.big.trim()) return null
    const kind = onlyBuilding(idea.big)
    if (kind) return say('big', `${/^[aeiou]/.test(kind) ? 'An' : 'A'} ${kind} could be anywhere, so what's special about this one?`)
    return meat(idea.big).length < 2 ? say('big', 'What does it look like, and what is it made of?') : null
  }
  if (ask === 'game') {
    if (!idea.game.trim()) return null
    if (isQuiz(idea.game)) return say('game', 'They get enough tests at school, so give them something to do.')
    if (tooShort(idea.game, 4)) return say('game', 'What do you do, and what can go wrong?')
    return nothingGoesWrong(idea.game) ? say('game', 'What can go wrong?') : null
  }
  if (ask === 'true') {
    for (const [i, t] of idea.true.entries()) {
      const what = t.what.trim(), who = t.who.trim()
      if (!what && !who) continue
      if (!what) return say(`what-${i}`, 'What did they tell you?')
      if (school && anySchool(what)) return say(`what-${i}`, 'Every school says that, so what is only true here?')
      if (tooShort(what, 3)) return say(`what-${i}`, 'Can you say that in a whole sentence?')
      if (school && !who) return say(`who-${i}`, 'Who told you that?')
      if (school && maybeStudent(who)) return say(`who-${i}`, 'If that\'s a student, just write "a junior".')
    }
    return null
  }
  const { name, looks, yes, made } = idea.host
  if (!name.trim()) return looks.trim() ? say('name', 'What do people call them?') : null
  if (!made && maybeStudent(name)) return say('name', 'If that\'s a student, just write "the club president".')
  if (meat(looks).length < 2) return say('looks', 'What do their hair and their clothes look like?')
  return yes ? null : say('yes', `Did you ask ${name.trim()} yet?`)
}
