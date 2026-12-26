// an island nobody has painted yet is made out of its drawing, so all of it can be finished, walked on and played. everything in map/ is the same as with a painting, and this file says that it isn't one.
// nothing in here knows a browser or a database, because the pages ask too
export const GRAY = 'tool/gray.json'
/** somebody painted it, and what's in map/ came out of that painting */
export const painted = (files: Record<string, unknown>): boolean => !!files['map/scene.png'] && !files[GRAY]
/** and one of the students stands at the host's spot until he has a picture of his own */
export const STANDS = 'tool/standin.json'
/** there's a host on the map, and he's really him */
export const hostThere = (files: Record<string, unknown>): boolean => !!files['drafts/host/south.png'] || (!!files['map/assets/host/south-0.png'] && !files[STANDS])
