/** a file this page has in its own memory. the ones the browser keeps go onto the disk when memory gets short, and sometimes it can't read them there any more */
export class Held extends Blob {
  private inside: Uint8Array<ArrayBuffer>
  constructor(bytes: Uint8Array<ArrayBuffer>, type = '') {
    super([bytes], { type })
    this.inside = bytes
  }
  async text() { return new TextDecoder().decode(this.inside) }
  async arrayBuffer() { return this.inside.slice().buffer }
  async bytes() { return this.inside.slice() }
}

export const held = async (from: Blob | Response) => (from instanceof Held ? from : new Held(new Uint8Array(await from.arrayBuffer()), from instanceof Blob ? from.type : from.headers.get('content-type') ?? ''))
export const words = (text: string) => new Held(new TextEncoder().encode(text), 'text/plain')
