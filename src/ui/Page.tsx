import type { ReactNode } from 'react'
import { A } from '../app/way.tsx'

/** the middle of the bar on a page that fills the window: the way back, what it's called, who wants what, and its buttons at the right. MAPVIS and the nickname at both ends come from app/Bar.tsx */
export const Top = ({ back, tip, name, say, children }: { back: string; tip: string; name: string; say?: ReactNode; children?: ReactNode }) => (
  <header className="p-bar">
    <div className="p-home around-home"><A className="p-back" to={back} aria-label={tip} data-tip={tip}>{null}</A><A className="p-name" to={back} tabIndex={-1} data-tip={tip}><span className="n">{name}</span></A></div>
    <div className="p-saved">{say}</div>
    <div className="p-slot">{children}</div>
  </header>
)

/** a sentence on an empty ocean, for when there's nothing to show */
export const Nothing = ({ say, children }: { say: string; children?: ReactNode }) => <div className="nothing"><p>{say}</p>{children}</div>
