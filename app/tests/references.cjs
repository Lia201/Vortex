const { _electron: electron } = require('playwright-core')
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  assert = require('node:assert/strict')
;(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vortex-ref-'))
  const file = path.join(temp, 'outline.vortex'),
    binary = path.join(temp, 'outline.glb')
  const exe = process.env.REFERENCE_EXE
  const app = await electron.launch({
    executablePath: exe,
    args: [...(exe ? [] : ['.']), '--user-data-dir=' + temp],
    env: { ...process.env, VORTEX_TEST: '1' },
  })
  try {
    const page = await app.firstWindow(),
      errors = []
    page.setDefaultTimeout(18000)
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.stack)
    })
    page.on('console', (e) => console.log('page', e.text().slice(0, 110)))
    page.on('dialog', (d) => d.accept())
    await app.evaluate(
      ({ BrowserWindow, dialog }, { file, binary }) => {
        BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(
          false,
        )
        dialog.showSaveDialog = async (_, o) => ({
          filePath: o.defaultPath.endsWith('.glb') ? binary : file,
        })
        dialog.showOpenDialog = async () => ({ filePaths: [file] })
      },
      { file, binary },
    )
    const button = (n) =>
      page
        .locator('button[title="' + n + '"]')
        .first()
        .click()
    const key = (k) => page.keyboard.press(k)
    const save = async () => {
      const before = fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0
      await key('Control+s')
      for (let i = 0; i < 100; i++) {
        if (fs.existsSync(file) && fs.statSync(file).mtimeMs > before)
          return JSON.parse(fs.readFileSync(file, 'utf8'))
        await page.waitForTimeout(100)
      }
      throw Error('save timeout')
    }
    const canvas = page.locator('.viewport canvas')
    await canvas.waitFor()
    await key('Control+n')
    const src = path.join(temp, 'front.png')
    fs.copyFileSync('build/icon.png', src)
    const chooser = page.waitForEvent('filechooser')
    await button('Add Reference Image')
    await (await chooser).setFiles([src, path.resolve('build/icon.png')])
    await page.locator('.refRow').nth(1).waitFor()
    await page.locator('[aria-label="Reference view"]').selectOption('Front')

    await page.locator('.viewport[data-view=Front]').waitFor()
    await button('Flip horizontally')
    await button('Draw in front')
    await button('Duplicate reference')
    await page.locator('.refRow').nth(2).waitFor()
    await button('Delete reference')
    await key('Control+z')
    await page.locator('.refRow').nth(2).waitFor()
    await key('Control+Shift+z')
    await button('Lock reference')
    await button('New trace mesh')
    const r = await canvas.boundingBox()
    for (const [x, y] of [
      [0.4, 0.55],
      [0.6, 0.55],
      [0.5, 0.25],
    ])
      await canvas.click({ position: { x: x * r.width, y: y * r.height } })
    await key('Enter')
    await key('e')
    const p = await save()
    assert.equal(p.references.length, 2)
    assert.ok(
      p.references[0].locked && p.references[0].front && p.references[0].flipX,
    )
    assert.equal(p.references[0].view, 'Front')
    assert.equal(p.objects[0].mesh.faces.length, 4)
    console.log(
      'Multiselect, view alignment, history, trace, fill and extrusion passed',
    )
    fs.unlinkSync(src)
    await key('Control+n')
    await key('Control+o')
    await page.locator('.refRow img').first().waitFor()
    assert.ok(
      await page
        .locator('.refRow img')
        .first()
        .evaluate(async (img) => {
          await img.decode()
          return img.naturalWidth > 0
        }),
    )
    for (const view of ['Right', 'Left', 'Top', 'Bottom', 'Back', 'Front']) {
      await button('Camera views')
      await page
        .locator('.menu button')
        .filter({ hasText: new RegExp('^' + view + '$') })
        .click()
      await page.locator('.viewport[data-view=' + view + ']').waitFor()
    }
    await button('Export')
    await button('Export GLB')
    await page.locator('.toast').filter({ hasText: 'Exported' }).waitFor()
    const b = fs.readFileSync(binary),
      json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)))
    assert.equal(json.meshes.length, 1)
    assert.ok(!json.images)
    assert.equal(errors.length, 0)
    console.log('Embedded image recovery and guide-free GLB passed')
  } finally {
    await app.evaluate(({ app }) => app.exit())
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
