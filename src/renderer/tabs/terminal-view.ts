import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { WebglAddon } from '@xterm/addon-webgl';
import '@xterm/xterm/css/xterm.css';
import type { PtyKind } from '../../shared/ipc-api';
import type { TabCommand, LayoutMode } from './tab-bar';
import type { Settings } from '../../shared/settings';
import { DEFAULT_SETTINGS, THEME_PRESETS } from '../../shared/settings';
import { getSettings, onSettingsChange } from '../settings/settings-store';
import type { UsageAlert } from '../status/usage-status';

export interface TerminalViewOptions {
  cwd: string;
  kind: PtyKind;
  onTabCommand?: (command: TabCommand) => void;
  onUsageAlert?: (alert: UsageAlert) => void;
}

const RESIZE_DEBOUNCE_MS = 50;

// Claude Code CLI が実際に出力するレート制限/利用上限メッセージのパターン。
// Claude Code 自体に使用量を外部から問い合わせるAPIが無いため、この検知が唯一の
// プロアクティブな手がかりになる（詳細は #7 の調査結果を参照）。
const USAGE_ALERT_PATTERNS: { level: UsageAlert['level']; re: RegExp; message: string }[] = [
  { level: 'limit', re: /spend limit reached/i, message: '利用上限（spend limit）に達しました' },
  { level: 'warning', re: /Request rejected \(429\)/i, message: 'レート制限(429)が発生しました' }
];

// Ctrl+Alt+数字 でレイアウトを切り替える（Ctrl+数字 はタブ直接切替に使用済みのため Alt で区別）
const LAYOUT_SHORTCUTS: Record<string, LayoutMode> = {
  '1': 'single',
  '2': 'split-2h',
  '3': 'split-2v',
  '4': 'split-4'
};

export class TerminalView {
  readonly el: HTMLDivElement;
  private readonly term: Terminal;
  private readonly fitAddon = new FitAddon();
  private readonly resizeObserver: ResizeObserver;
  private ptyId: string | null = null;
  private disposeData: (() => void) | null = null;
  private disposeExit: (() => void) | null = null;
  private resizeTimer: number | null = null;
  private alive = false;
  private disposeSettings: (() => void) | null = null;

  constructor(private readonly options: TerminalViewOptions) {
    this.el = document.createElement('div');
    this.el.className = 'terminal-view';

    this.term = new Terminal({ allowProposedApi: true });
    applySettings(this.term, DEFAULT_SETTINGS);

    this.term.loadAddon(this.fitAddon);
    this.term.loadAddon(new Unicode11Addon());
    this.term.unicode.activeVersion = '11';

    this.term.open(this.el);

    try {
      this.term.loadAddon(new WebglAddon());
    } catch {
      // WebGL が使えない環境では canvas レンダラーにフォールバックする
    }

    this.term.onData((data) => {
      if (this.ptyId) window.api.pty.write(this.ptyId, data);
    });

    this.term.onBell(() => void this.handleBell());

    this.term.attachCustomKeyEventHandler((event) => this.handleKeyEvent(event));

    this.el.addEventListener('dragover', (event) => event.preventDefault());
    this.el.addEventListener('drop', (event) => this.handleDrop(event));

    this.resizeObserver = new ResizeObserver(() => this.scheduleFit());
    this.resizeObserver.observe(this.el);
  }

  async start(): Promise<void> {
    const settings = await getSettings();
    applySettings(this.term, settings);
    this.disposeSettings = onSettingsChange((next) => {
      applySettings(this.term, next);
      this.scheduleFit(true);
    });

    this.fitAddon.fit();
    this.ptyId = await window.api.pty.create({
      cwd: this.options.cwd,
      kind: this.options.kind,
      cols: this.term.cols,
      rows: this.term.rows
    });
    this.alive = true;

    this.disposeData = window.api.pty.onData((id, data) => {
      if (id !== this.ptyId) return;
      if (this.options.kind === 'claude') this.scanForUsageAlert(data);
      // ack は UTF-16 コード単位長で近似する（メイン側の watermark は目安の閾値でしかない）
      this.term.write(data, () => {
        if (this.ptyId) window.api.pty.ack(this.ptyId, data.length);
      });
    });

    this.disposeExit = window.api.pty.onExit((id) => {
      if (id !== this.ptyId) return;
      this.alive = false;
      this.term.write('\r\n[プロセスが終了しました]\r\n');
    });
  }

  activate(): void {
    this.scheduleFit(true);
    this.term.focus();
  }

  isAlive(): boolean {
    return this.alive;
  }

  sendCommand(cmd: string): void {
    if (this.ptyId) window.api.pty.write(this.ptyId, `${cmd}\r`);
  }

