import { useState } from 'react'
import { shareOrCopy, whatsappUrl } from '../lib/share.js'
import { cupInviteText, cupInviteUrl } from '../lib/cupShare.js'
import { useToast } from '../context/ToastContext.jsx'

// One-tap invite onto the public Cup. Native share on a phone, WhatsApp as a direct link, and copy
// for desktop - all carrying ?src=cup so a later sign-up is attributed to the Cup.
export default function CupShareButton({ className = '' }) {
  const { showToast } = useToast()
  const [status, setStatus] = useState(null)
  const url = cupInviteUrl()
  const text = cupInviteText()

  async function handleShare() {
    const result = await shareOrCopy({ title: 'Slipmates Festive Cup', text, url })
    if (result === 'copied') {
      setStatus('Link copied')
      showToast('Cup invite copied - send it to your mates')
      setTimeout(() => setStatus(null), 2000)
    } else if (result === 'shared') {
      setStatus('Shared')
      setTimeout(() => setStatus(null), 2000)
    }
  }

  async function handleCopy() {
    const result = await shareOrCopy({ title: 'Slipmates Festive Cup', text: url, url: '' })
    if (result === 'copied') {
      setStatus('Link copied')
      showToast('Cup invite copied')
      setTimeout(() => setStatus(null), 2000)
    }
  }

  return (
    <div className={`cup-share ${className}`.trim()}>
      <p className="cup-share-label">Invite mates to the Cup</p>
      <div className="cup-share-actions">
        <a className="btn btn-primary" href={whatsappUrl(`${text}\n${url}`)} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        <button type="button" className="btn btn-secondary" onClick={handleShare}>
          Share
        </button>
        <button type="button" className="btn btn-ghost" onClick={handleCopy}>
          Copy link
        </button>
      </div>
      {status && <p className="hint">{status}</p>}
    </div>
  )
}
