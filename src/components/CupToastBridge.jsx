import { useEffect } from 'react'
import { useToast } from '../context/ToastContext.jsx'

// dataStore.js has no UI, so after a logged bet is offered to the cup it reports back with a window event
// ('slipmates:cup'). This turns it into one plain toast: what counted, or the first reason something didn't.
export default function CupToastBridge() {
  const { showToast } = useToast()
  useEffect(() => {
    function onCup(e) {
      const { cup, results } = e.detail ?? {}
      if (!Array.isArray(results) || !results.length) return
      const ok = results.filter((r) => r.ok).length
      if (ok) showToast(`${ok} ${ok === 1 ? 'pick' : 'picks'} entered in the ${cup}.`)
      else showToast(`Not entered in the ${cup}: ${results.find((r) => r.reason)?.reason ?? 'we could not check it.'}`)
    }
    window.addEventListener('slipmates:cup', onCup)
    return () => window.removeEventListener('slipmates:cup', onCup)
  }, [showToast])
  return null
}
