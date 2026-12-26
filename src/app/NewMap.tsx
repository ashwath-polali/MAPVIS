import { useState } from 'react'
import { mapvis } from '../../server/client.ts'
import { write } from '../blocks/file.ts'
import { Pic } from '../page/Pic.tsx'
import { knowsHow } from '../ui/hint.ts'
import { Field, Over, useDo, Wrong } from '../ui/Say.tsx'
import { BEGINS } from './begins.ts'
import { go } from './way.tsx'

/** a new map: its name and what it starts as, and then somebody is in the editor with it. on an ocean there are only islands, so there it's just the name.
    group is null for one that only he sees, and folder is the one that's open right now */
export function NewMap({ group, ocean, folder, close, again }: { group: string | null; ocean: boolean; folder?: string | null; close: () => void; again?: () => Promise<void> }) {
  const [title, setTitle] = useState(''), [from, setFrom] = useState(BEGINS[0].id), { busy, wrong, run } = useDo(), now = BEGINS.find((b) => b.id === from)!
  const make = async () => {
    const slug = await run(async () => {
      const { map } = await mapvis.makeMap({ title: title.trim(), ...(group && { group }), ...(folder && { folder }) })
      if (!ocean && now.blocks.length) await mapvis.save(map.id, { base: map.rev, files: { 'plan.json': write({ id: map.slug, name: map.title, since: 2, ...now.all, blocks: now.blocks }) } })
      return map.slug
    })
    if (!slug) return
    go(`/map/${slug}/${ocean && knowsHow('first') ? 'idea' : 'build'}`)
    void again?.()
  }
  return (
    <Over title="New map" close={close} onSubmit={() => title.trim() && void make()}>
      <Field label="Name" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
      {!ocean && <fieldset className="a-begins" disabled={busy}><legend>Start with</legend>
        {BEGINS.map((b) => <label key={b.id}><input type="radio" name="begin" checked={b.id === from} onChange={() => setFrom(b.id)} /><span className="a-small">{b.blocks.length > 0 && <Pic blocks={b.blocks} />}</span><b>{b.name}</b></label>)}
      </fieldset>}
      <Wrong say={wrong} />
      <div className="many"><button className="button go" disabled={busy || !title.trim()}>Make it</button><button type="button" className="button" onClick={close}>Not now</button></div>
    </Over>
  )
}
