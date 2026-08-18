import './styles.css';
import { TabBar, type TabCommand, type LayoutMode, type TabContent } from './tabs/tab-bar';
import { TerminalView } from './tabs/terminal-view';
import { FilePreviewView } from './tabs/file-preview-view';
import { ProjectList } from './sidebar/project-list';
import { FileTree } from './sidebar/file-tree';
import { SettingsPanel } from './settings/settings-panel';
import { getSettings, onSettingsChange } from './settings/settings-store';
import { UsageStatus, type UsageAlert } from './status/usage-status';
import { ModelStatus } from './status/model-status';
import { ClaudeInstallStatus } from './status/claude-install';
import { CHROME_PRESETS, THEME_PRESETS, type Settings } from '../shared/settings';
import type { ProjectEntry, ClaudeInstallOption } from '../shared/ipc-api';
import patchNotesContent from '../../CHANGELOG.md?raw';

const DEFAULT_SIDEBAR_WIDTH = 260;
const DEFAULT_PROJECT_LIST_HEIGHT = 240;

function applyChromeTheme(settings: Settings): void {
  const chrome = CHROME_PRESETS[settings.theme];
  const term = THEME_PRESETS[settings.theme];
  const root = document.documentElement.style;
  root.setProperty('--cc-bg', chrome.bg);
  root.setProperty('--cc-bg-alt', chrome.bgAlt);
  root.setProperty('--cc-border', chrome.border);
  root.setProperty('--cc-text', chrome.text);
  root.setProperty('--cc-text-muted', chrome.textMuted);
  root.setProperty('--cc-term-bg', term.background);
  root.setProperty('--cc-term-fg', term.foreground);
}

function basename(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function makeDragResizer(
  handle: HTMLElement,
  onDrag: (deltaX: number, deltaY: number) => void,
  onEnd?: () => void
): void {
  handle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    let lastX = event.clientX;
    let lastY = event.clientY;

    const onMove = (moveEvent: PointerEvent): void => {
      onDrag(moveEvent.clientX - lastX, moveEvent.clientY - lastY);
      lastX = moveEvent.clientX;
      lastY = moveEvent.clientY;
    };
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onEnd?.();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });
}

