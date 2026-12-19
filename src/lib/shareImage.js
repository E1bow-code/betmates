import { formatSignedGBP } from '../utils/format.js'

// Renders a bet post as a branded PNG (canvas, no image library) for the
// "share as image" button - the screenshot-style bet-slip graphic real
// bookmaker apps let you post, rather than only a plain-text copy.
// Deliberately always decimal regardless of the Account odds-format
// preference (see OddsFormatContext.jsx) - this image is meant for an
// outside audience (social media), not just the poster, so it uses the
// more universally-recognised format rather than whatever the poster
// happens to have set for their own browsing.

const COLORS = {
  bg: '#0b1426',
  surface: '#121d35',
  border: '#2a3a5c',
  text: '#f2f4f8',
  textDim: '#93a0b8',
  accent: '#f0b93a',
  good: '#3ddc84',
  bad: '#ff5c5c'
}

const WIDTH = 640

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ')
  const lines = []
  let line = ''
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = test
    }
  }
  if (line) lines.push(line)
  return lines
}

export async function renderBetSlipImage(post) {
  const legs = post.selections
  const padding = 40
  const contentWidth = WIDTH - padding * 2

  // First pass on a throwaway canvas just to measure how tall each leg's
  // wrapped event text will be, so the real canvas can be sized correctly
  // before anything is drawn (canvas height can't grow after the fact).
  const measure = document.createElement('canvas').getContext('2d')
  measure.font = '600 20px "IBM Plex Sans", sans-serif'
  const legLines = legs.map((leg) => wrapText(measure, leg.event, contentWidth))

  let height = 150 // header
  for (const lines of legLines) height += 34 * lines.length + 56
  if (legs.length > 1) height += 44 // combined odds line
  if (post.stake && !post.stakeHidden) height += 40
  height += 70 // footer

  const canvas = document.createElement('canvas')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = WIDTH * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, WIDTH, height)

  let y = padding

  ctx.fillStyle = COLORS.accent
  ctx.font = '700 24px "Big Shoulders Display", sans-serif'
  ctx.fillText('Slipmates', padding, y)
  ctx.fillStyle = COLORS.textDim
  ctx.font = '600 13px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(legs.length > 1 ? `${legs.length}-LEG BET BUILDER` : 'BET SLIP', WIDTH - padding, y - 2)
  ctx.textAlign = 'left'
  y += 30
  ctx.strokeStyle = COLORS.border
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(WIDTH - padding, y)
  ctx.stroke()
  y += 40

  legs.forEach((leg, i) => {
    ctx.fillStyle = COLORS.text
    ctx.font = '600 20px "IBM Plex Sans", sans-serif'
    for (const line of legLines[i]) {
      ctx.fillText(line, padding, y)
      y += 27
    }
    y += 4
    ctx.fillStyle = COLORS.textDim
    ctx.font = '15px "IBM Plex Sans", sans-serif'
    ctx.fillText(leg.market, padding, y)
    ctx.textAlign = 'right'
    ctx.fillStyle = COLORS.accent
    ctx.font = '700 20px "IBM Plex Mono", monospace'
    ctx.fillText(leg.odds.toFixed(2), WIDTH - padding, y)
    ctx.textAlign = 'left'
    y += 8
    ctx.fillStyle = COLORS.text
    ctx.font = '600 16px "IBM Plex Sans", sans-serif'
    ctx.fillText(leg.selection, padding, y + 18)
    ctx.fillStyle = COLORS.textDim
    ctx.font = '13px "IBM Plex Sans", sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(leg.bookmaker, WIDTH - padding, y + 18)
    ctx.textAlign = 'left'
    y += 40
    if (i < legs.length - 1) {
      ctx.strokeStyle = COLORS.border
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(padding, y)
      ctx.lineTo(WIDTH - padding, y)
      ctx.stroke()
      ctx.setLineDash([])
      y += 20
    }
  })

  if (legs.length > 1) {
    const combined = legs.reduce((acc, l) => acc * l.odds, 1)
    ctx.fillStyle = COLORS.textDim
    ctx.font = '15px "IBM Plex Sans", sans-serif'
    ctx.fillText('Combined odds', padding, y)
    ctx.fillStyle = COLORS.accent
    ctx.font = '700 20px "IBM Plex Mono", monospace'
    ctx.textAlign = 'right'
    ctx.fillText(combined.toFixed(2), WIDTH - padding, y)
    ctx.textAlign = 'left'
    y += 34
  }

  if (post.stake && !post.stakeHidden) {
    ctx.fillStyle = COLORS.textDim
    ctx.font = '15px "IBM Plex Sans", sans-serif'
    ctx.fillText(`£${post.stake} staked`, padding, y)
    if (post.potentialReturn) {
      ctx.fillStyle = COLORS.accent
      ctx.font = '700 16px "IBM Plex Sans", sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText(`returns £${Number(post.potentialReturn).toFixed(2)}`, WIDTH - padding, y)
      ctx.textAlign = 'left'
    }
    y += 30
  }

  ctx.fillStyle = COLORS.textDim
  ctx.font = '12px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', padding, height - padding + 20)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function shareBetSlipImage(post, { groupName, url } = {}) {
  const blob = await renderBetSlipImage(post)
  const file = new File([blob], 'slipmates-bet.png', { type: 'image/png' })

  // The picture is the slip; the text carries the tappable link (many share
  // targets drop `url` when files are attached, so it's repeated in the text).
  const legs = post.selections?.length ?? 0
  const pick = legs > 1 ? `my ${legs}-leg pick` : 'my pick'
  const base = groupName
    ? `Here's ${pick} on Slipmates - think you can beat it? Join "${groupName}" and settle the score.`
    : `Here's ${pick} on Slipmates - think you can beat it?`
  const text = url ? `${base} ${url}` : base
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'My Slipmates pick', text, url })
    return 'shared'
  }

  const objectUrl = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = 'slipmates-bet.png'
  a.click()
  URL.revokeObjectURL(objectUrl)
  return 'downloaded'
}

