import { readdir, readFile, stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { store } from './store';
import type { FsEntry } from '../shared/ipc-api';

const MAX_FILE_SIZE = 1024 * 1024;
const DEFAULT_EXCLUDES = new Set(['node_modules', '.git', 'dist', '.next', '__pycache__']);

class AccessDeniedError extends Error {
  constructor(path: string) {
    super(`許可されていないパスです: ${path}`);
  }
}

function isWithinRegisteredProject(target: string): boolean {
  const resolvedTarget = resolve(target);
  return store.get('projects').some((p) => {
    const root = resolve(p.path);
    return resolvedTarget === root || resolvedTarget.startsWith(root + sep);
  });
}

function assertAllowed(path: string): void {
  if (!isWithinRegisteredProject(path)) throw new AccessDeniedError(path);
}

export async function readDirEntries(path: string, showExcluded = false): Promise<FsEntry[]> {
  assertAllowed(path);
  const entries = await readdir(path, { withFileTypes: true });
  return entries
    .filter((e) => showExcluded || !DEFAULT_EXCLUDES.has(e.name))
    .map((e) => ({
      name: e.name,
      path: resolve(path, e.name),
      isDirectory: e.isDirectory()
    }))
    .sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name, 'ja');
    });
}

function isProbablyText(buffer: Buffer): boolean {
  const len = Math.min(buffer.length, 8000);
  for (let i = 0; i < len; i++) {
    if (buffer[i] === 0) return false;
  }
  return true;
}

export async function readFileText(path: string): Promise<string> {
  assertAllowed(path);
  const info = await stat(path);
  if (!info.isFile()) throw new Error('ファイルではありません');
  if (info.size > MAX_FILE_SIZE) throw new Error('ファイルサイズが上限(1MB)を超えています');
  const buffer = await readFile(path);
  if (!isProbablyText(buffer)) throw new Error('バイナリファイルはプレビューできません');
  return buffer.toString('utf8');
}

export function assertRevealAllowed(path: string): void {
  assertAllowed(path);
}
