// Dark is the app's default look (the bare :root palette in style.css). Light is
// the explicit, saved opt-in: a data-theme='light' attribute on <html>, matching
// :root[data-theme='light']. Not a prefers-color-scheme follow - it's a
// deliberate choice in Account, not OS tracking. index.html sets the attribute
// inline before first paint so a light user never flashes the dark palette.
const KEY = 'betmates:theme'

export function getStoredTheme() {
  return localStorage.getItem(KEY)
}

// Anything that isn't an explicit 'light' resolves to dark, so a brand-new
// user (nothing stored) opens on the dark default.
function resolve(theme) {
  return theme === 'light' ? 'light' : 'dark'
}

export function applyTheme(theme) {
  const resolved = resolve(theme)
  if (resolved === 'light') document.documentElement.setAttribute('data-theme', 'light')
  else document.documentElement.removeAttribute('data-theme')
  // Keep the mobile browser chrome / PWA status bar matching the page.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'light' ? '#f3f5f9' : '#0b1426')
}

export function setTheme(theme) {
  const resolved = resolve(theme)
  if (resolved === 'light') localStorage.setItem(KEY, 'light')
  else localStorage.removeItem(KEY)
  applyTheme(resolved)
}