// A "you won" card - the celebratory counterpart to the bet slip above.
// Same selection/odds detail, topped with a WON banner and the profit in the
// "good" colour, and tailed with the poster's group invite code so a win
// doubles as a hook to pull mates in (the outbound half of the invite loop).
// The £ figures are read straight off the settled post (potentialReturn is the
// corrected payout written at settlement, see betEvaluation.js) - this only
// draws, it doesn't re-derive the maths. Money is hidden when the poster hid
// their stake, in which case the card celebrates the win and odds only.
export async function renderWinImage(post, { groupName, inviteCode } = {}) {
  const legs = post.selections || []
  const padding = 40
  const contentWidth = WIDTH - padding * 2

  const showMoney = !!post.stake && !post.stakeHidden && post.potentialReturn != null
  const stake = Number(post.stake) || 0
  const returned = Number(post.potentialReturn) || 0
  const profit = returned - stake

  const measure = document.createElement('canvas').getContext('2d')
  measure.font = '600 20px "IBM Plex Sans", sans-serif'
  const legLines = legs.map((leg) => wrapText(measure, leg.event || leg.selection || 'Selection', contentWidth))

  let height = 110 // header (title + rule)
  height += 90 // WON banner
  for (const lines of legLines) height += 34 * lines.length + 56
  if (legs.length > 1) height += 44 // combined odds line
  if (showMoney) height += 40 // staked/returned line
  if (inviteCode) height += 96 // invite-code chip block
  height += 70 // footer

  const canvas = document.createElement('canvas')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = WIDTH * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, WIDTH, height)

  let y = padding
  ctx.fillStyle = COLORS.accent
  ctx.font = '700 24px "Big Shoulders Display", sans-serif'
  ctx.fillText('Slipmates', padding, y)
  ctx.fillStyle = COLORS.good
  ctx.font = '600 13px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('WINNER', WIDTH - padding, y - 2)
  ctx.textAlign = 'left'
  y += 30
  ctx.strokeStyle = COLORS.border
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(WIDTH - padding, y)
  ctx.stroke()
  y += 46

  // WON banner - big, in the good colour, profit aligned right.
  ctx.fillStyle = COLORS.good
  ctx.font = '700 54px "Big Shoulders Display", sans-serif'
  ctx.fillText('WON', padding, y)
  if (showMoney) {
    ctx.textAlign = 'right'
    ctx.fillStyle = COLORS.good
    ctx.font = '700 34px "IBM Plex Mono", monospace'
    ctx.fillText(formatSignedGBP(profit), WIDTH - padding, y - 8)
    ctx.fillStyle = COLORS.textDim
    ctx.font = '600 12px "IBM Plex Sans", sans-serif'
    ctx.fillText('PROFIT', WIDTH - padding, y + 12)
    ctx.textAlign = 'left'
  }
  y += 44

  legs.forEach((leg, i) => {
    ctx.fillStyle = COLORS.text
    ctx.font = '600 20px "IBM Plex Sans", sans-serif'
    for (const line of legLines[i]) {
      ctx.fillText(line, padding, y)
      y += 27
    }
    y += 4
    ctx.fillStyle = COLORS.textDim
    ctx.font = '15px "IBM Plex Sans", sans-serif'
    ctx.fillText(leg.market || '', padding, y)
    ctx.textAlign = 'right'
    ctx.fillStyle = COLORS.good
    ctx.font = '700 20px "IBM Plex Mono", monospace'
    ctx.fillText(Number(leg.odds).toFixed(2), WIDTH - padding, y)
    ctx.textAlign = 'left'
    y += 8
    ctx.fillStyle = COLORS.text
    ctx.font = '600 16px "IBM Plex Sans", sans-serif'
    ctx.fillText(leg.selection || '', padding, y + 18)
    y += 40
    if (i < legs.length - 1) {
      ctx.strokeStyle = COLORS.border
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(padding, y)
      ctx.lineTo(WIDTH - padding, y)
      ctx.stroke()
      ctx.setLineDash([])
      y += 20
    }
  })

  if (legs.length > 1) {
    const combined = legs.reduce((acc, l) => acc * (Number(l.odds) || 1), 1)
    ctx.fillStyle = COLORS.textDim
    ctx.font = '15px "IBM Plex Sans", sans-serif'
    ctx.fillText('Combined odds', padding, y)
    ctx.fillStyle = COLORS.good
    ctx.font = '700 20px "IBM Plex Mono", monospace'
    ctx.textAlign = 'right'
    ctx.fillText(combined.toFixed(2), WIDTH - padding, y)
    ctx.textAlign = 'left'
    y += 34
  }

  if (showMoney) {
    ctx.fillStyle = COLORS.textDim
    ctx.font = '15px "IBM Plex Sans", sans-serif'
    ctx.fillText(`£${stake.toFixed(2)} staked`, padding, y)
    ctx.fillStyle = COLORS.good
    ctx.font = '700 16px "IBM Plex Sans", sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(`returned £${returned.toFixed(2)}`, WIDTH - padding, y)
    ctx.textAlign = 'left'
    y += 30
  }

  // Invite-code chip - the win becomes a hook. Image carries the code; the
  // share sheet (shareWinImage) carries the tappable /join link.
  if (inviteCode) {
    y += 10
    const chipH = 52
    ctx.fillStyle = COLORS.surface
    ctx.strokeStyle = COLORS.good
    ctx.lineWidth = 1.5
    if (ctx.roundRect) {
      ctx.beginPath()
      ctx.roundRect(padding, y, WIDTH - padding * 2, chipH, 10)
      ctx.fill()
      ctx.stroke()
    } else {
      ctx.fillRect(padding, y, WIDTH - padding * 2, chipH)
      ctx.strokeRect(padding, y, WIDTH - padding * 2, chipH)
    }
    ctx.fillStyle = COLORS.textDim
    ctx.font = '600 12px "IBM Plex Sans", sans-serif'
    ctx.fillText(groupName ? `JOIN "${String(groupName).toUpperCase()}"` : 'JOIN WITH CODE', padding + 16, y + 20)
    ctx.fillStyle = COLORS.good
    ctx.font = '700 22px "IBM Plex Mono", monospace'
    ctx.fillText(String(inviteCode).toUpperCase(), padding + 16, y + 41)
    y += chipH
  }

  ctx.fillStyle = COLORS.textDim
  ctx.font = '12px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', padding, height - padding + 20)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function shareWinImage(post, { groupName, inviteCode, url } = {}) {
  const blob = await renderWinImage(post, { groupName, inviteCode })
  const file = new File([blob], 'slipmates-win.png', { type: 'image/png' })

  // The image carries the WON graphic + join code; the share text carries the
  // tappable join link so whoever sees the win can go straight into the group.
  const text = groupName
    ? `Winner. Just landed one on Slipmates - join "${groupName}" and settle the score with me.`
    : 'Winner. Just landed one on Slipmates - track your bets and settle the score with your mates.'
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'My Slipmates win', text: url ? `${text} ${url}` : text, url })
    return 'shared'
  }

  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'slipmates-win.png'
  a.click()
  URL.revokeObjectURL(a.href)
  return 'downloaded'
}

