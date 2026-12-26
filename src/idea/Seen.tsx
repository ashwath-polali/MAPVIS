import type { Idea } from './idea.ts'
import './idea.css'
import { PLACE } from './isles.ts'
import { Readback } from './Readback.tsx'
import { Voyage } from './Voyage.tsx'

/** a whole idea on the ocean, for somebody who only looks at it. it fills the page, and the buttons are up to the page */
export const Seen = ({ idea, school }: { idea: Idea; school?: boolean }) => (
  <div className="idea on-all"><Voyage look={PLACE} /><Readback idea={idea} school={school} /></div>
)
