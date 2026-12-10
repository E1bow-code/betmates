// Free bets (a bookmaker credit): the stake isn't your money and isn't handed back, so a LOSS
// costs nothing and a WIN pays only the winnings. The win maths is therefore unchanged - the stored
// potentialReturn is still stake x odds, and (potentialReturn - stake) is exactly the winnings -
// the only difference is on a loss (0, not -stake) and in what counts as "staked" for ROI/spend.
//
// The flag lives on the first selection (selections is jsonb, so no schema change to roll out).
// Every profit/staked calculation goes through here so they can't drift apart.
export function isFreeBet(bet) {
  return bet?.selections?.[0]?.freeBet === true
}

// £ of your own money actually put up.
export function atRisk(bet) {
  return isFreeBet(bet) ? 0 : Number(bet?.stake) || 0
}

export function betProfit(bet) {
  if (bet?.status === 'won') return Number(bet.potentialReturn) - Number(bet.stake)
  if (bet?.status === 'lost') return atRisk(bet) ? -atRisk(bet) : 0 // not -0 for a free bet
  return 0
}

// Copy of a selections array with the free-bet flag removed - for "log it again", where the new bet
// is a normal one unless the user says otherwise.
export function withoutFreeBet(selections) {
  // The attached bookmaker share link goes too: it belongs to the original bet, and re-logging it with the
  // same link would look like a duplicate.
  return (selections ?? []).map(({ freeBet: _freeBet, betLink: _betLink, ...rest }) => rest)
}
