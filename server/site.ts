import type { Ask, Db } from './db.ts'
import type { Files } from './files.ts'
import type { Painter } from './painter.ts'
import type { Vault } from './vault.ts'

/** everything a request needs that isn't in the request */
export interface Site {
  db: Db
  files: Files
  vault: Vault
  painter: Painter
  /** on the internet, where a cookie only goes over https */
  hosted: boolean
  /** other addresses whose pages are ours too */
  also: string[]
  /** on the internet somebody asks for a backup every night, and only who knows the word may. files is the storage itself, where something can really go away */
  night?: { files: Files; word: string; say(line: string): void }
  /** a group got a new key for its program. on a laptop the one that lies next to the maps goes along */
  newKey?(was: string | null, key: string): void
  /** how much work a password is. tests use less */
  work: number
}

/** somebody who's signed in */
export interface Me { id: string; nick: string; newPassword: boolean; hasKey: boolean; home: { id: string; name: string; owner: string } | null; at: string }

export type { Ask }
