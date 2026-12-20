import test from 'node:test'
import assert from 'node:assert/strict'
import { selectionChecks, foundLines } from './scanReview.js'

test('a scan that found only numbers is not reported as fully read', () => {
  const none = selectionChecks({})
  assert.equal(none.length, 1)
  assert.equal(none[0].level, 'missing')
  assert.match(none[0].note, /game or your pick/)
})

test('a game without a pick, and a pick without a game, each say what is missing', () => {
  assert.match(selectionChecks({ event: 'Arsenal v Chelsea' })[0].note, /not your pick/)
  assert.equal(selectionChecks({ event: 'Arsenal v Chelsea' })[0].level, 'missing')
  assert.match(selectionChecks({ selection: 'Arsenal' })[0].note, /which game/)
  assert.equal(selectionChecks({ selection: 'Arsenal' })[0].level, 'check')
})

test('a game and a pick, or a list of legs, raise nothing', () => {
  assert.deepEqual(selectionChecks({ event: 'A v B', selection: 'A' }), [])
  assert.deepEqual(selectionChecks({ legs: [{ event: 'A v B', market: 'M', selection: 'A' }] }), [])
})

test('the found lines show exactly what was read', () => {
  assert.deepEqual(foundLines({ event: 'Arsenal v Chelsea', market: 'Match Result', selection: 'Arsenal' }), [
    { label: 'Game', value: 'Arsenal v Chelsea' },
    { label: 'Pick', value: 'Match Result: Arsenal' }
  ])
  assert.deepEqual(foundLines({}), [])
  assert.deepEqual(foundLines({ legs: [{ event: 'A v B', market: 'M', selection: 'x' }, { event: 'C v D', market: 'M', selection: 'y' }] }), [
    { label: 'Selections', value: '2 found - check each one below' }
  ])
})

import { usableScanLines, scanJunkWarning } from './scanReview.js'

test('usableScanLines offers game/market/pick lines and leaves out money, prices and furniture', () => {
  const text = 'Bet365\nDouble\n\nArsenal v Chelsea\nMatch Result\nArsenal\n\n2.50\n£10.00\nTotal odds 4.75\nStake £10.00\nReturns £47.50\nArsenal v Chelsea'
  assert.deepEqual(usableScanLines(text), ['Bet365', 'Double', 'Arsenal v Chelsea', 'Match Result', 'Arsenal'])
  assert.deepEqual(usableScanLines(''), [])
  assert.equal(usableScanLines(Array.from({ length: 30 }, (_, i) => `Team ${i} v Other ${i}`).join('\n')).length, 10)
})

test('a typed-in bet is never treated as scan junk', () => {
  assert.equal(scanJunkWarning({ scanned: false, event: 'Football', selection: 'Home' }), null)
})

test('a scan that saved Football or BET BUILDER furniture is flagged', () => {
  assert.match(scanJunkWarning({ scanned: true, sport: 'football', event: 'Football', market: 'Match Result', selection: 'Home' }), /incomplete or garbled|real fixture/)
  assert.match(scanJunkWarning({ scanned: true, sport: 'football', event: '© BET BUILDER', market: 'Full Time Result', selection: 'Result: Bayer Leverkusen' }), /incomplete or garbled/)
  assert.match(scanJunkWarning({ scanned: true, sport: 'football', event: '', market: '', selection: '' }), /incomplete or garbled|real fixture/)
})

test('a real scanned fixture is left alone', () => {
  assert.equal(
    scanJunkWarning({
      scanned: true,
      sport: 'football',
      event: 'Bayer Leverkusen v Eintracht Frankfurt',
      market: 'Full Time Result',
      selection: 'Bayer Leverkusen'
    }),
    null
  )
})

test('a racing scan can be a race name rather than A v B', () => {
  assert.equal(scanJunkWarning({ scanned: true, sport: 'racing', event: 'King George VI Chase', market: 'Win', selection: 'Galopin Des Champs' }), null)
})
