const { _electron: electron } = require('playwright-core')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  assert = require('node:assert/strict')
;(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vortex-drop-'))
  const exe = process.env.REFERENCE_EXE
  const app = await electron.launch({
    executablePath: exe,
    args: [...(exe ? [] : ['.']), '--user-data-dir=' + dir],
    env: { ...process.env, VORTEX_TEST: '1' },
  })
  try {
    const p = await app.firstWindow(),
      errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(
        false,
      ),
    )
    const canvas = p.locator('.viewport canvas')
    await canvas.waitFor()
    await p.keyboard.press('Control+n')
    await canvas.evaluate(async (canvas) => {
      const dt = new DataTransfer(),
        c = document.createElement('canvas')
      c.width = 200
      c.height = 100
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#569aa2'
      ctx.fillRect(0, 0, 200, 100)
      for (const type of ['png', 'jpeg', 'webp']) {
        const b = await new Promise((r) => c.toBlob(r, 'image/' + type))
        dt.items.add(new File([b], 'ref.' + type, { type: b.type }))
        if (type === 'jpeg')
          dt.items.add(new File([b], 'ref.jpg', { type: b.type }))
      }
      const bmp = new Uint8Array(58)
      bmp.set([
        66, 77, 58, 0, 0, 0, 0, 0, 0, 0, 54, 0, 0, 0, 40, 0, 0, 0, 1, 0, 0, 0,
        1, 0, 0, 0, 1, 0, 24, 0,
      ])
      bmp.set([12, 190, 90], 54)
      dt.items.add(new File([bmp], 'ref.bmp', { type: 'image/bmp' }))
      const gif = Uint8Array.from(
        atob('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='),
        (c) => c.charCodeAt(0),
      )
      dt.items.add(new File([gif], 'ref.gif', { type: 'image/gif' }))
      canvas.dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          dataTransfer: dt,
        }),
      )
    })
    await p.locator('.refRow').nth(5).waitFor({ timeout: 8000 })
    const sizes = await p.locator('.refRow img').evaluateAll((imgs) =>
      Promise.all(
        imgs.map(async (im) => {
          await im.decode()
          return im.naturalWidth / im.naturalHeight
        }),
      ),
    )
    assert.deepEqual(sizes, [2, 2, 2, 2, 1, 1])
    const box = await canvas.boundingBox()
    async function drag(modifier) {
      await p.keyboard.down('Alt')
      if (modifier) await p.keyboard.down(modifier)
      await p.mouse.move(box.x + 300, box.y + 250)
      await p.mouse.down()
      await p.mouse.move(box.x + 350, box.y + 195, { steps: 4 })
      await p.mouse.up()
      if (modifier) await p.keyboard.up(modifier)
      await p.keyboard.up('Alt')
    }
    const num = async (k) =>
      Number(await p.locator('[aria-label="Reference ' + k + '"]').inputValue())
    const x = await num('X'),
      height = await num('height')
    await drag()
    assert.ok((await num('X')) > x)
    await drag('Shift')
    assert.ok((await num('height')) > height)
    await drag('Control')
    assert.ok((await num('angle')) === 25)
    await p.keyboard.press('Control+z')
    assert.equal(await num('angle'), 0)
    assert.deepEqual(errors, [])
    console.log(
      'Dropped PNG, JPEG, JPG, WebP, GIF and BMP. Aspect ratios, drag, rotate, scale and undo passed.',
    )
  } finally {
    await app.evaluate(({ app }) => app.exit())
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
