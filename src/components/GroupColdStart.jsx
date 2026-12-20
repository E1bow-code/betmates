import { useQuickAdd } from '../context/QuickAddContext.jsx'
import GroupInviteActions from './GroupInviteActions.jsx'

// The cold-start state for a group feed with no bets yet. A brand-new group is
// make-or-break: land a member on a dead feed and they bounce. So instead of a
// bare "nothing here", give them the two things that actually get a group
// going - post the first slip, and pull more mates in - with the emphasis
// keyed to whether they're still on their own. `onInvite` reuses the page's
// existing share-invite handler (shareOrCopy + groupInviteUrl).
export default function GroupColdStart({ group, memberCount, onInvite, shareStatus, hideInvite = false }) {
  const quickAdd = useQuickAdd()
  const soloish = (memberCount ?? 0) <= 1
  // The log-a-bet sheet, not the Odds tab: the usual newcomer has already placed a bet
  // somewhere and just wants to put it in the group (scan the slip, share with this group).
  const logFirst = () => quickAdd?.openQuickAdd(group?.id)
  const name = group?.name ?? 'This group'

  return (
    <div className="cold-start">
      <div className="cold-start-icon" aria-hidden="true">🎯</div>
      <h3 className="cold-start-title">{soloish ? `${name} is ready - bring in your first mate` : `${name} is quiet — kick it off`}</h3>
      <p className="cold-start-sub">
        {soloish
          ? `Send them the invite. They'll see "${name}" when they open it and land straight in the group once they've signed up. Then log a slip and the leaderboard is live.`
          : 'Be the first to log a slip — once one bet lands, the leaderboard and the banter follow.'}
      </p>

      <div className="cold-start-actions">
        {soloish ? (
          <>
            {!hideInvite && <GroupInviteActions group={group} />}
            <button className="btn btn-secondary" type="button" onClick={logFirst}>
              Share the first slip
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-primary" type="button" onClick={logFirst}>
              Share the first slip
            </button>
            <button className="btn btn-secondary" type="button" onClick={onInvite}>
              Invite more mates
            </button>
          </>
        )}
      </div>

      {shareStatus && <p className="cold-start-note">{shareStatus}</p>}

      <p className="cold-start-ideas">Ideas to kick off: a weekend acca, a banker single, or screenshot a slip from your bookie.</p>
    </div>
  )
}
