'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { app, BrowserWindow, dialog, ipcMain, protocol, session, shell } = require('electron');

const APP_HOST = 'numberblock-rally';
const APP_ORIGIN = `app://${APP_HOST}/`;
const MAX_PHOTO_BYTES = 40 * 1024 * 1024; // 40 MB hard cap on photo save payloads
const MAX_PHOTO_BASE64_CHARS = Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 64;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const PACKAGED_CSP =
  "default-src 'self' app:; " +
  "script-src 'self' app: 'wasm-unsafe-eval'; " +
  "style-src 'self' app: 'unsafe-inline'; " +
  "img-src 'self' app: data: blob:; " +
  "media-src 'self' app: data: blob:; " +
  "connect-src 'self' app: data: blob:; " +
  "font-src 'self' app: data:;";

const ALLOWED_EXTERNAL_PREFIXES = [
  'https://github.com/Dnamude/NumberBlocksGames',
  'https://dnamude.github.io/NumberBlocksGames',
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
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

/**
 * Resolves an optional local dev-server URL STRICTLY when `!app.isPackaged`.
 * Packaged production builds always ignore NBR_DEV_SERVER_URL / NB_DEV_SERVER_URL.
 */
function resolveDevServerUrl() {
  if (app.isPackaged) {
    return null;
  }
  const raw = (process.env.NBR_DEV_SERVER_URL || process.env.NB_DEV_SERVER_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const isLocalHost =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1';
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && isLocalHost) {
      return parsed.toString();
    }
    console.warn(`[security] Ignoring non-localhost dev server URL: ${raw}`);
    return null;
  } catch {
    console.warn(`[security] Ignoring malformed dev server URL: ${raw}`);
    return null;
  }
}

function getAllowedDevOrigin() {
  const devUrl = resolveDevServerUrl();
  if (!devUrl) return null;
  try {
    return new URL(devUrl).origin;
  } catch {
    return null;
  }
}

function isTrustedAppOrigin(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'app:' && parsed.hostname === APP_HOST) {
      return true;
    }
    if (!app.isPackaged) {
      const devOrigin = getAllowedDevOrigin();
      if (devOrigin && parsed.origin === devOrigin) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function isAllowedExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const normalized = parsed.toString();
    return ALLOWED_EXTERNAL_PREFIXES.some(
      (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
    );
  } catch {
    return false;
  }
}

function buildEffectiveCsp() {
  const devOrigin = getAllowedDevOrigin();
  if (!app.isPackaged && devOrigin) {
    const wsOrigin = devOrigin.replace(/^http/i, 'ws');
    return (
      `default-src 'self' app: ${devOrigin}; ` +
      `script-src 'self' app: ${devOrigin} 'unsafe-inline' 'wasm-unsafe-eval'; ` +
      `style-src 'self' app: ${devOrigin} 'unsafe-inline'; ` +
      `img-src 'self' app: ${devOrigin} data: blob:; ` +
      `media-src 'self' app: ${devOrigin} data: blob:; ` +
      `connect-src 'self' app: ${devOrigin} ${wsOrigin} data: blob:; ` +
      `font-src 'self' app: ${devOrigin} data:;`
    );
  }
  return PACKAGED_CSP;
}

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

function configureSessionSecurity() {
  const defaultSession = session.defaultSession;
  const cspHeaderValue = buildEffectiveCsp();

  // Enforce strict Content-Security-Policy on every loaded document/resource
  defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = { ...(details.responseHeaders || {}) };
    delete responseHeaders['content-security-policy'];
    delete responseHeaders['Content-Security-Policy'];
    responseHeaders['Content-Security-Policy'] = [cspHeaderValue];
    callback({ responseHeaders });
  });

  // Deny all permissions by default; allow ONLY microphone ('media' audio) and 'hid' from trusted app:// origin
  defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const originUrl = details?.requestingUrl || webContents?.getURL() || '';
    if (!isTrustedAppOrigin(originUrl)) {
      console.warn(`[security] Denied permission "${permission}" from untrusted origin: ${originUrl}`);
      callback(false);
      return;
    }

    if (permission === 'hid') {
      callback(true);
      return;
    }

    if (permission === 'media') {
      const mediaTypes = Array.isArray(details?.mediaTypes) ? details.mediaTypes : [];
      const requestsVideo = mediaTypes.includes('video');
      if (requestsVideo) {
        console.warn('[security] Denied camera/video media permission (audio microphone only).');
        callback(false);
        return;
      }
      callback(true);
      return;
    }

    console.warn(`[security] Denied non-allowlisted permission request: ${permission}`);
    callback(false);
  });

  defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin, details) => {
    if (!isTrustedAppOrigin(requestingOrigin)) {
      return false;
    }
    if (permission === 'hid') return true;
    if (permission === 'media') {
      return details?.mediaType !== 'video';
    }
    return false;
  });
}

