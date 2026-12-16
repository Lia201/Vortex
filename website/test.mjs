import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
test('navigation, screenshots and local resources resolve', () => {
  const home = fs.readFileSync('dist/index.html', 'utf8')
  for (const [, mode] of home.matchAll(/data-demo="([a-z]+)"/g))
    assert.ok(fs.existsSync('dist/assets/' + mode + '.jpg'))
  for (const page of ['index.html', 'guide.html']) {
    const html = fs.readFileSync('dist/' + page, 'utf8')
    for (const [, href] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (href.startsWith('https:')) continue
      const [name, anchor] = href.split('#')
      const file = 'dist/' + (name || page)
      assert.ok(fs.existsSync(file), file)
      if (anchor)
        assert.ok(
          fs.readFileSync(file, 'utf8').includes('id="' + anchor + '"'),
          href,
        )
    }
  }
})
test('both download buttons resolve to the checksummed installer', async () => {
  const html = fs.readFileSync('dist/index.html', 'utf8')
  const urls = [...html.matchAll(/href="([^"]+\.exe)"/g)].map((m) => m[1])
  assert.equal(urls.length, 2)
  assert.equal(urls[0], urls[1])
  const hash = createHash('sha256')
  for await (const data of fs.createReadStream('dist/' + urls[0]))
    hash.update(data)
  assert.ok(
    fs
      .readFileSync('dist/downloads/SHA256SUMS.txt', 'utf8')
      .startsWith(hash.digest('hex')),
  )
})
