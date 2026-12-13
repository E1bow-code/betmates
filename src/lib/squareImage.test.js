import test from 'node:test'
import assert from 'node:assert/strict'
import { centreSquare } from './squareImage.js'

test('a wide photo is cropped to its centre square, a tall one likewise', () => {
  assert.deepEqual(centreSquare(1600, 900), { sx: 350, sy: 0, side: 900 })
  assert.deepEqual(centreSquare(900, 1600), { sx: 0, sy: 350, side: 900 })
  assert.deepEqual(centreSquare(500, 500), { sx: 0, sy: 0, side: 500 })
})
