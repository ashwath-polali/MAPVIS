import type { Ask } from './idea.ts'

// the six finished islands and what they'd have said to the five questions. the pictures are their real paintings, 512 by 512,
// and every answer is what the game really does or what the school really says. somebody with a new island adds one here.
// the hosts are real people and anybody can read this repo, so it says what they do there and never how they look

/** where the camera looks: a spot on the ocean, how close it is in a picture of 1873 by 912, and where in the picture that spot lies.
    room means that this much of the ocean has to fit under the bar, and then the other two don't count */
export interface Look { x: number; y: number; zoom: number; at: [number, number]; room?: [w: number, h: number] }
/** one answer, the spot of the painting to look at, and the spot the note points to. long answers get their second line by hand */
interface Shot { says: string; by?: string; look: [x: number, y: number, zoom: number]; tip: [x: number, y: number] }
/** found is for somebody's own map, where nobody asks what's true about the school */
export type Which = Exclude<Ask, 'about'> | 'found'
export interface Isle {
  id: string
  name: string
  /** where the middle of the painting lies on our ocean. the empty place for the new island is at 0, 0 */
  x: number
  y: number
  /** where its host stands on the painting */
  stands: [x: number, y: number]
  shots: Record<Which, Shot>
}

export const SIZE = 512

export const ISLES: Isle[] = [
  {
    id: 'band', name: 'Band', x: -640, y: -390, stands: [233, 302],
    shots: {
      big: { says: 'A golden horn on a round red roof', look: [182, 142, 3], tip: [196, 64] },
      game: { says: 'Slide the trombone to every note,\nand don’t miss too many.', look: [226, 250, 3], tip: [250, 280] },
      true: { says: 'Jazz Band practices before school starts.', by: 'The course catalog', look: [200, 200, 3], tip: [160, 176] },
      found: { says: 'A tuba and some drums', look: [190, 250, 3], tip: [190, 216] },
      host: { says: 'Mr. Cain', by: 'He has a concert tonight and needs a trombone.', look: [233, 290, 4], tip: [233, 274] },
    },
  },
  {
    id: 'track', name: 'Track', x: 0, y: -480, stands: [262, 323],
    shots: {
      big: { says: 'A stadium on top of a cliff', look: [262, 240, 1.8], tip: [186, 126] },
      game: { says: 'Win the race, and don’t\nrun into a hurdle.', look: [271, 222, 2.6], tip: [271, 178] },
      true: { says: 'Nobody gets cut from the team.', by: 'The school’s website', look: [264, 206, 2.6], tip: [196, 146] },
      found: { says: 'A pit full of sand for the long jump', look: [360, 270, 3], tip: [383, 246] },
      host: { says: 'Coach Wilson', by: 'There’s a meet today, and you’re on the team.', look: [262, 310, 4], tip: [262, 293] },
    },
  },
  {
    id: 'robotics', name: 'Robotics', x: 650, y: -380, stands: [268, 299],
    shots: {
      big: { says: 'A rusty robot as tall as a cliff', look: [300, 146, 3], tip: [306, 78] },
      game: { says: 'Score more ducks than the red team\nbefore time runs out.', look: [306, 262, 3], tip: [306, 236] },
      true: { says: 'People stay until 9 at night\nwhen they build the robot.', by: 'The school’s website', look: [270, 92, 3], tip: [228, 40] },
      found: { says: 'A workshop with its lights on', look: [226, 190, 3], tip: [206, 150] },
      host: { says: 'Mr. Vander Hoek', by: 'His driver is sick, so you drive the robot.', look: [268, 288, 4], tip: [268, 271] },
    },
  },
  {
    id: 'spanish', name: 'Spanish', x: -680, y: 370, stands: [228, 296],
    shots: {
      big: { says: 'A bell tower over a whole village', look: [250, 102, 3], tip: [238, 20] },
      game: { says: 'Bring everybody what they ask for\nin Spanish before they leave.', look: [220, 230, 3], tip: [206, 190] },
      true: { says: 'Four years of Spanish get you\na medal when you graduate.', by: 'The counseling office', look: [300, 160, 3], tip: [313, 110] },
      found: { says: 'A stand that sells fruit', look: [220, 230, 3], tip: [206, 190] },
      host: { says: 'Mrs. Thompson', by: 'You run her market while she’s in a meeting.', look: [228, 285, 4], tip: [228, 268] },
    },
  },
  {
    id: 'geography', name: 'AP Human Geography', x: 10, y: 425, stands: [204, 279],
    shots: {
      big: { says: 'A globe as big as a house', look: [210, 200, 3], tip: [205, 128] },
      game: { says: 'Find out where each postcard is from,\nand don’t drop your pin in the ocean.', look: [270, 270, 3], tip: [279, 246] },
      true: { says: 'It’s the only AP class a freshman can take.', by: 'The course catalog', look: [210, 194, 3], tip: [205, 128] },
      found: { says: 'A train that comes out of the mountain', look: [320, 210, 3], tip: [345, 184] },
      host: { says: 'Mr. Frederick', by: 'His postcards never say where they’re from.', look: [204, 268, 4], tip: [204, 251] },
    },
  },
  {
    id: 'cs-club', name: 'CS Club', x: 640, y: 370, stands: [346, 151],
    shots: {
      big: { says: 'A frozen lake on top of a mountain', look: [256, 200, 1.7], tip: [253, 70] },
      game: { says: 'Fix the code, or Thor never gets to the flag.', look: [240, 130, 3], tip: [233, 78] },
      true: { says: 'In our first year\nsomebody went to Nationals.', by: 'The club’s president', look: [310, 130, 3], tip: [329, 80] },
      found: { says: 'Six old computers on the ice', look: [240, 130, 3], tip: [233, 78] },
      host: { says: 'The club’s president', by: 'The game they make has 5 bugs in it.', look: [346, 140, 4], tip: [346, 122] },
    },
  },
]

