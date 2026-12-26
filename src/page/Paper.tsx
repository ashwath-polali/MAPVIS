import { SIGNS } from './icons.tsx'
import type { PadTool } from './pad.ts'
import type { PadView } from './padview.ts'
import { Btn, Cut, Pick, Rail, Strip, Tool } from '../ui/pro.tsx'

// the tools of a sheet of paper. Build and Game draw with the same ones

const sign = (d: string) => <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d={d} /></svg>
const INKS: [PadTool, string, string, ReturnType<typeof sign>][] = [
  ['move', 'Move', 'V', sign('M6 3.500l12.500 9-5.600.9 3 5.900-2.300 1.200-3-6L6 18.300z')], ['pencil', 'Pencil', 'P', sign('M4 20l1.2-4.6L16 4.6l3.4 3.4L8.6 18.8zM13.6 7l3.4 3.4')], ['line', 'Line', 'L', sign('M5 19L19 5')], ['box', 'Box', 'B', sign('M4.5 6h15v12h-15z')], ['circle', 'Circle', 'C', sign('M12 5a7 7 0 1 0 .01 0z')],
  ['fill', 'Fill', 'F', sign('M4.5 11.5L12 4l7.5 7.5L12 19zM5 12h14M20.5 15.5c1 1.500 1.500 2.300 1.500 3a1.500 1.500 0 0 1-3 0c0-.7.5-1.500 1.500-3z')], ['text', 'Text', 'T', sign('M5 5h14M12 5v14M9.500 19h5')], ['eraser', 'Eraser', 'E', sign('M9 19l-5-5L14 4l6 6-9 9zM8.500 9.500l6 6M11 19h9')], ['pick', 'Pick', 'I', sign('M4 20l1-3.500L13.500 8l2.500 2.500L7.500 19zM12 6.500l5.500 5.500M15 9l3-3a1.800 1.800 0 0 0-2.500-2.500l-3 3')],
]
const DOES: Record<PadTool, string> = { move: 'Drag a frame over it, then drag it', pencil: 'Draws', line: 'Drag a line', box: 'Drag a box', circle: 'Drag a circle', fill: 'Fills everything of one color', text: 'Click, then type', eraser: 'Takes it away', pick: 'Takes the color under it' }
/** the sign of the pencil, for a button that opens the paper */
export const PENCIL = INKS[1][3]

/** what the tool in the hand does, for the line at the bottom */
export const paperSays = (pad: PadView | null) => (pad?.typing ? 'Type. Enter keeps it' : pad ? DOES[pad.tool] : '')

/** the tools on the left and what belongs to the one in the hand above the paper */
export function PaperTools({ pad, again }: { pad: PadView | null; again: () => void }) {
  return (
    <>
      <Rail>{INKS.map(([id, word, keys, pic]) => <Tool key={id} name={word} keys={keys} pic={pic} on={pad?.tool === id} go={() => pad?.use(id)} />)}</Rail>
      <Strip>
        {pad?.tool === 'move' && ([['Copy', 'Ctrl D', 'copyHeld'], ['Mirror', '', 'mirrorHeld'], ['Turn', '', 'turnHeld'], ['Delete', 'Del', 'dropHeld']] as const).map(([word, keys, does]) => <Pick key={word} off={!pad.held} keys={keys || undefined} go={() => pad[does]()}>{word}</Pick>)}
        {pad && !['fill', 'pick', 'move'].includes(pad.tool) && [1, 2, 3, 4].map((n) => <Pick key={n} on={pad.size === n} tip={pad.tool === 'text' ? 'How big' : 'How thick'} keys={`${n}`} go={() => { pad.size = n; pad.again(); again() }}>{`${n}`}</Pick>)}
        {pad && (pad.tool === 'box' || pad.tool === 'circle') && <><Cut /><Pick on={!pad.full} go={() => { pad.full = false; again() }}>Line</Pick><Pick on={pad.full} go={() => { pad.full = true; again() }}>Filled</Pick></>}
        {pad?.tool !== 'move' && <><Cut /><Pick pic={SIGNS.mirror} on={pad?.mirror !== null && !!pad} keys="M" tip="Left and right at once" go={() => pad?.mirrors(pad.mirror === null)}>Symmetry</Pick></>}
        <span className="pad-end" />
        <Btn quiet pic={SIGNS.undo} tip="Undo" keys="Ctrl Z" off={!pad?.canUndo && !pad?.typing} go={() => pad?.undo()} />
        <Btn quiet pic={SIGNS.redo} tip="Redo" keys="Ctrl Y" off={!pad?.canRedo} go={() => pad?.redo()} />
      </Strip>
    </>
  )
}
