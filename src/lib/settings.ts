import { DEFAULT_THEME, type ThemeSetting } from "./theme";
import { DEFAULT_SHORTCUTS, type Shortcuts } from "./shortcuts";

export interface Settings {
  fontFamily: string;
  fontSize: number;
  cursorStyle: "block" | "bar" | "underline";
  cursorBlink: boolean;
  startDir: string;
  saveHistory: boolean;
  theme: ThemeSetting;
  restoreSession: boolean;
  /** Avisar al terminar un comando que tardó al menos tantos segundos con la ventana en segundo plano; 0 = nunca. */
  notifySeconds: number;
  shortcuts: Shortcuts;
}

export const DEFAULT_SETTINGS: Settings = {
  fontFamily: "JetBrains Mono",
  fontSize: 14,
  cursorStyle: "block",
  cursorBlink: true,
  startDir: "",
  saveHistory: true,
  theme: DEFAULT_THEME,
  restoreSession: true,
  notifySeconds: 30,
  shortcuts: DEFAULT_SHORTCUTS,
};

const KEY = "kairo.settings";

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? JSON.parse(raw) : {};
    return { ...DEFAULT_SETTINGS, ...saved, shortcuts: { ...DEFAULT_SHORTCUTS, ...saved.shortcuts }, theme: { ...DEFAULT_THEME, ...saved.theme } };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export const fontStack = (s: Settings) => `'${s.fontFamily}', Consolas, monospace`;