const app = document.getElementById('app');
if (app) {
  void getSettings().then(applyChromeTheme);
  onSettingsChange(applyChromeTheme);

  const tabBar = new TabBar(() => {
    const view = new TerminalView({
      cwd: projectList.getSelected()?.path ?? '',
      onTabCommand: handleTabCommand,
      onUsageAlert: handleUsageAlert
    });
    void view.start();
    return view;
  });

  function handleTabCommand(command: TabCommand): void {
    switch (command.type) {
      case 'new-tab':
        tabBar.openNewTab();
        break;
      case 'close-tab':
        void tabBar.closeActiveTab();
        break;
      case 'next-tab':
        tabBar.activateNext(1);
        break;
      case 'prev-tab':
        tabBar.activateNext(-1);
        break;
      case 'goto-tab':
        tabBar.activateByPosition(command.index);
        break;
      case 'set-layout':
        setLayout(command.layout);
        break;
    }
  }

  function handleUsageAlert(alert: UsageAlert): void {
    usageStatus.reportAlert(alert);
  }

  const getActiveClaudeTab = (): TabContent | null => {
    const active = tabBar.getActiveTab();
    return active && active.kind === 'claude' ? active.content : null;
  };

  const getActiveClaudeTabEntry = (): { id: string; content: TabContent } | null => {
    const active = tabBar.getActiveTab();
    return active && active.kind === 'claude' ? { id: active.id, content: active.content } : null;
  };

  const usageStatus = new UsageStatus(getActiveClaudeTab);
  const modelStatus = new ModelStatus(getActiveClaudeTabEntry, (id, suffix) => tabBar.setTabSuffix(id, suffix));

  const claudeInstallStatus = new ClaudeInstallStatus((option: ClaudeInstallOption) => {
    const view = new TerminalView({
      cwd: projectList.getSelected()?.path ?? '',
      onTabCommand: handleTabCommand,
      onUsageAlert: handleUsageAlert
    });
    tabBar.addTab('claude', view, 'Claude インストール');
    void view.start().then(() => view.sendCommand(option.command));
  });
  window.addEventListener('focus', () => void claudeInstallStatus.refresh());

  const openClaude = (project: ProjectEntry): void => {
    const view = new TerminalView({
      cwd: project.path,
      onTabCommand: handleTabCommand,
      onUsageAlert: handleUsageAlert
    });
    void view.start();
    tabBar.addTab('claude', view, `Claude: ${project.name}`);
  };

  const openFile = async (path: string): Promise<void> => {
    try {
      const content = await window.api.fs.readFile(path);
      const view = new FilePreviewView(content);
      tabBar.addTab('file', view, basename(path));
    } catch (err) {
      window.alert(`ファイルを開けませんでした: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const fileTree = new FileTree({
    onOpenFile: (path) => void openFile(path)
  });

  const projectList = new ProjectList({
    onSelect: (project) => {
      void fileTree.setRoot(project.path);
      window.api.config.set('lastProjectId', project.id);
    },
    onOpenClaude: (project) => openClaude(project),
    onReveal: (project) => window.api.fs.revealInExplorer(project.path),
    onRemove: () => {
      // ProjectList 側で一覧の再取得まで完了しているため追加処理は不要
    }
  });

  const shell = document.createElement('div');
  shell.className = 'app-shell';

  const sidebar = document.createElement('div');
  sidebar.className = 'sidebar';
  sidebar.style.width = `${DEFAULT_SIDEBAR_WIDTH}px`;
  sidebar.appendChild(projectList.el);
  projectList.el.style.flex = `0 0 ${DEFAULT_PROJECT_LIST_HEIGHT}px`;

  const vResizer = document.createElement('div');
  vResizer.className = 'sidebar-vresizer';
  sidebar.appendChild(vResizer);

  sidebar.appendChild(fileTree.el);

  fileTree.el.style.flex = '1 1 auto';
  fileTree.el.style.minHeight = '0';

  makeDragResizer(
    vResizer,
    (_dx, dy) => {
      const current = projectList.el.getBoundingClientRect().height;
      projectList.el.style.flex = `0 0 ${Math.max(80, current + dy)}px`;
    },
    () => {
      const height = projectList.el.getBoundingClientRect().height;
      window.api.config.set('projectListHeight', height);
    }
  );

  const hResizer = document.createElement('div');
  hResizer.className = 'sidebar-hresizer';
  makeDragResizer(
    hResizer,
    (dx) => {
      const current = sidebar.getBoundingClientRect().width;
      sidebar.style.width = `${Math.max(160, current + dx)}px`;
    },
    () => {
      const width = sidebar.getBoundingClientRect().width;
      window.api.config.set('sidebarWidth', width);
    }
  );

  const settingsPanel = new SettingsPanel();

  const layoutOptions: { mode: LayoutMode; label: string; title: string }[] = [
    { mode: 'single', label: '1', title: '単独表示' },
    { mode: 'split-2h', label: '2列', title: '左右2分割 (Ctrl+Alt+2)' },
    { mode: 'split-2v', label: '2段', title: '上下2分割 (Ctrl+Alt+3)' },
    { mode: 'split-4', label: '4', title: '4分割 (Ctrl+Alt+4)' }
  ];
  const layoutButtons = new Map<LayoutMode, HTMLButtonElement>();
  const layoutSwitcher = document.createElement('div');
  layoutSwitcher.className = 'layout-switcher';
  for (const opt of layoutOptions) {
    const btn = document.createElement('button');
    btn.className = 'layout-btn';
    btn.textContent = opt.label;
    btn.title = opt.title;
    btn.addEventListener('click', () => setLayout(opt.mode));
    layoutButtons.set(opt.mode, btn);
    layoutSwitcher.appendChild(btn);
  }

  function setLayout(mode: LayoutMode): void {
    tabBar.setLayout(mode);
    for (const [layoutMode, btn] of layoutButtons) {
      btn.classList.toggle('layout-btn-active', layoutMode === mode);
    }
  }
  setLayout('single');

  const tabBarRow = document.createElement('div');
  tabBarRow.className = 'tab-bar-row';
  tabBarRow.appendChild(layoutSwitcher);
  tabBarRow.appendChild(tabBar.el);
  tabBarRow.appendChild(modelStatus.el);
  tabBarRow.appendChild(usageStatus.el);
  tabBarRow.appendChild(claudeInstallStatus.el);

  const closeNonClaudeBtn = document.createElement('button');
  closeNonClaudeBtn.className = 'settings-open-btn';
  closeNonClaudeBtn.textContent = '🧹';
  closeNonClaudeBtn.title = 'Claude タブ以外をすべて閉じる';
  closeNonClaudeBtn.addEventListener('click', () => void tabBar.closeNonClaudeTabs());
  tabBarRow.appendChild(closeNonClaudeBtn);

  const settingsBtn = document.createElement('button');
  settingsBtn.className = 'settings-open-btn';
  settingsBtn.textContent = '⚙';
  settingsBtn.title = '設定';
  settingsBtn.addEventListener('click', () => void settingsPanel.open());
  tabBarRow.appendChild(settingsBtn);

  const mainPanel = document.createElement('div');
  mainPanel.className = 'main-panel';
  mainPanel.appendChild(tabBarRow);
  mainPanel.appendChild(tabBar.contentEl);

  shell.appendChild(sidebar);
  shell.appendChild(hResizer);
  shell.appendChild(mainPanel);
  app.appendChild(shell);
  app.appendChild(settingsPanel.el);

  const firstTab = new TerminalView({
    cwd: '',
    onTabCommand: handleTabCommand,
    onUsageAlert: handleUsageAlert
  });
  void firstTab.start();
  tabBar.addTab('claude', firstTab);

  let patchNotesTabId: string | null = null;
  window.api.app.onOpenPatchNotes(() => {
    if (patchNotesTabId && tabBar.activateIfExists(patchNotesTabId)) return;
    const view = new FilePreviewView(patchNotesContent);
    patchNotesTabId = tabBar.addTab('file', view, 'パッチノート');
  });

  void (async () => {
    const [sidebarWidth, projectListHeight, lastProjectId] = await Promise.all([
      window.api.config.get<number>('sidebarWidth'),
      window.api.config.get<number>('projectListHeight'),
      window.api.config.get<string | null>('lastProjectId')
    ]);
    sidebar.style.width = `${sidebarWidth ?? DEFAULT_SIDEBAR_WIDTH}px`;
    projectList.el.style.flex = `0 0 ${projectListHeight ?? DEFAULT_PROJECT_LIST_HEIGHT}px`;

    await projectList.refresh();
    if (lastProjectId && projectList.selectById(lastProjectId)) {
      const settings = await getSettings();
      const project = projectList.getSelected();
      if (settings.autoStartClaudeOnLaunch && project) {
        openClaude(project);
      }
    }
  })();
}
