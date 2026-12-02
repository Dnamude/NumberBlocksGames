'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { app, BrowserWindow, dialog, ipcMain, protocol, shell } = require('electron');

const APP_HOST = 'numberblock-rally';
const APP_ORIGIN = `app://${APP_HOST}/`;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.hdr': 'image/vnd.radiance',
  '.wasm': 'application/wasm',
};

// Must be called before app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

// Enable hardware WebGL2 acceleration & instant Web Audio playback
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

function resolveDistDir() {
  const localDist = path.join(__dirname, 'dist-desktop');
  if (fs.existsSync(localDist)) {
    return localDist;
  }
  return path.resolve(__dirname, '..', 'dist-desktop');
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function registerAppProtocol() {
  const distDir = path.resolve(resolveDistDir());

  protocol.handle('app', async (request) => {
    try {
      const reqUrl = new URL(request.url);
      let relPath = decodeURIComponent(reqUrl.pathname || '/');
      if (relPath === '/' || relPath === '') {
        relPath = 'desktop.html';
      } else {
        relPath = relPath.replace(/^\/+/, '');
      }

      let targetPath = path.resolve(distDir, relPath);
      if (targetPath !== distDir && !targetPath.startsWith(distDir + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }

      let stat;
      try {
        stat = await fs.promises.stat(targetPath);
        if (stat.isDirectory()) {
          targetPath = path.join(targetPath, 'desktop.html');
          stat = await fs.promises.stat(targetPath);
        }
      } catch {
        return new Response('Not Found', { status: 404 });
      }

      const contentType = getMimeType(targetPath);
      const totalSize = stat.size;
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
        if (!match) {
          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${totalSize}` },
          });
        }

        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(Number.parseInt(match[2], 10), totalSize - 1) : totalSize - 1;

        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${totalSize}` },
          });
        }

        const chunkLength = end - start + 1;
        const nodeStream = fs.createReadStream(targetPath, { start, end });
        return new Response(Readable.toWeb(nodeStream), {
          status: 206,
          headers: {
            'Content-Type': contentType,
            'Content-Length': String(chunkLength),
            'Content-Range': `bytes ${start}-${end}/${totalSize}`,
            'Accept-Ranges': 'bytes',
          },
        });
      }

      const nodeStream = fs.createReadStream(targetPath);
      return new Response(Readable.toWeb(nodeStream), {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(totalSize),
          'Accept-Ranges': 'bytes',
        },
      });
    } catch (err) {
      console.error('[app-protocol] Failed to serve request:', request.url, err);
      return new Response('Internal Server Error', { status: 500 });
    }
  });
}

let mainWindow = null;

function createMainWindow() {
  const iconPath = path.join(__dirname, 'icon.png');
  const win = new BrowserWindow({
    width: 1440,
    height: 860,
    minWidth: 1024,
    minHeight: 600,
    title: 'Numberblock Rally! — Desktop Ultra Edition',
    backgroundColor: '#0b162a',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  // Allow F11 (and macOS Cmd+Ctrl+F) fullscreen toggle without stealing other game keys
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const isF11 = input.key === 'F11' && !input.alt && !input.control && !input.meta && !input.shift;
    const isMacFullscreen =
      process.platform === 'darwin' &&
      input.meta &&
      input.control &&
      !input.alt &&
      input.key.toLowerCase() === 'f';

    if (isF11 || isMacFullscreen) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:') {
        void shell.openExternal(parsed.toString());
      }
    } catch {
      // Ignore malformed popup URLs
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.NB_DEV_SERVER_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadURL(APP_ORIGIN);
  }

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  mainWindow = win;
  return win;
}

function registerIpcHandlers() {
  ipcMain.handle('nb:toggle-fullscreen', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    if (!win || win.isDestroyed()) return false;
    const next = !win.isFullScreen();
    win.setFullScreen(next);
    return next;
  });

  ipcMain.handle('nb:save-photo-png', async (event, dataUrl, suggestedName) => {
    const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
      return { saved: false };
    }

    const rawName =
      typeof suggestedName === 'string' && suggestedName.trim().length > 0
        ? path.basename(suggestedName.trim())
        : 'numberblock-rally-photo.png';
    const safeName = rawName.toLowerCase().endsWith('.png') ? rawName : `${rawName}.png`;
    const defaultPath = path.join(app.getPath('pictures'), safeName);

    const dialogOptions = {
      title: 'Save Numberblock Rally Photo',
      defaultPath,
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    };

    const result =
      win && !win.isDestroyed()
        ? await dialog.showSaveDialog(win, dialogOptions)
        : await dialog.showSaveDialog(dialogOptions);

    if (result.canceled || !result.filePath) {
      return { saved: false };
    }

    const base64Data = dataUrl.slice('data:image/png;base64,'.length);
    const buffer = Buffer.from(base64Data, 'base64');
    await fs.promises.writeFile(result.filePath, buffer);
    return { saved: true, filePath: result.filePath };
  });

  ipcMain.handle('nb:open-external', async (_event, rawUrl) => {
    if (typeof rawUrl !== 'string') return;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:') {
        await shell.openExternal(parsed.toString());
      }
    } catch {
      // Ignore invalid external URLs
    }
  });
}

app.whenReady().then(() => {
  registerAppProtocol();
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
