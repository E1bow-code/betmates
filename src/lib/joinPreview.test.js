import test from 'node:test'
import assert from 'node:assert/strict'
import { isLinkPreviewBot, isValidInviteCode, previewMeta, injectMeta } from './joinPreview.js'
import { readFileSync } from 'node:fs'

test('isLinkPreviewBot recognises chat-app unfurlers but not people', () => {
  assert.ok(isLinkPreviewBot('WhatsApp/2.23.20.0 A'))
  assert.ok(isLinkPreviewBot('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'))
  assert.ok(isLinkPreviewBot('Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)'))
  assert.ok(isLinkPreviewBot('TelegramBot (like TwitterBot)'))
  assert.equal(isLinkPreviewBot('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Safari/604.1'), false)
  assert.equal(isLinkPreviewBot(undefined), false)
})

test('isValidInviteCode only lets plain alphanumerics through', () => {
  assert.ok(isValidInviteCode('K3J9QZ'))
  assert.ok(isValidInviteCode('demo01'))
  for (const bad of ['', 'ab', 'a%b', 'abc*', 'abc,def', 'a'.repeat(30), 'x.y.z', undefined]) {
    assert.equal(isValidInviteCode(bad), false, `should reject ${bad}`)
  }
})

test('previewMeta names the group and mentions the crowd only when there is one', () => {
  assert.equal(previewMeta({ name: 'Sunday League', memberCount: 6 }).title, 'Join Sunday League on Slipmates')
  assert.match(previewMeta({ name: 'x', memberCount: 6 }).description, /^6 mates are in\./)
  assert.doesNotMatch(previewMeta({ name: 'x', memberCount: 1 }).description, /mates are in/)
  assert.equal(previewMeta({ name: '  ', memberCount: 0 }).title, 'Join a group on Slipmates')
})

test('injectMeta swaps the tags on the real built page and escapes the group name', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
  const meta = previewMeta({ name: 'Bad "Boys" <b>&</b>', memberCount: 4 })
  const out = injectMeta(html, meta, 'https://slipmates.co.uk/join/ABC123')
  assert.match(out, /<meta property="og:title" content="Join Bad &quot;Boys&quot; &lt;b&gt;&amp;&lt;\/b&gt; on Slipmates" \/>/)
  assert.match(out, /<meta property="og:url" content="https:\/\/slipmates\.co\.uk\/join\/ABC123" \/>/)
  assert.match(out, /<meta name="twitter:title" content="Join Bad/)
  assert.match(out, /<title>Join Bad/)
  assert.doesNotMatch(out, /<b>/) // never lets the name become real markup
  // Everything else is untouched - the image and the app mount point survive.
  assert.match(out, /og:image" content="https:\/\/slipmates\.co\.uk\/og-image\.jpg"/)
  assert.match(out, /<div id="app">/)
})
