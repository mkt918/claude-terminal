import type { ClaudeInstallOption } from '../../shared/ipc-api';

export class ClaudeInstallStatus {
  readonly el: HTMLButtonElement;
  private menuEl: HTMLDivElement | null = null;

  constructor(private readonly onInstall: (option: ClaudeInstallOption) => void) {
    this.el = document.createElement('button');
    this.el.className = 'claude-install-btn';
    this.el.style.display = 'none';
    this.el.textContent = '⬇ Claude をインストール';
    this.el.title = 'この端末には Claude Code CLI が見つかりません。クリックしてインストール方法を選択してください。';
    this.el.addEventListener('click', () => void this.openMenu());

    void this.refresh();
  }

  async refresh(): Promise<void> {
    const installed = await window.api.app.checkClaudeInstalled();
    this.el.style.display = installed ? 'none' : 'flex';
  }

  private async openMenu(): Promise<void> {
    this.closeMenu();
    const options = await window.api.app.getClaudeInstallOptions();

    const menu = document.createElement('div');
    menu.className = 'install-menu';

    for (const option of options) {
      const item = document.createElement('div');
      item.className = 'install-menu-item';

      const title = document.createElement('div');
      title.className = 'install-menu-item-title';
      title.textContent = option.label;
      item.appendChild(title);

      const path = document.createElement('div');
      path.className = 'install-menu-item-path';
      path.textContent = `インストール先: ${option.installPath}`;
      item.appendChild(path);

      const desc = document.createElement('div');
      desc.className = 'install-menu-item-desc';
      desc.textContent = option.description;
      item.appendChild(desc);

      item.addEventListener('click', () => {
        this.closeMenu();
        this.confirmAndInstall(option);
      });

      menu.appendChild(item);
    }

    menu.style.visibility = 'hidden';
    document.body.appendChild(menu);
    const rect = this.el.getBoundingClientRect();
    menu.style.left = `${Math.max(4, rect.right - menu.offsetWidth)}px`;
    menu.style.top = `${rect.bottom + 4}px`;
    menu.style.visibility = '';
    this.menuEl = menu;

    document.addEventListener('mousedown', this.handleOutsideClick);
  }

  private confirmAndInstall(option: ClaudeInstallOption): void {
    const ok = window.confirm(
      `${option.label} を新しいタブで実行します。\n\n` +
        `コマンド:\n${option.command}\n\n` +
        `インストール先:\n${option.installPath}\n\n` +
        'この内容でよければ OK を押してください。'
    );
    if (ok) this.onInstall(option);
  }

  private handleOutsideClick = (event: MouseEvent): void => {
    if (this.menuEl && !this.menuEl.contains(event.target as Node) && event.target !== this.el) {
      this.closeMenu();
    }
  };

  private closeMenu(): void {
    if (!this.menuEl) return;
    document.removeEventListener('mousedown', this.handleOutsideClick);
    this.menuEl.remove();
    this.menuEl = null;
  }
}
