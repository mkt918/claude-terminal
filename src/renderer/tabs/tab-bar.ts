export type TabKind = 'claude' | 'file';
export type LayoutMode = 'single' | 'split-2h' | 'split-2v' | 'split-4';

export type TabCommand =
  | { type: 'new-tab' }
  | { type: 'close-tab' }
  | { type: 'next-tab' }
  | { type: 'prev-tab' }
  | { type: 'goto-tab'; index: number }
  | { type: 'set-layout'; layout: LayoutMode };

export interface TabContent {
  readonly el: HTMLElement;
  activate(): void;
  dispose(): void;
  isAlive?(): boolean;
  sendCommand?(cmd: string): void;
  getScreenText?(): string;
}

interface Tab {
  id: string;
  kind: TabKind;
  baseTitle: string;
  suffix: string | null;
  content: TabContent;
}

function displayTitle(tab: Tab): string {
  return tab.suffix ? `${tab.baseTitle} ${tab.suffix}` : tab.baseTitle;
}

type NewTabFactory = () => TabContent;

const SLOT_COUNTS: Record<LayoutMode, number> = {
  single: 1,
  'split-2h': 2,
  'split-2v': 2,
  'split-4': 4
};

export class TabBar {
  readonly el: HTMLDivElement;
  readonly contentEl: HTMLDivElement;
  private readonly paneContainer: HTMLDivElement;
  private readonly hiddenEl: HTMLDivElement;
  private readonly tabs: Tab[] = [];
  private activeId: string | null = null;
  private layout: LayoutMode = 'single';
  private slots: (string | null)[] = [null];
  private focusedSlot = 0;
  private claudeCount = 0;
  private fileCount = 0;

  constructor(private readonly newTabFactory: NewTabFactory) {
    this.el = document.createElement('div');
    this.el.className = 'tab-bar';

    this.contentEl = document.createElement('div');
    this.contentEl.className = 'tab-content';

    this.paneContainer = document.createElement('div');
    this.paneContainer.className = 'pane-container pane-layout-single';
    this.contentEl.appendChild(this.paneContainer);

    this.hiddenEl = document.createElement('div');
    this.hiddenEl.className = 'tab-hidden-pool';
    this.contentEl.appendChild(this.hiddenEl);

    this.renderStrip();
    this.renderPanes();
  }

  addTab(kind: TabKind, content: TabContent, title?: string): string {
    const id = crypto.randomUUID();
    const tab: Tab = { id, kind, baseTitle: title ?? this.defaultTitle(kind), suffix: null, content };
    this.tabs.push(tab);
    content.el.style.display = 'none';
    this.hiddenEl.appendChild(content.el);
    this.activate(id);
    return id;
  }

  /** 指定タブを表示する。単独モードならそのタブだけを表示、分割モードならフォーカス中のペインに割り当てる。 */
  activate(id: string): void {
    if (!this.tabs.some((t) => t.id === id)) return;
    if (this.layout === 'single') {
      this.activeId = id;
      this.slots = [id];
    } else {
      // 同じタブが既に他のペインにも表示されていた場合、1タブ=1ペインになるよう
      // そのペインは未使用の別タブで埋め直してから、フォーカス中ペインに割り当てる
      const used = new Set(this.slots.filter((s): s is string => s !== null));
      used.add(id);
      for (let i = 0; i < this.slots.length; i++) {
        if (i === this.focusedSlot || this.slots[i] !== id) continue;
        const candidate = this.tabs.find((t) => !used.has(t.id));
        this.slots[i] = candidate ? candidate.id : null;
        if (candidate) used.add(candidate.id);
      }
      this.slots[this.focusedSlot] = id;
      this.activeId = id;
    }
    this.renderStrip();
    this.renderPanes();
  }

  setLayout(layout: LayoutMode): void {
    const slotCount = SLOT_COUNTS[layout];
    const prevSlots = this.slots;
    const next: (string | null)[] = Array.from({ length: slotCount }, () => null);
    for (let i = 0; i < Math.min(prevSlots.length, slotCount); i++) {
      next[i] = prevSlots[i];
    }

    const used = new Set(next.filter((s): s is string => s !== null));
    if (next[0] === null && this.activeId && !used.has(this.activeId)) {
      next[0] = this.activeId;
      used.add(this.activeId);
    }
    for (let i = 0; i < next.length; i++) {
      if (next[i] !== null) continue;
      const candidate = this.tabs.find((t) => !used.has(t.id));
      if (!candidate) break;
      next[i] = candidate.id;
      used.add(candidate.id);
    }

    this.layout = layout;
    this.slots = next;
    this.focusedSlot = 0;
    this.activeId = next[0];
    this.renderStrip();
    this.renderPanes();
  }

  getLayout(): LayoutMode {
    return this.layout;
  }

  focusSlot(index: number): void {
    if (index < 0 || index >= this.slots.length || index === this.focusedSlot) return;
    this.focusedSlot = index;
    this.renderPanes();
  }

  activateNext(offset: 1 | -1 = 1): void {
    if (this.tabs.length === 0) return;
    const current = this.focusedTabId();
    const index = current ? this.tabs.findIndex((t) => t.id === current) : -1;
    const nextIndex = (index + offset + this.tabs.length) % this.tabs.length;
    this.activate(this.tabs[nextIndex].id);
  }

  activateByPosition(position: number): void {
    const tab = this.tabs[position];
    if (tab) this.activate(tab.id);
  }

