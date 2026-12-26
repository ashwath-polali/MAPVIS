import { describe, expect, it } from 'vitest'
import { asHost, filesAs, filesOf, fromHost, less, more, named, noName, notesAs, noted, peopleIn, standing, standsNow } from '../../src/paint/people.ts'
import { body, read } from '../../src/paint/words.ts'

// the people next to the host. to the page each of them looks like the host, so all of this has to go there and back

const FILE = 'ISLAND\nA green island.\n\nHOST\nAn old man with a gray beard.\n\nCOVER\nA pot.\n'
const PEOPLE = 'Team captain: A tall girl with red braids. While waiting, she bounces a ball.\ngoalie: A short boy with big gloves.\n'

describe('the people next to the host', () => {
  it('have a line each, and names for their files and for python', () => {
    expect(peopleIn(PEOPLE).map((p) => [p.id, p.code, p.name])).toEqual([['team-captain', 'team_captain', 'Team captain'], ['goalie', 'goalie', 'goalie']])
    expect([peopleIn(null), peopleIn('host: me\nx\n'), peopleIn('a: 1\nA: 2\nb:\nc: 3\nd: 4').map((p) => p.id)]).toEqual([[], [], ['a', 'b', 'c']])
    expect(peopleIn(less(more(PEOPLE, 'fan'), 'goalie')).map((p) => p.id)).toEqual(['team-captain', 'fan'])
  })
  it('stand where the host stands in the words, and go back into their line', () => {
    const her = asHost(FILE, PEOPLE, 'team-captain')
    expect([body(her, 'HOST'), body(her, 'COVER'), read(her).text.WAITING]).toEqual(['A tall girl with red braids. While waiting, she bounces a ball.', 'A pot.', 'she bounces a ball.'])
    expect(fromHost(her, PEOPLE, 'team-captain')).toBe(PEOPLE)
    expect(fromHost(her.replace('red braids', 'red\nbraids and a cap'), PEOPLE, 'team-captain')).toBe(PEOPLE.replace('red braids', 'red braids and a cap'))
    expect(body(asHost(FILE, more(PEOPLE, 'fan'), 'fan'), 'HOST')).toBe('')
  })
  it('get a name nobody has', () => {
    const all = peopleIn(PEOPLE)
    expect([noName('host', all, []), noName('Goalie', all, []), noName('soup pot', all, ['soup_pot']), noName('?', all, []), noName('fan', all, ['soup_pot'])]).toEqual(['There is a host already.', 'There is a Goalie already.', 'There is a soup pot already.', 'Give them a short name.', ''])
  })
})

describe('their files and what was picked for them', () => {
  const files = { 'drafts/host/south.png': 1, 'drafts/goalie/south.png': 2, 'drafts/goalie/breathing/south-0.png': 3, 'pictures/face.png': 4, 'pictures/face-goalie.png': 5, 'map/assets/host/south-0.png': 6, 'art/ball.png': 7 }
  it('have the names of the host for the page', () => {
    expect(filesAs(files, 'goalie')).toEqual({ 'drafts/host/south.png': 2, 'drafts/host/breathing/south-0.png': 3, 'pictures/face.png': 5, 'art/ball.png': 7 })
    for (const n of ['drafts/host/north-east.png', 'drafts/host/busy-03.png', 'pictures/face.png']) expect(Object.keys(filesAs({ [named(n, 'goalie')]: 1 }, 'goalie'))).toEqual([n])
    expect(filesOf(files, 'goalie')).toEqual(['drafts/goalie/south.png', 'drafts/goalie/breathing/south-0.png', 'pictures/face-goalie.png'])
  })
  it('never touch what was picked for the host', () => {
    const was = { kept: { host: 'a', breathing: 'b', island: 'c', 'host goalie': 'd' }, wish: { face: 'older' }, aside: ['x'] }, his = notesAs(was, 'goalie')
    expect([his.kept, his.wish]).toEqual([{ island: 'c', host: 'd' }, {}])
    const now = noted(was, { kept: { ...his.kept, breathing: 'e' }, aside: ['x', 'y'] }, 'goalie')
    expect(now).toEqual({ kept: { host: 'a', breathing: 'b', island: 'c', 'host goalie': 'd', 'breathing goalie': 'e' }, wish: { face: 'older' }, aside: ['x', 'y'] })
  })
  it('come onto the map once they are painted and have a spot', () => {
    const map = (more: object = {}) => ({ files: Object.fromEntries(Object.keys({ ...files, ...more }).map((n) => [n, { sha: n.length.toString() }])), spots: [{ name: 'host', placement: 'host' }, { name: 'goalie', placement: 'goalie' }, { name: 'shooter', placement: 'shooter' }, { name: 'gate' }] })
    expect(standing(map()).map((q) => q.placement)).toEqual(['goalie'])
    expect(standsNow({ ...map(), spots: [{ placement: 'host' }] })).toBe('')
    expect(standsNow(map())).toMatch(/^goalie /)
  })
})
