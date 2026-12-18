// The three actions that turn a brand-new signup into an activated Slipmates
// user: log a bet, join or start a group, and follow a mate. Kept as a pure
// function so the checklist card can be screenshot-tested and the "all done"
// transition covered without a backend. Order is deliberate: logging a bet
// comes FIRST because it works on its own (private, and the Tracker fills in
// straight away) - plenty of people sign up before their mates have, and a
// card that opened with "start a group, no fun solo" sent them away with
// nothing to do. The group is the second step, following is the lightest-touch
// one people skip if it's asked too early. This card is the ONE onboarding
// path - the old modal tour was removed.
export function computeOnboardingSteps({ hasBet, inGroup, followsSomeone, includeFollow = true } = {}) {
  const steps = [
    {
      key: 'bet',
      done: !!hasBet,
      title: 'Log your first bet',
      body: 'Just for you - only you can see it. Your record builds up in the Tracker.',
      cta: 'Log a bet'
    },
    {
      key: 'group',
      done: !!inGroup,
      title: 'Bring your mates in',
      body: 'Better with a group: a leaderboard, a crown for the leader, and the bad-beat reactions.',
      cta: 'Start a group'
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
