const { _electron: electron } = require('playwright-core')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  assert = require('node:assert/strict')
;(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vortex-test-')),
    file = path.join(dir, 'test.vortex'),
    binary = path.join(dir, 'test.glb')
  const app = await electron.launch({
    executablePath: process.env.VORTEX_PACKAGED
      ? path.resolve('../release/Vortex/Vortex.exe')
      : undefined,
    args: [
      ...(process.env.VORTEX_PACKAGED ? [] : ['.']),
      '--user-data-dir=' + dir,
    ],
    env: { ...process.env, VORTEX_TEST: '1' },
  })
  try {
    const page = await app.firstWindow(),
      errors = []
    page.setDefaultTimeout(16000)
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(
        false,
      ),
    )
    page.on('pageerror', (e) => {
      console.error(e.stack)
      errors.push(e.message)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 300))
    })
    page.on('dialog', (d) => d.accept())
    await app.evaluate(
      ({ dialog }, { file, binary }) => {
        dialog.showSaveDialog = async (_, o) => ({
          filePath: o.defaultPath.endsWith('.glb') ? binary : file,
        })
        dialog.showOpenDialog = async () => ({ filePaths: [file] })
      },
      { file, binary },
    )
    const button = (title) =>
      page
        .locator('button[title="' + title + '"]')
        .first()
        .click()
    const menu = (txt) =>
      page.locator('.menu button').filter({ hasText: txt }).first().click()
    const key = (k) => page.keyboard.press(k)
    async function save() {
      await key('Control+s')
      await page
        .locator('.toast')
        .filter({ hasText: 'Project saved' })
        .waitFor()
      return JSON.parse(fs.readFileSync(file, 'utf8'))
    }
    await page.waitForSelector('.viewport canvas')
    await page.waitForTimeout(550)
    if (!process.env.VORTEX_PACKAGED)
      await page.screenshot({ path: 'editor.test.png', timeout: 20000 })
    await button('Add')
    await menu('Cube')
    await key('Tab')
    await key('a')
    await button('Mesh operations')
    await menu('Adjust operation')
    await key('Escape')
    await key('e')
    const data = await save()
    assert.equal(data.objects.at(-1).mesh.verts.length, 16)
    console.log('Extrude and save passed')
    await key('Control+z')
    await key('Control+z')
    await key('Control+Shift+z')
    await key('Control+o')
    await page.locator('.treeRow').filter({ hasText: 'Cube' }).waitFor()
    await page.locator('.treeRow').filter({ hasText: 'Head' }).click()
    await button('Object')
    await page.locator('input[aria-label=positionX]').fill('0.25')
    await key('Enter')
    await page.locator('.treeRow').filter({ hasText: 'Head' }).click()
    await key('Control+z')
    assert.equal(
      await page.locator('input[aria-label=positionX]').inputValue(),
      '0',
    )
    await button('Character')
    await menu('Rigging')
    await button('Auto-rig character')
    await button('Clip settings')
    await button('Presets')
    await menu('Walk')
    await button('Export')
    await button('Export GLB')
    await page.locator('.toast').filter({ hasText: 'Exported' }).waitFor()
    const buf = fs.readFileSync(binary),
      json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)))
    assert.ok(json.skins.length && json.animations.length && json.meshes.length)
    console.log(
      'Rigged GLB:',
      json.meshes.length,
      'meshes,',
      json.animations.length,
      'clip(s)',
    )
    await button('File')
    await menu('Import model')
    const chooser = page.waitForEvent('filechooser')
    await button('Choose model files')
    await (await chooser).setFiles(binary)
    await page.locator('.filename').filter({ hasText: 'test.vortex' }).waitFor()
    await page.waitForTimeout(400)
    const imported = await save()
    assert.ok(imported.objects.some((o) => o.bone))
    assert.ok(imported.clips[0].keys.length)
    assert.deepEqual(errors, [])
    console.log('Animated import passed')
  } finally {
    await app.evaluate(({ app }) => app.exit())
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
