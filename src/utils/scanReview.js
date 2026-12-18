// What the slip scanner actually found, for the "here's what we read" card. The card used to say "Read it all" whenever
// the odds, stake and maths looked right - without ever checking that the game and the pick had been read at all - so a
// scan that found only numbers still claimed to have read everything. These say what was found, in the person's words,
// and what wasn't. Pure (scanReview.test.js).

/** @typedef {{ event?: string, market?: string, selection?: string, legs?: { event: string, market: string, selection: string }[] }} ScanGuess */

/** Missing-field rows for the game and the pick, in the same shape as parseSlipText's own `checks`. */
export function selectionChecks(/** @type {ScanGuess} */ guess) {
  const legs = guess.legs?.length ?? 0
  const hasEvent = legs > 0 || Boolean(guess.event)
  const hasPick = legs > 0 || Boolean(guess.selection)
  if (hasEvent && hasPick) return []
  if (!hasEvent && !hasPick) return [{ field: 'selection', level: 'missing', note: "Couldn't read the game or your pick - choose the game above, or use Enter by hand" }]
  if (!hasPick) return [{ field: 'selection', level: 'missing', note: "Read the game but not your pick - choose it from the market list above" }]
  return [{ field: 'selection', level: 'check', note: "Read your pick but not which game it's on - check the event below" }]
}

/** The game / pick lines to list as found: [{ label, value }]. Empty when nothing was read. */
export function foundLines(/** @type {ScanGuess} */ guess) {
  const legs = guess.legs ?? []
  if (legs.length > 1) return [{ label: 'Selections', value: `${legs.length} found - check each one below` }]
  const one = legs[0] ?? guess
  const out = []
  if (one.event) out.push({ label: 'Game', value: one.event })
  const pick = [one.market, one.selection].filter(Boolean).join(': ')
  if (pick) out.push({ label: 'Pick', value: pick })
  return out
}

// Lines from a scan that could be a game, market or pick (not money, not a bare price), for the tap-to-use chips: when a
// scan reads the odds and stake but not the game, the text is still on the slip - let the person tap it into the boxes
// rather than retype it. Nothing is guessed: a line only goes where they tap it.
export function usableScanLines(rawText) {
  const seen = new Set()
  const out = []
  for (const raw of String(rawText ?? '').split('\n')) {
    const line = raw.trim().replace(/\s+/g, ' ')
    if (line.length < 3 || line.length > 70) continue
    if (/£|\b(stake|returns?|total|cash\s*out|bet\s*id|odds|potential|winnings)\b/i.test(line)) continue
    if (/^[\d\s./,:-]+$/.test(line)) continue // a price, a time, a number
    const k = line.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    out.push(line)
    if (out.length >= 10) break
  }
  return out
}
