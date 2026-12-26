import type { Ask } from './db.ts'

// how much painting a group has. what's on its way or got lost counts as paid until somebody knows better

export const PAID = `state in ('held', 'painting', 'done', 'lost')`
export const MONTH = `at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'`

export async function used(t: Ask, group: string): Promise<number> {
  return (await t.one(`select coalesce(sum(cost), 0)::float8 n from paintings where group_id = $1 and ${PAID} and ${MONTH}`, [group]))!.n
}

export const left = async (t: Ask, group: string, most: number) => Math.max(0, most - await used(t, group))
