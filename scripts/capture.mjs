import { chromium, devices } from '@playwright/test'
import { writeFile } from 'node:fs/promises'

const url = new URL(process.argv[2] || 'http://127.0.0.1:4173/')
const browser = await chromium.launch()
const screenshotDirectory = 'docs/screenshots/'
const seed = {
  version: 1, revision: 'screenshot', reset: false,
  game: {
    balance: '247.65',
    buildings: { 'prep-bench': 5, 'hearth-oven': 1 },
    upgrades: ['prep-bench-1'],
    achievements: ['first-batch', 'helping-hand', 'cookie-tin', 'recipe-tested'],
    settings: { sound: false, volume: 45, motion: 'reduced', graphics: 'full' },
    stats: { baked: '561.65', handmade: '400', passive: '161.65', offline: '41', spent: '314', clicks: '326', purchased: '6', sold: '0', activeMs: 258_000 },
  },
}
const snapshot = (page, name) => page.screenshot({ path: screenshotDirectory + name + '.jpg', quality: 92, fullPage: !name.startsWith('mobile'), animations: 'disabled' })

async function open(options) {
  const page = await browser.newPage({ ...options, deviceScaleFactor: 1 })
  await page.addInitScript(({ payload }) => {
    const record = { ...payload, savedAt: Date.now() + 60_000 }
    localStorage.setItem('emberwhisk:save', JSON.stringify(record))
  }, { payload: seed })
  await page.goto(url.href)
  await page.evaluate(() => document.fonts.ready)
  await page.locator('.cookie-button img').evaluate((image) => image.decode())
  return page
}

try {
  const desktop = await open({ viewport: { width: 1440, height: 960 } })
  await snapshot(desktop, 'desktop')
  await desktop.getByRole('navigation').getByRole('button', { name: 'Journal' }).click()
  await snapshot(desktop, 'journal')

  const mobile = await open({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } })
  await snapshot(mobile, 'mobile')
  await mobile.getByRole('navigation').getByRole('button', { name: 'Workshop' }).click()
  await snapshot(mobile, 'mobile-workshop')
  await mobile.close()

  await desktop.setViewportSize({ width: 1200, height: 630 })
  const style = await desktop.locator('link[rel="stylesheet"]').getAttribute('href')
  await desktop.setContent(`
    <link rel="stylesheet" href="${new URL(style, url).href}">
    <style>
      body {margin:0;width:1200px;height:630px;overflow:hidden;background:#2b1914;color:#fff2d7}
      .card {position:relative;display:flex;align-items:center;width:100%;height:100%;padding:74px;isolation:isolate}
      .card::after {content:'';position:absolute;inset:22px;border:1px solid #efc98e70;border-radius:26px;pointer-events:none}
      .room {position:absolute;z-index:-3;inset:0;width:100%;height:100%;object-fit:cover}
      .shade {position:absolute;z-index:-2;inset:0;background:linear-gradient(90deg,#25130eef 12%,#2b160eee 38%,#42201a83 75%,#2b160e33)}
      .cookie {position:absolute;width:480px;right:36px;top:70px;filter:drop-shadow(0 12px 22px #1f0f08b0)}
      .logo {width:76px;height:76px;margin-bottom:22px}
      h1 {font-size:94px;font-weight:720;letter-spacing:-.065em;line-height:1}
      h1 span {color:#f3c575}
      p {font-size:27px;margin-top:16px;color:#ffe3bc}
    </style>
    <div class="card">
      <img class="room" src="${new URL('art/bakehouse.webp', url).href}" alt="">
      <div class="shade"></div>
      <div><img class="logo" src="${new URL('art/logo.svg', url).href}" alt="">
        <h1>Ember<span>whisk</span></h1><p>Bake by hand. Build a bakery.</p>
      </div>
      <img class="cookie" src="${new URL('art/chocolate-cookie.webp', url).href}" alt="">
    </div>`, { waitUntil: 'load' })
  await desktop.evaluate(() => document.fonts.ready)
  const preview = await desktop.screenshot({ type: 'jpeg', quality: 92 })
  await writeFile('public/art/social-preview.jpg', preview)
} finally {
  await browser.close()
}
