import { useCallback, useEffect, useRef, useState } from "react";
import { TerminalView, type PaneInfo } from "./components/TerminalView";
import { StatusBar } from "./components/StatusBar";
import { SessionsList } from "./components/SessionsList";
import { SessionDialog } from "./components/SessionDialog";
import { SettingsPanel } from "./components/SettingsPanel";
import { CommandPalette, type PaletteAction } from "./components/CommandPalette";
import { Sidebar, type SideTab } from "./components/Sidebar";
import { CommandEditor } from "./components/CommandEditor";
import { RunDialog } from "./components/RunDialog";
import { ImportExportDialog } from "./components/ImportExportDialog";
import { BASE_SHELLS, loadShells, shellLabel, type ShellKind } from "./lib/pty";
import { pickDirectory } from "./lib/dialog";
import { loadCommands, newCommand, saveCommands, type CustomCommand } from "./lib/commands";
import { comboFromEvent, type ActionId } from "./lib/shortcuts";
import {
  addEntry, isSensitive, loadSessions, removeSession, renameSession, saveSessions, type Entry, type SessionRecord,
} from "./lib/sessions";
import type { RunHooks } from "./lib/runner";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from "./lib/settings";
import { paneIds, removePane, splitPane, computeRects, type Direction } from "./lib/layout";
import { clearWorkspace, loadWorkspace, saveWorkspace, type Pane, type Tab, type Workspace } from "./lib/workspace";
import { applyChrome } from "./lib/theme";
import { formatDuration, notify } from "./lib/notify";
import { openFolder, openInVSCode } from "./lib/external";

const MAX_PANES = 16;
let nextId = 1;
const alloc = () => nextId++;

function newTab(shell: ShellKind, extra: { cwd?: string; input?: string; title?: string } = {}): Tab {
  const pane: Pane = { id: alloc(), shell, recId: crypto.randomUUID(), cwd: extra.cwd, input: extra.input };
  return {
    id: alloc(),
    title: extra.title ?? shellLabel(shell),
    renamed: extra.title !== undefined,
    layout: { kind: "pane", id: pane.id },
    panes: [pane],
    focused: pane.id,
  };
}

function removeTab(ws: Workspace, id: number): Workspace {
  const idx = ws.tabs.findIndex((t) => t.id === id);
  const tabs = ws.tabs.filter((t) => t.id !== id);
  const activeId = ws.activeId === id ? (tabs[Math.max(0, idx - 1)]?.id ?? null) : ws.activeId;
  return { tabs, activeId };
}

