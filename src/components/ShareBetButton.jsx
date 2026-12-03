import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { shareBetSlipImage, shareWinImage } from '../lib/shareImage.js'
import { groupInviteUrl, referralUrl } from '../lib/share.js'
import * as dataStore from '../lib/dataStore.js'
import { ShareIcon } from './icons/Icons.jsx'

// The one-tap "Share this bet" button. One tap renders the right card (the
// celebratory WON card for a winner, the plain slip otherwise) and opens the
// phone's share sheet with a tappable link attached, so a mate who sees it in
// WhatsApp/Messages can land straight in the group (or sign up via the
// sharer's referral link when the bet isn't in a group). Replaces the old
// separate "Share image" + "Share win" buttons, which hid in a More menu and
// shared a picture with no link.
export default function ShareBetButton({ post, className = 'btn btn-secondary btn-small icon-row' }) {
  const { user } = useAuth()
  const [status, setStatus] = useState('idle')

  async function handleClick() {
    setStatus('working')
    try {
      let groupName
      let inviteCode
      let url = user?.friendCode ? referralUrl(user.friendCode) : window.location.origin
      if (post.groupId) {
        const group = await dataStore.getGroup(post.groupId).catch(() => null)
        if (group?.inviteCode) {
          groupName = group.name
          inviteCode = group.inviteCode
          url = groupInviteUrl(group.inviteCode)
        }
      }
      const result =
        post.status === 'won'
          ? await shareWinImage(post, { groupName, inviteCode, url })
          : await shareBetSlipImage(post, { groupName, url })
      setStatus(result === 'downloaded' ? 'downloaded' : 'shared')
    } catch {
      // Dismissing the share sheet rejects with AbortError - not an error worth showing.
      setStatus('idle')
    } finally {
      setTimeout(() => setStatus('idle'), 2000)
    }
  }

  return (
    <button type="button" className={className} onClick={handleClick} disabled={status === 'working'}>
      <ShareIcon width={14} height={14} />
      {status === 'working' ? 'Rendering…' : status === 'downloaded' ? 'Saved!' : status === 'shared' ? 'Shared!' : 'Share'}
    </button>
  )
}
