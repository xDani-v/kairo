export const ACTIONS = [
  { id: "newTab", label: "Nueva pestaña", default: "Ctrl+Shift+T" },
  { id: "splitRight", label: "Dividir a la derecha", default: "Ctrl+Shift+D" },
  { id: "splitDown", label: "Dividir hacia abajo", default: "Ctrl+Shift+E" },
  { id: "closePane", label: "Cerrar panel", default: "Ctrl+Shift+W" },
  { id: "find", label: "Buscar en la salida", default: "Ctrl+Shift+F" },
  { id: "prevBlock", label: "Comando anterior (saltar)", default: "Ctrl+Shift+ArrowUp" },
  { id: "nextBlock", label: "Comando siguiente (saltar)", default: "Ctrl+Shift+ArrowDown" },
  { id: "copy", label: "Copiar", default: "Ctrl+Shift+C" },
  { id: "paste", label: "Pegar", default: "Ctrl+Shift+V" },
  { id: "palette", label: "Command Palette", default: "Ctrl+Shift+P" },
  { id: "sidebar", label: "Barra lateral de comandos", default: "Ctrl+Shift+B" },
  { id: "history", label: "Historial", default: "Ctrl+Shift+H" },
  { id: "settings", label: "Configuración", default: "Ctrl+Shift+," },
] as const;

export type ActionId = (typeof ACTIONS)[number]["id"];
export type Shortcuts = Record<ActionId, string>;

export const DEFAULT_SHORTCUTS = Object.fromEntries(ACTIONS.map((a) => [a.id, a.default])) as Shortcuts;

/** Convierte un evento de teclado en un atajo, p. ej. "Ctrl+Alt+1". null si solo son modificadores. */
export function comboFromEvent(e: KeyboardEvent): string | null {
  if (["ControlLeft", "ControlRight", "ShiftLeft", "ShiftRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight"].includes(e.code)) return null;
  const key = e.code.startsWith("Key") ? e.code.slice(3) : e.code.startsWith("Digit") ? e.code.slice(5) : e.code === "Comma" ? "," : e.code;
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", key].filter(Boolean).join("+");
}

/**
 * Un atajo debe llevar Alt o Ctrl+Shift: así no pisa las teclas del propio shell
 * (Ctrl+C, Ctrl+R, Ctrl+L…). Devuelve el motivo del rechazo o null si es válido.
 */
export function bindingError(combo: string): string | null {
  const parts = combo.split("+");
  const alt = parts.includes("Alt");
  const ctrlShift = parts.includes("Ctrl") && parts.includes("Shift");
  return alt || ctrlShift ? null : "El atajo debe incluir Alt o Ctrl+Shift.";
}
