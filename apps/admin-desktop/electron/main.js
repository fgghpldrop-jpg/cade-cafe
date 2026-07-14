const { app, BrowserWindow, shell, dialog } = require('electron');
const { spawn, execSync } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const PROJECT_ROOT = process.env.CADE_HOME || (
  app.isPackaged
    ? path.dirname(process.execPath)
    : path.resolve(__dirname, '../../..')
);

const ADMIN_URL = 'http://127.0.0.1:3000';
const API_URL = 'http://127.0.0.1:3001';
const ADMIN_DIR = path.join(PROJECT_ROOT, 'apps', 'admin');
const API_DIR = path.join(PROJECT_ROOT, 'apps', 'api');

const children = [];
let mainWindow;
let splashWindow;

function waitForUrl(url, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) resolve();
        else retry();
      });
      req.on('error', retry);
      req.setTimeout(3000, () => req.destroy());

      function retry() {
        if (Date.now() - started > timeoutMs) {
          reject(new Error(
            `Server not ready: ${url}\n\nRun "Cade Admin.bat" in the project folder first.`,
          ));
        } else {
          setTimeout(tick, 1500);
        }
      }
    };
    tick();
  });
}

function runHidden(command, args, cwd, name) {
  const proc = spawn(command, args, {
    cwd,
    windowsHide: true,
    shell: false,
    env: { ...process.env, CADE_HOME: PROJECT_ROOT },
  });
  proc.on('error', (err) => console.error(`[${name}]`, err.message));
  children.push(proc);
  return proc;
}

function runCmd(commandLine, cwd, name) {
  const proc = spawn('cmd.exe', ['/c', commandLine], {
    cwd,
    windowsHide: true,
    env: { ...process.env, CADE_HOME: PROJECT_ROOT },
  });
  proc.on('error', (err) => console.error(`[${name}]`, err.message));
  children.push(proc);
  return proc;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function startApi() {
  try {
    await waitForUrl(`${API_URL}/api/v1/health`, 4000);
    return;
  } catch {
    /* start locally — no Docker */
  }

  const apiDist = path.join(API_DIR, 'dist', 'main.js');
  const envFile = path.join(PROJECT_ROOT, '.env');
  if (fs.existsSync(apiDist) && fs.existsSync(envFile)) {
    runHidden(process.execPath, [`--env-file=${envFile}`, apiDist], API_DIR, 'api');
  } else {
    runCmd('npm run start -w @cade/api', PROJECT_ROOT, 'api');
  }
  await waitForUrl(`${API_URL}/api/v1/health`, 120000);
}

async function startAdminUi() {
  try {
    await waitForUrl(ADMIN_URL, 4000);
    return;
  } catch {
    /* start Next */
  }

  const nextDir = path.join(ADMIN_DIR, '.next');
  const nextBin = path.join(PROJECT_ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');

  if (fs.existsSync(nextDir) && fs.existsSync(nextBin)) {
    runHidden(process.execPath, [nextBin, 'dev', '-p', '3000', '-H', '127.0.0.1'], ADMIN_DIR, 'admin');
  } else {
    runCmd('npm run dev -w @cade/admin', PROJECT_ROOT, 'admin');
  }
  await waitForUrl(ADMIN_URL, 180000);
}

function showSplash(text) {
  if (splashWindow) {
    splashWindow.webContents.executeJavaScript(
      `document.body.innerHTML='<div style="font-family:Segoe UI;padding:40px;text-align:center"><h2>Cade Admin</h2><p>${text}</p></div>'`,
    ).catch(() => {});
    return;
  }
  splashWindow = new BrowserWindow({
    width: 420,
    height: 200,
    frame: true,
    title: 'Cade Admin',
    resizable: false,
    alwaysOnTop: true,
    webPreferences: { nodeIntegration: false },
  });
  splashWindow.loadURL(`data:text/html;charset=utf-8,
    <body style="font-family:Segoe UI;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#0f172a;color:#f8fafc">
      <div style="text-align:center"><h2>Cade Admin</h2><p>${text}</p></div>
    </body>`);
}

function createWindow() {
  if (splashWindow) {
    splashWindow.close();
    splashWindow = null;
  }
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'Cade Admin',
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });
  mainWindow.loadURL(`${ADMIN_URL}/login`);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

async function boot() {
  showSplash('Starting...');
  try {
    showSplash('API...');
    await startApi();
    showSplash('Panel...');
    await startAdminUi();
    createWindow();
  } catch (err) {
    if (splashWindow) splashWindow.close();
    dialog.showErrorBox('Cade Admin', `${err.message}`);
    app.quit();
  }
}

app.whenReady().then(boot);
app.on('window-all-closed', () => {
  children.forEach((p) => { try { p.kill(); } catch {} });
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  if (!BrowserWindow.getAllWindows().length) createWindow();
});
