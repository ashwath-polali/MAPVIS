// takes the way Thor walks out of the game, so that walking around here feels the same: npm run steps -- <the folder of the game>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [game] = process.argv.slice(2), OUT = new URL('../src/blocks/walk/game/', import.meta.url)
if (!game) throw new Error('Which folder is the game in?')
mkdirSync(OUT, { recursive: true })
for (const name of ['walk', 'path', 'stride']) {
  const text = readFileSync(join(game, 'src/game/pmap', `${name}.ts`), 'utf8').replace(/\r\n/g, '\n').replace(/from '\.\/(\w+)'/g, "from './$1.ts'")
    // node reads these files without a build, and it doesn't know the short way to write a constructor
    .replace(/ {2}constructor\((.*)\) \{\}/, (_, all: string) => {
      const mine = all.split(', ').map((q) => q.replace('private ', ''))
      return `${mine.map((q) => `  private ${q}\n`).join('')}\n  constructor(${mine.join(', ')}) {\n${mine.map((q) => `    this.${q.split(':')[0]} = ${q.split(':')[0]}\n`).join('')}  }`
    })
  writeFileSync(new URL(`${name}.ts`, OUT), `// this is src/game/pmap/${name}.ts of the game, taken over by scripts/steps.ts\n${text}`)
}