// The "agony" card - the near-miss counterpart to the win card. A multi that
// lost with exactly one leg wrong (findBadBeats in src/utils/badBeats.js) is
// as shareable as a winner, so this renders the one that got away: a SO CLOSE
// banner, the "N-1 of N legs came in" line, the single missed selection, and
// what it would have returned. Group-less by design - a bad beat comes from
// the user's own entries (group or manual) and isn't reliably group-scoped,
// so the share text carries a plain app pitch rather than a join code.
export async function renderBadBeatImage(beat) {
  const padding = 40
  const contentWidth = WIDTH - padding * 2
  const leg = beat.missedLeg || {}

  const measure = document.createElement('canvas').getContext('2d')
  measure.font = '600 20px "IBM Plex Sans", sans-serif'
  const eventLines = wrapText(measure, leg.event || 'The one that got away', contentWidth)

  let height = 110 // header
  height += 92 // SO CLOSE banner
  height += 44 // "the one that got away" label
  height += 34 * eventLines.length + 30 // missed leg
  if (beat.wouldHaveReturned != null) height += 44
  height += 70 // footer

  const canvas = document.createElement('canvas')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = WIDTH * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, WIDTH, height)

  let y = padding
  ctx.fillStyle = COLORS.accent
  ctx.font = '700 24px "Big Shoulders Display", sans-serif'
  ctx.fillText('Slipmates', padding, y)
  ctx.fillStyle = COLORS.bad
  ctx.font = '600 13px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('BAD BEAT', WIDTH - padding, y - 2)
  ctx.textAlign = 'left'
  y += 30
  ctx.strokeStyle = COLORS.border
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(WIDTH - padding, y)
  ctx.stroke()
  y += 46

  // SO CLOSE banner, with the "N-1 of N legs came in" tally aligned right.
  ctx.fillStyle = COLORS.bad
  ctx.font = '700 52px "Big Shoulders Display", sans-serif'
  ctx.fillText('SO CLOSE', padding, y)
  ctx.textAlign = 'right'
  ctx.fillStyle = COLORS.text
  ctx.font = '700 30px "IBM Plex Mono", monospace'
  ctx.fillText(`${beat.legCount - 1}/${beat.legCount}`, WIDTH - padding, y - 6)
  ctx.fillStyle = COLORS.textDim
  ctx.font = '600 12px "IBM Plex Sans", sans-serif'
  ctx.fillText('LEGS IN', WIDTH - padding, y + 14)
  ctx.textAlign = 'left'
  y += 46

  // The missed leg.
  ctx.fillStyle = COLORS.bad
  ctx.font = '600 12px "IBM Plex Sans", sans-serif'
  ctx.fillText('THE ONE THAT GOT AWAY', padding, y)
  y += 26
  ctx.fillStyle = COLORS.text
  ctx.font = '600 20px "IBM Plex Sans", sans-serif'
  for (const line of eventLines) {
    ctx.fillText(line, padding, y)
    y += 27
  }
  y += 4
  ctx.fillStyle = COLORS.textDim
  ctx.font = '16px "IBM Plex Sans", sans-serif'
  ctx.fillText(leg.selection || '', padding, y)
  if (leg.odds != null) {
    ctx.textAlign = 'right'
    ctx.fillStyle = COLORS.bad
    ctx.font = '700 20px "IBM Plex Mono", monospace'
    ctx.fillText(Number(leg.odds).toFixed(2), WIDTH - padding, y)
    ctx.textAlign = 'left'
  }
  y += 34

  if (beat.wouldHaveReturned != null) {
    ctx.fillStyle = COLORS.textDim
    ctx.font = '15px "IBM Plex Sans", sans-serif'
    ctx.fillText("Would've returned", padding, y)
    ctx.fillStyle = COLORS.text
    ctx.font = '700 18px "IBM Plex Mono", monospace'
    ctx.textAlign = 'right'
    ctx.fillText(`£${Number(beat.wouldHaveReturned).toFixed(2)}`, WIDTH - padding, y)
    ctx.textAlign = 'left'
    y += 34
  }

  ctx.fillStyle = COLORS.textDim
  ctx.font = '12px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', padding, height - padding + 20)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function shareBadBeatImage(beat) {
  const blob = await renderBadBeatImage(beat)
  const file = new File([blob], 'slipmates-badbeat.png', { type: 'image/png' })

  const missed = beat.wouldHaveReturned != null ? ` from £${Number(beat.wouldHaveReturned).toFixed(2)}` : ''
  const text = `One leg away${missed} on Slipmates. Feel my pain - track your bets and settle the score with your mates.`
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'A brutal bad beat', text })
    return 'shared'
  }

  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'slipmates-badbeat.png'
  a.click()
  URL.revokeObjectURL(a.href)
  return 'downloaded'
}

