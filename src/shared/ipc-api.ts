import type { Settings } from './settings';

export interface PtyCreateOptions {
  cwd: string;
  cols: number;
  rows: number;
}

export interface PtyExitInfo {
  exitCode: number;
  signal?: number;
}

export interface ProjectEntry {
  id: string;
  name: string;
  path: string;
  webUrl?: string;
}

export interface FsEntry {
  name: string;
  path: string;
  isDirectory: boolean;
}

export interface ClaudeInstallOption {
  id: string;
  label: string;
  command: string;
  installPath: string;
  description: string;
}

export interface CcTermApi {
  pty: {
    create(options: PtyCreateOptions): Promise<string>;
    write(id: string, data: string): void;
    resize(id: string, cols: number, rows: number): void;
    kill(id: string): void;
    ack(id: string, bytes: number): void;
    onData(cb: (id: string, data: string) => void): () => void;
    onExit(cb: (id: string, info: PtyExitInfo) => void): () => void;
  };
  projects: {
    list(): Promise<ProjectEntry[]>;
    add(path: string): Promise<ProjectEntry>;
    remove(id: string): Promise<void>;
    pickFolder(): Promise<string | null>;
    getRemoteUrl(path: string): Promise<string | null>;
    setWebUrl(id: string, url: string | null): Promise<ProjectEntry | null>;
  };
  fs: {
    readDir(path: string, showExcluded?: boolean): Promise<FsEntry[]>;
    readFile(path: string): Promise<string>;
    revealInExplorer(path: string): void;
  };
  clipboard: {
    readText(): Promise<string>;
    writeText(text: string): void;
  };
  config: {
    get<T>(key: string): Promise<T | undefined>;
    set(key: string, value: unknown): void;
  };
  settings: {
    get(): Promise<Settings>;
    set(patch: Partial<Settings>): void;
    onChange(cb: (settings: Settings) => void): () => void;
  };
  app: {
    onOpenPatchNotes(cb: () => void): () => void;
    openExternal(url: string): void;
    checkClaudeInstalled(): Promise<boolean>;
    getClaudeInstallOptions(): Promise<ClaudeInstallOption[]>;
  };
}

declare global {
  interface Window {
    api: CcTermApi;
  }
}
