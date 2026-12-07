// Run against a production build. Legacy and modern use the same viewport, duration, and input cadence.
import { chromium } from '@playwright/test'
import { setTimeout as wait } from 'node:timers/promises'

const [url, layout = 'modern', secondsText = '180'] = process.argv.slice(2)
const seconds = Number(secondsText)
if (!url || !['legacy', 'modern'].includes(layout) || !Number.isFinite(seconds) || seconds < 15) {
  throw new Error('Usage: npm run benchmark -- <url> <legacy|modern> <seconds >= 15>')
}

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 })
  const cdp = await page.context().newCDPSession(page)
  await page.goto(url)
  const target = layout === 'legacy'
    ? page.locator('.cookie-container .konvajs-content')
    : page.getByRole('button', { name: 'Bake a cookie', exact: true })
  await target.waitFor()
  await page.evaluate(() => document.fonts.ready)
  await wait(1800)
  if (process.env.BENCH_SCREENSHOT) await page.screenshot({ path: process.env.BENCH_SCREENSHOT })
  const box = await target.boundingBox()
  if (!box) throw new Error('The cookie is missing')
  // Desktop legacy uses a full-column canvas. Its cookie is centered in that canvas.
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const samples = []
  const collect = async () => {
    await cdp.send('HeapProfiler.collectGarbage')
    const heap = await cdp.send('Runtime.getHeapUsage')
    const dom = await cdp.send('Memory.getDOMCounters')
    return { heapBytes: heap.usedSize, embedderHeapBytes: heap.embedderHeapUsedSize, nodes: dom.nodes, listeners: dom.jsEventListeners }
  }

  samples.push({ seconds: 0, ...await collect() })
  await page.evaluate(() => {
    window.benchmarkFrames = []
    let last = performance.now()
    const frame = (now) => {
      if (window.benchmarkFrames.length < 100_000) window.benchmarkFrames.push(now - last)
      last = now
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })

  const started = performance.now()
  let nextSample = 30
  let bursts = 0
  while ((performance.now() - started) / 1000 < seconds) {
    for (let i = 0; i < 20; i += 1) {
      await page.mouse.click(point.x, point.y)
      await wait(35)
    }
    bursts += 1
    const elapsed = (performance.now() - started) / 1000
    if (elapsed >= nextSample) {
      samples.push({ seconds: Math.round(elapsed), ...await collect() })
      nextSample += 30
    }
    const nextBurst = Math.min(seconds * 1000, bursts * 5000)
    await wait(Math.max(0, nextBurst - (performance.now() - started)))
  }
  const frames = await page.evaluate(() => window.benchmarkFrames.splice(0).sort((a, b) => a - b))
  await wait(2300)
  samples.push({ seconds, settled: true, ...await collect() })
  const balanceShown = layout === 'modern' ? await page.getByTestId('balance').textContent() : null
  const savedClicks = layout === 'modern' ? await page.evaluate(() => {
    const raw = localStorage.getItem('emberwhisk:save')
    return raw ? JSON.parse(raw).game.stats.clicks : null
  }) : null
  if (layout === 'modern' && savedClicks !== String(bursts * 20)) throw new Error('A bake was lost during the benchmark')
  console.log(JSON.stringify({
    layout, seconds, browser: browser.version(), clicksSent: bursts * 20, savedClicks, balanceShown, samples,
    frames: { count: frames.length, medianMs: frames[Math.floor(frames.length * 0.5)], p95Ms: frames[Math.floor(frames.length * 0.95)], over32ms: frames.filter((ms) => ms > 32).length },
  }, null, 2))
} finally {
  await browser.close()
}
