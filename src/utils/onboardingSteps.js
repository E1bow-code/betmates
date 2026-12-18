// The three actions that turn a brand-new signup into an activated Slipmates user: start (or join) a group, log a bet, and
// follow a mate. Kept as a pure function so the checklist card can be screenshot-tested and the "all done" transition
// covered without a backend. Order is deliberate: the group comes FIRST because the group is the product - Slipmates is
// your group chat for bets, and a leaderboard of one has nothing to show. (It was briefly bet-first, on the idea that
// logging works alone; that led people to the part that isn't why they'd come back.) Logging a bet is second and works
// privately either way, following is the lightest-touch step people skip if it's asked too early. This card is the ONE
// onboarding path - the old modal tour was removed.
export function computeOnboardingSteps({ hasBet, inGroup, followsSomeone, includeFollow = true } = {}) {
  const steps = [
    {
      key: 'group',
      done: !!inGroup,
      title: 'Start a group with your mates',
      body: "It's your group chat for bets: everyone's slips and a leaderboard in one place. Create one, then invite a mate.",
      cta: 'Start a group'
    },
    {
      key: 'bet',
      done: !!hasBet,
      title: 'Log your first bet',
      body: 'Post it to your group, or keep it to yourself - your own record builds up in the Tracker either way.',
      cta: 'Log a bet'
    },
    {
      key: 'follow',
      done: !!followsSomeone,
      title: 'Follow a mate',
      body: 'Fill your feed with the picks of people you actually bet against.',
      cta: 'Browse people'
    }
  ].filter((step) => includeFollow || step.key !== 'follow') // 'follow' only exists with the public surfaces (SHOW_PUBLIC)
  const doneCount = steps.filter((s) => s.done).length
  return {
    steps,
    doneCount,
    total: steps.length,
    complete: doneCount === steps.length
  }
}
