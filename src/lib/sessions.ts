import type { ShellKind } from "./pty";

export interface Entry {
  command: string;
  output: string;
  cwd?: string;
  at: number;
}

/** Una sesión de terminal con su historial de comandos (estilo conversación). */
export interface SessionRecord {
  id: string;
  title: string;
  shell: ShellKind;
  startedAt: number;
  updatedAt: number;
  entries: Entry[];
}

const KEY = "kairo.sessions";
const MAX_ENTRIES = 200; // por sesión
const MAX_CHARS = 2_000_000; // total aproximado en localStorage
// Se descartan los comandos que parecen contener credenciales (no se guardan secretos).
const SECRET = /(password|passwd|pwd|token|secret|api[-_]?key|authorization|bearer|securestring)/i;

export const isSensitive = (command: string) => SECRET.test(command);

export const defaultTitle = (command: string) => command.replace(/\s+/g, " ").trim().slice(0, 48) || "Sesión";

const size = (s: SessionRecord) => s.entries.reduce((n, e) => n + e.command.length + e.output.length, s.title.length);

export function loadSessions(): SessionRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((s) => s && typeof s.id === "string" && Array.isArray(s.entries)) : [];
  } catch {
    return [];
  }
}

export function saveSessions(list: SessionRecord[]) {
  let data = list;
  for (;;) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return;
    } catch {
      if (data.length <= 1) return; // sin espacio: no se guarda
      data = data.slice(0, Math.ceil(data.length / 2)); // descarta las más antiguas
    }
  }
}

/** Añade una entrada a la sesión `id` (la crea si no existe) y devuelve la lista, la más reciente primero. */
export function addEntry(list: SessionRecord[], id: string, shell: ShellKind, entry: Entry): SessionRecord[] {
  const cur = list.find((s) => s.id === id);
  const base: SessionRecord = cur ?? { id, title: defaultTitle(entry.command), shell, startedAt: entry.at, updatedAt: entry.at, entries: [] };
  const updated = { ...base, updatedAt: entry.at, entries: [...base.entries, entry].slice(-MAX_ENTRIES) };
  const next = [updated, ...list.filter((s) => s.id !== id)];
  let total = next.reduce((n, s) => n + size(s), 0);
  while (next.length > 1 && total > MAX_CHARS) total -= size(next.pop()!);
  return next;
}

export const renameSession = (list: SessionRecord[], id: string, title: string) =>
  title.trim() ? list.map((s) => (s.id === id ? { ...s, title: title.trim() } : s)) : list;

export const removeSession = (list: SessionRecord[], id: string) => list.filter((s) => s.id !== id);

export function searchSessions(list: SessionRecord[], q: string): SessionRecord[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return list;
  return list.filter((s) => s.title.toLowerCase().includes(needle) || s.entries.some((e) => e.command.toLowerCase().includes(needle)));
}

/** Recorta salidas largas conservando principio y final. */
export function clipOutput(text: string, max = 8000): string {
  return text.length <= max ? text : `${text.slice(0, 3000)}\n[… recortado …]\n${text.slice(-5000)}`;
}
