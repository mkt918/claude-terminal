import { app, dialog, type BrowserWindow } from 'electron';
// electron-updater は CommonJS モジュールで、パッケージ後の実行時（ESM の
// externalize import経由）は named export が正しく解決されないため、
// default import 経由で取り出す。
import electronUpdaterPkg from 'electron-updater';
const { autoUpdater } = electronUpdaterPkg;

export function setupAutoUpdater(win: BrowserWindow): void {
  // 開発時（未パッケージ）はチェックしない
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('update-downloaded', (info) => {
    const result = dialog.showMessageBoxSync(win, {
      type: 'info',
      title: 'アップデート',
      message: `新しいバージョン ${info.version} の準備ができました。`,
      detail: '再起動して適用しますか？',
      buttons: ['今すぐ再起動', '後で'],
      defaultId: 0,
      cancelId: 1
    });
    if (result === 0) autoUpdater.quitAndInstall();
  });

  autoUpdater.on('error', (err) => {
    console.error('[updater] error:', err.message);
  });

  autoUpdater.checkForUpdates().catch((err: unknown) => {
    console.error('[updater] check failed:', err instanceof Error ? err.message : err);
  });
}
