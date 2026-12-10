// The three actions that turn a brand-new signup into an activated Slipmates
// user: log a bet (they see the tracker fill), join or start a group (the
// social half switches on), and follow a mate (the feed stops being empty).
// Kept as a pure function so the checklist card can be screenshot-tested and
// the "all done" transition covered without a backend. Order is deliberate:
// the group comes first because Slipmates is a competition (a solo account has
// no leaderboard to look at), then the zero-friction first bet, and following is
// the lightest-touch step people skip if it's asked too early. This card is the
// ONE onboarding path - the old modal tour was removed.
export function computeOnboardingSteps({ hasBet, inGroup, followsSomeone, includeFollow = true } = {}) {
  const steps = [
    {
      key: 'group',
      done: !!inGroup,
      title: 'Start a group with your mates',
      body: "It's a competition - no fun solo. Create one and share the link.",
      cta: 'Start a group'
    },
    {
      key: 'bet',
      done: !!hasBet,
      title: 'Log your first bet',
      body: 'Track a wager and watch your P&L and the leaderboard come to life.',
      cta: 'Add a bet'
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
