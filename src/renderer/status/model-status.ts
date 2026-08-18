import type { TabContent } from '../tabs/tab-bar';

interface SelectOption {
  value: string;
  label: string;
}

export interface ActiveClaudeTab {
  id: string;
  content: TabContent;
}

const MODEL_OPTIONS: SelectOption[] = [
  { value: 'opus', label: 'Opus 5' },
  { value: 'sonnet', label: 'Sonnet 5' },
  { value: 'haiku', label: 'Haiku 4.5' },
  { value: 'fable', label: 'Fable 5' }
];

const EFFORT_OPTIONS: SelectOption[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'xhigh', label: 'XHigh' },
  { value: 'max', label: 'Max' }
];

export class ModelStatus {
  readonly el: HTMLDivElement;
  private currentModelLabel: string | null = null;
  private currentEffortLabel: string | null = null;

  constructor(
    private readonly getActiveClaudeTab: () => ActiveClaudeTab | null,
    private readonly onTabLabelChange: (tabId: string, suffix: string | null) => void
  ) {
    this.el = document.createElement('div');
    this.el.className = 'model-status';
    this.el.title = 'アクティブな Claude タブのモデル・エフォートを切り替え（/model, /effort を送信）';

    this.el.appendChild(
      this.buildSelect('モデル', MODEL_OPTIONS, (value, label) => {
        this.currentModelLabel = label;
        this.send(`/model ${value}`);
      })
    );
    this.el.appendChild(
      this.buildSelect('エフォート', EFFORT_OPTIONS, (value, label) => {
        this.currentEffortLabel = label;
        this.send(`/effort ${value}`);
      })
    );
  }

  private buildSelect(
    placeholder: string,
    options: SelectOption[],
    onChange: (value: string, label: string) => void
  ): HTMLSelectElement {
    const select = document.createElement('select');
    select.className = 'model-status-select';

    const placeholderOpt = document.createElement('option');
    placeholderOpt.value = '';
    placeholderOpt.textContent = placeholder;
    placeholderOpt.selected = true;
    select.appendChild(placeholderOpt);

    for (const opt of options) {
      const optionEl = document.createElement('option');
      optionEl.value = opt.value;
      optionEl.textContent = opt.label;
      select.appendChild(optionEl);
    }

    select.addEventListener('change', () => {
      if (!select.value) return;
      const opt = options.find((o) => o.value === select.value);
      onChange(select.value, opt?.label ?? select.value);
    });

    return select;
  }

  private send(cmd: string): void {
    const tab = this.getActiveClaudeTab();
    if (!tab?.content.sendCommand) {
      window.alert('アクティブな Claude タブがありません。Claude タブを開いてから切り替えてください。');
      return;
    }
    tab.content.sendCommand(cmd);

    const parts = [this.currentModelLabel, this.currentEffortLabel].filter((v): v is string => Boolean(v));
    this.onTabLabelChange(tab.id, parts.length > 0 ? `(${parts.join('/')})` : null);
  }
}
