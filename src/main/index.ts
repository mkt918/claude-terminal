import { app, BrowserWindow, shell, Menu } from 'electron';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerIpcHandlers } from './ipc';
import { setupAutoUpdater } from './updater';
import { IPC } from '../shared/ipc-channels';
import type { PtyManager } from './pty';

const dirname = fileURLToPath(new URL('.', import.meta.url));

// package.json の "name" は npm パッケージ名（小文字ケバブ）にしているため、
// 表示名・userData フォルダ名は明示的にここで指定する。
// setName() だけでは userData パスは変わらない（Electron がアプリ起動の
// ごく初期に package.json の name からパスを解決済みのため）ので setPath も併用する。
app.setName('ClaudeTerminal');
app.setPath('userData', join(app.getPath('appData'), 'ClaudeTerminal'));

let ptyManager: PtyManager | null = null;

function buildMenu(win: BrowserWindow): Menu {
  return Menu.buildFromTemplate([
    {
      label: '表示',
      submenu: [
        { role: 'reload', label: '再読み込み' },
        { role: 'toggleDevTools', label: '開発者ツール' },
        { type: 'separator' },
        { role: 'resetZoom', label: '実際のサイズ' },
        { role: 'zoomIn', label: '拡大' },
        { role: 'zoomOut', label: '縮小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全画面表示' }
      ]
    },
    {
      label: 'ヘルプ',
      submenu: [
        {
          label: 'パッチノート',
          click: () => win.webContents.send(IPC.appOpenPatchNotes)
        }
      ]
    }
  ]);
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      preload: join(dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.once('ready-to-show', () => win.show());

  Menu.setApplicationMenu(buildMenu(win));

  ptyManager = registerIpcHandlers(win);
  setupAutoUpdater(win);

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) {
      event.preventDefault();
    }
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    win.loadFile(join(dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  ptyManager?.killAll();
});
