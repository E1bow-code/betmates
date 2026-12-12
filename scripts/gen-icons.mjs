// Renders the PWA icons (and the link-preview image) from public/favicon.svg,
// so the installed icon, the browser tab and the share card are one mark.
// Needs Playwright (not a project dependency, to keep installs light):
//   npx playwright install chromium && NODE_PATH=$(npm root -g) node scripts/gen-icons.mjs
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const svg = readFileSync('public/favicon.svg', 'utf8')
const NAVY = '#0b1426'

// Maskable icons: launchers crop to a circle/squircle, so the artwork has to
// sit inside the central ~80% "safe zone". Full-bleed navy fills the frame.
const html = (size, safe) => `<!doctype html><body style="margin:0;background:${safe ? NAVY : 'transparent'}">
<div style="width:${size}px;height:${size}px;display:grid;place-items:center">
<div style="width:${safe ? size * (size === 180 ? 0.9 : 0.78) : size}px;height:${safe ? size * (size === 180 ? 0.9 : 0.78) : size}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></div>`

const browser = await chromium.launch({ args: ['--no-sandbox'] })
const page = await browser.newPage()
for (const [file, size, safe] of [
  ['public/icons/icon-192.png', 192, false],
  ['public/icons/icon-512.png', 512, false],
  ['public/icons/icon-maskable-512.png', 512, true],
  // iOS rounds the corners itself and paints transparent pixels black, so the
  // home-screen icon must be opaque and full-bleed.
  ['public/icons/apple-touch-icon.png', 180, true],
]) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(html(size, safe))
  await page.screenshot({ path: file, omitBackground: !safe })
  console.log('wrote', file)
}
await browser.close()
