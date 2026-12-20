import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanReferralCode, cleanSource, creatorLink, kitCaptions, CHANNELS, sourceFromSearch } from './referral.js'

test('referral codes and channel tags only accept safe shapes', () => {
  assert.equal(cleanReferralCode('ab12cd'), 'AB12CD')
  assert.equal(cleanReferralCode('<script>'), null)
  assert.equal(cleanReferralCode(''), null)
  assert.equal(cleanSource('TikTok'), 'tiktok')
  assert.equal(cleanSource('x'), 'x')
  assert.equal(cleanSource('a b'), null)
  assert.equal(cleanSource('a'.repeat(25)), null)
  assert.equal(cleanSource(null), null)
})

test('a league link credits the creator and tags the channel', () => {
  assert.equal(creatorLink({ origin: 'https://slipmates.co.uk', friendCode: 'SAM123', leagueCode: 'LEAGUE', src: 'tiktok' }), 'https://slipmates.co.uk/join/LEAGUE?ref=SAM123&src=tiktok')
  assert.equal(creatorLink({ origin: 'https://slipmates.co.uk', friendCode: 'SAM123', src: 'x' }), 'https://slipmates.co.uk/r/SAM123?src=x')
  assert.equal(creatorLink({ origin: 'https://slipmates.co.uk', friendCode: 'SAM123' }), 'https://slipmates.co.uk/r/SAM123')
  assert.equal(creatorLink({ origin: 'https://slipmates.co.uk', friendCode: 'SAM123', src: 'bad tag!' }), 'https://slipmates.co.uk/r/SAM123')
})

test('every caption carries the 18+ line, the league and never promises winnings', () => {
  for (const channel of [null, 'tiktok', 'x']) {
    for (const c of kitCaptions({ league: 'Sam Picks', link: 'https://x.test/j', channel })) {
      assert.match(c.text, /18\+/)
      assert.match(c.text, /Gamble responsibly/)
      assert.doesNotMatch(c.text, /guarantee|risk[- ]free|easy money|sure thing|win big/i)
    }
  }
  assert.ok(kitCaptions({ league: 'L', link: 'https://x.test/j', channel: 'tiktok' })[0].text.includes('Link in bio'))
  assert.ok(kitCaptions({ league: 'L', link: 'https://x.test/j', channel: 'x' })[0].text.includes('https://x.test/j'))
})

test('channel keys are valid tags', () => {
  for (const c of CHANNELS) assert.equal(cleanSource(c.key), c.key)
})

test('src wins over utm_source, and either one is captured', () => {
  assert.equal(sourceFromSearch('?src=cup'), 'cup')
  assert.equal(sourceFromSearch('?utm_source=whatsapp'), 'whatsapp')
  assert.equal(sourceFromSearch('?src=tiktok&utm_source=google'), 'tiktok')
  assert.equal(sourceFromSearch('?utm_source=bad tag'), null)
  assert.equal(sourceFromSearch(''), null)
})
