import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { body, names, PARTS, placeOf, put, read } from '../../src/paint/words.ts'

const REAL = path.join(import.meta.dirname, 'real'), culinary = fs.readFileSync(path.join(REAL, 'culinary-arts/paint.txt'), 'utf8').replace(/\r/g, '')
const with_ = (part: (typeof PARTS)[number], text: string) => read(put(culinary, part, text))

describe('what the painter can\'t use', () => {
  it.each([
    ['ISLAND', 'Mr. Smith has a big kitchen here', 'Mr. Smith'], ['ISLAND', 'the Bonney Lake pier with a long row of green houses', 'Bonney'], ['GAME', 'A wall where Thor cooks', 'Thor'],
    ['GAME', 'A sign on the back wall that says LUNCH in big letters', 'says'], ['COVER', 'a table with twenty students around it and a big cake in the middle', 'students'], ['TROPHY', 'a cup "number one"', '"number one"'],
  ] as const)('%s: %s', (part, text, word) => expect(with_(part, text).faults[part]?.[0].word).toBe(word))

  it('counts the words that are missing, down to the last one', () => {
    expect(with_('TROPHY', 'a pot').faults.TROPHY?.[0].say).toBe('One more word.')
    expect(with_('ISLAND', 'a small island with trees').faults.ISLAND?.[0].say).toBe('20 more words.')
  })

  it('lets a host read a book, and a desk belong to a teacher', () => {
    expect(with_('HOST', "A tall woman with a purple braid in a long red coat and black boots. While waiting, she reads a thick book and turns the page.").faults).toEqual({})
    expect(with_('COVER', "a teacher's desk from very close, covered with pencils, chalk and paper").faults).toEqual({})
  })

  it('knows who has a name', () => {
    expect(names({ run_by: 'Marlo Tidewell', owner: 'the CS Club' })).toEqual(['Marlo', 'Tidewell', 'Club'])
    expect(read(put(culinary, 'TROPHY', 'the golden pan of Marlo'), ['Marlo']).faults.TROPHY?.[0].word).toBe('Marlo')
  })
})

describe('the file', () => {
  it('stays the way it is around the words that change', () => {
    for (const p of PARTS) expect(put(culinary, p, body(culinary, p)).trim()).toBe(culinary.replace(/\r/g, '').trim())
    const now = put(culinary, 'TROPHY', 'a silver spoon')
    expect(body(now, 'TROPHY')).toBe('a silver spoon')
    for (const p of PARTS.slice(0, 5)) expect(body(now, p)).toBe(body(culinary, p))
  })

  it('gets written in the right order, from nothing', () => {
    const now = put(put(put('', 'TROPHY', 'a cup'), 'ISLAND', 'a rock'), 'HOST', 'a man')
    expect(now).toBe('ISLAND\na rock\n\nHOST\na man\n\nTROPHY\na cup\n')
  })

  it('makes one part out of two with the same name', () => {
    const two = 'GAME\none\n\nCOVER\nfoam\n\nGAME\ntwo\n'
    expect(read(two).wrong).toEqual(['There are two parts called GAME.'])
    // somebody adds a second student, and the page marks that one
    const both = 'student: a girl in a red shirt\nstudent:', said = (t: string) => read(`THINGS\n${t}\n`).faults.THINGS
    expect(said(both)).toEqual([{ say: 'There are two called student. Give one of them another name.', word: 'student:' }])
    expect([placeOf(both, 'student:'), placeOf(both, 'red')]).toEqual([31, 21])
    expect(said('student:')).toEqual([{ say: 'Say what the student looks like.', word: 'student:' }])
    expect(put(two, 'GAME', 'three')).toBe('GAME\nthree\n\nCOVER\nfoam\n')
  })
})

// next to the real one, on a computer that has it:  ENGINE=<the engine repo> npx vitest run tests/paint/words.test.ts
const engine = process.env.ENGINE, folders = process.env.WORDS?.split(path.delimiter) ?? []
/** reads every text with the words.mjs of the engine, in a program of its own */
const THEIRS = `const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
import(process.argv[1]).then(({ read }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'words-'))
  const out = JSON.parse(fs.readFileSync(0, 'utf8')).map((text) => { fs.writeFileSync(path.join(dir, 'paint.txt'), text); return read({ dir, folder: 'x', said: { run_by: 'Marlo Tidewell' } }) })
  fs.rmSync(dir, { recursive: true })
  process.stdout.write(JSON.stringify(out))
})`
describe.skipIf(!engine)('npm run paint', () => {
  it('says yes and no to the same files, and reads the same words out of them', { timeout: 120000 }, () => {
    const files = [path.join(REAL, 'culinary-arts/paint.txt'), path.join(REAL, 'bandstand-1/paint.txt'), ...folders].map((f) => fs.readFileSync(f, 'utf8'))
    const bad = ['', 'a pot', 'Mrs. Miller stands left of the door and reads', 'the letters BLHS on the back wall, in front of twenty people, and thor left of them with a cup of tea in his hand and more', 'x '.repeat(1700), 'pan: steel\npan: a big steel pan\nstage: a big red stage\nno colon here\ntin can: a round tin can.']
    // older ones don't know the moves yet
    const parts = PARTS.filter((p) => p !== 'MOVES' || /\bMOVES\b/.test(fs.readFileSync(path.join(engine!, 'scripts/paint/words.mjs'), 'utf8')))
    const texts = files.flatMap((f) => [f, ...parts.flatMap((p) => bad.map((b) => put(f, p, b)))])
    const r = spawnSync(process.execPath, ['-e', THEIRS, pathToFileURL(path.join(engine!, 'scripts/paint/words.mjs')).href], { input: JSON.stringify(texts), maxBuffer: 1e9, encoding: 'utf8' })
    expect(r.stderr).toBe('')
    const long = (f: object) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.length]))
    JSON.parse(r.stdout).forEach((a: ReturnType<typeof read>, i: number) => {
      const b = read(texts[i], names({ run_by: 'Marlo Tidewell' }))
      expect([b.text, b.things, long(b.faults), b.wrong.length], texts[i]).toEqual([a.text, a.things, long(a.faults), a.wrong.length])
    })
    expect(texts.length).toBeGreaterThan(70)
    console.log(`${texts.length} files read the same`)
  })
})
