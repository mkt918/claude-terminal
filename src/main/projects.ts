import { dialog, type BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import { store } from './store';
import type { ProjectEntry } from '../shared/ipc-api';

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

  async pickFolder(win: BrowserWindow): Promise<string | null> {
    const result = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  }
}
