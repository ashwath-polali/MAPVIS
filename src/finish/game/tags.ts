import { nameFor } from '../names.ts'

/** what else you can see on a picture, so a word finds it that isn't its name */
const ALSO: Record<string, string> = {
  apple: 'fruit red food', orange: 'fruit food', banana: 'fruit yellow food', bread: 'toast loaf bakery food', cheese: 'yellow food', egg: 'breakfast food', tomato: 'red vegetable food', carrot: 'orange vegetable food', lemon: 'yellow fruit', pineapple: 'fruit yellow',
  flower: 'plant rose garden blossom', strawberry: 'fruit red berry', grapes: 'fruit purple', corn: 'vegetable yellow', potato: 'vegetable brown', watermelon: 'fruit green red melon', avocado: 'fruit green', chili: 'pepper red hot spicy fire', onion: 'vegetable purple', milk: 'drink bottle carton', pear: 'fruit green', garlic: 'vegetable white',
  burger: 'sandwich food', pizza: 'slice food', taco: 'food', spaghetti: 'noodle noodles pasta plate bowl ramen', soup: 'bowl noodle noodles ramen stew pot', salad: 'bowl green leaf leaves', meat: 'steak beef', steak: 'meat beef', pan: 'pot cooking kitchen frying', plates: 'dishes dish kitchen bowl stack', lemonade: 'drink glass cup juice', fries: 'food potato', chips: 'bag snack food', chocolate: 'bar candy sweet', water: 'bottle drink',
  shirt: 'clothes costume jersey', notebook: 'book paper school page', can: 'soda drink tin', cereal: 'box breakfast', 'peanut-butter': 'jar glass', box: 'package cardboard carton present', 'open-box': 'package cardboard carton', juice: 'drink box carton', rice: 'bowl bag food', bandage: 'first aid nurse medical', 'band-aid': 'first aid nurse medical', thermometer: 'fever nurse medical', 'ice-pack': 'cold snow nurse medical', pills: 'medicine nurse bottle medical', crutches: 'nurse medical stick',
  ball: 'sport basketball soccer round', block: 'cube wood toy', cone: 'traffic sport', battery: 'power robot energy', gear: 'robot machine cog wheel metal', 'test-tube': 'science lab chemistry glass', beaker: 'science lab chemistry glass potion', bug: 'insect beetle animal', paint: 'brush art color', 'paint-can': 'bucket art color', plane: 'paper airplane fly', whistle: 'coach sport',
  barrel: 'wood drum pirate', crate: 'box wood', sacks: 'bag sack', chest: 'treasure pirate box', 'open-chest': 'treasure gold pirate coins', log: 'wood tree trunk', planks: 'wood board boards', 'life-ring': 'swim water rescue pool', duck: 'bird animal', 'gull-standing': 'bird seagull animal', gull: 'bird seagull animal', 'gull-flap': 'bird seagull animal fly', fish: 'animal water', jellyfish: 'animal water', starfish: 'animal star', turtle: 'animal water',
}
const flat = (s: string) => s.toLowerCase().replaceAll(/[_-]/g, ' ').replaceAll(/[^a-z0-9 ]/g, '').trim(), one = (w: string) => (w.length > 3 ? w.replace(/(?:ies|es|s)$/, '') : w)

/** how well a word fits a thing: 3 is its name, 2 its name starts with it, 1 it's something on it, 0 it has nothing to do with it */
export function fits(name: string, said: string, more = ''): number {
  const q = flat(said), n = flat(name)
  if (!q || n === q || one(n) === one(q)) return 3
  if (n.startsWith(q) || n.split(' ').some((w) => w.startsWith(q))) return 2
  const words = `${n} ${ALSO[name] ?? ''} ${flat(more)}`.split(' ')
  return q.split(' ').every((p) => words.some((w) => w.startsWith(p) || (one(p).length > 2 && w.startsWith(one(p))))) ? 1 : 0
}
/** the ones that fit, the best first */
export const found = <T,>(all: T[], said: string, name: (t: T) => string, more: (t: T) => string = () => ''): T[] => (said.trim() ? all.map((t) => ({ t, n: fits(name(t), said, more(t)) })).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.t) : all)
/** what somebody typed, the way things are called */
export const asName = (said: string) => said.trim().replace(/\s+/g, ' ').slice(0, 30)
export const fileOf = (name: string) => `art/${nameFor(name)}.png`