// A win-streak flex card - the in-app celebration of a hot run made
// shareable. Single-subject layout like the invite card: the streak count big
// in the win colour, the owner's name, and an app pitch. Count is passed in
// (computeStreak lives in trackerStats.js); this only draws.
export async function renderStreakImage({ name, count }) {
  const height = 380
  const padding = 44
  const who = (name || 'A mate').trim()
  const n = Number(count) || 0

  const canvas = document.createElement('canvas')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = WIDTH * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, WIDTH, height)

  let y = padding
  ctx.fillStyle = COLORS.accent
  ctx.font = '700 24px "Big Shoulders Display", sans-serif'
  ctx.fillText('Slipmates', padding, y)
  ctx.fillStyle = COLORS.good
  ctx.font = '600 13px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('ON A HEATER', WIDTH - padding, y - 2)
  ctx.textAlign = 'left'
  y += 30
  ctx.strokeStyle = COLORS.border
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(WIDTH - padding, y)
  ctx.stroke()
  y += 78

  // The number, big, with the label to its right.
  ctx.fillStyle = COLORS.good
  ctx.font = '700 96px "Big Shoulders Display", sans-serif'
  ctx.fillText(String(n), padding, y)
  const numW = ctx.measureText(String(n)).width
  ctx.fillStyle = COLORS.text
  ctx.font = '700 30px "Big Shoulders Display", sans-serif'
  ctx.fillText('WINS', padding + numW + 18, y - 34)
  ctx.fillText('IN A ROW', padding + numW + 18, y - 4)
  y += 40

  ctx.fillStyle = COLORS.text
  ctx.font = '700 30px "Big Shoulders Display", sans-serif'
  const hook = wrapText(ctx, `${who} is on fire`, WIDTH - padding * 2)
  for (const line of hook) {
    ctx.fillText(line, padding, y)
    y += 36
  }
  y += 10

  ctx.fillStyle = COLORS.textDim
  ctx.font = '18px "IBM Plex Sans", sans-serif'
  const pitch = wrapText(ctx, 'Consecutive winners on Slipmates. Track your bets and settle the score with your mates.', WIDTH - padding * 2)
  for (const line of pitch) {
    ctx.fillText(line, padding, y)
    y += 26
  }

  ctx.fillStyle = COLORS.textDim
  ctx.font = '12px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', padding, height - padding + 20)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function shareStreakImage({ name, count }) {
  const blob = await renderStreakImage({ name, count })
  const file = new File([blob], 'slipmates-streak.png', { type: 'image/png' })

  const text = `${Number(count) || 0} on the bounce on Slipmates. On a heater - track your bets and settle the score with your mates.`
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'On a win streak', text })
    return 'shared'
  }

  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'slipmates-streak.png'
  a.click()
  URL.revokeObjectURL(a.href)
  return 'downloaded'
}

// Same canvas-and-share approach as the bet slip above, for a leaderboard
// rank card instead - a fixed-height layout since there's no variable-length
// content to measure first (unlike the leg list above).
export async function renderLeaderboardImage({ name, rank, profit, winRate, roi, windowLabel }) {
  const height = 360
  const padding = 40
  const good = profit >= 0

  const canvas = document.createElement('canvas')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = WIDTH * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, WIDTH, height)

  let y = padding
  ctx.fillStyle = COLORS.accent
  ctx.font = '700 24px "Big Shoulders Display", sans-serif'
  ctx.fillText('Slipmates', padding, y)
  ctx.fillStyle = COLORS.textDim
  ctx.font = '600 13px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(`${windowLabel.toUpperCase()} LEADERBOARD`, WIDTH - padding, y - 2)
  ctx.textAlign = 'left'
  y += 30
  ctx.strokeStyle = COLORS.border
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(WIDTH - padding, y)
  ctx.stroke()
  y += 70

  ctx.fillStyle = COLORS.accent
  ctx.font = '800 56px "Big Shoulders Display", sans-serif'
  ctx.fillText(`#${rank}`, padding, y)

  ctx.fillStyle = COLORS.text
  ctx.font = '600 26px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(name, WIDTH - padding, y - 8)
  y += 20

  y += 60
  ctx.fillStyle = good ? COLORS.good : COLORS.bad
  ctx.font = '800 48px "IBM Plex Mono", monospace'
  ctx.textAlign = 'left'
  ctx.fillText(formatSignedGBP(profit), padding, y)
  ctx.textAlign = 'left'
  y += 50

  ctx.fillStyle = COLORS.textDim
  ctx.font = '15px "IBM Plex Sans", sans-serif'
  const winRateText = winRate === null ? '-' : `${winRate}% win rate`
  const roiText = roi === null ? '-' : `${roi >= 0 ? '+' : ''}${roi}% ROI`
  ctx.fillText(`${winRateText} · ${roiText}`, padding, y)

  ctx.fillStyle = COLORS.textDim
  ctx.font = '12px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', padding, height - padding + 20)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

