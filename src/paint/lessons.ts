// what the first islands taught about the painter, said at the moment where it helps. each of these goes away as soon as somebody follows it,
// and nobody has to. what a painter can't do at all is in words.ts
import { color, type Rgb } from '../blocks/draw/colors.ts'
import type { Block, Part as Shape, Plan } from '../blocks/plan.ts'
import { extent, isMany, type Seen } from './first.ts'
import type { Move } from './moves.ts'
import type { Stage } from './stage.ts'
import { body, lies, PEOPLE, type Fault, type Part } from './words.ts'

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()

// ---- in the words ----

/** words that mean two things: the word, what makes clear which one it is, and what to say. a dragon got kitchen scales because of this */
const TWO: [RegExp, RegExp, string][] = [
  [/\bbats?\b/i, /baseball|softball|wings?|cave|hangs?\b/i, 'A bat can be an animal. Say baseball bat.'],
  [/\b(mouse|mice)\b/i, /computer|cheese|fur|tail/i, 'A mouse can be an animal. Say computer mouse.'],
  [/\bscales\b/i, /dragon|fish|snake|cardboard|kitchen|weigh/i, 'Scales can be for weighing. Say whose they are.'],
  [/\bcranes?\b/i, /bird|steel|harbor|hook|paper|construction/i, 'A crane can be a bird. Say what it lifts.'],
  [/\bhorns?\b/i, /brass|gold|french|goat|bull|cow|dragon|head|fog/i, 'A horn can grow on a goat. Say brass horn.'],
  [/\borgans?\b/i, /pipes?|church|keys/i, 'An organ can be a heart. Say pipe organ.'],
  [/\bpitchers?\b/i, /water|lemonade|juice|glass|baseball|mound/i, 'A pitcher can be a jug. Say which one.'],
  [/\bkeyboards?\b/i, /piano|music|computer|laptop|typ(e|ing)|electric/i, 'Is the keyboard for music or for typing?'],
  [/\bbass\b/i, /guitar|drum|upright|double|fish|strings?/i, 'A bass can be a fish. Say bass guitar.'],
  [/\bcells?\b/i, /plant|animal|skin|blood|nucleus|microscope|jail|prison|battery|phone/i, 'A cell can be in a jail. Say plant cell.'],
  [/\brulers?\b/i, /wood|metal|plastic|inch|school|yellow/i, 'A ruler can be a king. Say wooden ruler.'],
  [/\bcompass(es)?\b/i, /needle|north|pencil|circles?|ship/i, 'A compass can show north. Say which one.'],
  [/\bstaff\b/i, /lines|music|wizard|wood|walking/i, 'A staff can be a stick. Say which one.'],
  [/\bnotes\b/i, /music|paper|sticky|eighth/i, 'Notes can be paper. Say music notes.'],
  [/\bkeys\b/i, /piano|black|white|door|car|iron|keyboard|computer|organ/i, 'Keys can open doors. Say piano keys.'],
  [/\bcourts?\b/i, /tennis|basketball|volleyball|badminton|pickleball|judge|law|food|hoops?|nets?\b|\bballs?\b|lines/i, 'A court can have a judge. Say which sport.'],
  [/\btracks?\b/i, /running|race|lanes|trains?|rails?|red|sprint/i, 'A track can be for trains. Say running track.'],
  [/\bdiamonds?\b/i, /baseball|softball|gem|ring|shape|jewel/i, 'A diamond can be a jewel. Say baseball diamond.'],
  [/\bbows?\b/i, /arrow|violin|cello|hair|ribbon|ship|boat|gift/i, 'A bow can be a ribbon. Say violin bow.'],
  [/\bseals?\b/i, /animal|swim|wax|whiskers/i, 'A seal can be a stamp. Say which one.'],
  [/\btrunks?\b/i, /tree|elephant|car|wood|bark/i, "A trunk can be an elephant's. Say tree trunk."],
  [/\bnuts?\b/i, /bolts?|metal|steel|screws?|peanut|walnut|food|squirrel/i, 'Nuts can be food. Say metal nuts.'],
]
/** the game makes these move by itself, and painted ones stand still behind it */
const SMOKE = /\b(smok(?:e|ing|y)|steam(?:ing|y)?)\b/i
/** more than one at once came back with cut off arms and faces out of three blobs, every time */
const CROWD = /\b(crowds?|audience|spectators|fans|people|students|kids|children|players|teammates|singers|dancers|actors|judges|(?:groups?|teams?|rows?|bunch) of (?:people|students|kids|players))\b(?!['’])/i
const TREE = '(?:firs?|pines?|spruces?|trees?|cypress(?:es)?|evergreens?)'
const BLACK = new RegExp(`\\b${TREE},?(?: that are| which are| are| look)?(?: nearly| almost| very| all| completely)* black\\b|\\b(?:(?:nearly|almost|very) )?black ${TREE}\\b`, 'i')
const BLUE = /\b(?:bright|loud|strong|electric|royal|neon|vivid) blue\b/i
const SIDE = /\bseen\b|\bfrom the (?:front|side|top|back|left|right)\b|\bfacing\b|\bfrom above\b/i
/** a room that says there's no sun in it, or a place at night, doesn't need a window for the evening */
const DARK = /\bno sun\b|\b(?:at|by) night\b/i

/** what's gone at the end can't go back to how it was */
const GONE = /\b(bursts?|explodes?|shatters?|breaks?|melts?|disappears?|vanish(?:es)?|crumbles?|falls? (?:apart|over|down)|cracks? open)\b/i
/** something about one move that somebody should know before it gets painted */
export function moveIdea({ does, how, look = '' }: Pick<Move, 'does' | 'how' | 'look'>): Fault | null {
  // what the button for the end put there isn't something it does
  const gone = GONE.exec(does)?.[0], bare = does.replace(/,?\s*(and stays like that|again and again)$/i, '')
  if (gone && how === 'once') return { say: "That doesn't go back by itself. Take Stays.", word: gone }
  if (gone && how === 'stays' && !/\b(until|left|gone|pieces|floor|ground|side)\b/i.test(does)) return { say: "Say what's left at the end." }
  if ((bare.match(/\b(and then|then|after that)\b/gi) ?? []).length > 1 || (bare.match(/,|\band\b/g) ?? []).length > 5) return { say: 'One thing at a time, or it does half of each.' }
  if (/\bwalks?|runs?\b/i.test(does) && !/\bon the spot\b/i.test(does) && !PEOPLE.test(look)) return { say: 'It stays in its place. Python moves it around.' }
  return null
}

/** something that works but comes out better another way. add is a sentence that makes it right, and a click puts it in */
export function idea(part: Part, file: string): (Fault & { add?: string }) | null {
  const raw = body(file, part), text = tidy(raw), place = part === 'ISLAND' || part === 'GAME', smoke = place ? SMOKE.exec(text)?.[0] : null
  if (!text) return null
  if (smoke) return { say: 'The game makes smoke that moves. Leave it out here.', word: smoke }
  const fans = place || part === 'COVER' ? /\bfans\b(?! that spin)/i.exec(text)?.[0] : null
  if (fans && !/ceiling|electric|paper/i.test(text)) return { say: 'Crowds come out broken. Ask for empty seats.', word: fans }
  const crowd = part === 'THINGS' ? CROWD.exec(text)?.[0] : null
  if (crowd) return { say: 'Crowds come out broken. One person on each line.', word: crowd }
  const black = place ? BLACK.exec(text)?.[0] : null
  if (black) return { say: 'Black trees come out brown. Say dark green.', word: black }
  const blue = part === 'ISLAND' ? BLUE.exec(text)?.[0] : null
  if (blue) return { say: 'Bright blue gets cut out with the sea. Say teal.', word: blue }
  if (part === 'COVER') { const sky = /\b(sky|horizon|sunset|clouds?)\b/i.exec(text)?.[0]; if (sky) return { say: "There's no sky in this one, only the thing itself.", word: sky } }
  if (part === 'GAME') {
    if (!/\bfloor|ground|grass|field|court\b/i.test(text)) return { say: 'Say what the floor looks like. Thor walks on it.' }
    if (!/\b(even|empty|calm|smooth|plain|shadows?)\b/i.test(text)) return { say: 'The floor gets dark shadows. Ask for none.', add: 'The floor is even and empty, without dark shadows.' }
    if (!DARK.test(text) && !/\b(window|door|gate|gap|sky|sun|light)/i.test(text)) return { say: 'A window or an open door lets the evening sun in.' }
  }
  if (part === 'THINGS') {
    const two = pair(raw), long = raw.split('\n').map((l) => /^\s*([^:]{1,40}):\s*(.+)$/.exec(l)).find((m) => m && lies({ name: m[1].trim(), look: m[2] }) === 'open')
    if (two) return { say: 'Say which side we see, so these two match.', word: two }
    if (long) return { say: `Say if the ${long[1].trim().replaceAll('_', ' ')} ${isMany(long[1].trim().replaceAll('_', ' ')) ? 'lie flat or stand' : 'lies flat or stands'} up.`, word: long[1].trim() }
  }
  if (part === 'TROPHY' && text.split(' ').length > 24) return { say: "On the shelf it's tiny. Keep it simple." }
  // a thing on the sheet gets painted without knowing its neighbors, and everywhere else the whole text says what's meant
  if (part !== 'HOST') for (const said of part === 'THINGS' ? raw.split('\n') : [text]) for (const [word, clear, say] of TWO) {
    const it = word.exec(said)?.[0]
    if (it && !clear.test(said)) return { say, word: it }
  }
  return null
}

const NEW = /^(an?|the|one|same|empty|full|open|closed|clean|dirty|hot|cold|raw|burned|broken|old|new|big|small|tall|wide|low|high|little|flat|round)$/
/** how it starts: "steel toaster with", and a cutout of a tree isn't a cutout of a cloud */
const start = (look: string) => { const all = look.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w && !NEW.test(w)); return all.slice(0, all.indexOf('of') < 3 && all.includes('of') ? 6 : 3).join(' ') }
/** the same thing twice, like a toaster and a full toaster, and one of them doesn't say how it's turned. ours came from the front once and once from the corner */
function pair(raw: string): string | null {
  const rows = raw.split('\n').map((l) => /^\s*([^:]{1,40}):\s*(.+)$/.exec(l)).filter((m) => m !== null).map((m) => ({ name: m[1], look: m[2], start: start(m[2]) }))
  for (const [i, a] of rows.entries()) for (const b of rows.slice(i + 1)) if (a.start === b.start && !/^\s*the same\b/i.test(b.look)) { const open = [b, a].find((r) => !SIDE.test(r.look)); if (open) return open.name }
  return null
}

// ---- on the drawing, before anybody pays ----

/** something on the drawing that the painter is going to get wrong */

const rgb = (c: unknown): Rgb | null => { try { return typeof c === 'string' || Array.isArray(c) ? color(c as string) : null } catch { return null } }
const parts = (b: Block) => b.parts ?? []
/** the color of a thing, or of its first part */
const first = (b: Block): Rgb | null => [b.color, ...parts(b).map((p) => (p as { color?: unknown }).color)].map(rgb).find((c) => c !== null) ?? null
const brown = ([r, g, b]: Rgb) => r > g && g > b && r - b > 45 && r < 215 && g < 150
const round = (b: Block) => parts(b).some((p) => (p as { ball?: unknown }).ball !== undefined || (p as { shape?: string }).shape === 'ball')
/** straight up on all sides. a box that gets narrower or leans is a shape somebody made */
const straight = (p: Shape) => p.box !== undefined || (p.shape === 'box' && !p.tilt && (p.top ?? 1) === 1)
/** a block that only stands for something, or one single box with a name on it */
export const isBox = (b: Block) => b.kind === 'model' && (!!b.says || (parts(b).length === 1 && straight(parts(b)[0])))
/** something else that's built out of shapes stands on it or leans on it, so together they are the thing */
function joined(plan: Plan, who: number[]): boolean {
  const near = (a: number[], b: number[]) => a[0] - 1 < b[2] && b[0] - 1 < a[2] && a[1] - 1 < b[3] && b[1] - 1 < a[3]
  return who.some((i) => { const a = extent(plan.blocks[i]); return !!a && plan.blocks.some((b, k) => { const e = b.kind === 'model' && !who.includes(k) ? extent(b) : null; return !!e && near(a, e) }) })
}
/** a thing that the painter would paint as a box, because nobody built more than that */
export const onlyBox = (plan: Plan, s: Seen) => (s.many > 1 || s.who.length < 2) && s.who.every((i) => isBox(plan.blocks[i])) && (s.who.some((i) => plan.blocks[i].says) || !joined(plan, s.who))

/** how much of the island a name covers, and how much of it is as blue as the paper behind it. both go from 0 to 1 */
export type Share = (name: string) => [all: number, blue: number]
/** small, round and brown. seven of ten of them came back as bricks */
export const bricks = (plan: Plan, s: Seen, share: number) => s.kind === 'model' && share / s.many < 0.004 && s.who.every((i) => { const b = plan.blocks[i], c = first(b); return round(b) && !!c && brown(c) })

// ---- in the flat drawing of the place ----

/** the painter copies a flat drawing the way it is, and a flat panther stays a flat panther. so an animal or somebody's face only gets said and not drawn */
export const isFigure = (name = '') => /\b(panthers?|dragons?|cats?|dogs?|birds?|eagles?|lions?|tigers?|bears?|horses?|fish|whales?|sharks?|snakes?|owls?|wolf|wolves|dinosaurs?|robots?|statues?|murals?|faces?|heads?|hands?|portraits?|skeletons?|monsters?|mascots?|paws?|animals?)$/i.test(name.trim())
/** the drawing of a place the way the painter gets it, without the figures. where one stands is in the words */
export const noFigures = (s: Stage): Stage => ({ ...s, shapes: s.shapes.filter((b) => !isFigure(b.name)) })
