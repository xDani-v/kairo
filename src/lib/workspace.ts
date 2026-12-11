import { isShellKind, type ShellKind } from "./pty.ts";
import { paneIds, type Direction, type Node } from "./layout.ts";

export interface Pane {
  id: number;
  shell: ShellKind;
  recId: string; // id de la sesión en el historial
  cwd?: string; // sobrescribe el directorio inicial de la configuración
  input?: string; // texto que se escribe al iniciar (comando de «terminal nueva»)
  soft?: boolean; // el cwd viene de una sesión restaurada (si no existe, se ignora)
}

export interface Tab {
  id: number;
  title: string;
  renamed: boolean; // el usuario cambió el título
  layout: Node;
  panes: Pane[];
  focused: number;
}

export interface Workspace {
  tabs: Tab[];
  activeId: number | null;
}

// --- Persistencia de la sesión (pestañas, paneles y directorios; los procesos no se restauran) ---

type SNode = { kind: "pane"; shell: ShellKind; cwd?: string } | { kind: "split"; dir: Direction; children: SNode[] };
interface STab {
  title: string;
  renamed: boolean;
  layout: SNode;
  focused: number; // posición del panel enfocado en el orden del árbol
}
interface Snapshot {
  tabs: STab[];
  active: number;
}

const KEY = "kairo.workspace";
const MAX_TABS = 30;
const MAX_PANES = 16;

export function snapshotOf(ws: Workspace, cwdOf: (paneId: number) => string | undefined): Snapshot {
  const conv = (t: Tab, n: Node): SNode => {
    if (n.kind === "split") return { kind: "split", dir: n.dir, children: n.children.map((c) => conv(t, c)) };
    const p = t.panes.find((x) => x.id === n.id)!;
    return { kind: "pane", shell: p.shell, cwd: cwdOf(p.id) ?? p.cwd };
  };
  return {
    tabs: ws.tabs.map((t) => ({
      title: t.title,
      renamed: t.renamed,
      layout: conv(t, t.layout),
      focused: Math.max(0, paneIds(t.layout).indexOf(t.focused)),
    })),
    active: Math.max(0, ws.tabs.findIndex((t) => t.id === ws.activeId)),
  };
}

/** Reconstruye un espacio de trabajo desde datos no confiables; null si no hay nada utilizable. */
export function restoreFrom(raw: unknown, alloc: () => number): Workspace | null {
  const snap = raw as Partial<Snapshot> | null;
  if (!snap || !Array.isArray(snap.tabs)) return null;
  const tabs: Tab[] = [];
  for (const st of snap.tabs.slice(0, MAX_TABS)) {
    const panes: Pane[] = [];
    const build = (n: any, depth: number): Node | null => {
      if (!n || depth > 8 || panes.length >= MAX_PANES) return null;
      if (n.kind === "pane" && isShellKind(n.shell)) {
        const pane: Pane = { id: alloc(), shell: n.shell, recId: crypto.randomUUID(), cwd: typeof n.cwd === "string" && n.cwd ? n.cwd : undefined };
        pane.soft = pane.cwd !== undefined;
        panes.push(pane);
        return { kind: "pane", id: pane.id };
      }
      if (n.kind === "split" && (n.dir === "row" || n.dir === "column") && Array.isArray(n.children)) {
        const children = n.children.map((c: unknown) => build(c, depth + 1)).filter((c: Node | null): c is Node => c !== null);
        if (children.length === 0) return null;
        return children.length === 1 ? children[0] : { kind: "split", dir: n.dir, children };
      }
      return null;
    };
    const layout = build(st?.layout, 0);
    if (!layout) continue;
    const ids = paneIds(layout);
    tabs.push({
      id: alloc(),
      title: typeof st.title === "string" && st.title ? st.title : "Terminal",
      renamed: st.renamed === true,
      layout,
      panes,
      focused: ids[Math.min(Math.max(0, Number(st.focused) || 0), ids.length - 1)],
    });
  }
  if (tabs.length === 0) return null;
  return { tabs, activeId: tabs[Math.min(Math.max(0, Number(snap.active) || 0), tabs.length - 1)].id };
}

export const saveWorkspace = (ws: Workspace, cwdOf: (paneId: number) => string | undefined) =>
  localStorage.setItem(KEY, JSON.stringify(snapshotOf(ws, cwdOf)));

export const clearWorkspace = () => localStorage.removeItem(KEY);

export function loadWorkspace(alloc: () => number): Workspace | null {
  try {
    return restoreFrom(JSON.parse(localStorage.getItem(KEY) ?? "null"), alloc);
  } catch {
    return null;
  }
}