// Styled like a till receipt rather than reusing the bet-slip/leaderboard
// card layout again - itemised label/value rows in monospace, a dashed
// "tear" line, and a decorative barcode, matching this app's own "printed
// betting-slip" visual language (see style.css's opening comment) instead
// of a generic stats-card format.
export async function renderRecapImage({ rows, periodLabel }) {
  const padding = 40
  const rowHeight = 34
  const height = 150 + rows.length * rowHeight + 90
  const contentWidth = WIDTH - padding * 2

  const canvas = document.createElement('canvas')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = WIDTH * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, WIDTH, height)

  let y = padding
  ctx.fillStyle = COLORS.accent
  ctx.font = '700 24px "Big Shoulders Display", sans-serif'
  ctx.fillText('Slipmates', padding, y)
  ctx.fillStyle = COLORS.textDim
  ctx.font = '600 13px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(`${periodLabel.toUpperCase()} RECAP`, WIDTH - padding, y - 2)
  ctx.textAlign = 'left'
  y += 30
  ctx.strokeStyle = COLORS.border
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(WIDTH - padding, y)
  ctx.stroke()
  y += 46

  for (const row of rows) {
    ctx.fillStyle = COLORS.textDim
    ctx.font = '600 13px "IBM Plex Mono", monospace'
    ctx.textAlign = 'left'
    ctx.fillText(row.label.toUpperCase(), padding, y)
    ctx.fillStyle = row.tone === 'good' ? COLORS.good : row.tone === 'bad' ? COLORS.bad : COLORS.text
    ctx.font = '700 17px "IBM Plex Mono", monospace'
    ctx.textAlign = 'right'
    ctx.fillText(row.value, WIDTH - padding, y)
    ctx.textAlign = 'left'
    y += rowHeight
  }

  y += 6
  ctx.strokeStyle = COLORS.border
  ctx.setLineDash([3, 4])
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(WIDTH - padding, y)
  ctx.stroke()
  ctx.setLineDash([])
  y += 24

  // Decorative barcode - purely a receipt flourish, encodes nothing.
  let barX = padding
  let seed = rows.reduce((s, r) => s + r.value.length, rows.length)
  while (barX < padding + contentWidth) {
    seed = (seed * 9301 + 49297) % 233280
    const w = 1 + (seed % 3)
    ctx.fillStyle = COLORS.border
    ctx.fillRect(barX, y, w, 22)
    barX += w + 2 + (seed % 2)
  }
  y += 40

  ctx.fillStyle = COLORS.textDim
  ctx.font = '12px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', padding, y)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function shareRecapImage(recap) {
  const blob = await renderRecapImage(recap)
  const file = new File([blob], 'slipmates-recap.png', { type: 'image/png' })

  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'My Slipmates recap' })
    return 'shared'
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'slipmates-recap.png'
  a.click()
  URL.revokeObjectURL(url)
  return 'downloaded'
}

// "Your year in bets": a tall, share-sized card (1080x1350, the size WhatsApp/Instagram show without
// cropping). One headline number, four supporting stats, two highlight lines. Money is shown only if the
// user has staked anything (a pick'em-only year shows record, not £). Decimal odds, like every share image.
export async function renderYearRecapImage(recap) {
  const W = 1080
  const H = 1350
  const pad = 80
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, W, H)
  // A faint accent glow behind the headline so the card isn't a flat slab.
  const glow = ctx.createRadialGradient(W * 0.2, 330, 20, W * 0.2, 330, 620)
  glow.addColorStop(0, 'rgba(240,185,58,0.16)')
  glow.addColorStop(1, 'rgba(240,185,58,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  let y = pad + 20
  ctx.fillStyle = COLORS.accent
  ctx.font = '700 44px "Big Shoulders Display", sans-serif'
  ctx.fillText('Slipmates', pad, y)
  ctx.textAlign = 'right'
  ctx.fillStyle = COLORS.textDim
  ctx.font = '600 26px "IBM Plex Mono", monospace'
  ctx.fillText('YEAR IN BETS', W - pad, y - 4)
  ctx.textAlign = 'left'

  y += 240
  ctx.fillStyle = COLORS.text
  ctx.font = '700 230px "Big Shoulders Display", sans-serif'
  ctx.fillText(String(recap.year), pad - 6, y)

  const showMoney = recap.staked > 0
  y += 115
  ctx.font = '700 118px "Big Shoulders Display", sans-serif'
  if (showMoney) {
    const up = recap.profit >= 0
    ctx.fillStyle = up ? COLORS.good : COLORS.bad
    ctx.fillText(`${up ? '+' : '-'}£${Math.abs(recap.profit).toFixed(2)}`, pad, y)
    ctx.fillStyle = COLORS.textDim
    ctx.font = '600 28px "IBM Plex Mono", monospace'
    ctx.fillText('NET PROFIT', pad, y + 48)
  } else {
    ctx.fillStyle = COLORS.accent
    ctx.fillText(`${recap.winRate}% WIN RATE`, pad, y)
  }

  // Supporting stats: 2 x 2 tiles.
  const tiles = [
    ['BETS LOGGED', String(recap.betsLogged)],
    ['WIN RATE', `${recap.winRate}%`],
    ['LONGEST STREAK', recap.longestStreak ? `${recap.longestStreak} wins` : '-'],
    [recap.bestMonth ? 'BEST MONTH' : 'FAVOURITE SPORT', recap.bestMonth ? recap.bestMonth.month : (recap.favouriteSport ?? '-')]
  ]
  const tileW = (W - pad * 2 - 30) / 2
  const tileH = 150
  const gap = 24
  const top = y + 110
  tiles.forEach(([label, value], i) => {
    const x = pad + (i % 2) * (tileW + 30)
    const ty = top + Math.floor(i / 2) * (tileH + gap)
    ctx.fillStyle = COLORS.surface
    ctx.fillRect(x, ty, tileW, tileH)
    ctx.strokeStyle = COLORS.border
    ctx.lineWidth = 2
    ctx.strokeRect(x, ty, tileW, tileH)
    ctx.fillStyle = COLORS.textDim
    ctx.font = '600 24px "IBM Plex Mono", monospace'
    ctx.fillText(label, x + 30, ty + 50)
    ctx.fillStyle = COLORS.text
    ctx.font = '700 64px "Big Shoulders Display", sans-serif'
    ctx.fillText(value, x + 30, ty + 112)
  })

  // Highlights.
  y = top + (tileH + gap) * 2 + 36
  const lines = []
  if (recap.bestWin) lines.push(['BEST WIN', `+£${recap.bestWin.profit.toFixed(2)} - ${recap.bestWin.event}`])
  if (recap.longestOdds && recap.longestOdds.odds >= 3) lines.push(['LONGEST ODDS LANDED', `${recap.longestOdds.odds.toFixed(2)} - ${recap.longestOdds.event}`])
  if (recap.bestMonth && recap.favouriteSport) lines.push(['FAVOURITE SPORT', recap.favouriteSport])
  for (const [label, value] of lines.slice(0, 3)) {
    ctx.fillStyle = COLORS.textDim
    ctx.font = '600 22px "IBM Plex Mono", monospace'
    ctx.fillText(label, pad, y)
    ctx.fillStyle = COLORS.text
    ctx.font = '600 32px "IBM Plex Sans", sans-serif'
    let text = value
    while (ctx.measureText(text).width > W - pad * 2 && text.length > 4) text = text.slice(0, -2)
    ctx.fillText(text === value ? text : text.trimEnd() + '…', pad, y + 40)
    y += 86
  }

  ctx.fillStyle = COLORS.textDim
  ctx.font = '22px "IBM Plex Sans", sans-serif'
  ctx.fillText('slipmates.co.uk', pad, H - pad - 34)
  ctx.font = '20px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', pad, H - pad)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function shareYearRecapImage(recap, blobIn) {
  const blob = blobIn ?? (await renderYearRecapImage(recap))
  const file = new File([blob], `slipmates-${recap.year}-in-bets.png`, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: `My ${recap.year} in bets`, text: `My ${recap.year} in bets on Slipmates.` })
    return 'shared'
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = file.name
  a.click()
  URL.revokeObjectURL(a.href)
  return 'downloaded'
}

