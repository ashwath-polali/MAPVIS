import type { ReactNode } from 'react'

const Sign = ({ children, box = 24 }: { children: ReactNode; box?: number }) => (
  <svg viewBox={`0 0 ${box} ${box}`} width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
)
const COIL = 'M5 14c-2-5 2-9 6-8s5-2 8 1 1 6 1 8-3 5-7 4-6 0-8-5z'

export const SIGNS: Record<string, ReactNode> = {
  move: <Sign><path d="M6 3l12 9-6 1 3 6-3 1.4-3-6-3 4z" fill="currentColor" /></Sign>,
  free: <Sign><path d={COIL} /></Sign>,
  hand: <Sign><path d="M8 12V6.5a1.5 1.5 0 013 0V11V4.5a1.5 1.5 0 013 0V11V6a1.5 1.5 0 013 0v7c0 4-2 7-5.5 7S6.500 18 4.500 14.500a1.500 1.500 0 012.500-1.500L8 14z" /></Sign>,
  line: <Sign><path d="M4 18c3-9 7 1 10-6 1-3 3-5 6-6" /></Sign>,
  square: <Sign><path d="M12 4.5l9 5.5-9 5.5L3 10z" transform="translate(0 2)" /></Sign>,
  circle: <Sign><ellipse cx="12" cy="12" rx="9" ry="5.4" /></Sign>,
  cut: <Sign><path d={COIL} strokeDasharray="1 4" /><path d="M8 12h8" /></Sign>,
  fill: <Sign><path d={COIL} fill="currentColor" /></Sign>,
  plain: <Sign><path d="M12 5l10 7-10 7L2 12z" fill="currentColor" stroke="none" /></Sign>,
  checkers: <Sign><path d="M12 5l3.3 2.3L12 9.7 8.7 7.3zM5.3 9.7L8.7 12l-3.4 2.3L2 12zM18.7 9.7L22 12l-3.3 2.3-3.4-2.3zM12 9.7l3.3 2.3-3.3 2.3L8.7 12zM12 14.3l3.3 2.4L12 19l-3.3-2.3z" fill="currentColor" stroke="none" /></Sign>,
  stripes: <Sign><path d="M12 5l2.5 1.75-10 7L2 12zM17 8.5l2.5 1.75-10 7L7 15.5z" fill="currentColor" stroke="none" /></Sign>,
  rings: <Sign><ellipse cx="12" cy="12" rx="10" ry="6.6" strokeWidth="2.2" /><ellipse cx="12" cy="12" rx="4.6" ry="2.8" strokeWidth="2.2" /></Sign>,
  thin: <Sign><path d="M4 15l16-6" strokeWidth="1.6" /></Sign>,
  pier: <Sign><path d="M3 11l18-5M5 10.5v9M11 9v9M17 7.2v9" /><path d="M4 13l18-5" /></Sign>,
  middle: <Sign><path d="M4 15l16-6" strokeWidth="5" /></Sign>,
  thick: <Sign><path d="M5 15l14-6" strokeWidth="10" /></Sign>,
  steps: <Sign><path d="M4 6h2M4 12h2M4 18h2M9 6h11M9 12h11M9 18h7" /></Sign>,
  undo: <Sign><path d="M8 5L4 9l4 4M4 9h10a5 5 0 010 10H9" /></Sign>,
  redo: <Sign><path d="M16 5l4 4-4 4M20 9H10a5 5 0 000 10h5" /></Sign>,
  turn: <Sign><path d="M19 12a7 7 0 11-2.4-5.3M17 2.5v4.6h-4.6" /></Sign>,
  brush: <Sign><path d="M20 3c-4 2-8 6-10 10l2 2c4-2 7-6 8-12zM9 14c-3 0-4 2-4 4 0 1-1 2-2 2 3 1.6 8 .6 8-4z" fill="currentColor" strokeWidth="1.2" /></Sign>,
  copy: <Sign><path d="M9 9h11v11H9zM5 15H4V4h11v1" /></Sign>,
  remove: <Sign><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></Sign>,
  apart: <Sign><path d="M4 9l5-3 5 3-5 3zM10 17l5-3 5 3-5 3z" /></Sign>,
  frame: <Sign><path d="M4 5h16v14H4z" strokeDasharray="3.4 3.6" /></Sign>,
  whole: <Sign><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></Sign>,
  eye: <Sign><path d="M2.5 12s3.6-6 9.5-6 9.5 6 9.5 6-3.6 6-9.5 6-9.5-6-9.5-6z" /><circle cx="12" cy="12" r="2.6" fill="currentColor" /></Sign>,
  shut: <Sign><path d="M2.5 9.5s3.6 5.5 9.5 5.5 9.5-5.5 9.5-5.5M6.5 13.5L5 16.5M12 15.5v3M17.5 13.5l1.5 3" /></Sign>,
  lock: <Sign><path d="M5.5 11h13v9h-13zM8.5 11V7.5a3.5 3.5 0 017 0V11" /></Sign>,
  open: <Sign><path d="M5.5 11h13v9h-13zM8.5 11V7.5a3.5 3.5 0 016.7-1.4" /></Sign>,
  group: <Sign><path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4M7 8h6v6H7zM11 14v2h6v-6h-4" /></Sign>,
  ungroup: <Sign><path d="M4 4h7v7H4zM13 13h7v7h-7z" /></Sign>,
  mirror: <Sign><path d="M12 3v18M9 7L3 18h6zM15 7l6 11h-6z" /></Sign>,
  open_: <Sign><path d="M9 6l6 6-6 6" /></Sign>,
  down: <Sign><path d="M6 9l6 6 6-6" /></Sign>,
  photo: <Sign><path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5" /><circle cx="15.5" cy="9" r="1.4" fill="currentColor" /></Sign>,
  close: <Sign><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></Sign>,
  keep: <Sign><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="currentColor" /></Sign>,
}
