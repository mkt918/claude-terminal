import type { Settings } from '../../shared/settings';

let cached: Promise<Settings> | null = null;

export function getSettings(): Promise<Settings> {
  if (!cached) cached = window.api.settings.get();
  return cached;
}

export function onSettingsChange(cb: (settings: Settings) => void): () => void {
  return window.api.settings.onChange((settings) => {
    cached = Promise.resolve(settings);
    cb(settings);
  });
}
