const { spawn } = require('node:child_process')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
spawn(require('electron'), [process.argv[2] || '.'], {
  stdio: 'inherit',
  env,
}).on('exit', (code) => (process.exitCode = code ?? 1))
