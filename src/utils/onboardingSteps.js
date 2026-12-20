// The actions that turn a brand-new signup into an activated Slipmates user: join the Festive Cup when it's on
// (a solo first action that doesn't wait for mates), start (or join) a group, log a bet, and follow a mate.
// Kept as a pure function so the checklist card can be screenshot-tested and the "all done" transition
// covered without a backend. The group is still the product - Slipmates is your group chat for bets - but a
// brand-new user who hasn't got a mate in yet needs something they can do immediately. Logging a bet works
// privately either way; following is the lightest-touch step people skip if it's asked too early. This card
// is the ONE onboarding path - the old modal tour was removed.
export function computeOnboardingSteps({ hasBet, inGroup, followsSomeone, includeFollow = true, includeCup = false, joinedCup = false } = {}) {
  const steps = [
    {
      key: 'cup',
      done: !!joinedCup,
      title: 'Join the Festive Cup',
      body: 'A free football leaderboard from Boxing Day to New Year. You can enter on your own - mates can join later.',
      cta: 'See the Cup'
    },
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
  ].filter((step) => (includeFollow || step.key !== 'follow') && (includeCup || step.key !== 'cup')) // follow: public surfaces; cup: only while a cup is open
  const doneCount = steps.filter((s) => s.done).length
  return {
    steps,
    doneCount,
    total: steps.length,
    complete: doneCount === steps.length
  }
}
