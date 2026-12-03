// Copies the slip-scanner's OCR engine + English data out of node_modules into
// public/tesseract/ so the browser loads them from OUR site instead of
// cdn.jsdelivr.net (tesseract.js's default). A third-party CDN is a fragile
// dependency for a core feature: ad-blockers, school/work firewalls, flaky
// mobile data and CSP all break it silently ("couldn't read that photo").
// Runs before `dev` and `build` (see package.json); output is gitignored.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const nm = (...p) => join(root, 'node_modules', ...p)
const out = (...p) => join(root, 'public', 'tesseract', ...p)

const files = [
  [nm('tesseract.js', 'dist', 'worker.min.js'), out('worker.min.js')],
  // tesseract picks one by CPU feature (relaxed SIMD / SIMD / plain); lstm-only
  // builds are what recognize() uses by default.
  ...['tesseract-core-relaxedsimd-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-lstm'].map((n) => [
    nm('tesseract.js-core', `${n}.wasm.js`),
    out('core', `${n}.wasm.js`)
  ]),
  [nm('@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'), out('lang', 'eng.traineddata.gz')]
]

for (const [from, to] of files) {
  if (!existsSync(from)) {
    console.error(`copy-ocr-assets: missing ${from} - run npm install`)
    process.exit(1)
  }
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
}
console.log(`copy-ocr-assets: copied ${files.length} files to public/tesseract/`)
