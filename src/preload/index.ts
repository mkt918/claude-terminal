import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc-channels';
import type { CcTermApi, PtyCreateOptions, PtyExitInfo } from '../shared/ipc-api';
import type { Settings } from '../shared/settings';

const api: CcTermApi = {
  pty: {
    create: (options: PtyCreateOptions) => ipcRenderer.invoke(IPC.ptyCreate, options),
    write: (id, data) => ipcRenderer.send(IPC.ptyWrite, id, data),
    resize: (id, cols, rows) => ipcRenderer.send(IPC.ptyResize, id, cols, rows),
    kill: (id) => ipcRenderer.send(IPC.ptyKill, id),
    ack: (id, bytes) => ipcRenderer.send(IPC.ptyAck, id, bytes),
    onData: (cb) => {
      const listener = (_event: Electron.IpcRendererEvent, id: string, data: string) => cb(id, data);
      ipcRenderer.on(IPC.ptyData, listener);
      return () => ipcRenderer.removeListener(IPC.ptyData, listener);
    },
    onExit: (cb) => {
      const listener = (_event: Electron.IpcRendererEvent, id: string, info: PtyExitInfo) => cb(id, info);
      ipcRenderer.on(IPC.ptyExit, listener);
      return () => ipcRenderer.removeListener(IPC.ptyExit, listener);
    }
  },
  projects: {
    list: () => ipcRenderer.invoke(IPC.projectsList),
    add: (path) => ipcRenderer.invoke(IPC.projectsAdd, path),
    remove: (id) => ipcRenderer.invoke(IPC.projectsRemove, id),
    pickFolder: () => ipcRenderer.invoke(IPC.projectsPickFolder),
    getRemoteUrl: (path) => ipcRenderer.invoke(IPC.projectsGetRemoteUrl, path),
    setWebUrl: (id, url) => ipcRenderer.invoke(IPC.projectsSetWebUrl, id, url)
  },
  fs: {
    readDir: (path, showExcluded) => ipcRenderer.invoke(IPC.fsReadDir, path, showExcluded),
    readFile: (path) => ipcRenderer.invoke(IPC.fsReadFile, path),
    revealInExplorer: (path) => ipcRenderer.send(IPC.fsRevealInExplorer, path)
  },
  clipboard: {
    readText: () => ipcRenderer.invoke(IPC.clipboardReadText),
    writeText: (text) => ipcRenderer.send(IPC.clipboardWriteText, text)
  },
  config: {
    get: (key) => ipcRenderer.invoke(IPC.configGet, key),
    set: (key, value) => ipcRenderer.send(IPC.configSet, key, value)
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    set: (patch) => ipcRenderer.send(IPC.settingsSet, patch),
    onChange: (cb) => {
      const listener = (_event: Electron.IpcRendererEvent, settings: Settings) => cb(settings);
      ipcRenderer.on(IPC.settingsChanged, listener);
      return () => ipcRenderer.removeListener(IPC.settingsChanged, listener);
    }
  },
  app: {
    onOpenPatchNotes: (cb) => {
      const listener = () => cb();
      ipcRenderer.on(IPC.appOpenPatchNotes, listener);
      return () => ipcRenderer.removeListener(IPC.appOpenPatchNotes, listener);
    },
    openExternal: (url) => ipcRenderer.send(IPC.appOpenExternal, url),
    checkClaudeInstalled: () => ipcRenderer.invoke(IPC.appCheckClaudeInstalled),
    getClaudeInstallOptions: () => ipcRenderer.invoke(IPC.appGetClaudeInstallOptions)
  }
};

contextBridge.exposeInMainWorld('api', api);
