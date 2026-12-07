import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { Decimal } from '../../src/game/economy'
import { newGame } from '../../src/game/engine'
import { BACKUP_KEY, decodeSave, encodeSave, MAX_SAVE_LENGTH, SAVE_KEY } from '../../src/game/persistence'

const cookie = (page: Page) => page.getByRole('button', { name: 'Bake a cookie', exact: true })
const navigate = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click()
const settings = (page: Page) => page.getByRole('button', { name: 'Settings', exact: true }).click()
const readSave = async (page: Page) => {
  const raw = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)
  return raw ? decodeSave(raw) : null
}

async function seed(page: Page, balance: string, age = 0, bench = 0) {
  const game = newGame()
  game.balance = new Decimal(balance)
  game.stats.baked = game.balance
  game.settings.sound = false
  if (bench) game.buildings['prep-bench'] = bench
  await page.addInitScript(({ key, record, age }) => {
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(record), savedAt: Date.now() - age }))
    }
  }, { key: SAVE_KEY, record: encodeSave(game, 0, 'test-fixture'), age })
}

test('real input bakes exactly once, unlocks milestones and saves on reload', async ({ page, isMobile }) => {
  const errors: string[] = []
  const external: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (request.url().startsWith('http') && !request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url())
  })
  await page.goto('/')
  if (isMobile) await cookie(page).tap()
  else await cookie(page).press('Space')
  await expect(page.getByTestId('balance')).toHaveText('1')
  await expect(page.locator('.notification-area')).toContainText('First Batch')
  if (isMobile) await cookie(page).tap()
  else await cookie(page).press('Enter')
  await expect(page.getByTestId('balance')).toHaveText('2')
  await expect.poll(async () => (await readSave(page))?.game.stats.clicks.toString()).toBe('2')
  await page.reload()
  await expect(page.getByTestId('balance')).toHaveText('2')
  await navigate(page, 'Journal')
  await expect(page.getByRole('heading', { name: 'Achievements' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'First Batch' })).toContainText('Earned')
  expect(errors).toEqual([])
  expect(external).toEqual([])
})

test('workshop bulk controls, previews, sale and recipe upgrade work across layouts', async ({ page }) => {
  await seed(page, '3000')
  await page.goto('/')
  await navigate(page, 'Workshop')
  const quantity = page.getByRole('group', { name: 'Transaction quantity' })
  const bench = page.getByRole('button', { name: 'Buy Prep Bench', exact: true })
  await quantity.getByRole('button', { name: '×100', exact: true }).click()
  await expect(bench).toBeDisabled()
  await quantity.getByRole('button', { name: '×10', exact: true }).click()
  await expect(bench).toHaveAttribute('title', '10 units · 305 cookies')
  await bench.click()
  const row = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Prep Bench', exact: true }) })
  await expect(row).toContainText('10 owned')
  await page.getByRole('button', { name: 'Learn Steady Hands', exact: true }).click()
  await expect(row).toContainText('+0.2 / sec each')
  await page.getByRole('button', { name: 'Sell', exact: true }).click()
  await quantity.getByRole('button', { name: 'Max', exact: true }).click()
  const sell = page.getByRole('button', { name: 'Sell Prep Bench', exact: true })
  await expect(sell).toHaveAttribute('title', '10 units · 76.25 cookies')
  await sell.click()
  await expect(row).toContainText('0 owned')
  await expect(sell).toBeDisabled()
  await page.getByLabel('Prep Bench details', { exact: true }).click()
  await expect(row).toContainText('A tidy station')
  const viewportFits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  expect(viewportFits).toBe(true)
})

test('shares a reset with an open tab and prevents stale autosaves from restoring it', async ({ page, context }) => {
  await page.goto('/')
  await cookie(page).click()
  await expect.poll(async () => (await readSave(page))?.game.balance.toString()).toBe('1')
  const peer = await context.newPage()
  await peer.goto('/')
  await expect(peer.getByTestId('balance')).toHaveText('1')
  await settings(page)
  await page.getByRole('button', { name: 'Reset game' }).click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Save now' })).toBeVisible()
  await page.getByRole('button', { name: 'Reset game' }).click()
  await page.getByRole('button', { name: 'Reset bakery', exact: true }).click()
  await expect(page.getByTestId('balance')).toHaveText('0')
  await expect(peer.getByRole('alert')).toContainText('changed in another tab')
  await expect(cookie(peer)).toBeDisabled()
  await peer.getByRole('button', { name: 'Load latest bakery' }).click()
  await expect(peer.getByTestId('balance')).toHaveText('0')
  await peer.reload()
  await expect(peer.getByTestId('balance')).toHaveText('0')
  expect((await readSave(peer))?.reset).toBe(true)
  await peer.close()
})