  getActiveTab(): { id: string; kind: TabKind; content: TabContent } | null {
    const id = this.focusedTabId();
    const tab = id ? this.tabs.find((t) => t.id === id) : undefined;
    return tab ? { id: tab.id, kind: tab.kind, content: tab.content } : null;
  }

  /** タブ表示名の末尾に付ける補足ラベルを設定する（例: "(Opus/High)"）。null で解除。 */
  setTabSuffix(id: string, suffix: string | null): void {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab || tab.suffix === suffix) return;
    tab.suffix = suffix;
    this.renderStrip();
    this.renderPanes();
  }

  activateIfExists(id: string): boolean {
    if (!this.tabs.some((t) => t.id === id)) return false;
    this.activate(id);
    return true;
  }

  openNewTab(): void {
    this.addTab('claude', this.newTabFactory());
  }

  /** Claude タブ以外（ファイルプレビューなど）を一括で閉じる。 */
  async closeNonClaudeTabs(): Promise<void> {
    const targets = this.tabs.filter((t) => t.kind !== 'claude').map((t) => t.id);
    for (const id of targets) {
      await this.closeTab(id);
    }
  }

  async closeActiveTab(): Promise<void> {
    const id = this.focusedTabId();
    if (id) await this.closeTab(id);
  }

  async closeTab(id: string): Promise<void> {
    const index = this.tabs.findIndex((t) => t.id === id);
    if (index === -1) return;
    const tab = this.tabs[index];

    if (tab.content.isAlive?.()) {
      const ok = window.confirm(`「${displayTitle(tab)}」を閉じますか？実行中のプロセスは終了します。`);
      if (!ok) return;
    }

    tab.content.dispose();
    tab.content.el.remove();
    this.tabs.splice(index, 1);

    const used = new Set(this.slots.filter((s): s is string => s !== null && s !== id));
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i] !== id) continue;
      const candidate = this.tabs.find((t) => !used.has(t.id));
      this.slots[i] = candidate ? candidate.id : null;
      if (candidate) used.add(candidate.id);
    }

    if (this.activeId === id) {
      this.activeId = this.slots[this.focusedSlot] ?? this.tabs[Math.min(index, this.tabs.length - 1)]?.id ?? null;
    }
    if (this.layout === 'single') {
      this.slots = [this.activeId];
    }

    this.renderStrip();
    this.renderPanes();
  }

  private focusedTabId(): string | null {
    return this.layout === 'single' ? this.activeId : (this.slots[this.focusedSlot] ?? null);
  }

  private defaultTitle(kind: TabKind): string {
    if (kind === 'claude') return `Claude ${++this.claudeCount}`;
    return `ファイル ${++this.fileCount}`;
  }

  private renderStrip(): void {
    this.el.replaceChildren();

    for (const tab of this.tabs) {
      const slotIndex = this.slots.indexOf(tab.id);
      const isInSlot = slotIndex !== -1 && this.layout !== 'single';

      const item = document.createElement('div');
      item.className =
        'tab' +
        ` tab-kind-${tab.kind}` +
        (tab.id === this.activeId && this.layout === 'single' ? ' tab-active' : '') +
        (isInSlot ? ' tab-in-slot' : '');
      item.addEventListener('click', () => this.activate(tab.id));

      if (isInSlot) {
        const badge = document.createElement('span');
        badge.className = 'tab-slot-badge';
        badge.textContent = String(slotIndex + 1);
        item.appendChild(badge);
      }

      const label = document.createElement('span');
      label.className = 'tab-label';
      label.textContent = displayTitle(tab);
      item.appendChild(label);

      const close = document.createElement('span');
      close.className = 'tab-close';
      close.textContent = '×';
      close.addEventListener('click', (event) => {
        event.stopPropagation();
        void this.closeTab(tab.id);
      });
      item.appendChild(close);

      this.el.appendChild(item);
    }

    const newClaude = document.createElement('div');
    newClaude.className = 'tab-new';
    newClaude.textContent = '+ Claude';
    newClaude.addEventListener('click', () => this.addTab('claude', this.newTabFactory()));
    this.el.appendChild(newClaude);
  }

  private renderPanes(): void {
    this.paneContainer.replaceChildren();
    this.paneContainer.className = 'pane-container pane-layout-' + this.layout;

    const shown = new Set<string>();

    this.slots.forEach((tabId, index) => {
      const tab = tabId ? this.tabs.find((t) => t.id === tabId) : undefined;

      const pane = document.createElement('div');
      pane.className = 'pane' + (this.layout !== 'single' && index === this.focusedSlot ? ' pane-focused' : '');
      pane.addEventListener('mousedown', () => this.focusSlot(index));

      if (this.layout !== 'single') {
        const header = document.createElement('div');
        header.className = 'pane-header';
        header.textContent = tab ? displayTitle(tab) : '（空き — タブをクリックして配置）';
        pane.appendChild(header);
      }

      const body = document.createElement('div');
      body.className = 'pane-body';
      pane.appendChild(body);

      if (tab) {
        tab.content.el.style.display = '';
        body.appendChild(tab.content.el);
        shown.add(tab.id);
      }

      this.paneContainer.appendChild(pane);
    });

    for (const tab of this.tabs) {
      if (shown.has(tab.id)) continue;
      tab.content.el.style.display = 'none';
      this.hiddenEl.appendChild(tab.content.el);
    }

    const focusedTab = this.tabs.find((t) => t.id === this.focusedTabId());
    focusedTab?.content.activate();
  }
}
