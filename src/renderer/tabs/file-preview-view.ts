import type { TabContent } from './tab-bar';

export class FilePreviewView implements TabContent {
  readonly el: HTMLDivElement;

  constructor(content: string) {
    this.el = document.createElement('div');
    this.el.className = 'file-preview';
    const pre = document.createElement('pre');
    pre.textContent = content;
    this.el.appendChild(pre);
  }

  activate(): void {
    // 読み取り専用プレビューなのでフォーカス処理は不要
  }

  dispose(): void {
    // 保持するリソースはない
  }
}
