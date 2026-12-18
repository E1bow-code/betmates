// Scroll an element into view with its top just under whatever is pinned to the top of the screen (the demo banner, the app
// header, a group's tabs) - otherwise the first thing the person came to see ends up hidden behind it. Measured rather than
// hard-coded: those heights change with the phone and the text size.
export function scrollBelowPinned(target, { behavior = 'smooth', gap = 8 } = {}) {
  if (!target) return
  const tr = target.getBoundingClientRect()
  const targetX = tr.left + tr.width / 2
  let pinned = 0
  for (const el of document.querySelectorAll('header, nav, div, section')) {
    const cs = getComputedStyle(el)
    if (cs.position !== 'sticky' && cs.position !== 'fixed') continue
    const r = el.getBoundingClientRect()
    const top = parseFloat(cs.top)
    if (cs.position === 'fixed' && !(r.top < window.innerHeight / 2)) continue // the bottom bar and toasts
    // Only bars over the same column as the target: on a wide screen the side menu is pinned too, but it sits beside the
    // content, not on top of it.
    if (!(r.left <= targetX && targetX <= r.right)) continue
    if (!(r.height > 0) || !(top >= 0) || cs.bottom !== 'auto') continue
    pinned = Math.max(pinned, top + r.height)
  }
  window.scrollTo({ top: tr.top + window.scrollY - pinned - gap, behavior })
}
