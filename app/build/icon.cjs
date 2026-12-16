const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({ show: false })
    await win.loadURL('data:text/html,<body></body>')
    const url =
      'data:image/svg+xml;base64,' +
      fs.readFileSync('build/icon.svg').toString('base64')
    const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024]
    const frames = await win.webContents.executeJavaScript(`(async()=>{
  const image=new Image();image.src='${url}';await image.decode()
  return ${JSON.stringify(sizes)}.map(n=>{const c=document.createElement('canvas');c.width=c.height=n;c.getContext('2d').drawImage(image,0,0,n,n);return c.toDataURL().split(',')[1]})
 })()`)
    const images = frames.map((b) => Buffer.from(b, 'base64'))
    fs.writeFileSync('build/icon.png', images.pop())
    images.pop()
    const dir = Buffer.alloc(6 + images.length * 16)
    dir.writeUInt16LE(1, 2)
    dir.writeUInt16LE(images.length, 4)
    let offset = dir.length
    images.forEach((im, k) => {
      const p = 6 + 16 * k
      dir[p] = dir[p + 1] = sizes[k] % 256
      dir.writeUInt16LE(1, p + 4)
      dir.writeUInt16LE(32, p + 6)
      dir.writeUInt32LE(im.length, p + 8)
      dir.writeUInt32LE(offset, p + 12)
      offset += im.length
    })
    fs.writeFileSync('build/icon.ico', Buffer.concat([dir, ...images]))
    app.quit()
  })
  .catch((e) => {
    console.error(e)
    app.exit(1)
  })