function registerAppProtocol() {
  const distDir = path.resolve(resolveDistDir());

  protocol.handle('app', async (request) => {
    try {
      const reqUrl = new URL(request.url);
      if (reqUrl.hostname !== APP_HOST) {
        return new Response('Forbidden', { status: 403 });
      }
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
      const securityHeaders = contentType.startsWith('text/html')
        ? { 'Content-Security-Policy': PACKAGED_CSP }
        : {};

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
            ...securityHeaders,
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
          ...securityHeaders,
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
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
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

  // Guard against navigation or redirects to external origins
  win.webContents.on('will-navigate', (event, navigationUrl) => {
    if (!isTrustedAppOrigin(navigationUrl)) {
      event.preventDefault();
      console.warn(`[security] Blocked external navigation to: ${navigationUrl}`);
    }
  });

  win.webContents.on('will-redirect', (event, redirectUrl) => {
    if (!isTrustedAppOrigin(redirectUrl)) {
      event.preventDefault();
      console.warn(`[security] Blocked external redirect to: ${redirectUrl}`);
    }
  });

  // Deny all popup windows; open only explicit project allowlist links in external browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      void shell.openExternal(url);
    } else {
      console.warn(`[security] Denied window.open for non-allowlisted URL: ${url}`);
    }
    return { action: 'deny' };
  });

  // Strictly gate dev server loading on !app.isPackaged
  const devUrl = resolveDevServerUrl();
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

function isTrustedIpcEvent(event) {
  const frameUrl = event?.senderFrame?.url || '';
  if (!isTrustedAppOrigin(frameUrl)) {
    console.warn(`[security] Rejected IPC call from untrusted senderFrame: ${frameUrl}`);
    return false;
  }
  if (mainWindow && !mainWindow.isDestroyed() && event.sender !== mainWindow.webContents) {
    console.warn('[security] Rejected IPC call from unexpected WebContents instance.');
    return false;
  }
  return true;
}

function registerIpcHandlers() {
  ipcMain.handle('nb:toggle-fullscreen', (event) => {
    if (!isTrustedIpcEvent(event)) {
      return false;
    }
    const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    if (!win || win.isDestroyed()) return false;
    const next = !win.isFullScreen();
    win.setFullScreen(next);
    return next;
  });

  ipcMain.handle('nb:save-photo-png', async (event, dataUrl, suggestedName) => {
    if (!isTrustedIpcEvent(event)) {
      return { ok: false, saved: false, error: 'Untrusted IPC sender origin.' };
    }

    const prefix = 'data:image/png;base64,';
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith(prefix)) {
      return { ok: false, saved: false, error: 'Invalid PNG data URL payload.' };
    }

    const base64Data = dataUrl.slice(prefix.length);
    if (base64Data.length === 0) {
      return { ok: false, saved: false, error: 'Empty PNG image payload.' };
    }
    if (base64Data.length > MAX_PHOTO_BASE64_CHARS) {
      return {
        ok: false,
        saved: false,
        error: `Photo payload exceeds the ${Math.round(MAX_PHOTO_BYTES / (1024 * 1024))} MB safety limit.`,
      };
    }

    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_PHOTO_BYTES) {
      return {
        ok: false,
        saved: false,
        error: `Decoded PNG exceeds the ${Math.round(MAX_PHOTO_BYTES / (1024 * 1024))} MB safety limit.`,
      };
    }
    if (buffer.byteLength < PNG_MAGIC.length || !buffer.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)) {
      return { ok: false, saved: false, error: 'Payload is not a valid PNG binary.' };
    }

    const rawName =
      typeof suggestedName === 'string' && suggestedName.trim().length > 0
        ? path.basename(suggestedName.trim()).replace(/[^a-zA-Z0-9._-]/g, '_')
        : 'numberblock-rally-photo.png';
    const safeName = rawName.toLowerCase().endsWith('.png') ? rawName : `${rawName}.png`;
    const defaultPath = path.join(app.getPath('pictures'), safeName);

    const dialogOptions = {
      title: 'Save Numberblock Rally Photo',
      defaultPath,
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    };

    try {
      const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
      const result =
        win && !win.isDestroyed()
          ? await dialog.showSaveDialog(win, dialogOptions)
          : await dialog.showSaveDialog(dialogOptions);

      if (result.canceled || !result.filePath) {
        return { ok: true, saved: false, canceled: true };
      }

      await fs.promises.writeFile(result.filePath, buffer);
      return { ok: true, saved: true, filePath: result.filePath };
    } catch (err) {
      console.error('[ipc:save-photo-png] Failed to save photo:', err);
      return {
        ok: false,
        saved: false,
        error: err instanceof Error ? err.message : 'Failed to write PNG file.',
      };
    }
  });

  ipcMain.handle('nb:open-external', async (event, rawUrl) => {
    if (!isTrustedIpcEvent(event)) {
      return { ok: false, error: 'Untrusted IPC sender origin.' };
    }
    if (!isAllowedExternalUrl(rawUrl)) {
      console.warn(`[security] Blocked nb:open-external for non-allowlisted URL: ${rawUrl}`);
      return { ok: false, error: 'External URL is not in the allowed project destinations.' };
    }
    try {
      await shell.openExternal(new URL(rawUrl).toString());
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to open external URL.',
      };
    }
  });
}

// Single-instance lock: focus existing window on second launch
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.show();
      mainWindow.focus();
    } else if (app.isReady()) {
      createMainWindow();
    }
  });

  app.whenReady().then(() => {
    configureSessionSecurity();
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
}
