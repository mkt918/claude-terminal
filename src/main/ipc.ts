import { ipcMain, shell, clipboard, type BrowserWindow } from 'electron';
import { PtyManager } from './pty';
import { ProjectRegistry } from './projects';
import { readDirEntries, readFileText, assertRevealAllowed } from './fs-api';
import { store, type StoreSchema } from './store';
import { resolveClaudeCommand, getClaudeInstallOptions } from './shell';
import { IPC } from '../shared/ipc-channels';
import type { PtyCreateOptions } from '../shared/ipc-api';
import type { Settings } from '../shared/settings';

export function registerIpcHandlers(win: BrowserWindow): PtyManager {
  const ptyManager = new PtyManager(
    (id, data) => {
      if (!win.isDestroyed()) win.webContents.send(IPC.ptyData, id, data);
    },
    (id, info) => {
      if (!win.isDestroyed()) win.webContents.send(IPC.ptyExit, id, info);
    }
  );

  ipcMain.handle(IPC.ptyCreate, (_event, options: PtyCreateOptions) => ptyManager.create(options));
  ipcMain.on(IPC.ptyWrite, (_event, id: string, data: string) => ptyManager.write(id, data));
  ipcMain.on(IPC.ptyResize, (_event, id: string, cols: number, rows: number) =>
    ptyManager.resize(id, cols, rows)
  );
  ipcMain.on(IPC.ptyKill, (_event, id: string) => ptyManager.kill(id));
  ipcMain.on(IPC.ptyAck, (_event, id: string, bytes: number) => ptyManager.ack(id, bytes));

  const projects = new ProjectRegistry();
  ipcMain.handle(IPC.projectsList, () => projects.list());
  ipcMain.handle(IPC.projectsAdd, (_event, path: string) => projects.add(path));
  ipcMain.handle(IPC.projectsRemove, (_event, id: string) => projects.remove(id));
  ipcMain.handle(IPC.projectsPickFolder, () => projects.pickFolder(win));
  ipcMain.handle(IPC.projectsGetRemoteUrl, (_event, path: string) => projects.getRemoteUrl(path));
  ipcMain.handle(IPC.projectsSetWebUrl, (_event, id: string, url: string | null) => projects.setWebUrl(id, url));

  ipcMain.handle(IPC.fsReadDir, (_event, path: string, showExcluded?: boolean) =>
    readDirEntries(path, showExcluded)
  );
  ipcMain.handle(IPC.fsReadFile, (_event, path: string) => readFileText(path));
  ipcMain.on(IPC.fsRevealInExplorer, (_event, path: string) => {
    assertRevealAllowed(path);
    shell.showItemInFolder(path);
  });

  ipcMain.handle(IPC.clipboardReadText, () => clipboard.readText());
  ipcMain.on(IPC.clipboardWriteText, (_event, text: string) => clipboard.writeText(text));

  ipcMain.handle(IPC.configGet, (_event, key: keyof StoreSchema) => store.get(key));
  ipcMain.on(IPC.configSet, (_event, key: keyof StoreSchema, value: StoreSchema[keyof StoreSchema]) =>
    store.set(key, value)
  );

  ipcMain.handle(IPC.settingsGet, () => store.get('settings'));
  ipcMain.on(IPC.settingsSet, (_event, patch: Partial<Settings>) => {
    const merged = { ...store.get('settings'), ...patch };
    store.set('settings', merged);
    if (!win.isDestroyed()) win.webContents.send(IPC.settingsChanged, merged);
  });

  ipcMain.on(IPC.appOpenExternal, (_event, url: string) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });

  ipcMain.handle(IPC.appCheckClaudeInstalled, () => Boolean(resolveClaudeCommand()));
  ipcMain.handle(IPC.appGetClaudeInstallOptions, () => getClaudeInstallOptions());

  return ptyManager;
}
