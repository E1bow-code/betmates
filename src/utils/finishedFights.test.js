import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { normalizeScoreboard } from '../lib/espnResults.js'
import { isFinishedFight, withoutFinishedFights } from './finishedFights.js'

// Real bouts (trimmed from ESPN's UFC scoreboard): Roque Conceição beat Nilson Rojas, Angela Hill beat Shanelle Dyer.
const finished = normalizeScoreboard(JSON.parse(readFileSync(new URL('../lib/fixtures/espn-ufc.json', import.meta.url), 'utf8')), 'ufc')
const fight = (fighterA, fighterB) => ({ id: fighterA, fighterA, fighterB })

test('a bout ESPN says is over is recognised, whichever way round the odds feed lists it', () => {
  assert.equal(isFinishedFight(fight('Roque Conceicao', 'Nilson Rojas'), finished), true)
  assert.equal(isFinishedFight(fight('Nilson Rojas', 'Roque Conceicao'), finished), true)
  assert.equal(isFinishedFight(fight('Angela Hill', 'Shanelle Dyer'), finished), true)
})

test('a bout that is not finished, or has only one fighter in common, stays', () => {
  assert.equal(isFinishedFight(fight('Roque Conceicao', 'Someone Else'), finished), false)
  assert.equal(isFinishedFight(fight('Jon Jones', 'Tom Aspinall'), finished), false)
  assert.equal(isFinishedFight({ id: 'x' }, finished), false)
})

test('finished fights are dropped from a card; a failed results feed leaves the card untouched', () => {
  const card = [fight('Roque Conceicao', 'Nilson Rojas'), fight('Jon Jones', 'Tom Aspinall')]
  assert.deepEqual(withoutFinishedFights(card, finished).map((f) => f.fighterA), ['Jon Jones'])
  assert.equal(withoutFinishedFights(card, []), card)
  assert.equal(withoutFinishedFights(card, undefined), card)
})

test('a nickname-style first name still matches the results feed (Christopher / Chris)', () => {
  const bouts = [{ homeTeam: 'Damian Pinas', awayTeam: 'Chris Ewert' }]
  assert.equal(isFinishedFight(fight('Damian Pinas', 'Christopher Ewert'), bouts), true)
  assert.equal(isFinishedFight(fight('Damian Pinas', 'Christopher Evans'), bouts), false) // different surname
  assert.equal(isFinishedFight(fight('Damian Pinas', 'Jacob Ewert'), bouts), false) // same surname, different first name
})
