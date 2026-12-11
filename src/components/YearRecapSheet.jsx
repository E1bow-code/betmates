import { useEffect, useState } from 'react'
import { renderYearRecapImage, shareYearRecapImage } from '../lib/shareImage.js'
import { useEscapeKey } from '../lib/useEscapeKey.js'
import { useDelayedClose } from '../lib/useDelayedClose.js'
import { backdropDismissProps } from '../lib/sheetDismiss.js'

// Preview of the year card exactly as it will be shared, with one Share button. Rendered on open (canvas,
// no server) so what you see is the file that goes out.
export default function YearRecapSheet({ recap, onClose }) {
  const { closing, requestClose } = useDelayedClose(onClose)
  useEscapeKey(requestClose)
  const [blob, setBlob] = useState(null)
  const [url, setUrl] = useState(null)
  const [status, setStatus] = useState('idle')

  useEffect(() => {
    let revoked = false
    let objectUrl = null
    // Wait for the web fonts, otherwise the canvas draws the fallback face.
    Promise.resolve(document.fonts?.ready)
      .catch(() => {})
      .then(() => renderYearRecapImage(recap))
      .then((b) => {
        if (revoked || !b) return
        objectUrl = URL.createObjectURL(b)
        setBlob(b)
        setUrl(objectUrl)
      })
    return () => {
      revoked = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [recap])

  async function handleShare() {
    setStatus('working')
    try {
      const result = await shareYearRecapImage(recap, blob)
      setStatus(result === 'downloaded' ? 'saved' : 'shared')
    } catch {
      setStatus('idle') // cancelled the share sheet
    }
  }

  return (
    <div className={`sheet-backdrop${closing ? ' closing' : ''}`} {...backdropDismissProps(requestClose)}>
      <div className={`sheet year-recap-sheet${closing ? ' closing' : ''}`} role="dialog" aria-label={`Your ${recap.year} in bets`}>
        <div className="sheet-handle" />
        <h2 className="sheet-title">Your {recap.year} in bets</h2>
        {url ? <img className="year-recap-img" src={url} alt={`Your ${recap.year} in bets: ${recap.betsLogged} bets logged, ${recap.winRate}% win rate`} /> : <div className="loading">Drawing your year…</div>}
        <div className="sheet-actions">
          <button className="btn btn-primary" type="button" onClick={handleShare} disabled={!blob || status === 'working'}>
            {status === 'saved' ? 'Saved' : status === 'shared' ? 'Shared' : 'Share'}
          </button>
          <button className="btn btn-ghost" type="button" onClick={requestClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
