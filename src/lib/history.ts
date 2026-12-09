const KEY = "kairo.history";
const MAX = 1000;
// Se descarta cualquier comando que parezca contener credenciales (no se guardan secretos).
const SECRET = /(password|passwd|pwd|token|secret|api[-_]?key|authorization|bearer|securestring)/i;

/** Historial, del más reciente al más antiguo. */
export function loadHistory(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function addHistory(command: string) {
  const text = command.trim();
  if (!text || text.length > 2000 || SECRET.test(text)) return;
  const list = [text, ...loadHistory().filter((c) => c !== text)].slice(0, MAX);
  localStorage.setItem(KEY, JSON.stringify(list));
}

export const clearHistory = () => localStorage.removeItem(KEY);