/** the example somebody sees first at every question, so all of them come by once */
export const FIRST: Record<Which, string> = { big: 'band', game: 'track', true: 'cs-club', found: 'geography', host: 'spanish' }

const MIDDLE: [number, number] = [0.5, 0.5]

/** all six at once, with the empty place in the middle */
export const FAR: Look = { x: -10, y: -10, zoom: 0.53, at: MIDDLE }
/** close to the empty place, where the idea gets read back */
export const PLACE: Look = { x: 0, y: -2, zoom: 1, at: [0.5, 0.5], room: [540, 296] }
/** all of an island that's in the game already */
export const OWN: Look = { x: 0, y: 0, zoom: 1.3, at: MIDDLE }
/** how many pixels of the screen one pixel of the ocean is, when all of a room fits under the bar */
export const near = ([w, h]: [number, number], bar: number, [W, H] = [innerWidth, innerHeight]) => Math.min(W / w, (H - bar) / h)

export const lookAt = (isle: Isle, which: Which): Look => {
  // the whole island with room for the note over it, so everybody sees that it's an island and which one. only a person is too small for that
  if (which !== 'host') return { x: isle.x, y: isle.y - 30, zoom: 1, at: MIDDLE, room: [560, 620] }
  const [x, y] = isle.shots[which].look
  return { x: isle.x - SIZE / 2 + x, y: isle.y - SIZE / 2 + y, zoom: 2, at: MIDDLE }
}
export const tipOf = (isle: Isle, which: Which) => {
  const [x, y] = isle.shots[which].tip
  return { x: isle.x - SIZE / 2 + x, y: isle.y - SIZE / 2 + y }
}

/** the line round the empty place */
export const SHORE = 'M-262 -8 C-268 -74 -214 -122 -150 -126 C-104 -129 -86 -146 -34 -148 C24 -150 52 -128 104 -130 C176 -132 246 -96 262 -34 C274 14 252 62 206 88 C166 110 128 104 84 122 C34 142 -20 146 -70 132 C-112 120 -140 124 -184 102 C-236 76 -258 40 -262 -8 Z'
