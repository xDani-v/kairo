import type { ShellKind } from "./pty";

export type StepMode = "wait" | "newTab" | "background";

export interface Step {
  command: string;
  /** wait: corre y se espera su fin | newTab: abre una terminal nueva | background: proceso oculto sin esperar */
  mode: StepMode;
  continueOnError: boolean;
}

export interface Param {
  name: string;
  default: string;
}

export interface CustomCommand {
  id: string;
  name: string;
  description: string;
  shell: ShellKind;
  cwd: string;
  category: string;
  favorite: boolean;
  shortcut: string;
  params: Param[];
  steps: Step[];
}

const KEY = "kairo.commands";
const SHELLS: ShellKind[] = ["powershell", "cmd", "wsl"];
const MODES: StepMode[] = ["wait", "newTab", "background"];
const PARAM_NAME = /^[A-Za-z_]\w*$/;
// Atajos de Kairo que un comando personalizado no puede ocupar.
const RESERVED = ["Ctrl+Shift+T", "Ctrl+Shift+W", "Ctrl+Shift+D", "Ctrl+Shift+E", "Ctrl+Shift+P",
  "Ctrl+Shift+F", "Ctrl+Shift+C", "Ctrl+Shift+V", "Ctrl+Shift+B", "Ctrl+Shift+,"];
// Metacaracteres de shell: un valor de parámetro no puede encadenar otros comandos.
const UNSAFE_VALUE = /[&|;<>`$()"'^%!\r\n]/;

export const newCommand = (): CustomCommand => ({
  id: crypto.randomUUID(),
  name: "",
  description: "",
  shell: "powershell",
  cwd: "",
  category: "",
  favorite: false,
  shortcut: "",
  params: [],
  steps: [{ command: "", mode: "wait", continueOnError: false }],
});

export function loadCommands(): CustomCommand[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.map(sanitize).filter((c): c is CustomCommand => c !== null) : [];
  } catch {
    return [];
  }
}

export const saveCommands = (cmds: CustomCommand[]) => localStorage.setItem(KEY, JSON.stringify(cmds));

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Valida un objeto desconocido (p. ej. importado) y lo convierte en CustomCommand, o null si no sirve. */
export function sanitize(v: unknown): CustomCommand | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const steps = (Array.isArray(o.steps) ? o.steps : [])
    .map((s: any): Step | null =>
      s && typeof s.command === "string" && s.command.trim()
        ? {
            command: s.command,
            mode: MODES.includes(s.mode) ? s.mode : "wait",
            continueOnError: s.continueOnError === true,
          }
        : null,
    )
    .filter((s): s is Step => s !== null);
  const name = str(o.name).trim();
  if (!name || steps.length === 0) return null;
  const params = (Array.isArray(o.params) ? o.params : [])
    .filter((p: any) => p && typeof p.name === "string" && PARAM_NAME.test(p.name))
    .map((p: any) => ({ name: p.name as string, default: str(p.default) }));
  return {
    id: str(o.id) || crypto.randomUUID(),
    name,
    description: str(o.description),
    shell: SHELLS.includes(o.shell as ShellKind) ? (o.shell as ShellKind) : "powershell",
    cwd: str(o.cwd),
    category: str(o.category).trim(),
    favorite: o.favorite === true,
    shortcut: str(o.shortcut),
    params,
    steps,
  };
}

export function exportCommands(cmds: CustomCommand[]): string {
  return JSON.stringify({ kairo: 1, commands: cmds }, null, 2);
}

/** Importa comandos desde JSON. Devuelve los válidos con ids nuevos y sin atajos (nunca se ejecutan al importar). */
export function importCommands(text: string): CustomCommand[] {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : data?.commands;
  if (!Array.isArray(list)) throw new Error("Formato no reconocido");
  const out = list.map(sanitize).filter((c): c is CustomCommand => c !== null);
  if (out.length === 0) throw new Error("No hay comandos válidos en el archivo");
  return out.map((c) => ({ ...c, id: crypto.randomUUID(), shortcut: "" }));
}

/** Errores de edición; lista vacía = válido. */
export function validateCommand(c: CustomCommand, all: CustomCommand[]): string[] {
  const errors: string[] = [];
  if (!c.name.trim()) errors.push("Falta el nombre.");
  if (c.steps.length === 0 || c.steps.some((s) => !s.command.trim())) errors.push("Todos los pasos necesitan un comando.");
  const names = c.params.map((p) => p.name);
  if (names.some((n) => !PARAM_NAME.test(n))) errors.push("Los parámetros solo pueden tener letras, números y _ (sin empezar por número).");
  if (new Set(names).size !== names.length) errors.push("Hay parámetros repetidos.");
  const used = [c.cwd, ...c.steps.map((s) => s.command)].flatMap(placeholders);
  const missing = used.filter((n) => !names.includes(n));
  if (missing.length) errors.push(`Parámetros sin definir: ${[...new Set(missing)].join(", ")}.`);
  if (c.shortcut) {
    if (!/^(Ctrl\+|Alt\+)/.test(c.shortcut)) errors.push("El atajo debe incluir Ctrl o Alt.");
    if (RESERVED.includes(c.shortcut)) errors.push("Ese atajo está reservado por Kairo.");
    if (all.some((o) => o.id !== c.id && o.shortcut === c.shortcut)) errors.push("Ese atajo ya lo usa otro comando.");
  }
  return errors;
}

export function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]);
}

/** Valida los valores de los parámetros antes de insertarlos en un comando. */
export function validateValues(values: Record<string, string>): string | null {
  for (const [name, v] of Object.entries(values)) {
    if (UNSAFE_VALUE.test(v)) return `El valor de «${name}» contiene caracteres no permitidos (& | ; < > \` $ ( ) " ' ^ % !).`;
  }
  return null;
}

export const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, n: string) => values[n] ?? "");

/** Convierte un evento de teclado en un texto de atajo, p. ej. "Ctrl+Alt+1". null si solo son modificadores. */
export function comboFromEvent(e: KeyboardEvent): string | null {
  if (["ControlLeft", "ControlRight", "ShiftLeft", "ShiftRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight"].includes(e.code)) return null;
  const key = e.code.startsWith("Key") ? e.code.slice(3) : e.code.startsWith("Digit") ? e.code.slice(5) : e.code === "Comma" ? "," : e.code;
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", key].filter(Boolean).join("+");
}
