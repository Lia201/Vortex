const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron')
const fs = require('node:fs/promises'),
  path = require('node:path')
let win,
  initial = process.argv
    .slice(1)
    .find((f) => path.extname(f).toLowerCase() === '.vortex')
const allowed = new Set()
const filters = [{ name: 'Vortex projects', extensions: ['vortex'] }]
async function write(file, data) {
  const tmp = file + '.' + require('node:crypto').randomUUID() + '.tmp'
  await fs.writeFile(tmp, data, { flag: 'wx' })
  try {
    await fs.rename(tmp, file)
  } catch (e) {
    await fs.unlink(tmp)
    throw e
  }
}
async function open(file) {
  if (!file) {
    const r = await dialog.showOpenDialog(win, {
      filters,
      properties: ['openFile'],
    })
    if (r.canceled) return
    file = r.filePaths[0]
  }
  if (path.extname(file).toLowerCase() !== '.vortex')
    throw Error('Invalid extension')
  const data = await fs.readFile(file, 'utf8')
  allowed.add(file)
  app.addRecentDocument(file)
  return { path: file, data }
}
app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  win = new BrowserWindow({
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    width: 1480,
    height: 960,
    minWidth: 940,
    minHeight: 650,
    backgroundColor: '#1c1e22',
    frame: false,
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  ipcMain.handle('vortex', async (e, action, data, file) => {
    if (e.senderFrame !== win.webContents.mainFrame)
      throw Error('Unexpected sender')
    switch (action) {
      case 'initial':
        return initial ? open(initial) : undefined
      case 'open':
        return open()
      case 'min':
        win.minimize()
        break
      case 'max':
        win.isMaximized() ? win.unmaximize() : win.maximize()
        break
      case 'close':
        win.close()
        break
      case 'save': {
        if (!allowed.has(file)) {
          const r = await dialog.showSaveDialog(win, {
            filters,
            defaultPath: 'Project.vortex',
          })
          if (r.canceled) return
          file = r.filePath
        }
        if (
          path.extname(file).toLowerCase() !== '.vortex' ||
          typeof data !== 'string'
        )
          throw Error('Use a .vortex file')
        await write(file, data)
        allowed.add(file)
        app.addRecentDocument(file)
        return file
      }
      case 'export': {
        const ext = path.extname(file).slice(1)
        if (!['glb', 'gltf', 'obj', 'json', 'png'].includes(ext))
          throw Error('Invalid export type')
        const r = await dialog.showSaveDialog(win, {
          defaultPath: path.basename(file),
          filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
        })
        if (r.canceled) return false
        if (path.extname(r.filePath) !== '.' + ext)
          throw Error('Invalid export extension')
        await write(r.filePath, data)
        return true
      }
    }
  })
  win.webContents.on('will-prevent-unload', (e) => {
    if (
      dialog.showMessageBoxSync(win, {
        type: 'warning',
        message: 'Discard unsaved changes?',
        buttons: ['Keep editing', 'Discard'],
        cancelId: 0,
      }) === 1
    )
      e.preventDefault()
  })
  win.once('ready-to-show', () => {
    if (!process.env.VORTEX_TEST) win.show()
  })
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
})
app.on('window-all-closed', () => app.quit())
