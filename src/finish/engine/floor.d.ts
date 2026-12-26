/** something about a floor: the pixel it's about, and the engine's sentence */
export type Spotted = { x: number; y: number; say: string }
/** walks over the whole floor of the map in a folder. every is how many pixels are between two spots he starts from. wrong is sure, and look is a guess that somebody has to look at */
export function tryFloor(dir: string, picture: null, how?: { every?: number; clicks?: number }): Promise<{ wrong: Spotted[]; look: Spotted[]; stairs: number }>
export function mount(files: { readFile(p: string): unknown; analyzePath(p: string): { exists: boolean } }, pictures: { read(b: unknown): { width: number; height: number; data: ArrayLike<number> } }): void
