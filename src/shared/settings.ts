export type ThemeName = 'dark' | 'light' | 'dracula' | 'solarized';
export type CursorStyle = 'block' | 'underline' | 'bar';
export type ShellPreference = 'auto' | 'pwsh' | 'powershell';

export interface TerminalThemeColors {
  background: string;
  foreground: string;
  cursor: string;
}

export interface Settings {
  fontSize: number;
  fontFamily: string;
  theme: ThemeName;
  cursorStyle: CursorStyle;
  cursorBlink: boolean;
  scrollback: number;
  defaultShell: ShellPreference;
  bellNotification: boolean;
  autoStartClaudeOnLaunch: boolean;
}

export const THEME_PRESETS: Record<ThemeName, TerminalThemeColors> = {
  dark: { background: '#1e1e1e', foreground: '#d4d4d4', cursor: '#d4d4d4' },
  light: { background: '#ffffff', foreground: '#1e1e1e', cursor: '#1e1e1e' },
  dracula: { background: '#282a36', foreground: '#f8f8f2', cursor: '#f8f8f2' },
  solarized: { background: '#002b36', foreground: '#839496', cursor: '#839496' }
};

export const THEME_LABELS: Record<ThemeName, string> = {
  dark: 'ダーク',
  light: 'ライト',
  dracula: 'Dracula',
  solarized: 'Solarized Dark'
};

export interface ChromePalette {
  bg: string;
  bgAlt: string;
  border: string;
  text: string;
  textMuted: string;
}

// サイドバー・タブバー・ダイアログなど、ターミナル本体以外のUI chrome用の配色。
// THEME_PRESETS はターミナル自体の背景/文字色のみを持つため、UI chrome用に別途定義する。
export const CHROME_PRESETS: Record<ThemeName, ChromePalette> = {
  dark: {
    bg: '#252526',
    bgAlt: '#333333',
    border: '#333333',
    text: '#d4d4d4',
    textMuted: '#999999'
  },
  light: {
    bg: '#f3f3f3',
    bgAlt: '#e2e2e2',
    border: '#d4d4d4',
    text: '#1e1e1e',
    textMuted: '#666666'
  },
  dracula: {
    bg: '#282a36',
    bgAlt: '#44475a',
    border: '#44475a',
    text: '#f8f8f2',
    textMuted: '#a9adc1'
  },
  solarized: {
    bg: '#073642',
    bgAlt: '#0d4b58',
    border: '#0d4b58',
    text: '#93a1a1',
    textMuted: '#657b83'
  }
};

export const FONT_FAMILY_PRESETS = [
  '"Cascadia Mono", "BIZ UDGothic", "MS Gothic", monospace',
  '"Consolas", "BIZ UDGothic", "MS Gothic", monospace',
  '"MS Gothic", monospace',
  '"BIZ UDGothic", monospace'
];

export const DEFAULT_SETTINGS: Settings = {
  fontSize: 14,
  fontFamily: FONT_FAMILY_PRESETS[0],
  theme: 'dark',
  cursorStyle: 'block',
  cursorBlink: true,
  scrollback: 10000,
  defaultShell: 'auto',
  bellNotification: true,
  autoStartClaudeOnLaunch: false
};