test('offline cap, settings, invalid import and export/import round trip', async ({ page }) => {
  await seed(page, '20', 12 * 60 * 60_000, 1)
  await page.goto('/')
  await expect(page.locator('.notification-area')).toContainText('2.88k cookies')
  await settings(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Motion').selectOption('reduced')
  await dialog.getByLabel('Graphics quality').selectOption('low')
  await expect(page.locator('.app')).toHaveAttribute('data-reduced', 'true')
  const downloadPromise = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Export save' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('emberwhisk-bakery.json')
  const path = await download.path()
  expect(path).toBeTruthy()
  const input = dialog.getByLabel('Bakery save file')
  await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('x'.repeat(MAX_SAVE_LENGTH + 1)) })
  await expect(dialog.locator('.dialog-notice')).toContainText('too large')
  await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":99}') })
  await dialog.getByRole('button', { name: 'Import and replace' }).click()
  await expect(dialog.locator('.dialog-notice')).toContainText('unsupported version')
  await input.setInputFiles(path!)
  await dialog.getByRole('button', { name: 'Import and replace' }).click()
  await expect(dialog).toBeHidden()
  const saved = await readSave(page)
  expect(saved?.game.settings.graphics).toBe('low')
  expect(saved?.game.stats.offline.gte('2880')).toBe(true)
})

test('corrupt save is recoverable and manual save replaces it cleanly', async ({ page }) => {
  const game = newGame()
  game.balance = new Decimal(35)
  await page.addInitScript(({ key, backup, raw }) => {
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, '!broken!')
      localStorage.setItem(backup, raw)
    }
  }, { key: SAVE_KEY, backup: BACKUP_KEY, raw: encodeSave(game, Date.now(), 'backup') })
  await page.goto('/')
  await expect(page.getByTestId('balance')).toHaveText('35')
  await expect(page.locator('.notification-area')).toContainText('backup is open')
  await settings(page)
  await page.getByRole('button', { name: 'Save now' }).click()
  await expect(page.getByRole('dialog').locator('.dialog-notice')).toContainText('Bakery saved')
  expect((await readSave(page))?.game.balance.toString()).toBe('35')
})

test('desktop press and hold stops on release and blur, effects stay bounded', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Mobile single tap behavior uses native touch in the first test.')
  await page.goto('/')
  await cookie(page).hover()
  await page.mouse.down()
  await expect.poll(async () => Number(await page.getByTestId('balance').textContent())).toBeGreaterThanOrEqual(2)
  await page.mouse.up()
  const released = await page.getByTestId('balance').textContent()
  await page.waitForTimeout(350)
  await expect(page.getByTestId('balance')).toHaveText(released!)
  await page.mouse.down()
  await expect.poll(async () => Number(await page.getByTestId('balance').textContent())).toBeGreaterThan(Number(released))
  await page.evaluate(() => dispatchEvent(new Event('blur')))
  const blurred = await page.getByTestId('balance').textContent()
  await page.waitForTimeout(350)
  await expect(page.getByTestId('balance')).toHaveText(blurred!)
  await page.mouse.up()
  await cookie(page).evaluate((element) => {
    for (let index = 0; index < 100; index += 1) (element as HTMLButtonElement).click()
  })
  expect(await page.locator('.crumb-layer > span').count()).toBeLessThanOrEqual(36)
})

test('native Android touch hold stops when the browser cancels the gesture', async ({ page, context, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Chromium exposes native touch cancellation through CDP.')
  await page.goto('/')
  const target = await cookie(page).boundingBox()
  expect(target).toBeTruthy()
  const point = { x: target!.x + target!.width / 2, y: target!.y + target!.height / 2 }
  const cdp = await context.newCDPSession(page)
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await expect.poll(async () => Number(await page.getByTestId('balance').textContent())).toBeGreaterThanOrEqual(2)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    const cancelled = await page.getByTestId('balance').textContent()
    await page.waitForTimeout(375)
    await expect(page.getByTestId('balance')).toHaveText(cancelled!)
    await cookie(page).tap()
    await expect(page.getByTestId('balance')).toHaveText(String(Number(cancelled) + 1))
  } finally {
    await cdp.detach()
  }
})
