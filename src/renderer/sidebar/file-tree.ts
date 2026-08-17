import type { FsEntry } from '../../shared/ipc-api';

export interface FileTreeCallbacks {
  onOpenFile(path: string): void;
}

export class FileTree {
  readonly el: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private rootPath: string | null = null;
  private showExcluded = false;

  constructor(private readonly callbacks: FileTreeCallbacks) {
    this.el = document.createElement('div');
    this.el.className = 'file-tree';

    const header = document.createElement('div');
    header.className = 'sidebar-header';

    const title = document.createElement('span');
    title.textContent = 'ファイル';
    header.appendChild(title);

    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'icon-btn';
    toggleBtn.textContent = '除外';
    toggleBtn.title = 'node_modules 等の除外フォルダの表示切替';
    toggleBtn.addEventListener('click', () => {
      this.showExcluded = !this.showExcluded;
      toggleBtn.classList.toggle('icon-btn-active', this.showExcluded);
      void this.reload();
    });
    header.appendChild(toggleBtn);

    const reloadBtn = document.createElement('button');
    reloadBtn.className = 'icon-btn';
    reloadBtn.textContent = '再読込';
    reloadBtn.title = '再読み込み';
    reloadBtn.addEventListener('click', () => void this.reload());
    header.appendChild(reloadBtn);

    this.el.appendChild(header);

    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'sidebar-list file-tree-body';
    this.el.appendChild(this.bodyEl);
  }

  async setRoot(path: string): Promise<void> {
    this.rootPath = path;
    await this.reload();
  }

  private async reload(): Promise<void> {
    this.bodyEl.replaceChildren();
    if (!this.rootPath) return;
    const entries = await window.api.fs.readDir(this.rootPath, this.showExcluded);
    for (const entry of entries) {
      this.bodyEl.appendChild(this.renderNode(entry, 0));
    }
  }

  private renderNode(entry: FsEntry, depth: number): HTMLElement {
    const row = document.createElement('div');
    row.className = 'tree-node' + (entry.isDirectory ? ' tree-dir' : ' tree-file');
    row.style.paddingLeft = `${depth * 14 + 8}px`;

    if (!entry.isDirectory) {
      row.textContent = entry.name;
      row.addEventListener('click', () => this.callbacks.onOpenFile(entry.path));
      return row;
    }

    const arrow = document.createElement('span');
    arrow.className = 'tree-arrow';
    arrow.textContent = '▸';
    row.appendChild(arrow);
    row.appendChild(document.createTextNode(entry.name));

    const wrapper = document.createElement('div');
    wrapper.appendChild(row);

    const childrenEl = document.createElement('div');
    childrenEl.style.display = 'none';
    wrapper.appendChild(childrenEl);

    let expanded = false;
    let loaded = false;

    row.addEventListener('click', () => {
      void (async () => {
        expanded = !expanded;
        arrow.textContent = expanded ? '▾' : '▸';
        childrenEl.style.display = expanded ? '' : 'none';
        if (expanded && !loaded) {
          loaded = true;
          const children = await window.api.fs.readDir(entry.path, this.showExcluded);
          for (const child of children) {
            childrenEl.appendChild(this.renderNode(child, depth + 1));
          }
        }
      })();
    });

    return wrapper;
  }
}
