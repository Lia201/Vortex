const fs = require('node:fs'),
  path = require('node:path')
const base = '../release/Vortex',
  target = base + '/resources/app'
if (process.platform !== 'win32')
  throw Error('Run the portable build on Windows')
fs.mkdirSync(target, { recursive: true })
fs.cpSync(path.dirname(require('electron')), base, { recursive: true })
fs.renameSync(base + '/electron.exe', base + '/Vortex.exe')
fs.copyFileSync('package.json', target + '/package.json')
fs.copyFileSync('README.md', base + '/README.md')
fs.cpSync('build', target + '/build', { recursive: true })
fs.cpSync('desktop', target + '/desktop', { recursive: true })
const assets = path.resolve(target, 'dist', 'assets')
if (fs.existsSync(assets)) {
  const workspace = fs.realpathSync('..')
  if (
    fs.realpathSync(assets) !==
    path.join(
      workspace,
      'release',
      'Vortex',
      'resources',
      'app',
      'dist',
      'assets',
    )
  )
    throw Error('Unexpected build directory')
  for (const entry of fs.readdirSync(assets)) {
    if (
      /^(index|GLTFLoader|GLTFExporter|OBJLoader|OBJExporter)-[a-zA-Z_0-9-]+\.(js|css)$/.test(
        entry,
      ) &&
      !fs.existsSync(path.join('dist', 'assets', entry))
    )
      fs.unlinkSync(path.join(assets, entry))
  }
}
fs.cpSync('dist', target + '/dist', { recursive: true })
fs.writeFileSync(
  base + '/Associate.cmd',
  String.raw`@echo off
reg add "HKCU\Software\Classes\.vortex" /ve /d "Vortex.Project" /f
reg add "HKCU\Software\Classes\Vortex.Project\shell\open\command" /ve /d "` +
    '\\"%~dp0Vortex.exe\\" \\"%%1\\"" /f\r\n',
)
console.log('Portable application: release/Vortex/Vortex.exe')
