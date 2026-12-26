import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'

/** what one file looks like in a zip, and the line about it for the list at the end */
export function packed(name: string, body: Buffer, at: number, when: Date): { bytes: Buffer; line: Buffer } {
  const small = deflateRawSync(body), use = small.length < body.length ? small : body, title = Buffer.from(name, 'utf8')
  const day = ((Math.max(1980, when.getUTCFullYear()) - 1980) << 9) | ((when.getUTCMonth() + 1) << 5) | when.getUTCDate()
  const time = (when.getUTCHours() << 11) | (when.getUTCMinutes() << 5) | (when.getUTCSeconds() >> 1)
  // the part that's the same in both: version, utf8 names, how it's packed, when, the check number and the sizes
  const both = Buffer.alloc(26)
  both.writeUInt16LE(20, 0)
  both.writeUInt16LE(0x800, 2)
  both.writeUInt16LE(use === small ? 8 : 0, 4)
  both.writeUInt16LE(time, 6)
  both.writeUInt16LE(day, 8)
  both.writeUInt32LE(crc32(body), 10)
  both.writeUInt32LE(use.length, 14)
  both.writeUInt32LE(body.length, 18)
  both.writeUInt16LE(title.length, 22)
  const line = Buffer.alloc(46)
  line.writeUInt32LE(0x02014b50, 0)
  line.writeUInt16LE(20, 4)
  both.copy(line, 6)
  line.writeUInt32LE(at, 42)
  return { bytes: Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), both, title, use]), line: Buffer.concat([line, title]) }
}

export function end(lines: Buffer[], at: number): Buffer {
  const list = Buffer.concat(lines), last = Buffer.alloc(22)
  last.writeUInt32LE(0x06054b50, 0)
  last.writeUInt16LE(lines.length, 8)
  last.writeUInt16LE(lines.length, 10)
  last.writeUInt32LE(list.length, 12)
  last.writeUInt32LE(at, 16)
  return Buffer.concat([list, last])
}

/** the files of a zip that was made in here. with names only those, because the database in a backup is long */
export function unpacked(zip: Buffer, only?: string[]): Map<string, Buffer> {
  const last = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), out = new Map<string, Buffer>()
  if (last < 0) throw new Error('That isn\'t a whole zip.')
  for (let i = 0, at = zip.readUInt32LE(last + 16); i < zip.readUInt16LE(last + 10); i++) {
    const how = zip.readUInt16LE(at + 10), sum = zip.readUInt32LE(at + 16), size = zip.readUInt32LE(at + 20), long = zip.readUInt16LE(at + 28), from = zip.readUInt32LE(at + 42), name = zip.toString('utf8', at + 46, at + 46 + long)
    at += 46 + long + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32)
    if (only && !only.includes(name)) continue
    const start = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28), raw = zip.subarray(start, start + size), body = how === 8 ? inflateRawSync(raw) : Buffer.from(raw)
    if (crc32(body) !== sum) throw new Error(`${name} in that zip is broken.`)
    out.set(name, body)
  }
  return out
}
