import type { ITheme } from "@xterm/xterm";

export interface ThemeColors {
  background: string;
  foreground: string;
  cursor: string;
  selectionBackground: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  colors: ThemeColors;
  /** Paleta ANSI de 16 colores; si falta se usa la de xterm. */
  ansi?: ITheme;
}

export const PRESETS: ThemePreset[] = [
  {
    id: "kairo",
    name: "Kairo (oscuro)",
    colors: { background: "#0b0b0d", foreground: "#e6e6e9", cursor: "#e6e6e9", selectionBackground: "#3a3a4a" },
  },
  {
    id: "dracula",
    name: "Dracula",
    colors: { background: "#282a36", foreground: "#f8f8f2", cursor: "#f8f8f2", selectionBackground: "#44475a" },
    ansi: {
      black: "#21222c", red: "#ff5555", green: "#50fa7b", yellow: "#f1fa8c", blue: "#bd93f9", magenta: "#ff79c6", cyan: "#8be9fd", white: "#f8f8f2",
      brightBlack: "#6272a4", brightRed: "#ff6e6e", brightGreen: "#69ff94", brightYellow: "#ffffa5", brightBlue: "#d6acff", brightMagenta: "#ff92df", brightCyan: "#a4ffff", brightWhite: "#ffffff",
    },
  },
  {
    id: "tokyo",
    name: "Tokyo Night",
    colors: { background: "#1a1b26", foreground: "#c0caf5", cursor: "#c0caf5", selectionBackground: "#33467c" },
    ansi: {
      black: "#15161e", red: "#f7768e", green: "#9ece6a", yellow: "#e0af68", blue: "#7aa2f7", magenta: "#bb9af7", cyan: "#7dcfff", white: "#a9b1d6",
      brightBlack: "#414868", brightRed: "#f7768e", brightGreen: "#9ece6a", brightYellow: "#e0af68", brightBlue: "#7aa2f7", brightMagenta: "#bb9af7", brightCyan: "#7dcfff", brightWhite: "#c0caf5",
    },
  },
  {
    id: "solarized",
    name: "Solarized Dark",
    colors: { background: "#002b36", foreground: "#839496", cursor: "#93a1a1", selectionBackground: "#073642" },
    ansi: {
      black: "#073642", red: "#dc322f", green: "#859900", yellow: "#b58900", blue: "#268bd2", magenta: "#d33682", cyan: "#2aa198", white: "#eee8d5",
      brightBlack: "#586e75", brightRed: "#cb4b16", brightGreen: "#586e75", brightYellow: "#657b83", brightBlue: "#839496", brightMagenta: "#6c71c4", brightCyan: "#93a1a1", brightWhite: "#fdf6e3",
    },
  },
  {
    id: "light",
    name: "Claro",
    colors: { background: "#fafafa", foreground: "#383a42", cursor: "#383a42", selectionBackground: "#d0d7de" },
    ansi: {
      black: "#383a42", red: "#e45649", green: "#50a14f", yellow: "#c18401", blue: "#0184bc", magenta: "#a626a4", cyan: "#0997b3", white: "#a0a1a7",
      brightBlack: "#4f525e", brightRed: "#e06c75", brightGreen: "#98c379", brightYellow: "#e5c07b", brightBlue: "#61afef", brightMagenta: "#c678dd", brightCyan: "#56b6c2", brightWhite: "#ffffff",
    },
  },
];

export interface ThemeSetting extends ThemeColors {
  /** Paleta base; los 4 colores pueden estar personalizados encima. */
  preset: string;
}

export const DEFAULT_THEME: ThemeSetting = { preset: "kairo", ...PRESETS[0].colors };

export const presetById = (id: string) => PRESETS.find((p) => p.id === id) ?? PRESETS[0];

export const isCustomized = (t: ThemeSetting) => {
  const c = presetById(t.preset).colors;
  return (Object.keys(c) as (keyof ThemeColors)[]).some((k) => c[k].toLowerCase() !== t[k].toLowerCase());
};

export const xtermTheme = (t: ThemeSetting): ITheme => ({
  ...presetById(t.preset).ansi,
  background: t.background,
  foreground: t.foreground,
  cursor: t.cursor,
  selectionBackground: t.selectionBackground,
});

/** Colorea la interfaz (barras, diálogos) a partir de los colores del tema. */
export function applyChrome(t: ThemeSetting) {
  const s = document.documentElement.style;
  s.setProperty("--bg", t.background);
  s.setProperty("--fg", t.foreground);
  s.setProperty("--bg-bar", `color-mix(in srgb, ${t.background} 92%, ${t.foreground})`);
  s.setProperty("--bg-tab", `color-mix(in srgb, ${t.background} 84%, ${t.foreground})`);
  s.setProperty("--border", `color-mix(in srgb, ${t.background} 78%, ${t.foreground})`);
  s.setProperty("--fg-dim", `color-mix(in srgb, ${t.foreground} 58%, ${t.background})`);
}
