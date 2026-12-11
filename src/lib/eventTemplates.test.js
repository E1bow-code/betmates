import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EVENT_TEMPLATES, upcomingTemplates, formatWindow, OFFER_DAYS_AHEAD } from './eventTemplates.js'

const t = (key) => EVENT_TEMPLATES.find((x) => x.key === key)

test('windows match the published event dates', () => {
  assert.equal(t('six-nations-2027').startsAt, '2027-02-05T00:00:00.000Z')
  assert.equal(t('six-nations-2027').endsAt, '2027-03-13T23:59:59.000Z')
  assert.equal(t('cheltenham-2027').startsAt, '2027-03-16T00:00:00.000Z')
  assert.equal(t('cheltenham-2027').endsAt, '2027-03-19T23:59:59.000Z')
  assert.equal(t('grand-national-2027').endsAt, '2027-04-10T23:59:59.000Z')
  assert.equal(t('pl-final-day-2027').startsAt, '2027-05-30T00:00:00.000Z')
})

test('every window ends after it starts (the table has a check for it)', () => {
  for (const x of EVENT_TEMPLATES) assert.ok(new Date(x.endsAt) > new Date(x.startsAt), x.key)
})

test('a contest is offered in the three weeks before it starts, and while it runs - not before, not after', () => {
  const dec11 = Date.UTC(2026, 11, 11)
  assert.deepEqual(upcomingTemplates(dec11).map((x) => x.key), ['festive-2026']) // Boxing Day is 15 days out
  assert.equal(OFFER_DAYS_AHEAD, 21)
  assert.deepEqual(upcomingTemplates(Date.UTC(2027, 0, 20)).map((x) => x.key), ['six-nations-2027']) // 16 days before kick-off
  assert.deepEqual(upcomingTemplates(Date.UTC(2027, 2, 14)).map((x) => x.key), ['cheltenham-2027']) // Six Nations just ended
  assert.deepEqual(upcomingTemplates(Date.UTC(2027, 2, 19, 12)).map((x) => x.key), ['cheltenham-2027', 'grand-national-2027']) // last day of the Festival, National now within 3 weeks
  assert.deepEqual(upcomingTemplates(Date.UTC(2027, 2, 17, 12)).map((x) => x.key), ['cheltenham-2027']) // ...but not yet 3 weeks out on day 2
  assert.deepEqual(upcomingTemplates(Date.UTC(2027, 5, 2)), []) // all over
})

test('window text', () => {
  assert.equal(formatWindow(t('six-nations-2027').startsAt, t('six-nations-2027').endsAt), '5 Feb - 13 Mar')
  assert.equal(formatWindow(t('pl-final-day-2027').startsAt, t('pl-final-day-2027').endsAt), '30 May')
})
