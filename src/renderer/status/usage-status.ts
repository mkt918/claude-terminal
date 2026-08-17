import type { TabContent } from '../tabs/tab-bar';

export type UsageAlertLevel = 'warning' | 'limit';

export interface UsageAlert {
  level: UsageAlertLevel;
  message: string;
  at: Date;
}

interface ParsedUsage {
  sessionPercent: number | null;
  sessionReset: string | null;
  weekPercent: number | null;
  weekReset: string | null;
}

const REFRESH_WAIT_MS = 1200;
const WARN_THRESHOLD = 80;
const DANGER_THRESHOLD = 95;

function formatTime(d: Date): string {
  return d.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function parseUsageSnapshot(text: string): ParsedUsage {
  const session = text.match(/Current session[\s\S]{0,200}?(\d+)%\s*used[\s\S]{0,80}?Resets ([^\n]+)/);
  const week = text.match(/Current week[\s\S]{0,200}?(\d+)%\s*used[\s\S]{0,80}?Resets ([^\n]+)/);
  return {
    sessionPercent: session ? Number(session[1]) : null,
    sessionReset: session ? session[2].trim() : null,
    weekPercent: week ? Number(week[1]) : null,
    weekReset: week ? week[2].trim() : null
  };
}

function gaugeLevelClass(percent: number): string {
  if (percent >= DANGER_THRESHOLD) return 'usage-gauge-danger';
  if (percent >= WARN_THRESHOLD) return 'usage-gauge-warning';
  return 'usage-gauge-ok';
}

export class UsageStatus {
  readonly el: HTMLDivElement;
  private readonly gaugesEl: HTMLDivElement;
  private readonly popover: HTMLDivElement;
  private lastAlert: UsageAlert | null = null;
  private lastSnapshot: { text: string; at: Date; parsed: ParsedUsage } | null = null;
  private refreshing = false;

  constructor(private readonly getActiveClaudeTab: () => TabContent | null) {
    this.el = document.createElement('div');
    this.el.className = 'usage-status';

    this.gaugesEl = document.createElement('div');
    this.gaugesEl.className = 'usage-gauges';
    this.gaugesEl.title = 'クリックで詳細を表示';
    this.gaugesEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.togglePopover();
    });
    this.el.appendChild(this.gaugesEl);

    const refreshBtn = document.createElement('button');
    refreshBtn.className = 'usage-refresh-btn';
    refreshBtn.textContent = '⟳';
    refreshBtn.title = '使用量を更新（アクティブな Claude タブで /usage を実行）';
    refreshBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      void this.refresh();
    });
    this.el.appendChild(refreshBtn);

    this.popover = document.createElement('div');
    this.popover.className = 'usage-popover';
    this.popover.style.display = 'none';
    this.popover.addEventListener('click', (event) => event.stopPropagation());
    this.el.appendChild(this.popover);

    document.addEventListener('click', () => this.closePopover());

    this.renderGauges();
    this.renderPopover();
  }

  reportAlert(alert: UsageAlert): void {
    this.lastAlert = alert;
    this.renderGauges();
    this.renderPopover();
  }

  private togglePopover(): void {
    const willOpen = this.popover.style.display === 'none';
    this.popover.style.display = willOpen ? 'block' : 'none';
    if (willOpen) this.renderPopover();
  }

  private closePopover(): void {
    this.popover.style.display = 'none';
  }

  private dismissAlert(): void {
    this.lastAlert = null;
    this.renderGauges();
    this.renderPopover();
  }

  private async refresh(): Promise<void> {
    const tab = this.getActiveClaudeTab();
    if (!tab?.sendCommand || !tab.getScreenText) {
      this.lastSnapshot = {
        text: 'アクティブな Claude タブがありません。Claude タブを開いて再度お試しください。',
        at: new Date(),
        parsed: { sessionPercent: null, sessionReset: null, weekPercent: null, weekReset: null }
      };
      this.renderGauges();
      this.renderPopover();
      return;
    }

    this.refreshing = true;
    this.renderGauges();

    tab.sendCommand('/usage');
    await new Promise((resolve) => setTimeout(resolve, REFRESH_WAIT_MS));
    const text = tab.getScreenText();
    this.lastSnapshot = { text, at: new Date(), parsed: parseUsageSnapshot(text) };
    this.refreshing = false;
    this.renderGauges();
    this.renderPopover();
  }

  private renderGauges(): void {
    this.gaugesEl.replaceChildren();

    if (this.lastAlert) {
      const badge = document.createElement('span');
      badge.className =
        'usage-mini-alert ' +
        (this.lastAlert.level === 'limit' ? 'usage-mini-alert-limit' : 'usage-mini-alert-warning');
      badge.textContent = '⚠';
      badge.title = this.lastAlert.message;
      this.gaugesEl.appendChild(badge);
    }

    const parsed = this.lastSnapshot?.parsed;
    if (!parsed || (parsed.sessionPercent === null && parsed.weekPercent === null)) {
      const placeholder = document.createElement('span');
      placeholder.className = 'usage-mini-placeholder';
      placeholder.textContent = this.refreshing ? '更新中…' : '使用量: 未確認';
      this.gaugesEl.appendChild(placeholder);
      return;
    }

    if (parsed.sessionPercent !== null) {
      this.gaugesEl.appendChild(this.miniGauge('セッション', parsed.sessionPercent, parsed.sessionReset));
    }
    if (parsed.weekPercent !== null) {
      this.gaugesEl.appendChild(this.miniGauge('週次', parsed.weekPercent, parsed.weekReset));
    }
  }

  private miniGauge(label: string, percent: number, reset: string | null): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'usage-mini-gauge';
    wrap.title = reset ? `${label}: ${percent}% 使用 (Resets ${reset})` : `${label}: ${percent}% 使用`;

    const bar = document.createElement('span');
    bar.className = 'usage-mini-bar';
    const fill = document.createElement('span');
    fill.className = 'usage-mini-bar-fill ' + gaugeLevelClass(percent);
    fill.style.width = `${Math.min(100, percent)}%`;
    bar.appendChild(fill);
    wrap.appendChild(bar);

    const text = document.createElement('span');
    text.className = 'usage-mini-text';
    text.textContent = `${label} ${percent}%`;
    wrap.appendChild(text);

    return wrap;
  }

  private renderPopover(): void {
    this.popover.replaceChildren();

    const note = document.createElement('div');
    note.className = 'usage-note';
    note.textContent =
      'Claude Code に使用量を外部から取得するAPIが無いため、正確な数値は「⟳」実行時点のスナップショットです。';
    this.popover.appendChild(note);

    if (this.lastAlert) {
      const alertBox = document.createElement('div');
      alertBox.className = 'usage-alert-box';

      const text = document.createElement('span');
      text.textContent = `[${formatTime(this.lastAlert.at)}] ${this.lastAlert.message}`;
      alertBox.appendChild(text);

      const dismiss = document.createElement('span');
      dismiss.className = 'usage-alert-dismiss';
      dismiss.textContent = '×';
      dismiss.addEventListener('click', (event) => {
        event.stopPropagation();
        this.dismissAlert();
      });
      alertBox.appendChild(dismiss);

      this.popover.appendChild(alertBox);
    }

    const header = document.createElement('div');
    header.className = 'usage-popover-header';
    header.textContent = this.lastSnapshot
      ? `最終確認: ${formatTime(this.lastSnapshot.at)}`
      : '未確認（左の ⟳ ボタンで更新してください）';
    this.popover.appendChild(header);

    if (this.lastSnapshot) {
      const pre = document.createElement('pre');
      pre.className = 'usage-snapshot';
      pre.textContent = this.lastSnapshot.text;
      this.popover.appendChild(pre);
    }
  }
}
