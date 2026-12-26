import type { IncomingMessage } from 'node:http'
import type { Row } from './db.ts'
import { broken, id, missing, No } from './no.ts'
import type { Me, Site } from './site.ts'
import { sha256, token } from './vault.ts'

// a key for play.py, so it can show an island in the game before anybody said yes to it. it reads, and all it can write is how far his lighthouse is

const MOST = 10

/** a new key, and the address on his own computer it goes to. no other computer can ever get one */
export async function playKey(site: Site, me: Me, b: Row): Promise<string> {
  let back: URL
  try { back = new URL(String(b.back)) } catch { throw broken('back has to be the address of play.py on this computer.') }
  if (back.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(back.hostname) || back.username || back.password) throw new No(422, 'back', 'A key only goes to a program on this computer.')
  const key = token()
  await site.db.tx(async (t) => {
    await t.run('insert into keys (token, user_id) values ($1, $2)', [sha256(key), me.id])
    await t.run('delete from keys where user_id = $1 and id not in (select id from keys where user_id = $1 order by made_at desc limit $2)', [me.id, MOST])
  })
  back.searchParams.set('key', key)
  if (typeof b.state === 'string') back.searchParams.set('state', b.state.slice(0, 200))
  return back.href
}

/** whose key it is. somebody who has to pick a new password first has none that works */
export async function whoseKey(site: Site, req: IncomingMessage): Promise<string> {
  const got = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '')
  const k = got && await site.db.one('select k.user_id from keys k join users u on u.id = k.user_id where k.token = $1 and not u.new_pass', [sha256(got[1])])
  if (!k) throw new No(401, 'key', "That key doesn't work any more. Type the command again, and MAPVIS makes a new one.")
  return k.user_id
}

export const keys = async (site: Site, me: Me) => (await site.db.many('select id, made_at from keys where user_id = $1 order by made_at desc', [me.id])).map((k) => ({ id: k.id as string, at: new Date(k.made_at).toISOString() }))

export async function dropKey(site: Site, me: Me, which: string) {
  if (!(await site.db.run('delete from keys where id = $1 and user_id = $2', [id(which, 'That key'), me.id]))) throw missing('That key')
}
