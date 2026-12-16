const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER || 'chrome',
    headless: true,
  })
  try {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 950 },
      acceptDownloads: true,
    })
    p.on('pageerror', (e) => console.error(e.message))
    p.on('response', (r) => {
      if (r.status() > 399) console.log(r.status(), r.url())
    })
    await p.goto(process.argv[2] || 'http://localhost:5173/', {
      waitUntil: 'networkidle',
    })
    console.log(p.url(), await p.title())
    await p.screenshot({ path: '../site.test.png' })
    await p.locator('[data-mode="wire"]').click()
    await p.waitForTimeout(430)
    await p.screenshot({ path: '../wire.test.png' })
    await p.setViewportSize({ width: 390, height: 860 })
    await p.screenshot({ path: '../mobile.test.png' })
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    await p.locator('#menu').click()
    await p.locator('#links a').first().click()
    for (const n of ['references', 'edit', 'rig', 'animate', 'editor']) {
      await p.locator('[data-demo="' + n + '"]').click()
      await p.locator('#screen').evaluate((img) => img.decode())
    }
    if (process.env.DOWNLOAD_TEST) {
      const [file] = await Promise.all([
        p.waitForEvent('download'),
        p.locator('.cta').first().click(),
      ])
      const fs = require('node:fs'),
        hash = require('node:crypto').createHash('sha256')
      for await (const data of fs.createReadStream(await file.path()))
        hash.update(data)
      const digest = hash.digest('hex')
      assert.ok(
        fs.readFileSync('downloads/SHA256SUMS.txt', 'utf8').includes(digest),
      )
      console.log('Installer download verified', digest)
      await p.locator('#docs .secondary').click()
      await p.locator('h1').waitFor()
      console.log(await p.title())
    }
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
