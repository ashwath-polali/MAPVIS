// the engine's scripts that put a map together and walk it. tools/bring.mjs packs them into engine/maps.js for the worker
import { compose, writeBundle } from 'engine/bundle.mjs'
import { check } from 'engine/check.mjs'
import { loadSpec, parseArgs, stairsOf } from 'engine/lib.mjs'
import { mount } from './node.js'

export { check, mount, stairsOf }

/** what build.mjs does */
export function make(spec, out) {
  const c = compose(loadSpec(spec), { atlas: true })
  writeBundle(c, out)
  return c.warnings
}
void parseArgs
