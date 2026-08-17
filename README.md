# ClaudeTerminal

Claude Code を日常的に使うための、汎用ターミナル＋プロジェクト管理デスクトップアプリ。
左カラムにプロジェクト一覧とファイルツリー、メインにタブ式のターミナルを表示する。

## 開発

```bash
npm install
npm run dev
```

`npm install` 時に node-gyp や Visual Studio Build Tools は不要（`node-pty` が
Windows 用の N-API プリビルドバイナリを同梱しているため）。

## 型チェック・Lint

```bash
npx tsc -b --noEmit
npx oxlint
```

## 主な機能

- タブごとに独立した PowerShell (pwsh優先) / Claude Code セッション
- 左上：登録プロジェクト一覧（右クリックで Claude 起動・シェル起動・エクスプローラー表示・削除）
- 左下：選択中プロジェクトのファイルツリー（`node_modules` 等は既定で非表示、読み取り専用プレビュー）
- サイドバー幅・上下分割比率・最後に選択したプロジェクトは再起動後も復元される

## キーバインド

| キー | 動作 |
|---|---|
| Ctrl+Shift+T | 新規シェルタブ |
| Ctrl+Shift+W | アクティブタブを閉じる（実行中プロセスがあれば確認） |
| Ctrl+Tab / Ctrl+Shift+Tab | 次のタブ / 前のタブ |
| Ctrl+1〜9 | タブへ直接切替 |
| Ctrl+C | 選択中は範囲をコピー、非選択時はプロセスへ ^C を送る |
| Ctrl+V / Ctrl+Shift+V | クリップボードから貼り付け |
| Ctrl+Alt+1〜4 | 表示レイアウト切替（単独／左右2分割／上下2分割／4分割） |
| ファイルのドラッグ＆ドロップ | パスをターミナルに挿入 |

## 既知の注意点

- タブを閉じる／アプリ終了時、node-pty の内部ヘルパー
  (`conpty_console_list_agent.js`) が `AttachConsole failed` を stderr に出すことがある。
  ConPTY セッション終了時の既知の無害な事象で、pty の後始末やアプリの動作には影響しない。
- ファイルツリーは手動リロード方式（自動監視は非対応）。
