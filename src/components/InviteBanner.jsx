// "You're invited to Sunday League - 5 mates are already in." Shown at the top of the sign-up screen for
// someone who arrived through a group invite link, so their first ten seconds are about their mates, not
// a generic pitch. Renders nothing without invite data.
import Avatar from './Avatar.jsx'

export default function InviteBanner({ invite }) {
  if (!invite) return null
  const others = invite.memberCount
  return (
    <div className="invite-banner" role="status">
      <span className="invite-banner-eyebrow">You're invited</span>
      <strong className="invite-banner-name invite-banner-title">
        <Avatar name={invite.name} photoUrl={invite.avatarUrl} size={40} />
        {invite.name}
      </strong>
      {invite.host && <span className="invite-banner-host">{invite.host} started this group</span>}
      <span className="invite-banner-sub">
        {others > 1 ? `${others} mates are already in.` : others === 1 ? '1 mate is already in.' : 'Be the first one in.'} Sign up to join - it
        takes a minute.
      </span>
    </div>
  )
}
