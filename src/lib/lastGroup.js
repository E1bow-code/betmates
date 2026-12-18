// The group the app opens on for someone who is in one. GroupFeedPage remembers it on every visit; App.jsx's HomeRedirect
// reads it when the app opens. Its own tiny module so the main bundle doesn't have to import the (lazy-loaded) group page.
const KEY = 'slipmates:lastGroup'

export function rememberLastGroup(groupId) {
  try {
    localStorage.setItem(KEY, groupId)
  } catch {
    /* private mode - the app just opens on the first group */
  }
}

/** The group to open on: the last one visited if the person is still in it, else their first. null with no groups. */
export function pickStartGroup(groups, lastId) {
  if (!groups?.length) return null
  return groups.find((g) => g.id === lastId) ?? groups[0]
}

export function readLastGroup() {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}
