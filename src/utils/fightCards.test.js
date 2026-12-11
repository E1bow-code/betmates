import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groupFightCards } from './fightCards.js'

const at = (day, h, m = 0) => new Date(Date.UTC(2026, 11, day, h, m)).toISOString()
const fight = (id, kickoff, a = `A${id}`, b = `B${id}`) => ({ id, kickoff, fighterA: a, fighterB: b })

test('a card three weeks out is its own card, after tomorrow\'s - not mixed into it', () => {
  const list = [fight(1, at(12, 3, 15)), fight(2, at(12, 4, 15)), fight(3, at(31, 5)), fight(4, at(12, 3, 45))]
  const cards = groupFightCards(list)
  assert.equal(cards.length, 2)
  assert.deepEqual(cards[0].sections[0].fights.map((f) => f.id), [1, 4, 2]) // sorted by time
  assert.deepEqual(cards[1].sections[0].fights.map((f) => f.id), [3])
})

test('a card that runs across midnight stays one card', () => {
  const cards = groupFightCards([fight(1, at(12, 22)), fight(2, at(13, 0, 30)), fight(3, at(13, 3))])
  assert.equal(cards.length, 1)
})

test('a big card is split: early prelims, prelims, then the main card - in time order', () => {
  const list = Array.from({ length: 12 }, (_, i) => fight(i + 1, at(12, 14, i * 20)))
  // 12 bouts, 20 minutes apart
  const [card] = groupFightCards(list)
  assert.deepEqual(card.sections.map((s) => s.label), ['Early prelims', 'Prelims', 'Main card'])
  assert.deepEqual(card.sections.map((s) => s.fights.length), [2, 5, 5])
  assert.deepEqual(card.sections[2].fights.map((f) => f.id), [8, 9, 10, 11, 12])
  assert.equal(card.headline, 'A12 v B12') // the last bout is the headliner
})

test('a card of 6-10 bouts: prelims then main card, no early prelims', () => {
  const list = Array.from({ length: 9 }, (_, i) => fight(i + 1, at(12, 14, i * 20)))
  const [card] = groupFightCards(list)
  assert.deepEqual(card.sections.map((s) => s.label), ['Prelims', 'Main card'])
  assert.deepEqual(card.sections.map((s) => s.fights.length), [4, 5])
})

test('a small card (or boxing) gets no sub-headings', () => {
  const [card] = groupFightCards([fight(1, at(12, 18)), fight(2, at(12, 20), 'Fury', 'Joshua')])
  assert.equal(card.sections.length, 1)
  assert.equal(card.sections[0].label, null)
  assert.equal(card.headline, 'Fury v Joshua')
})

test('boxing-style fields work too, and bad input is safe', () => {
  const [card] = groupFightCards([{ id: 'x', kickoff: at(12, 20), participantA: 'P', participantB: 'Q' }, { id: 'no-time' }])
  assert.equal(card.headline, 'P v Q')
  assert.deepEqual(groupFightCards(null), [])
})
