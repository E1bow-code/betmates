/** Keep the first item for each `id`, in order. A bet that is both in a group's feed and the public feed arrives twice. */
export function dedupeById(items) {
  const seen = new Set()
  return items.filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)))
}
