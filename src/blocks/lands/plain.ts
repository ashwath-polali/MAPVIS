import { fewer } from '../pencil/line.ts'
import type { Make } from './index.ts'
import { dockAt, landLike, shipAt } from './shore.ts'

/** exactly his line at one height and the dock, for people who build all of it themselves */
export const plain: Make = (p, start, b, _plan, tall) => [landLike(b, tall === 1 && b.shape ? b.shape : fewer(p, true), Math.min(2, b.h ?? 2)), dockAt(shipAt(p, start))]
