import GroupInviteActions from './GroupInviteActions.jsx'

// "Now bring in your first mate" - shown to the creator of a group that is still just them but already has a slip in it
// (the empty-group version of this prompt is GroupColdStart). A group of one has no leaderboard worth the name, so
// inviting a mate is the next thing to do, ahead of everything else on the page. Gone as soon as someone joins, or for
// good if dismissed.
export default function FirstInviteCard({ group, onDismiss }) {
  return (
    <section className="first-invite" aria-label="Invite your first mate">
      <p className="first-invite-title">Now bring in your first mate</p>
      <p className="first-invite-body">
        Send them the link. They'll see &quot;{group?.name ?? 'your group'}&quot; when they open it, and land straight in the group after
        they sign up.
      </p>
      <GroupInviteActions group={group} />
      <div className="first-invite-actions">
        <button type="button" className="btn btn-ghost" onClick={onDismiss}>
          Later
        </button>
      </div>
    </section>
  )
}
