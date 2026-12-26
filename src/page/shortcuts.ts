import type { Keys } from '../ui/pro.tsx'

// the pages behind the question mark. what does the same on every page is called the same on every page, so it's only written down here

type Rows = Keys[1]
const BACK: Rows = [['Undo', 'Ctrl Z'], ['Redo', 'Ctrl Y']], COPIES: Rows = [['Copy', 'Ctrl C'], ['Cut', 'Ctrl X'], ['Paste', 'Ctrl V'], ['Duplicate', 'Ctrl D'], ['Drag a copy out', 'Alt + drag']], BRIGHT: Rows[number] = ['Bright', 'E']
const looking = (whole: string, more: Rows = []): Keys => ['Looking', [['Move the view', 'Space + drag'], ['The same', 'Right button'], ['Zoom', 'Wheel, + -'], [whole, '0'], ...more, ['Hide the panels', 'Ctrl \\'], ['Another page', 'Alt 1 to 7'], ['Save', 'Ctrl S']]]

export const ON_BUILD: Keys[] = [
  ['Tools', [['Move', 'V'], ['Land', 'L'], ['Hill', 'H'], ['Water', 'W'], ['Path', 'P'], ['Shape', 'S'], ['Things', 'T'], ['Brush', 'B'], ['Its width', '[ ]'], ['Take away', 'Alt + drag']]],
  looking('Whole map', [BRIGHT, ['Walk', 'Enter'], ['Stop', 'Esc']]),
  ['Change', [...BACK, ...COPIES, ['Delete', 'Del'], ['Mirror', 'M'], ['Mirror a copy', 'Shift M'], ['Turn', 'R'], ['Up, down', 'Page Up, Down'], ['Without snapping', 'Ctrl'], ['Draw on it', 'D'], ['New name', 'F2']]],
  ['Choose', [['One more', 'Shift + click'], ['What is behind it', 'Click again'], ['A frame over things', 'Drag from the water'], ['All', 'Ctrl A'], ['Group', 'Ctrl G'], ['Ungroup', 'Ctrl Shift G'], ['Inside a group', 'Double click'], ['Out again', 'Esc']]],
]
export const onGame = (tools: Rows): Keys[] => [
  ['Tools', tools],
  looking('Whole screen', [['Play it', 'Enter'], ['Stop', 'Esc']]),
  ['Change', [...BACK, ...COPIES, ['Delete', 'Del'], ['Add something', 'A'], ['One pixel', 'Arrows'], ['Ten pixels', 'Shift + arrows'], ['Without snapping', 'Ctrl'], ['New name', 'F2']]],
  ['Choose', [['One more', 'Shift + click'], ['All', 'Ctrl A'], ['Out again', 'Esc']]],
]
export const onFinish = (tools: Rows): Keys[] => [['Tools', tools], looking('Whole map', [BRIGHT, ['Thor walks', 'Arrows']]), ['Change', BACK]]
export const onSpots = (tools: Rows): Keys[] => [['Tools', tools], looking('Whole map', [BRIGHT]), ['Change', [...BACK, ['Delete', 'Del'], ['Let go', 'Esc'], ['New name', 'F2']]]]
export const ON_OCEAN: Keys[] = [looking('Whole ocean', [['The same', 'Arrows']]), ['Change', BACK]]
export const onPaint = (pictures: Rows): Keys[] => [['Pictures', pictures], looking('Whole picture', [BRIGHT]), ['Change', [...BACK, ['Next', 'Enter'], ['Let go', 'Esc']]]]
export const ON_IDEA: Keys[] = [['Your idea', [['Next box', 'Enter'], ...BACK]], ['Looking', [['Hide the panels', 'Ctrl \\'], ['Another page', 'Alt 1 to 7'], ['Save', 'Ctrl S']]]]