  getScreenText(): string {
    const buffer = this.term.buffer.active;
    const lines: string[] = [];
    for (let i = 0; i < buffer.length; i++) {
      const line = buffer.getLine(i);
      if (line) lines.push(line.translateToString(true));
    }
    return lines.join('\n');
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    if (this.resizeTimer) window.clearTimeout(this.resizeTimer);
    this.disposeData?.();
    this.disposeExit?.();
    this.disposeSettings?.();
    if (this.ptyId) window.api.pty.kill(this.ptyId);
    this.alive = false;
    this.term.dispose();
  }

  private scheduleFit(immediate = false): void {
    if (this.resizeTimer) window.clearTimeout(this.resizeTimer);
    const run = (): void => {
      this.resizeTimer = null;
      if (this.el.clientWidth === 0 || this.el.clientHeight === 0) return;
      this.fitAddon.fit();
      if (this.ptyId) window.api.pty.resize(this.ptyId, this.term.cols, this.term.rows);
    };
    if (immediate) {
      run();
    } else {
      this.resizeTimer = window.setTimeout(run, RESIZE_DEBOUNCE_MS);
    }
  }

  private handleKeyEvent(event: KeyboardEvent): boolean {
    if (event.type !== 'keydown') return true;
    // IME変換中（確定のEnterを含む）はxtermの生キー→pty送信をスキップし、
    // CompositionHelperのcompositionend経路に確定文字列の送信を完全に委ねる。
    // ここで true を返すと、変換確定のEnterがそのまま ^M として pty に二重送信され、
    // 確定前に改行が飛んで入力中の文字列が消えたように見える。
    if (event.isComposing || event.keyCode === 229) return false;
    const ctrl = event.ctrlKey;
    const shift = event.shiftKey;
    const key = event.key.toLowerCase();

    if (ctrl && shift && key === 't') {
      this.options.onTabCommand?.({ type: 'new-tab' });
      return false;
    }
    if (ctrl && shift && key === 'w') {
      this.options.onTabCommand?.({ type: 'close-tab' });
      return false;
    }
    if (ctrl && event.key === 'Tab') {
      this.options.onTabCommand?.({ type: shift ? 'prev-tab' : 'next-tab' });
      return false;
    }
    if (ctrl && event.altKey && event.key in LAYOUT_SHORTCUTS) {
      this.options.onTabCommand?.({ type: 'set-layout', layout: LAYOUT_SHORTCUTS[event.key] });
      return false;
    }
    if (ctrl && !shift && !event.altKey && /^[1-9]$/.test(event.key)) {
      this.options.onTabCommand?.({ type: 'goto-tab', index: Number(event.key) - 1 });
      return false;
    }
    if (ctrl && !shift && key === 'c') {
      if (this.term.hasSelection()) {
        window.api.clipboard.writeText(this.term.getSelection());
        return false;
      }
      return true;
    }
    if (ctrl && key === 'v') {
      void this.pasteFromClipboard();
      return false;
    }

    return true;
  }

  private async scanForUsageAlert(data: string): Promise<void> {
    for (const pattern of USAGE_ALERT_PATTERNS) {
      if (!pattern.re.test(data)) continue;
      const alert: UsageAlert = { level: pattern.level, message: pattern.message, at: new Date() };
      this.options.onUsageAlert?.(alert);

      const settings = await getSettings();
      if (settings.bellNotification) {
        new Notification('ClaudeTerminal — 使用量に関する警告', { body: pattern.message });
      }
      return;
    }
  }

  private async handleBell(): Promise<void> {
    const settings = await getSettings();
    if (!settings.bellNotification) return;
    // このタブが表示中かつウィンドウがフォーカスされている間は、既に見えているので通知不要
    if (this.el.style.display !== 'none' && document.hasFocus()) return;
    const kindLabel = this.options.kind === 'claude' ? 'Claude' : 'シェル';
    new Notification(`ClaudeTerminal — ${kindLabel}`, { body: '通知（ベル）を受信しました' });
  }

  private async pasteFromClipboard(): Promise<void> {
    const text = await window.api.clipboard.readText();
    if (text && this.ptyId) window.api.pty.write(this.ptyId, text);
  }

  private handleDrop(event: DragEvent): void {
    event.preventDefault();
    if (!this.ptyId || !event.dataTransfer) return;
    const paths = Array.from(event.dataTransfer.files)
      .map((file) => (file as File & { path?: string }).path)
      .filter((path): path is string => Boolean(path));
    if (paths.length === 0) return;
    const text = paths.map((p) => (/\s/.test(p) ? `"${p}"` : p)).join(' ');
    window.api.pty.write(this.ptyId, text);
  }
}

function applySettings(term: Terminal, settings: Settings): void {
  const colors = THEME_PRESETS[settings.theme];
  term.options.fontSize = settings.fontSize;
  term.options.fontFamily = settings.fontFamily;
  term.options.cursorStyle = settings.cursorStyle;
  term.options.cursorBlink = settings.cursorBlink;
  term.options.scrollback = settings.scrollback;
  term.options.theme = {
    background: colors.background,
    foreground: colors.foreground,
    cursor: colors.cursor,
    cursorAccent: colors.background
  };
}
