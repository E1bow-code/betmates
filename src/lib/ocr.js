// Lazy-loads tesseract.js only when a photo import is actually attempted -
// it's a multi-MB WASM OCR engine, no business sitting in the main bundle
// (see CLAUDE.md's code-splitting note) for the vast majority of sessions
// that never touch this feature. Runs entirely in the browser: no server,
// no API key, nothing to degrade if unconfigured - matches the rest of the
// app's zero-backend-keys contract, just for a client-side capability
// instead of a missing env var.

// Bookmaker screens mix themes: a dark app shell with light cards, white text on a green button, a pale
// header over a dark list. Tesseract is trained on dark text on plain paper, so each pixel is judged against
// its own neighbourhood rather than the whole picture: the local average says whether the surroundings are
// light or dark, text is whatever differs from it, and the result is always dark-on-white with the background
// flattened. (The older fix inverts the whole image when its average is dark, which can wreck a
// mixed-theme screenshot.) `mode: 'global'` is that old behaviour, still the first read; this one is the retry's different view.
function localContrast(imageData, w, h) {
  const { data } = imageData
  const gray = new Float32Array(w * h)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
  // Integral image -> box-blurred local mean in O(pixels).
  const W = w + 1
  const integral = new Float64Array(W * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x]
      integral[(y + 1) * W + x + 1] = integral[y * W + x + 1] + row
    }
  }
  const r = Math.max(14, Math.round(w / 30))
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(w, x + r + 1)
      const sum = integral[y1 * W + x1] - integral[y0 * W + x1] - integral[y1 * W + x0] + integral[y0 * W + x0]
      const mean = sum / ((x1 - x0) * (y1 - y0))
      let d = gray[y * w + x] - mean
      if (mean < 128) d = -d // light-on-dark region: flip so text is dark
      const v = Math.max(0, Math.min(255, 245 + d * 1.25))
      const o = (y * w + x) * 4
      data[o] = data[o + 1] = data[o + 2] = v
    }
  }
}

function globalInvert(imageData) {
  const { data } = imageData
  let total = 0
  for (let i = 0; i < data.length; i += 4) total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
  if (total / (data.length / 4) >= 128) return
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255 - data[i]
    data[i + 1] = 255 - data[i + 1]
    data[i + 2] = 255 - data[i + 2]
  }
}

async function preprocessForOcr(imageFile, maxSide = MAX_OCR_SIDE, mode = 'local') {
  const bitmap = await createImageBitmap(imageFile)
  // Down for speed, and UP for small or WhatsApp-squashed screenshots: tesseract wants roughly 20px+ letters,
  // and a 600px-wide image has letters half that.
  const longest = Math.max(bitmap.width, bitmap.height)
  const scale = longest < MIN_OCR_SIDE ? Math.min(2.5, MIN_OCR_SIDE / longest) : Math.min(1, maxSide / longest)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  if (mode === 'global') globalInvert(imageData)
  else localContrast(imageData, canvas.width, canvas.height)
  ctx.putImageData(imageData, 0, 0)
  return canvas
}

// Below this a screenshot is enlarged before reading (never above MAX_OCR_SIDE).
const MIN_OCR_SIDE = 1600

// Longest side we OCR at. A phone screenshot is ~1080x2400 (2.6MP) and
// recognition time scales with pixel count - on a mid-range phone an
// un-resized screenshot can take the better part of a minute, which reads as
// "it doesn't work". Never upscales; slip text is already large enough.
const MAX_OCR_SIDE = 2200

function assetUrl(path) {
  // Absolute: tesseract runs its worker from a blob: URL, where a relative
  // path would resolve against the blob and fail.
  return new URL(path, window.location.origin).href
}

function runOcr(Tesseract, source, corePath, onProgress) {
  return Tesseract.recognize(source, 'eng', {
    // Self-hosted (scripts/copy-ocr-assets.mjs) rather than the jsDelivr default.
    workerPath: assetUrl('/tesseract/worker.min.js'),
    corePath,
    langPath: assetUrl('/tesseract/lang'),
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') onProgress?.(m.progress)
    }
  })
}

// Tesseract rejects with plain strings as often as Errors, and the toast only ever showed
// "Couldn't read that photo" - so a failure on one phone was undiagnosable. Keep the reason.
function describeFailure(err) {
  const text = typeof err === 'string' ? err : err?.message || String(err ?? '')
  return text.replace(/\s+/g, ' ').slice(0, 120)
}

// Sparse-text reading (tesseract page-segmentation mode 11): instead of assuming tidy paragraphs it hunts for
// isolated bits of text anywhere on the page, which is how an app screen really is - a price in one corner, a
// stake chip in another. Slower to set up (own worker), so it's only the retry when the first read missed something.
async function runSparseOcr(Tesseract, source, corePath, onProgress) {
  const worker = await Tesseract.createWorker('eng', 1, {
    workerPath: assetUrl('/tesseract/worker.min.js'),
    corePath,
    langPath: assetUrl('/tesseract/lang'),
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') onProgress?.(m.progress)
    }
  })
  try {
    await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM?.SPARSE_TEXT ?? '11' })
    const {
      data: { text }
    } = await worker.recognize(source)
    return text
  } finally {
    await worker.terminate().catch(() => {})
  }
}

// onProgress(0..1) fires while recognising so the UI can show it isn't stuck.
//
// `opts.retry` asks for the second opinion: per-pixel contrast clean-up plus sparse-text reading, which sees
// different things from the default pass (whole-image inversion, normal page reading - the combination every
// slip fixture in the tests was built against). On clean synthetic screenshots the two readers score the same;
// they fail on different details, which is what makes the second one worth running when the first misses. `opts.mode` / `opts.sparse` set those two independently
// (used to compare the readers against each other).
//
// Two attempts. The first lets tesseract pick the fastest WASM core for the device (relaxed SIMD ->
// SIMD -> plain). Some iPhones report a feature they then can't run, which surfaces as a generic
// failure, so a failed first try is repeated on the plain core with a smaller image (less memory)
// before giving up. If both fail the error says why.
export async function recognizeSlipText(imageFile, onProgress, opts = {}) {
  const { default: Tesseract } = await import('tesseract.js')
  const mode = opts.mode ?? (opts.retry ? 'local' : 'global')
  const sparse = opts.sparse ?? Boolean(opts.retry)
  // Falls back to the raw file on any preprocessing failure (an
  // unsupported browser, a corrupt image) - never worth losing the whole
  // scan over a best-effort contrast fix.
  const source = await preprocessForOcr(imageFile, MAX_OCR_SIDE, mode).catch(() => imageFile)
  const read = (src, core) => (sparse ? runSparseOcr(Tesseract, src, core, onProgress) : runOcr(Tesseract, src, core, onProgress).then((r) => r.data.text))
  try {
    return await read(source, assetUrl('/tesseract/core'))
  } catch (firstErr) {
    try {
      const small = await preprocessForOcr(imageFile, 1400, mode).catch(() => imageFile)
      return await read(small, assetUrl('/tesseract/core/tesseract-core-lstm.wasm.js'))
    } catch (secondErr) {
      throw new Error(`Couldn't read that photo - fill the details in below instead (${describeFailure(secondErr) || describeFailure(firstErr)})`)
    }
  }
}
