import { CUPS } from './cup.js'

const cup = CUPS[0]

// Stashed when a signed-out visitor taps "Sign up to join the Cup", picked up by HomeRedirect after sign-up.
export const PENDING_CUP_KEY = 'betmates:pendingCup'

export function cupInviteUrl(origin = typeof window !== 'undefined' ? window.location.origin : '') {
  return `${origin}/cup?src=cup`
}

export function cupInviteText() {
  return `Join the Slipmates ${cup.name} - a free football leaderboard from Boxing Day to New Year. 18+ only. Slipmates only tracks picks - it never takes bets.`
}
