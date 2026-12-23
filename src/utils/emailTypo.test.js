import test from 'node:test'
import assert from 'node:assert/strict'
import { suggestEmailCorrection } from './emailTypo.js'

test('common Gmail typos are suggested back as gmail.com', () => {
  assert.equal(suggestEmailCorrection('sam@gmailcom'), 'sam@gmail.com')
  assert.equal(suggestEmailCorrection('sam@gmail.con'), 'sam@gmail.com')
  assert.equal(suggestEmailCorrection('sam@gmial.com'), 'sam@gmail.com')
  assert.equal(suggestEmailCorrection('sam@gmal.com'), 'sam@gmail.com')
})

test('Hotmail, Outlook, Yahoo and iCloud .con / missing-dot typos are caught', () => {
  assert.equal(suggestEmailCorrection('sam@hotmial.com'), 'sam@hotmail.com')
  assert.equal(suggestEmailCorrection('sam@hotmail.con'), 'sam@hotmail.com')
  assert.equal(suggestEmailCorrection('sam@outlook.con'), 'sam@outlook.com')
  assert.equal(suggestEmailCorrection('sam@yahoo.con'), 'sam@yahoo.com')
  assert.equal(suggestEmailCorrection('sam@icloud.con'), 'sam@icloud.com')
  assert.equal(suggestEmailCorrection('sam@hotmailcom'), 'sam@hotmail.com')
  assert.equal(suggestEmailCorrection('sam@outlookcom'), 'sam@outlook.com')
})

test('a real address, an incomplete value, and a blank are left alone', () => {
  assert.equal(suggestEmailCorrection('sam@gmail.com'), null)
  assert.equal(suggestEmailCorrection('sam@hotmail.co.uk'), null)
  assert.equal(suggestEmailCorrection('sam@'), null)
  assert.equal(suggestEmailCorrection('sam'), null)
  assert.equal(suggestEmailCorrection(''), null)
})
