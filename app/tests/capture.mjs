import { _electron as electron } from 'playwright-core'
import { build } from 'vite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const out = '../website/assets/'
const bundle = await build({
  configFile: false,
  build: {
    write: false,
    lib: { entry: 'tests/showcase.ts', formats: ['iife'], name: 'Showcase' },
  },
})
const script = bundle[0].output[0].code
const app = await electron.launch({
  args: [
    '.',
    '--user-data-dir=' +
      fs.mkdtempSync(path.join(os.tmpdir(), 'vortex-capture-')),
  ],
  env: { ...process.env, VORTEX_TEST: '1' },
})
try {
  const page = await app.firstWindow()
  page.on('pageerror', (e) => console.error(e.stack))
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.webContents.setBackgroundThrottling(false)
    win.setSize(1420, 920)
  })
  await page.waitForSelector('.viewport canvas')
  await page.waitForTimeout(550)
  const shot = async (n) => {
    await page.waitForTimeout(550)
    await page.screenshot({ path: out + n + '.jpg', quality: 95, type: 'jpeg' })
  }
  if (!process.env.GUIDE_ONLY) {
    await shot('editor')
    await page.keyboard.press('Tab')
    await shot('edit')
    await page.keyboard.press('Tab')
    await page.locator('button[title="Character"]').first().click()
    await page.locator('.menu button').filter({ hasText: 'Rigging' }).click()
    await page.locator('button[title="Auto-rig character"]').click()
    await shot('rig')
    await page.locator('button[title="Clip settings"]').first().click()
    await page.locator('button[title="Presets"]').click()
    await page.locator('.menu button').filter({ hasText: 'Walk' }).click()
    await page.locator('.ruler').click({ position: { x: 192, y: 15 } })
    await shot('animate')
    await page.evaluate(script)
    const [pose, wire] = await page.evaluate(() => window.renders)
    fs.writeFileSync(out + 'fox.png', Buffer.from(pose, 'base64'))
    fs.writeFileSync(out + 'wire.png', Buffer.from(wire, 'base64'))
  }
  page.on('dialog', (d) => d.accept())
  await page.keyboard.press('Control+n')
  const press = (t) =>
    page
      .locator('button[title="' + t + '"]')
      .first()
      .click()
  await press('Front')
  const chooser = page.waitForEvent('filechooser')
  await press('Add Reference Image')
  await (await chooser).setFiles(path.resolve(out, 'fox.png'))
  await page.locator('.refRow').waitFor()
  await page.locator('[aria-label="Reference height"]').fill('6.6')
  await page.keyboard.press('Enter')
  await press('New trace mesh')
  const canvas = page.locator('.viewport canvas')
  const box = await canvas.boundingBox()
  for (const [x, y] of [
    [0.349, 0.29],
    [0.339, 0.067],
    [0.493, 0.222],
    [0.441, 0.239],
    [0.379, 0.301],
    [0.355, 0.34],
  ]) {
    await canvas.click({
      position: {
        x: box.width / 2 + (x - 0.5) * box.height * 0.96,
        y: box.height / 2 + (y - 0.5) * box.height * 0.96,
      },
    })
  }
  await press('Toggle references')
  await shot('references')
} finally {
  await app.evaluate(({ app }) => app.exit())
}