export function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [ws, setWs] = useState<Workspace>(() => {
    const restored = settings.restoreSession ? loadWorkspace(alloc) : null;
    if (restored) return restored;
    const t = newTab("powershell");
    return { tabs: [t], activeId: t.id };
  });
  const [showSettings, setShowSettings] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [commands, setCommands] = useState<CustomCommand[]>(loadCommands);
  const [editing, setEditing] = useState<CustomCommand | null>(null);
  const [running, setRunning] = useState<CustomCommand | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [sideTab, setSideTab] = useState<SideTab>("history");
  const [sessions, setSessions] = useState<SessionRecord[]>(loadSessions);
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const [info, setInfo] = useState<Record<number, PaneInfo>>({});
  const [shells, setShells] = useState(BASE_SHELLS);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  // Estado más reciente para callbacks que no deben cambiar de identidad.
  const live = useRef({ ws, info, settings });
  live.current = { ws, info, settings };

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
        if (t.id !== w.activeId || t.panes.length >= MAX_PANES) return t;
        const src = t.panes.find((p) => p.id === t.focused);
        // El panel nuevo abre en el directorio actual del panel que se divide.
        const cwd = live.current.info[t.focused]?.cwd ?? src?.cwd;
        const pane: Pane = { id: alloc(), shell: src?.shell ?? "powershell", recId: crypto.randomUUID(), cwd, soft: cwd !== undefined };
        return { ...t, layout: splitPane(t.layout, t.focused, dir, pane.id), panes: [...t.panes, pane], focused: pane.id };
      }),
    }));
  }, []);

  const closePane = useCallback(() => {
    setWs((w) => {
      const tab = w.tabs.find((t) => t.id === w.activeId);
      if (!tab) return w;
      const layout = removePane(tab.layout, tab.focused);
      if (!layout) return removeTab(w, tab.id);
      const order = paneIds(tab.layout);
      const idx = order.indexOf(tab.focused);
      const focused = order[idx - 1] ?? order[idx + 1];
      const panes = tab.panes.filter((p) => p.id !== tab.focused);
      return { ...w, tabs: w.tabs.map((t) => (t.id === tab.id ? { ...t, layout, panes, focused } : t)) };
    });
  }, []);

  const renameTab = (id: number, title: string) => {
    const name = title.trim();
    if (name) setWs((w) => ({ ...w, tabs: w.tabs.map((t) => (t.id === id ? { ...t, title: name, renamed: true } : t)) }));
    setRenamingId(null);
  };

  const moveTab = (fromId: number, toId: number) =>
    setWs((w) => {
      const from = w.tabs.findIndex((t) => t.id === fromId);
      const to = w.tabs.findIndex((t) => t.id === toId);
      if (from < 0 || to < 0 || from === to) return w;
      const tabs = [...w.tabs];
      tabs.splice(to, 0, tabs.splice(from, 1)[0]);
      return { ...w, tabs };
    });

  const focusPane = (tabId: number, paneId: number) =>
    setWs((w) => ({
      ...w,
      tabs: w.tabs.map((t) => (t.id === tabId && t.focused !== paneId ? { ...t, focused: paneId } : t)),
    }));

  const patchInfo = useCallback((paneId: number, patch: PaneInfo) => {
    setInfo((m) => {
      const cur = m[paneId] ?? {};
      return (Object.keys(patch) as (keyof PaneInfo)[]).every((k) => cur[k] === patch[k]) ? m : { ...m, [paneId]: { ...cur, ...patch } };
    });
  }, []);

  useEffect(() => saveSessions(sessions), [sessions]);

  // Zoom de la fuente (Ctrl +/-/0 y Ctrl+rueda).
  const zoom = useCallback((delta: number) => {
    setSettings((prev) => {
      const size = delta === 0 ? DEFAULT_SETTINGS.fontSize : Math.min(32, Math.max(8, prev.fontSize + delta));
      if (size === prev.fontSize) return prev;
      const next = { ...prev, fontSize: size };
      saveSettings(next);
      return next;
    });
  }, []);

  useEffect(() => applyChrome(settings.theme), [settings.theme]);

  // Restaurar sesión: se guarda el espacio de trabajo en cada cambio.
  useEffect(() => {
    if (settings.restoreSession) saveWorkspace(ws, (id) => info[id]?.cwd);
    else clearWorkspace();
  }, [ws, info, settings.restoreSession]);

  // Perfiles detectados (PowerShell 7, Git Bash, distros WSL): se consultan al necesitarlos.
  useEffect(() => {
    if (menuOpen || showPalette || editing) void loadShells().then(setShells);
  }, [menuOpen, showPalette, editing]);

  // Aviso nativo si un comando largo termina con la ventana (o la pestaña) en segundo plano.
  const commandFinished = useCallback((tabId: number, f: { command?: string; seconds: number }) => {
    const { ws: w, settings: st } = live.current;
    if (!st.notifySeconds || f.seconds < st.notifySeconds) return;
    if (document.hasFocus() && w.activeId === tabId) return;
    const cmd = f.command ? f.command.slice(0, 80) : "Comando";
    void notify("Kairo: comando terminado", `${cmd} · ${formatDuration(f.seconds)}`);
  }, []);

  const recordEntry = useCallback(
    (pane: Pane, entry: Entry) => {
      if (!settings.saveHistory || isSensitive(entry.command)) return;
      setSessions((l) => addEntry(l, pane.recId, pane.shell, entry));
    },
    [settings.saveHistory],
  );

  const pasteToTerminal = (text: string) => {
    setOpenSessionId(null);
    setTimeout(() => window.dispatchEvent(new CustomEvent("kairo:paste", { detail: text })), 0);
  };

  const changeDirectory = async () => {
    const dir = await pickDirectory(activeTab ? info[activeTab.focused]?.cwd : undefined);
    if (dir) window.dispatchEvent(new CustomEvent("kairo:cd", { detail: dir }));
  };

  const showHistory = () => {
    setSideTab("history");
    setShowSidebar(true);
  };
  const openSession = sessions.find((s) => s.id === openSessionId) ?? null;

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

  const dialogOpen = showSettings || showPalette || openSession !== null || editing !== null || running !== null || showImport;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.dataset.capture !== undefined) return; // capturando un atajo en un formulario
      const combo = comboFromEvent(e);
      if (!combo) return;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) && !t.classList.contains("xterm-helper-textarea");

      // Acciones de Kairo (los atajos de copiar/pegar/buscar los maneja cada terminal).
      const actions: Partial<Record<ActionId, () => void>> = {
        newTab: () => addTab("powershell"),
        closePane,
        splitRight: () => split("row"),
        splitDown: () => split("column"),
        palette: () => setShowPalette(true),
        sidebar: () => setShowSidebar((v) => !v),
        history: showHistory,
        settings: () => setShowSettings(true),
      };
      const action = (Object.keys(actions) as ActionId[]).find((id) => settings.shortcuts[id] === combo);
      // Comandos personalizados: solo abren el diálogo de ejecución (nunca ejecutan directo).
      const cmd = !action && !typing && !dialogOpen ? commands.find((c) => c.shortcut === combo) : undefined;
      const run = action ? actions[action] : cmd ? () => setRunning(cmd) : undefined;
      if (run) {
        e.preventDefault();
        e.stopPropagation(); // que no llegue a xterm
        run();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [addTab, closePane, split, commands, dialogOpen, settings.shortcuts]); // eslint-disable-line

  const sc = settings.shortcuts;
  const cwdNow = activeTab ? info[activeTab.focused]?.cwd : undefined;
  const paletteActions: PaletteAction[] = [
    ...shells.map((s) => ({ label: `Nueva pestaña: ${s.label}`, run: () => addTab(s.kind), hint: s.kind === "powershell" ? sc.newTab : undefined })),
    ...(activeTab ? [{ label: "Renombrar pestaña", run: () => setRenamingId(activeTab.id) }] : []),
    ...(cwdNow
      ? [
          { label: "Abrir directorio actual en el Explorador", run: () => openFolder(cwdNow) },
          { label: "Abrir directorio actual en VS Code", run: () => openInVSCode(cwdNow) },
        ]
      : []),
    { label: "Restablecer zoom", hint: "Ctrl+0", run: () => zoom(0) },
    { label: "Dividir panel a la derecha", hint: sc.splitRight, run: () => split("row") },
    { label: "Dividir panel hacia abajo", hint: sc.splitDown, run: () => split("column") },
    { label: "Cerrar panel", hint: sc.closePane, run: closePane },
    { label: "Buscar en la salida", hint: sc.find, run: () => window.dispatchEvent(new CustomEvent("kairo:find")) },
    { label: "Historial de comandos", hint: sc.history, run: showHistory },
    { label: "Cambiar directorio (explorador)…", run: () => void changeDirectory() },
    { label: "Configuración", hint: sc.settings, run: () => setShowSettings(true) },
    { label: "Mostrar/ocultar barra lateral de comandos", hint: sc.sidebar, run: () => setShowSidebar((v) => !v) },
    { label: "Nuevo comando personalizado", run: () => setEditing(newCommand()) },
    ...commands.map((c) => ({ label: `Ejecutar: ${c.name}`, hint: c.shortcut || undefined, run: () => setRunning(c) })),
  ];

  return (
    <div className="app">
      <header className="tabbar">
        <button title={`Comandos personalizados (${sc.sidebar})`} onClick={() => setShowSidebar((v) => !v)}>☰</button>
        <img src="/logo.png" className="brand" alt="Kairo" />
        <div className="tabs">
          {ws.tabs.map((t) => (
            <div
              key={t.id}
              className={`tab ${t.id === ws.activeId ? "active" : ""} ${dragId === t.id ? "dragging" : ""}`}
              draggable={renamingId !== t.id}
              onDragStart={() => setDragId(t.id)}
              onDragOver={(e) => dragId !== null && e.preventDefault()}
              onDrop={() => {
                if (dragId !== null) moveTab(dragId, t.id);
                setDragId(null);
              }}
              onDragEnd={() => setDragId(null)}
              onClick={() => setWs((w) => ({ ...w, activeId: t.id }))}
              onDoubleClick={() => setRenamingId(t.id)}
            >
              {t.panes.some((p) => info[p.id]?.status === "running") && <span className="dot" title="Ejecutando" />}
              {renamingId === t.id ? (
                <input
                  className="inline tab-input"
                  autoFocus
                  defaultValue={t.title}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => renameTab(t.id, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") renameTab(t.id, e.currentTarget.value);
                    else if (e.key === "Escape") setRenamingId(null);
                  }}
                />
              ) : (
                <span title="Doble clic para renombrar">{t.title}</span>
              )}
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
          <button title={`Nueva pestaña (${sc.newTab})`} onClick={() => setMenuOpen((o) => !o)}>+</button>
          {menuOpen && (
            <ul className="menu">
              {shells.map((s) => (
                <li key={s.kind} onClick={() => addTab(s.kind)}>{s.label}</li>
              ))}
            </ul>
          )}
        </div>
        <span className="spacer" />
        <button title={`Command Palette (${sc.palette})`} onClick={() => setShowPalette(true)}>⌘</button>
        <button title={`Configuración (${sc.settings})`} onClick={() => setShowSettings(true)}>⚙</button>
      </header>

      <div className="body">
      {showSidebar && (
        <Sidebar
          tab={sideTab}
          onTab={setSideTab}
          history={
            <SessionsList
              sessions={sessions}
              onOpen={(s) => setOpenSessionId(s.id)}
              onRename={(id, title) => setSessions((l) => renameSession(l, id, title))}
              onDelete={(id) => setSessions((l) => removeSession(l, id))}
            />
          }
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
        {ws.tabs.map((t) => {
          const rects = computeRects(t.layout);
          return (
            <div key={t.id} className={`tab-body ${t.panes.length > 1 ? "multi" : ""}`} style={{ display: t.id === ws.activeId ? "block" : "none" }}>
              {t.panes.map((p) => {
                const r = rects.get(p.id)!;
                return (
                  <div key={p.id} className="pane-slot" style={{ left: `${r.left}%`, top: `${r.top}%`, width: `${r.width}%`, height: `${r.height}%` }}>
                    <TerminalView
                      shell={p.shell}
                      cwd={p.cwd}
                      softCwd={p.soft}
                      initialInput={p.input}
                      settings={settings}
                      visible={t.id === ws.activeId}
                      focused={t.focused === p.id}
                      onFocus={() => focusPane(t.id, p.id)}
                      onInfo={(patch) => patchInfo(p.id, patch)}
                      onEntry={(entry) => recordEntry(p, entry)}
                      onFinish={(f) => commandFinished(t.id, f)}
                      onZoom={zoom}
                    />
                  </div>
                );
              })}
            </div>
          );
        })}
        {!activeTab && (
          <div className="empty">
            <img src="/logo.png" alt="" />
            <p>Ctrl+Shift+T para abrir una terminal</p>
          </div>
        )}
      </main>
      </div>
      {activeTab && (
        <StatusBar
          shellLabel={shellLabel(activeTab.panes.find((p) => p.id === activeTab.focused)?.shell ?? "powershell")}
          info={info[activeTab.focused]}
          onPickDir={() => void changeDirectory()}
        />
      )}

      {showSettings && <SettingsPanel settings={settings} commandShortcuts={commands.map((c) => c.shortcut).filter(Boolean)} onClearHistory={() => setSessions([])} onChange={updateSettings} onClose={() => setShowSettings(false)} />}
      {editing && <CommandEditor initial={editing} all={commands} shells={shells} reserved={Object.values(settings.shortcuts)} onSave={saveCommand} onClose={() => setEditing(null)} />}
      {running && <RunDialog command={running} openTab={openTab} onClose={() => setRunning(null)} />}
      {showImport && (
        <ImportExportDialog
          commands={commands}
          onImport={(list) => updateCommands([...commands, ...list])}
          onClose={() => setShowImport(false)}
        />
      )}
      {openSession && (
        <SessionDialog
          session={openSession}
          onRename={(title) => setSessions((l) => renameSession(l, openSession.id, title))}
          onPaste={pasteToTerminal}
          onOpenFolder={openFolder}
          onOpenVSCode={openInVSCode}
          onOpenTerminal={(cwd) => {
            setOpenSessionId(null);
            addTab(openSession.shell, { cwd, title: openSession.title });
          }}
          onClose={() => setOpenSessionId(null)}
        />
      )}
      {showPalette && <CommandPalette actions={paletteActions} onClose={() => setShowPalette(false)} />}
    </div>
  );
}
