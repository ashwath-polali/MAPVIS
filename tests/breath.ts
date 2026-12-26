import { afterEach } from 'vitest'

// a file full of tests that draw big islands says nothing for a minute on a slow computer, and vitest takes that for broken.
// so after every test there's one short break. a test that stops the clock can't stop this one
const later = setImmediate
afterEach(() => new Promise<void>((done) => { later(done) }))