export async function shareLeaderboardImage(rankInfo) {
  const blob = await renderLeaderboardImage(rankInfo)
  const file = new File([blob], 'slipmates-leaderboard.png', { type: 'image/png' })

  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'My Slipmates leaderboard rank' })
    return 'shared'
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'slipmates-leaderboard.png'
  a.click()
  URL.revokeObjectURL(url)
  return 'downloaded'
}

function drawChallengeColumn(ctx, { x, width, y, name, value, isWinner }) {
  ctx.textAlign = 'center'
  const cx = x + width / 2
  if (isWinner) {
    ctx.fillStyle = COLORS.accent
    ctx.font = '22px "IBM Plex Sans", sans-serif'
    ctx.fillText('🏆', cx, y - 14)
  }
  ctx.fillStyle = COLORS.text
  ctx.font = '600 20px "IBM Plex Sans", sans-serif'
  ctx.fillText(name, cx, y + 16)
  ctx.fillStyle = isWinner ? COLORS.good : COLORS.textDim
  ctx.font = '800 36px "IBM Plex Mono", monospace'
  ctx.fillText(value, cx, y + 68)
  ctx.textAlign = 'left'
}

// A "you vs them" result card for ChallengeSection.jsx (src/utils/
// challenge.js's pickChallengeWinner/formatChallengeValue feed the
// pre-computed winner/value strings in, so this file never re-derives
// challenge logic itself) - two columns side by side rather than the
// single-subject layout above, since a challenge is inherently a
// comparison between two people, not one person's own number.
export async function renderChallengeImage({ metric, days, nameA, valueA, nameB, valueB, winner }) {
  const height = 320
  const padding = 40
  const colWidth = (WIDTH - padding * 2 - 40) / 2
  const metricLabel = metric === 'pickem' ? "PICK'EM" : metric === 'roi' ? 'ROI' : 'PROFIT'

  const canvas = document.createElement('canvas')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = WIDTH * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, WIDTH, height)

  let y = padding
  ctx.fillStyle = COLORS.accent
  ctx.font = '700 24px "Big Shoulders Display", sans-serif'
  ctx.fillText('Slipmates', padding, y)
  ctx.fillStyle = COLORS.textDim
  ctx.font = '600 13px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(`${days}-DAY ${metricLabel} CHALLENGE`, WIDTH - padding, y - 2)
  ctx.textAlign = 'left'
  y += 30
  ctx.strokeStyle = COLORS.border
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(WIDTH - padding, y)
  ctx.stroke()
  y += 70

  const colAX = padding
  const colBX = padding + colWidth + 40
  drawChallengeColumn(ctx, { x: colAX, width: colWidth, y, name: nameA, value: valueA, isWinner: winner === 'a' })
  drawChallengeColumn(ctx, { x: colBX, width: colWidth, y, name: nameB, value: valueB, isWinner: winner === 'b' })

  ctx.strokeStyle = COLORS.border
  ctx.beginPath()
  ctx.moveTo(WIDTH / 2, y - 20)
  ctx.lineTo(WIDTH / 2, y + 110)
  ctx.stroke()

  y += 140
  ctx.fillStyle = COLORS.textDim
  ctx.font = '600 15px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'center'
  const resultText = winner === 'tie' ? "It's a tie" : winner === 'a' ? `${nameA} wins` : winner === 'b' ? `${nameB} wins` : 'Still to be decided'
  ctx.fillText(resultText, WIDTH / 2, y)
  ctx.textAlign = 'left'

  ctx.fillStyle = COLORS.textDim
  ctx.font = '12px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', padding, height - padding + 20)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function shareChallengeImage(info) {
  const blob = await renderChallengeImage(info)
  const file = new File([blob], 'slipmates-challenge.png', { type: 'image/png' })

  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'My Slipmates challenge' })
    return 'shared'
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'slipmates-challenge.png'
  a.click()
  URL.revokeObjectURL(url)
  return 'downloaded'
}

