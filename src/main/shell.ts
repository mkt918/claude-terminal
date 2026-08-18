import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { ShellPreference } from '../shared/settings';
import type { ClaudeInstallOption } from '../shared/ipc-api';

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

/** インストール先パスを明示した上で選択させるための、Claude Code CLI のインストール方法一覧。 */
export function getClaudeInstallOptions(): ClaudeInstallOption[] {
  const home = homedir();
  const options: ClaudeInstallOption[] = [];

  if (process.platform === 'win32') {
    options.push({
      id: 'native',
      label: 'ネイティブインストーラー（推奨）',
      command: 'irm https://claude.ai/install.ps1 | iex',
      installPath: join(home, '.local', 'bin', 'claude.exe'),
      description: 'Node.js は不要です。公式 PowerShell スクリプトを実行し、PATH にも自動で追加されます。'
    });
  } else {
    options.push({
      id: 'native',
      label: 'ネイティブインストーラー（推奨）',
      command: 'curl -fsSL https://claude.ai/install.sh | bash',
      installPath: join(home, '.local', 'bin', 'claude'),
      description: 'Node.js は不要です。公式シェルスクリプトを実行し、PATH にも自動で追加されます。'
    });
  }

  const npmPrefix = which(process.platform === 'win32' ? 'npm.cmd' : 'npm')
    ? spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['config', 'get', 'prefix'], {
        encoding: 'utf8'
      })
    : null;

  if (npmPrefix && npmPrefix.status === 0) {
    const prefix = npmPrefix.stdout.trim();
    const npmInstallPath =
      process.platform === 'win32' ? join(prefix, 'claude.cmd') : join(prefix, 'bin', 'claude');
    options.push({
      id: 'npm',
      label: 'npm でインストール',
      command: 'npm install -g @anthropic-ai/claude-code',
      installPath: npmInstallPath,
      description: `既存の Node.js / npm を使用します（npm のグローバルインストール先: ${prefix}）。`
    });
  }

  return options;
}
