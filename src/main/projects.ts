import { dialog, type BrowserWindow } from 'electron';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import { store } from './store';
import type { ProjectEntry } from '../shared/ipc-api';

function normalizeRemoteUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const httpsMatch = trimmed.match(/^https?:\/\/(.+?)(\.git)?\/?$/);
  if (httpsMatch) return `https://${httpsMatch[1]}`;

  const scpMatch = trimmed.match(/^[\w-]+@([^:]+):(.+?)(\.git)?\/?$/);
  if (scpMatch) return `https://${scpMatch[1]}/${scpMatch[2]}`;

  const sshMatch = trimmed.match(/^ssh:\/\/[\w-]+@([^/]+)\/(.+?)(\.git)?\/?$/);
  if (sshMatch) return `https://${sshMatch[1]}/${sshMatch[2]}`;

  return null;
}

export class ProjectRegistry {
  list(): ProjectEntry[] {
    return store.get('projects');
  }

  add(path: string): ProjectEntry {
    const existing = this.list().find((p) => p.path === path);
    if (existing) return existing;
    const entry: ProjectEntry = { id: randomUUID(), name: basename(path), path };
    store.set('projects', [...this.list(), entry]);
    return entry;
  }

  remove(id: string): void {
    store.set(
      'projects',
      this.list().filter((p) => p.id !== id)
    );
  }

  setWebUrl(id: string, url: string | null): ProjectEntry | null {
    const list = this.list();
    const index = list.findIndex((p) => p.id === id);
    if (index === -1) return null;
    const updated: ProjectEntry = { ...list[index], webUrl: url ?? undefined };
    const next = [...list];
    next[index] = updated;
    store.set('projects', next);
    return updated;
  }

  getRemoteUrl(path: string): string | null {
    const result = spawnSync('git', ['-C', path, 'remote', 'get-url', 'origin'], { encoding: 'utf8' });
    if (result.status !== 0) return null;
    return normalizeRemoteUrl(result.stdout);
  }

  async pickFolder(win: BrowserWindow): Promise<string | null> {
    const result = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  }
}
