import { spawnSync } from 'node:child_process';
import type { ShellPreference } from '../shared/settings';

function which(cmd: string): string | null {
  const finder = process.platform === 'win32' ? 'where' : 'which';
  const result = spawnSync(finder, [cmd], { encoding: 'utf8' });
  if (result.status !== 0) return null;
  const first = result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  return first ?? null;
}

export function resolveDefaultShell(preference: ShellPreference = 'auto'): string {
  if (process.platform === 'win32') {
    if (preference === 'pwsh') return which('pwsh.exe') ?? 'pwsh.exe';
    if (preference === 'powershell') return which('powershell.exe') ?? 'powershell.exe';
    return which('pwsh.exe') ?? which('powershell.exe') ?? 'powershell.exe';
  }
  return process.env.SHELL ?? '/bin/bash';
}

export function resolveClaudeCommand(): string | null {
  return which(process.platform === 'win32' ? 'claude.exe' : 'claude');
}

export function quoteForShell(path: string): string {
  return /\s/.test(path) ? `& "${path}"` : path;
}
