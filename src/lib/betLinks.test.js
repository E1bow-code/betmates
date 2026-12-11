import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseBetLink, safeBetLink, betLinkKey, extractUrl, importFromLink } from './betLinks.js'

test('finds the link inside share text and names the bookmaker', () => {
  const r = parseBetLink('Check out my bet! https://www.bet365.com/share/abc123?x=1 good luck')
  assert.equal(r.ok, true)
  assert.equal(r.bookmaker, 'Bet365')
  assert.equal(r.url, 'https://www.bet365.com/share/abc123?x=1')
  assert.equal(extractUrl('see https://www.bet365.com/a.'), 'https://www.bet365.com/a')
})

test('only the bookmaker\'s own domain is accepted - lookalikes, other hosts and tricks are not', () => {
  for (const bad of [
    'https://bet365.com.evil.example/x',
    'https://evil.example/bet365.com',
    'https://notbet365.com/x',
    'http://www.bet365.com/x',
    'https://bet365.com@evil.example/x',
    'https://user:pw@www.bet365.com/x',
    'javascript:alert(1)',
    'data:text/html,<script>1</script>',
    'https://example.com'
  ]) {
    assert.equal(parseBetLink(bad).ok, false, bad)
  }
  assert.equal(parseBetLink('').reason, 'empty')
  assert.equal(parseBetLink('no link here').reason, 'no-link')
  assert.equal(parseBetLink('https://example.com').reason, 'unsupported')
})

test('stored links are re-checked at render time', () => {
  assert.ok(safeBetLink('https://www.bet365.com/share/abc'))
  assert.equal(safeBetLink('javascript:alert(1)'), null)
  assert.equal(safeBetLink('https://evil.example/'), null)
  assert.equal(safeBetLink(undefined), null)
})

test('the same link with tracking noise is the same bet', () => {
  assert.equal(betLinkKey('https://www.bet365.com/s/abc?utm_source=wa'), betLinkKey('https://www.bet365.com/s/abc'))
  assert.notEqual(betLinkKey('https://www.bet365.com/s/abc'), betLinkKey('https://www.bet365.com/s/abd'))
})

test('no importer yet: a link is attached but nothing is read from it', () => {
  assert.equal(importFromLink(parseBetLink('https://www.bet365.com/share/abc')), null)
})

test('a real Bet365 Bet Share short link is accepted, and carries nothing readable', () => {
  const r = parseBetLink('https://www.bet365.com/s/r/kMtMC')
  assert.equal(r.ok, true)
  assert.equal(r.bookmaker, 'Bet365')
  assert.equal(importFromLink(r), null) // an ID only - the bet lives on bet365's side
  assert.ok(safeBetLink('https://www.bet365.com/s/r/kMtMC'))
})
