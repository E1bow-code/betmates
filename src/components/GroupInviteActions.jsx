import { useState } from 'react'
import { shareOrCopy, groupInviteUrl, whatsappUrl } from '../lib/share.js'
import { isDemoMode } from '../lib/demoMode.js'
import { useToast } from '../context/ToastContext.jsx'

// WhatsApp / native share / copy, used right after a group is created and on the empty-group prompt.
// A group of one has nothing to rank, so this is the next action rather than a buried Share button.
export default function GroupInviteActions({ group, onShared }) {
  const { showToast } = useToast()
  const [status, setStatus] = useState(null)
  if (!group?.inviteCode) return null

  const url = groupInviteUrl(group.inviteCode)
  const text = `Join my group "${group.name}" on Slipmates - see who's the best bettor in our group.`

  async function handleShare() {
    if (isDemoMode) {
      showToast('This is a demo group - create a free account to invite your real mates')
      return
    }
    const result = await shareOrCopy({ title: `Join "${group.name}" on Slipmates`, text, url })
    if (result === 'copied') {
      setStatus('Link copied')
      showToast('Invite link copied - send it to your mates')
      onShared?.('copied')
      setTimeout(() => setStatus(null), 2000)
    } else if (result === 'shared') {
      setStatus('Shared')
      onShared?.('shared')
      setTimeout(() => setStatus(null), 2000)
    }
  }

  async function handleCopy() {
    if (isDemoMode) {
      showToast('This is a demo group - create a free account to invite your real mates')
      return
    }
    const result = await shareOrCopy({ title: `Join "${group.name}" on Slipmates`, text: url, url: '' })
    if (result === 'copied') {
      setStatus('Link copied')
      showToast('Invite link copied')
      onShared?.('copied')
      setTimeout(() => setStatus(null), 2000)
    }
  }

  return (
    <div className="group-invite-actions">
      {isDemoMode ? (
        <button type="button" className="btn btn-primary" onClick={handleShare}>
          Invite mates
        </button>
      ) : (
        <>
          <a className="btn btn-primary" href={whatsappUrl(`${text}\n${url}`)} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          <button type="button" className="btn btn-secondary" onClick={handleShare}>
            Share
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleCopy}>
            Copy link
          </button>
        </>
      )}
      {status && <p className="hint">{status}</p>}
    </div>
  )
}
