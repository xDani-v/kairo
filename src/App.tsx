import { useCallback, useEffect, useState } from "react";
import { TerminalView } from "./components/TerminalView";
import { SettingsPanel } from "./components/SettingsPanel";
import { CommandPalette, type PaletteAction } from "./components/CommandPalette";
import { Sidebar } from "./components/Sidebar";
import { CommandEditor } from "./components/CommandEditor";
import { RunDialog } from "./components/RunDialog";
import { ImportExportDialog } from "./components/ImportExportDialog";
import { SHELLS, type ShellKind } from "./lib/pty";
import {
  comboFromEvent, loadCommands, newCommand, saveCommands, type CustomCommand,
} from "./lib/commands";
import type { RunHooks } from "./lib/runner";
import { loadSettings, saveSettings, type Settings } from "./lib/settings";

type Direction = "row" | "column";
interface Pane {
  id: number;
  shell: ShellKind;
  cwd?: string; // sobrescribe el directorio inicial de la configuración
  input?: string; // texto que se escribe al iniciar (comando de «terminal nueva»)
}
// Disposición plana: todos los paneles de una pestaña se reparten en una dirección.
interface Tab {
  id: number;
  title: string;
  dir: Direction;
  panes: Pane[];
  focused: number;
}
interface Workspace {
  tabs: Tab[];
  activeId: number | null;
}

let nextId = 1;
const label = (shell: ShellKind) => SHELLS.find((s) => s.kind === shell)!.label;

function newTab(shell: ShellKind, extra: { cwd?: string; input?: string; title?: string } = {}): Tab {
  const pane: Pane = { id: nextId++, shell, cwd: extra.cwd, input: extra.input };
  return { id: nextId++, title: extra.title ?? label(shell), dir: "row", panes: [pane], focused: pane.id };
}

function removeTab(ws: Workspace, id: number): Workspace {
  const idx = ws.tabs.findIndex((t) => t.id === id);
  const tabs = ws.tabs.filter((t) => t.id !== id);
  const activeId = ws.activeId === id ? (tabs[Math.max(0, idx - 1)]?.id ?? null) : ws.activeId;
  return { tabs, activeId };
}