// A branded "come join me" invite card - the growth counterpart to the bet-slip
// and recap cards above. Meant to be dropped into WhatsApp / Instagram Stories
// where a bare referral link reads as spam: it says who's inviting, what the
// app is, and shows the join code big, with the link carried by the share
// sheet's text. Fixed layout (short, known-length content), same canvas-only
// approach as renderLeaderboardImage.
export async function renderInviteImage({ name, code }) {
  const height = 400
  const padding = 44
  const inviter = (name || 'A mate').trim()

  const canvas = document.createElement('canvas')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = WIDTH * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, WIDTH, height)

  let y = padding
  ctx.fillStyle = COLORS.accent
  ctx.font = '700 24px "Big Shoulders Display", sans-serif'
  ctx.fillText('Slipmates', padding, y)
  ctx.fillStyle = COLORS.textDim
  ctx.font = '600 13px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText("YOU'RE INVITED", WIDTH - padding, y - 2)
  ctx.textAlign = 'left'
  y += 30
  ctx.strokeStyle = COLORS.border
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(WIDTH - padding, y)
  ctx.stroke()
  y += 58

  // The hook - who's inviting.
  ctx.fillStyle = COLORS.text
  ctx.font = '700 34px "Big Shoulders Display", sans-serif'
  const hook = wrapText(ctx, `${inviter} wants you on Slipmates`, WIDTH - padding * 2)
  for (const line of hook) {
    ctx.fillText(line, padding, y)
    y += 42
  }
  y += 14

  // What it is.
  ctx.fillStyle = COLORS.textDim
  ctx.font = '18px "IBM Plex Sans", sans-serif'
  const pitch = wrapText(ctx, 'Track your bets, compare the best odds, and settle the score with your mates.', WIDTH - padding * 2)
  for (const line of pitch) {
    ctx.fillText(line, padding, y)
    y += 26
  }
  y += 22

  // Join-code chip - the call to action.
  if (code) {
    const chipH = 52
    ctx.fillStyle = COLORS.surface
    ctx.strokeStyle = COLORS.accent
    ctx.lineWidth = 1.5
    if (ctx.roundRect) {
      ctx.beginPath()
      ctx.roundRect(padding, y, WIDTH - padding * 2, chipH, 10)
      ctx.fill()
      ctx.stroke()
    } else {
      ctx.fillRect(padding, y, WIDTH - padding * 2, chipH)
      ctx.strokeRect(padding, y, WIDTH - padding * 2, chipH)
    }
    ctx.fillStyle = COLORS.textDim
    ctx.font = '600 12px "IBM Plex Sans", sans-serif'
    ctx.fillText('JOIN WITH CODE', padding + 16, y + 20)
    ctx.fillStyle = COLORS.accent
    ctx.font = '700 22px "IBM Plex Mono", monospace'
    ctx.fillText(String(code).toUpperCase(), padding + 16, y + 41)
    y += chipH
  }

  ctx.fillStyle = COLORS.textDim
  ctx.font = '12px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', padding, height - padding + 20)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function shareInviteImage({ name, code, url }) {
  const blob = await renderInviteImage({ name, code })
  const file = new File([blob], 'slipmates-invite.png', { type: 'image/png' })

  // The image carries the pitch + code; the share text carries the actual
  // tappable join link so a recipient can go straight in.
  const text = `${(name || 'A mate').trim()} invited you to Slipmates - track bets, compare odds, settle the score.`
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'Join me on Slipmates', text, url })
    return 'shared'
  }

  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'slipmates-invite.png'
  link.click()
  URL.revokeObjectURL(link.href)
  return 'downloaded'
}

// A "beat this" gauntlet card - the top-of-funnel counterpart to the challenge
// RESULT card above. Where that one recaps a finished head-to-head between two
// existing friends, this one is fired off to dare a mate (or anyone) into
// starting one: the challenger's headline record shown big, with the challenge
// deep-link carried by the share sheet. Single-subject layout like the invite
// card. Whoever opens the link lands on ChallengePage (add-friend -> H2H).
export async function renderChallengeInviteImage({ name, statLabel, statValue, code }) {
  const height = 460
  const padding = 44
  const challenger = (name || 'A mate').trim()

  const canvas = document.createElement('canvas')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = WIDTH * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, WIDTH, height)

  let y = padding
  ctx.fillStyle = COLORS.accent
  ctx.font = '700 24px "Big Shoulders Display", sans-serif'
  ctx.fillText('Slipmates', padding, y)
  ctx.fillStyle = COLORS.textDim
  ctx.font = '600 13px "IBM Plex Sans", sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('⚔️ I CHALLENGE YOU', WIDTH - padding, y - 2)
  ctx.textAlign = 'left'
  y += 30
  ctx.strokeStyle = COLORS.border
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(WIDTH - padding, y)
  ctx.stroke()
  y += 52

  // The dare.
  ctx.fillStyle = COLORS.text
  ctx.font = '700 30px "Big Shoulders Display", sans-serif'
  const hook = wrapText(ctx, `${challenger} bets you can't beat this`, WIDTH - padding * 2)
  for (const line of hook) {
    ctx.fillText(line, padding, y)
    y += 38
  }
  y += 22

  // The headline stat, big.
  if (statValue) {
    ctx.fillStyle = COLORS.accent
    ctx.font = '800 60px "Big Shoulders Display", sans-serif'
    ctx.fillText(String(statValue), padding, y)
    y += 20
    ctx.fillStyle = COLORS.textDim
    ctx.font = '600 13px "IBM Plex Sans", sans-serif'
    ctx.fillText(String(statLabel || '').toUpperCase(), padding, y)
    y += 34
  }

  // The pitch.
  ctx.fillStyle = COLORS.textDim
  ctx.font = '17px "IBM Plex Sans", sans-serif'
  const pitch = wrapText(ctx, 'Log your bets, track your record, and see who really knows their stuff.', WIDTH - padding * 2)
  for (const line of pitch) {
    ctx.fillText(line, padding, y)
    y += 25
  }
  y += 18

  // Join-code chip.
  if (code) {
    const chipH = 50
    ctx.fillStyle = COLORS.surface
    ctx.strokeStyle = COLORS.accent
    ctx.lineWidth = 1.5
    if (ctx.roundRect) {
      ctx.beginPath()
      ctx.roundRect(padding, y, WIDTH - padding * 2, chipH, 10)
      ctx.fill()
      ctx.stroke()
    } else {
      ctx.fillRect(padding, y, WIDTH - padding * 2, chipH)
      ctx.strokeRect(padding, y, WIDTH - padding * 2, chipH)
    }
    ctx.fillStyle = COLORS.textDim
    ctx.font = '600 12px "IBM Plex Sans", sans-serif'
    ctx.fillText('TAKE THEM ON — JOIN WITH CODE', padding + 16, y + 19)
    ctx.fillStyle = COLORS.accent
    ctx.font = '700 20px "IBM Plex Mono", monospace'
    ctx.fillText(String(code).toUpperCase(), padding + 16, y + 39)
  }

  ctx.fillStyle = COLORS.textDim
  ctx.font = '12px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', padding, height - padding + 20)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function shareChallengeInviteImage({ name, statLabel, statValue, code, url }) {
  const blob = await renderChallengeInviteImage({ name, statLabel, statValue, code })
  const file = new File([blob], 'slipmates-challenge.png', { type: 'image/png' })
  const text = `${(name || 'A mate').trim()} is challenging you on Slipmates — think you can beat their record?`
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'I challenge you on Slipmates', text, url })
    return 'shared'
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'slipmates-challenge.png'
  link.click()
  URL.revokeObjectURL(link.href)
  return 'downloaded'
}

