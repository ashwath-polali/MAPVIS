import type { Ask, Row } from './db.ts'
import type { Game, Kit } from './home.ts'
import { address } from './names.ts'
import { mayMap, type Role, type Seat } from './may.ts'
import type { What } from './reviews.ts'
import type { Site } from './site.ts'

/** after ten quiet minutes somebody else can just start */
export const QUIET = 600

/** somebody is still making it: it isn't in the game yet, or it changed since then */
export const WORKS = `(m.live is null or m.rev > coalesce((select max(v.rev) from versions v where v.map_id = m.id and v.why = 'live'), m.rev))`

/** the best small picture it has: [file, sha], or null */
export const SMALL = `(select json_build_array(n, m.files->n->>0) from unnest(array['small.webp', 'small.png', 'pictures/card.webp', 'map/scene.png']) with ordinality u(n, i) where m.files ? n order by i limit 1)`

/** everything a map in a list needs, in one question, and not the list of its files, because that's long. $1 is who's looking.
    without a picture of its own the page draws the island by itself. guide.png is only for the painter and lies on plain blue */
export const CARD = `m.id, m.slug, m.title, m.user_id, m.group_id, m.made_by, m.spot, m.rev, m.changed_at, m.live, m.gone_at, ${WORKS} works, g.name group_name, coalesce(g.kit, own.kit, 'plain') kit, coalesce(g.game, own.game) game, (select nick from users where id = g.owner_id) group_owner, c.nick changed_by, h.nick hand_nick, m.hand_id = $1 hand_mine,
  extract(epoch from now() - m.hand_at)::int quiet,
  ${SMALL} picture,
  case when g.owner_id = $1 then 'owner' else (select r.role from members r where r.group_id = m.group_id and r.user_id = $1 and r.role <> 'asked') end as role,
  coalesce((select json_agg(json_build_object('id', u.id, 'nick', u.nick) order by lower(u.nick)) from builders b join users u on u.id = b.user_id where b.map_id = m.id), '[]') people,
  (select json_object_agg(x.what, x.answer) from (select distinct on (r.what) r.what, coalesce(r.answer, 'open') answer from reviews r where r.map_id = m.id and r.thing is null order by r.what, r.at desc) x) asks,
  (select json_build_object('id', r.id, 'what', r.what, 'yes', r.answer = 'yes', 'by', a.nick, 'drawing', exists(select 1 from notes n where n.review_id = r.id and n.place = 'blocks' and not n.done), 'since', coalesce(m.changed_by = $1 and m.changed_at > r.answered_at, false))::jsonb || case when r.thing is null then '{}'::jsonb else '{"thing": true}'::jsonb end
    from reviews r left join users a on a.id = r.answered_by where r.map_id = m.id and r.answer is not null order by r.answered_at desc limit 1) said`
export const CARD_FROM = 'maps m left join groups g on g.id = m.group_id left join users own on own.id = m.user_id left join users c on c.id = m.changed_by left join users h on h.id = m.hand_id'

export interface Person { id: string; nick: string }
export interface Hand { nick: string; mine: boolean; quiet: number }
export interface Card {
  id: string; slug: string; title: string
  group: { id: string; name: string; /** whoever says yes there */ owner: string } | null
  /** of its group, or of whoever owns it when it's in none: 'ocean' makes islands for a game, and everybody else just makes maps */
  kit: Kit
  game: Game | null
  spot: string | null
  picture: string | null
  people: Person[]
  changed: { by: string | null; at: string }
  hand: Hand | null
  asks: Record<What, 'open' | 'yes' | 'not yet' | null>
  /** the last answer it got. drawing means there are notes on the drawing that aren't done, and since means whoever asks changed the map after that */
  said: { id: string; what: What; yes: boolean; by: string | null; drawing: boolean; since: boolean; /** it was about one giant thing out of somebody's words */ thing?: true } | null
  live: number | null
  /** somebody is still making it. one that's in the game counts again as soon as it changes */
  works: boolean
  may: string[]
}

export const seat = (m: Row, me: string): Seat => ({
  mine: m.user_id === me, role: (m.role ?? null) as Role, builds: m.people.some((p: Person) => p.id === me), made: m.made_by === me, alone: m.people.length < 2, live: m.live !== null,
})

/** who's building on it right now */
export const hand = (m: Row): Hand | null => (m.hand_nick && m.quiet < QUIET ? { nick: m.hand_nick, mine: !!m.hand_mine, quiet: Math.max(0, m.quiet) } : null)

export const card = (site: Site, m: Row, me: string): Card => ({
  id: m.id, slug: m.slug, title: m.title,
  group: m.group_id ? { id: m.group_id, name: m.group_name, owner: m.group_owner } : null,
  kit: m.kit, game: m.game ?? null, spot: m.spot, picture: m.picture && address(site, `maps/${m.id}`, m.picture[0], m.picture[1]), people: m.people,
  changed: { by: m.changed_by, at: new Date(m.changed_at).toISOString() },
  hand: hand(m), asks: { idea: m.asks?.idea ?? null, paint: m.asks?.paint ?? null, game: m.asks?.game ?? null }, said: m.said ?? null, live: m.live, works: !!m.works, may: mayMap(seat(m, me)),
})

export const cards = async (site: Site, t: Ask, me: string, where: string, values: unknown[] = []) =>
  (await t.many(`select ${CARD} from ${CARD_FROM} where ${where} order by m.changed_at desc`, [me, ...values])).map((m) => card(site, m, me))