export function App() {
  const [ws, setWs] = useState<Workspace>(() => {
    const t = newTab("powershell");
    return { tabs: [t], activeId: t.id };
  });
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [commands, setCommands] = useState<CustomCommand[]>(loadCommands);
  const [editing, setEditing] = useState<CustomCommand | null>(null);
  const [running, setRunning] = useState<CustomCommand | null>(null);
  const [showImport, setShowImport] = useState(false);

  const activeTab = ws.tabs.find((t) => t.id === ws.activeId) ?? null;

  const addTab = useCallback((shell: ShellKind, extra?: { cwd?: string; input?: string; title?: string }) => {
    const t = newTab(shell, extra);
    setWs((w) => ({ tabs: [...w.tabs, t], activeId: t.id }));
    setMenuOpen(false);
  }, []);

  const closeTab = useCallback((id: number) => setWs((w) => removeTab(w, id)), []);

  const split = useCallback((dir: Direction) => {
    setWs((w) => ({
      ...w,
      tabs: w.tabs.map((t) => {
        if (t.id !== w.activeId) return t;
        const shell = t.panes.find((p) => p.id === t.focused)?.shell ?? "powershell";
        const pane = { id: nextId++, shell };
        return { ...t, dir, panes: [...t.panes, pane], focused: pane.id };
      }),
    }));
  }, []);

  const closePane = useCallback(() => {
    setWs((w) => {
      const tab = w.tabs.find((t) => t.id === w.activeId);
      if (!tab) return w;
      if (tab.panes.length === 1) return removeTab(w, tab.id);
      const idx = tab.panes.findIndex((p) => p.id === tab.focused);
      const panes = tab.panes.filter((p) => p.id !== tab.focused);
      const focused = panes[Math.max(0, idx - 1)].id;
      return { ...w, tabs: w.tabs.map((t) => (t.id === tab.id ? { ...t, panes, focused } : t)) };
    });
  }, []);

  const focusPane = (tabId: number, paneId: number) =>
    setWs((w) => ({
      ...w,
      tabs: w.tabs.map((t) => (t.id === tabId && t.focused !== paneId ? { ...t, focused: paneId } : t)),
    }));

  const updateSettings = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
  };

  const updateCommands = (next: CustomCommand[]) => {
    setCommands(next);
    saveCommands(next);
  };
  const saveCommand = (c: CustomCommand) => {
    updateCommands(commands.some((x) => x.id === c.id) ? commands.map((x) => (x.id === c.id ? c : x)) : [...commands, c]);
    setEditing(null);
  };
  const duplicate = (c: CustomCommand) =>
    updateCommands([...commands, { ...c, id: crypto.randomUUID(), name: `${c.name} (copia)`, shortcut: "", favorite: false }]);

  const openTab: RunHooks["openTab"] = useCallback(
    ({ shell, cwd, input, title }) => addTab(shell, { cwd, input, title }),
    [addTab],
  );

  const dialogOpen = showSettings || showPalette || editing !== null || running !== null || showImport;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Atajos de comandos personalizados: solo abren el diálogo de ejecución (nunca ejecutan directo).
      if (!e.shiftKey || !e.ctrlKey) {
        const t = e.target as HTMLElement;
        const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) && !t.classList.contains("xterm-helper-textarea");
        const combo = comboFromEvent(e);
        const cmd = combo && !typing && !dialogOpen ? commands.find((c) => c.shortcut === combo) : undefined;
        if (cmd) {
          e.preventDefault();
          e.stopPropagation();
          setRunning(cmd);
          return;
        }
      }
      if (!e.ctrlKey || !e.shiftKey) return;
      const actions: Record<string, () => void> = {
        KeyT: () => addTab("powershell"),
        KeyW: closePane,
        KeyD: () => split("row"),
        KeyE: () => split("column"),
        KeyP: () => setShowPalette(true),
        KeyB: () => setShowSidebar((v) => !v),
        Comma: () => setShowSettings(true),
      };
      const run = actions[e.code];
      if (run) {
        e.preventDefault();
        e.stopPropagation(); // que no llegue a xterm
        run();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [addTab, closePane, split, commands, dialogOpen]);

  const paletteActions: PaletteAction[] = [
    ...SHELLS.map((s) => ({ label: `Nueva pestaña: ${s.label}`, run: () => addTab(s.kind), hint: s.kind === "powershell" ? "Ctrl+Shift+T" : undefined })),
    { label: "Dividir panel a la derecha", hint: "Ctrl+Shift+D", run: () => split("row") },
    { label: "Dividir panel hacia abajo", hint: "Ctrl+Shift+E", run: () => split("column") },
    { label: "Cerrar panel", hint: "Ctrl+Shift+W", run: closePane },
    { label: "Buscar en la salida", hint: "Ctrl+Shift+F", run: () => window.dispatchEvent(new CustomEvent("kairo:find")) },
    { label: "Configuración", hint: "Ctrl+Shift+,", run: () => setShowSettings(true) },
    { label: "Mostrar/ocultar barra lateral de comandos", hint: "Ctrl+Shift+B", run: () => setShowSidebar((v) => !v) },
    { label: "Nuevo comando personalizado", run: () => setEditing(newCommand()) },
    ...commands.map((c) => ({ label: `Ejecutar: ${c.name}`, hint: c.shortcut || undefined, run: () => setRunning(c) })),
  ];

  return (
    <div className="app">
      <header className="tabbar">
        <button title="Comandos personalizados (Ctrl+Shift+B)" onClick={() => setShowSidebar((v) => !v)}>☰</button>
        <img src="/logo.png" className="brand" alt="Kairo" />
        <div className="tabs">
          {ws.tabs.map((t) => (
            <div
              key={t.id}
              className={`tab ${t.id === ws.activeId ? "active" : ""}`}
              onClick={() => setWs((w) => ({ ...w, activeId: t.id }))}
            >
              <span>{t.title}</span>
              <button
                className="close"
                title="Cerrar pestaña"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(t.id);
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="new-tab">
          <button title="Nueva pestaña (Ctrl+Shift+T)" onClick={() => setMenuOpen((o) => !o)}>+</button>
          {menuOpen && (
            <ul className="menu">
              {SHELLS.map((s) => (
                <li key={s.kind} onClick={() => addTab(s.kind)}>{s.label}</li>
              ))}
            </ul>
          )}
        </div>
        <span className="spacer" />
        <button title="Command Palette (Ctrl+Shift+P)" onClick={() => setShowPalette(true)}>⌘</button>
        <button title="Configuración (Ctrl+Shift+,)" onClick={() => setShowSettings(true)}>⚙</button>
      </header>

      <div className="body">
      {showSidebar && (
        <Sidebar
          commands={commands}
          onRun={setRunning}
          onEdit={setEditing}
          onDuplicate={duplicate}
          onDelete={(c) => updateCommands(commands.filter((x) => x.id !== c.id))}
          onToggleFavorite={(c) => updateCommands(commands.map((x) => (x.id === c.id ? { ...x, favorite: !x.favorite } : x)))}
          onNew={() => setEditing(newCommand())}
          onImportExport={() => setShowImport(true)}
        />
      )}
      <main className="content">
        {ws.tabs.map((t) => (
          <div key={t.id} className="tab-body" style={{ display: t.id === ws.activeId ? "flex" : "none", flexDirection: t.dir }}>
            {t.panes.map((p) => (
              <TerminalView
                key={p.id}
                shell={p.shell}
                cwd={p.cwd}
                initialInput={p.input}
                settings={settings}
                visible={t.id === ws.activeId}
                focused={t.focused === p.id}
                onFocus={() => focusPane(t.id, p.id)}
              />
            ))}
          </div>
        ))}
        {!activeTab && (
          <div className="empty">
            <img src="/logo.png" alt="" />
            <p>Ctrl+Shift+T para abrir una terminal</p>
          </div>
        )}
      </main>
      </div>

      {showSettings && <SettingsPanel settings={settings} onChange={updateSettings} onClose={() => setShowSettings(false)} />}
      {editing && <CommandEditor initial={editing} all={commands} onSave={saveCommand} onClose={() => setEditing(null)} />}
      {running && <RunDialog command={running} openTab={openTab} onClose={() => setRunning(null)} />}
      {showImport && (
        <ImportExportDialog
          commands={commands}
          onImport={(list) => updateCommands([...commands, ...list])}
          onClose={() => setShowImport(false)}
        />
      )}
      {showPalette && <CommandPalette actions={paletteActions} onClose={() => setShowPalette(false)} />}
    </div>
  );
}
