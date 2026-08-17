import * as pty from 'node-pty';
import type { IPty } from 'node-pty';
import { randomUUID } from 'node:crypto';
import { resolveClaudeCommand, resolveDefaultShell, quoteForShell } from './shell';
import { store } from './store';
import type { PtyCreateOptions, PtyExitInfo } from '../shared/ipc-api';

const FLUSH_INTERVAL_MS = 8;
const FLUSH_BYTE_THRESHOLD = 16 * 1024;
const PAUSE_WATERMARK = 256 * 1024;
const RESUME_WATERMARK = 64 * 1024;
const CLAUDE_LAUNCH_DELAY_MS = 300;

interface Session {
  id: string;
  pty: IPty;
  buffer: string[];
  bufferedBytes: number;
  flushTimer: NodeJS.Timeout | null;
  pendingBytes: number;
  paused: boolean;
}

type DataSender = (id: string, data: string) => void;
type ExitSender = (id: string, info: PtyExitInfo) => void;

export class PtyManager {
  private sessions = new Map<string, Session>();

  constructor(
    private readonly sendData: DataSender,
    private readonly sendExit: ExitSender
  ) {}

  create(options: PtyCreateOptions): string {
    const id = randomUUID();
    const shell = resolveDefaultShell(store.get('settings').defaultShell);

    const env: NodeJS.ProcessEnv = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    env.TERM = 'xterm-256color';
    env.COLORTERM = 'truecolor';

    const ptyProcess = pty.spawn(shell, [], {
      name: 'xterm-256color',
      cols: options.cols,
      rows: options.rows,
      cwd: options.cwd || process.cwd(),
      env,
      useConpty: true
    });

    const session: Session = {
      id,
      pty: ptyProcess,
      buffer: [],
      bufferedBytes: 0,
      flushTimer: null,
      pendingBytes: 0,
      paused: false
    };
    this.sessions.set(id, session);

    ptyProcess.onData((data) => this.handleData(session, data));
    ptyProcess.onExit(({ exitCode, signal }) => {
      this.flush(session);
      this.sessions.delete(id);
      this.sendExit(id, { exitCode, signal });
    });

    if (options.kind === 'claude') {
      const claudeCmd = resolveClaudeCommand();
      if (claudeCmd) {
        setTimeout(() => ptyProcess.write(`${quoteForShell(claudeCmd)}\r`), CLAUDE_LAUNCH_DELAY_MS);
      }
    }

    return id;
  }

  write(id: string, data: string): void {
    this.sessions.get(id)?.pty.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    if (cols <= 0 || rows <= 0) return;
    this.sessions.get(id)?.pty.resize(cols, rows);
  }

  kill(id: string): void {
    const session = this.sessions.get(id);
    if (!session) return;
    if (session.flushTimer) clearTimeout(session.flushTimer);
    try {
      session.pty.kill();
    } catch {
      // 既に終了している
    }
    this.sessions.delete(id);
  }

  ack(id: string, bytes: number): void {
    const session = this.sessions.get(id);
    if (!session) return;
    session.pendingBytes = Math.max(0, session.pendingBytes - bytes);
    if (session.paused && session.pendingBytes < RESUME_WATERMARK) {
      session.paused = false;
      session.pty.resume();
    }
  }

  killAll(): void {
    for (const session of this.sessions.values()) {
      if (session.flushTimer) clearTimeout(session.flushTimer);
      try {
        session.pty.kill();
      } catch {
        // 既に終了している
      }
    }
    this.sessions.clear();
  }

  private handleData(session: Session, data: string): void {
    session.buffer.push(data);
    session.bufferedBytes += Buffer.byteLength(data);

    if (session.bufferedBytes >= FLUSH_BYTE_THRESHOLD) {
      this.flush(session);
      return;
    }

    if (!session.flushTimer) {
      session.flushTimer = setTimeout(() => this.flush(session), FLUSH_INTERVAL_MS);
    }
  }

  private flush(session: Session): void {
    if (session.flushTimer) {
      clearTimeout(session.flushTimer);
      session.flushTimer = null;
    }
    if (session.buffer.length === 0) return;

    const chunk = session.buffer.join('');
    session.buffer = [];
    session.bufferedBytes = 0;

    session.pendingBytes += Buffer.byteLength(chunk);
    this.sendData(session.id, chunk);

    if (!session.paused && session.pendingBytes > PAUSE_WATERMARK) {
      session.paused = true;
      session.pty.pause();
    }
  }
}
