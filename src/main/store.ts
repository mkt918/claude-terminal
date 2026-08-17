import Store from 'electron-store';
import type { ProjectEntry } from '../shared/ipc-api';
import { DEFAULT_SETTINGS, type Settings } from '../shared/settings';

export interface StoreSchema {
  projects: ProjectEntry[];
  lastProjectId: string | null;
  sidebarWidth: number;
  projectListHeight: number;
  settings: Settings;
}

export const store = new Store<StoreSchema>({
  defaults: {
    projects: [],
    lastProjectId: null,
    sidebarWidth: 260,
    projectListHeight: 240,
    settings: DEFAULT_SETTINGS
  }
});
