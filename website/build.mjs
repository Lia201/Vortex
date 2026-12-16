import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const { version } = JSON.parse(fs.readFileSync('package.json'))
const file = 'Vortex-Setup-' + version + '-x64.exe'
const dest = path.join('downloads', file)
const explicit = process.env.VORTEX_INSTALLER
const source = explicit || path.resolve('..', 'release', 'installer', file)
const stage = process.argv.includes('--stage')
if (explicit || stage || !fs.existsSync(dest)) {
  if (!fs.existsSync(source))
    throw Error(
      'Supply the Windows installer via VORTEX_INSTALLER, or build it from app first.',
    )
  fs.mkdirSync('downloads', { recursive: true })
  if (path.resolve(source) !== path.resolve(dest)) fs.copyFileSync(source, dest)
}
const hash = createHash('sha256')
let bytes = 0
for await (const chunk of fs.createReadStream(dest)) {
  if (!bytes && chunk.subarray(0, 2).toString() !== 'MZ')
    throw Error('Expected a Windows executable')
  hash.update(chunk)
  bytes += chunk.length
}
const digest = hash.digest('hex')
fs.writeFileSync('downloads/SHA256SUMS.txt', digest + '  ' + file + '\n')
if (!stage) {
  const html = fs.readFileSync('index.html', 'utf8')
  if (!html.includes(file))
    throw Error('Download links and package version disagree')
  fs.mkdirSync('dist/downloads', { recursive: true })
  fs.cpSync('assets', 'dist/assets', { recursive: true })
  for (const item of [
    'index.html',
    'guide.html',
    'site.css',
    'site.js',
    dest,
    'downloads/SHA256SUMS.txt',
  ])
    fs.copyFileSync(item, path.join('dist', item))
}
console.log(stage ? 'Staged' : 'Built', file, bytes, digest)
