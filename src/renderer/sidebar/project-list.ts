import type { ProjectEntry } from '../../shared/ipc-api';

export interface ProjectListCallbacks {
  onSelect(project: ProjectEntry): void;
  onOpenShell(project: ProjectEntry): void;
  onOpenClaude(project: ProjectEntry): void;
  onReveal(project: ProjectEntry): void;
  onRemove(project: ProjectEntry): void;
}

interface MenuItem {
  label: string;
  onClick: () => void;
}

export class ProjectList {
  readonly el: HTMLDivElement;
  private readonly listEl: HTMLDivElement;
  private projects: ProjectEntry[] = [];
  private selectedId: string | null = null;

  constructor(private readonly callbacks: ProjectListCallbacks) {
    this.el = document.createElement('div');
    this.el.className = 'project-list';

    const header = document.createElement('div');
    header.className = 'sidebar-header';

    const title = document.createElement('span');
    title.textContent = 'プロジェクト';
    header.appendChild(title);

    const addBtn = document.createElement('button');
    addBtn.className = 'icon-btn';
    addBtn.textContent = '+';
    addBtn.title = 'フォルダを追加';
    addBtn.addEventListener('click', () => void this.addProject());
    header.appendChild(addBtn);

    this.el.appendChild(header);

    this.listEl = document.createElement('div');
    this.listEl.className = 'sidebar-list';
    this.el.appendChild(this.listEl);

    document.addEventListener('click', () => this.closeMenu());
  }

  async refresh(): Promise<void> {
    this.projects = await window.api.projects.list();
    this.render();
  }

  getSelected(): ProjectEntry | null {
    return this.projects.find((p) => p.id === this.selectedId) ?? null;
  }

  selectById(id: string): boolean {
    const project = this.projects.find((p) => p.id === id);
    if (!project) return false;
    this.select(project);
    return true;
  }

  private async addProject(): Promise<void> {
    const path = await window.api.projects.pickFolder();
    if (!path) return;
    const project = await window.api.projects.add(path);
    await this.refresh();
    this.select(project);
  }

  private select(project: ProjectEntry): void {
    this.selectedId = project.id;
    this.render();
    this.callbacks.onSelect(project);
  }

  private render(): void {
    this.listEl.replaceChildren();
    for (const project of this.projects) {
      const row = document.createElement('div');
      row.className = 'sidebar-row' + (project.id === this.selectedId ? ' sidebar-row-active' : '');
      row.textContent = project.name;
      row.title = project.path;
      row.addEventListener('click', () => this.select(project));
      row.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        this.openMenu(event.clientX, event.clientY, [
          { label: 'Claude を開く', onClick: () => this.callbacks.onOpenClaude(project) },
          { label: 'シェルを開く', onClick: () => this.callbacks.onOpenShell(project) },
          { label: 'エクスプローラーで表示', onClick: () => this.callbacks.onReveal(project) },
          {
            label: '一覧から削除',
            onClick: () => {
              void window.api.projects.remove(project.id).then(() => {
                if (this.selectedId === project.id) this.selectedId = null;
                void this.refresh();
              });
              this.callbacks.onRemove(project);
            }
          }
        ]);
      });
      this.listEl.appendChild(row);
    }
  }

  private openMenu(x: number, y: number, items: MenuItem[]): void {
    this.closeMenu();
    const menu = document.createElement('div');
    menu.className = 'context-menu';
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
    for (const item of items) {
      const entry = document.createElement('div');
      entry.className = 'context-menu-item';
      entry.textContent = item.label;
      entry.addEventListener('click', (event) => {
        event.stopPropagation();
        this.closeMenu();
        item.onClick();
      });
      menu.appendChild(entry);
    }
    document.body.appendChild(menu);
  }

  private closeMenu(): void {
    document.querySelectorAll('.context-menu').forEach((m) => m.remove());
  }
}
