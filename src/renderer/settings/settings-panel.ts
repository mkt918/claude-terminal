import type { Settings, ThemeName, CursorStyle, ShellPreference } from '../../shared/settings';
import { THEME_PRESETS, THEME_LABELS, FONT_FAMILY_PRESETS, DEFAULT_SETTINGS } from '../../shared/settings';
import { getSettings } from './settings-store';

interface SelectOption {
  value: string;
  label: string;
}

export class SettingsPanel {
  readonly el: HTMLDivElement;
  private readonly dialog: HTMLDivElement;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'settings-overlay';
    this.el.style.display = 'none';
    this.el.addEventListener('click', (event) => {
      if (event.target === this.el) this.close();
    });

    this.dialog = document.createElement('div');
    this.dialog.className = 'settings-dialog';
    this.el.appendChild(this.dialog);
  }

  async open(): Promise<void> {
    const settings = await getSettings();
    this.render(settings);
    this.el.style.display = 'flex';
  }

  close(): void {
    this.el.style.display = 'none';
  }

  private apply(patch: Partial<Settings>): void {
    window.api.settings.set(patch);
  }

  private render(settings: Settings): void {
    this.dialog.replaceChildren();

    const title = document.createElement('h2');
    title.textContent = '設定';
    this.dialog.appendChild(title);

    this.dialog.appendChild(
      this.section('表示', [
        this.numberField('フォントサイズ', settings.fontSize, 10, 24, (v) => this.apply({ fontSize: v })),
        this.selectField(
          'フォント',
          settings.fontFamily,
          FONT_FAMILY_PRESETS.map((f) => ({ value: f, label: f.split(',')[0].replace(/"/g, '') })),
          (v) => this.apply({ fontFamily: v })
        ),
        this.selectField(
          '配色テーマ',
          settings.theme,
          (Object.keys(THEME_PRESETS) as ThemeName[]).map((t) => ({ value: t, label: THEME_LABELS[t] })),
          (v) => this.apply({ theme: v as ThemeName })
        ),
        this.selectField(
          'カーソル形状',
          settings.cursorStyle,
          [
            { value: 'block', label: 'ブロック' },
            { value: 'underline', label: '下線' },
            { value: 'bar', label: '縦線' }
          ],
          (v) => this.apply({ cursorStyle: v as CursorStyle })
        ),
        this.checkboxField('カーソルを点滅させる', settings.cursorBlink, (v) => this.apply({ cursorBlink: v }))
      ])
    );

    this.dialog.appendChild(
      this.section('ターミナル', [
        this.numberField(
          'スクロールバック行数',
          settings.scrollback,
          1000,
          100000,
          (v) => this.apply({ scrollback: v }),
          1000
        ),
        this.selectField(
          '既定シェル',
          settings.defaultShell,
          [
            { value: 'auto', label: '自動（pwsh優先）' },
            { value: 'pwsh', label: 'PowerShell 7 (pwsh)' },
            { value: 'powershell', label: 'Windows PowerShell' }
          ],
          (v) => this.apply({ defaultShell: v as ShellPreference })
        )
      ])
    );

    this.dialog.appendChild(
      this.section('Claude 連携', [
        this.checkboxField(
          '作業完了などの通知(ベル)でデスクトップ通知を出す',
          settings.bellNotification,
          (v) => this.apply({ bellNotification: v })
        ),
        this.checkboxField(
          '起動時に前回のプロジェクトで Claude タブも自動的に開く',
          settings.autoStartClaudeOnLaunch,
          (v) => this.apply({ autoStartClaudeOnLaunch: v })
        )
      ])
    );

    const footer = document.createElement('div');
    footer.className = 'settings-footer';

    const resetBtn = document.createElement('button');
    resetBtn.className = 'settings-btn-secondary';
    resetBtn.textContent = '既定値に戻す';
    resetBtn.addEventListener('click', () => {
      this.apply(DEFAULT_SETTINGS);
      this.render(DEFAULT_SETTINGS);
    });
    footer.appendChild(resetBtn);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'settings-btn-primary';
    closeBtn.textContent = '閉じる';
    closeBtn.addEventListener('click', () => this.close());
    footer.appendChild(closeBtn);

    this.dialog.appendChild(footer);
  }

  private section(title: string, fields: HTMLElement[]): HTMLElement {
    const section = document.createElement('div');
    section.className = 'settings-section';
    const heading = document.createElement('h3');
    heading.textContent = title;
    section.appendChild(heading);
    for (const field of fields) section.appendChild(field);
    return section;
  }

  private numberField(
    label: string,
    value: number,
    min: number,
    max: number,
    onChange: (v: number) => void,
    step = 1
  ): HTMLElement {
    const row = document.createElement('label');
    row.className = 'settings-field';
    const span = document.createElement('span');
    span.textContent = label;
    row.appendChild(span);
    const input = document.createElement('input');
    input.type = 'number';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.addEventListener('change', () => {
      const v = Number(input.value);
      if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v)));
    });
    row.appendChild(input);
    return row;
  }

  private selectField(
    label: string,
    value: string,
    options: SelectOption[],
    onChange: (v: string) => void
  ): HTMLElement {
    const row = document.createElement('label');
    row.className = 'settings-field';
    const span = document.createElement('span');
    span.textContent = label;
    row.appendChild(span);
    const select = document.createElement('select');
    for (const opt of options) {
      const optionEl = document.createElement('option');
      optionEl.value = opt.value;
      optionEl.textContent = opt.label;
      optionEl.selected = opt.value === value;
      select.appendChild(optionEl);
    }
    select.addEventListener('change', () => onChange(select.value));
    row.appendChild(select);
    return row;
  }

  private checkboxField(label: string, value: boolean, onChange: (v: boolean) => void): HTMLElement {
    const row = document.createElement('label');
    row.className = 'settings-field settings-field-checkbox';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = value;
    input.addEventListener('change', () => onChange(input.checked));
    row.appendChild(input);
    const span = document.createElement('span');
    span.textContent = label;
    row.appendChild(span);
    return row;
  }
}
