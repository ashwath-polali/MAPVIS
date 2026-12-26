/** what is wrong on a finished map, in the words of the engine's check.mjs */
export function check(...argv: string[]): string[]
/** puts a map together out of its spec, into a folder */
export function make(spec: string, out: string): string[]
export function stairsOf(w: number, h: number, levels: Uint8Array): unknown[]
export function mount(files: unknown, pictures: { read(b: Uint8Array): { width: number; height: number; data: Uint8Array }; write(w: number, h: number, data: Uint8Array): Uint8Array }): void
