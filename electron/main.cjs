const { app, BrowserWindow, dialog } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

let apiProcess;
let mainWindow;
let shuttingDown = false;

function waitForApi(url, timeoutMs = 60000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const poll = async () => {
      if (shuttingDown) return reject(new Error('Application is closing.'));
      try {
        const response = await fetch(url);
        if (response.ok) return resolve();
      } catch {}
      if (Date.now() - started > timeoutMs) return reject(new Error('Local ProjectHub server did not start. Check that port 8080 is available.'));
      setTimeout(poll, 500);
    };
    poll();
  });
}

async function startLocalServer() {
  const serverPath = path.join(process.resourcesPath, 'app.asar.unpacked', 'server', 'index.js');
  const workingDirectory = path.join(process.resourcesPath, 'app.asar.unpacked');
  if (!fs.existsSync(serverPath)) throw new Error('ProjectHub local server files are missing from this installation.');
  apiProcess = spawn(process.execPath, [serverPath], {
    cwd: workingDirectory,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      LOCAL_MODE: 'true',
      PORT: '8080',
      LOCAL_DATA_DIR: path.join(app.getPath('userData'), 'data', 'projecthub-db'),
      NODE_ENV: 'production'
    },
    stdio: 'ignore',
    windowsHide: true
  });
  apiProcess.on('error', error => console.error('ProjectHub local server error:', error));
  await waitForApi('http://127.0.0.1:8080/api/health');
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 900,
    minHeight: 650,
    title: 'ProjectHub',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  await mainWindow.loadURL('http://127.0.0.1:8080');
  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(async () => {
  try {
    await startLocalServer();
    await createWindow();
  } catch (error) {
    dialog.showErrorBox('ProjectHub could not start', error.message);
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  shuttingDown = true;
  if (apiProcess && !apiProcess.killed) apiProcess.kill();
});

app.on('activate', async () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    try { await createWindow(); } catch (error) { dialog.showErrorBox('ProjectHub', error.message); }
  }
});