// A "join my league" card sized for TikTok / Reels / Stories (9:16) or a feed post (4:5) - the creator kit's
// headline asset (TipsterKitPage). Flat navy and gold like the logo, no effects. Unlike the cards above this one is
// drawn at its real pixel size (1080 wide) because it's posted straight to a platform rather than a chat bubble.
const LEAGUE_FORMATS = { story: { height: 1920, file: 'slipmates-league-story.png' }, post: { height: 1350, file: 'slipmates-league-post.png' } }

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null) // the card still renders without the mark
    img.src = src
  })
}

export async function renderLeagueCardImage({ league, inviter, code, linkText, format = 'story' }) {
  const spec = LEAGUE_FORMATS[format] ?? LEAGUE_FORMATS.story
  const W = 1080
  const H = spec.height
  const pad = 90
  await document.fonts?.ready
  const logo = await loadImage('/favicon.svg')

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, W, H)

  // A story has ~570px more to spend than a post: give most of it to the top, where the thumb-safe zone starts.
  const extra = H - 1350
  let y = pad + extra * 0.35

  if (logo) ctx.drawImage(logo, pad, y, 120, 120)
  ctx.textBaseline = 'alphabetic'
  ctx.font = '900 78px "Big Shoulders Display", sans-serif'
  ctx.fillStyle = COLORS.text
  ctx.fillText('SLIP', pad + 150, y + 92)
  ctx.fillStyle = COLORS.accent
  ctx.fillText('MATES', pad + 150 + ctx.measureText('SLIP').width, y + 92)
  y += 120 + 70 + extra * 0.1

  ctx.fillStyle = COLORS.text
  ctx.font = '900 190px "Big Shoulders Display", sans-serif'
  y += 150
  ctx.fillText('JOIN MY', pad, y)
  y += 160
  ctx.fillText('LEAGUE', pad, y)

  y += 100
  ctx.fillStyle = COLORS.accent
  ctx.font = '800 84px "Big Shoulders Display", sans-serif'
  for (const line of wrapText(ctx, String(league || 'My league').toUpperCase(), W - pad * 2).slice(0, 2)) {
    ctx.fillText(line, pad, y)
    y += 92
  }

  y += 12
  ctx.fillStyle = COLORS.textDim
  ctx.font = '500 38px "IBM Plex Mono", monospace'
  ctx.fillText(`HOSTED BY ${String(inviter || 'A MATE').toUpperCase()}`, pad, y)

  y += 78
  ctx.fillStyle = COLORS.text
  ctx.font = '500 46px "IBM Plex Sans", sans-serif'
  for (const line of wrapText(ctx, 'Log your bets. The leaderboard settles who is actually good.', W - pad * 2)) {
    ctx.fillText(line, pad, y)
    y += 62
  }

  // The call to action: the join code, big, and the link underneath it.
  y += 40
  const chipH = 190
  ctx.fillStyle = COLORS.surface
  ctx.strokeStyle = COLORS.accent
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(pad, y, W - pad * 2, chipH, 22)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = COLORS.textDim
  ctx.font = '600 30px "IBM Plex Sans", sans-serif'
  ctx.fillText('JOIN WITH CODE', pad + 44, y + 66)
  ctx.fillStyle = COLORS.accent
  ctx.font = '600 96px "IBM Plex Mono", monospace'
  ctx.fillText(String(code || '').toUpperCase(), pad + 44, y + 156)
  y += chipH + 56
  if (linkText) {
    ctx.fillStyle = COLORS.text
    ctx.font = '500 36px "IBM Plex Mono", monospace'
    ctx.fillText(linkText, pad, y)
  }

  ctx.fillStyle = COLORS.textDim
  ctx.font = '500 27px "IBM Plex Sans", sans-serif'
  ctx.fillText('Slipmates does not place bets or hold funds. 18+. Gamble responsibly.', pad, H - 70)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function shareLeagueCard({ league, inviter, code, linkText, url, format }) {
  const blob = await renderLeagueCardImage({ league, inviter, code, linkText, format })
  const file = new File([blob], (LEAGUE_FORMATS[format] ?? LEAGUE_FORMATS.story).file, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'Join my Slipmates league', text: `Join my league on Slipmates: ${url}`, url })
    return 'shared'
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = file.name
  a.click()
  URL.revokeObjectURL(a.href)
  return 'downloaded'
}
