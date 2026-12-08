import { useCallback, useEffect, useState } from "react";
import { TerminalView } from "./components/TerminalView";
import { SHELLS, type ShellKind } from "./lib/pty";

interface Tab {
  id: number;
  shell: ShellKind;
  title: string;
}

let nextTabId = 1;

export function App() {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const addTab = useCallback((shell: ShellKind) => {
    const id = nextTabId++;
    const label = SHELLS.find((s) => s.kind === shell)!.label;
    setTabs((t) => [...t, { id, shell, title: label }]);
    setActiveId(id);
    setMenuOpen(false);
  }, []);

  const closeTab = useCallback((id: number) => {
    setTabs((t) => {
      const idx = t.findIndex((x) => x.id === id);
      const rest = t.filter((x) => x.id !== id);
      setActiveId((cur) => (cur === id ? (rest[Math.max(0, idx - 1)]?.id ?? null) : cur));
      return rest;
    });
  }, []);

  // Primera pestaña al iniciar.
  useEffect(() => {
    addTab("powershell");
  }, [addTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || !e.shiftKey) return;
      if (e.code === "KeyT") {
        e.preventDefault();
        addTab("powershell");
      } else if (e.code === "KeyW" && activeId !== null) {
        e.preventDefault();
        closeTab(activeId);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [activeId, addTab, closeTab]);

  return (
    <div className="app">
      <header className="tabbar">
        <img src="/logo.png" className="brand" alt="Kairo" />
        <div className="tabs">
          {tabs.map((t) => (
            <div
              key={t.id}
              className={`tab ${t.id === activeId ? "active" : ""}`}
              onClick={() => setActiveId(t.id)}
            >
              <span>{t.title}</span>
              <button
                className="close"
                title="Cerrar (Ctrl+Shift+W)"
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
          <button title="Nueva pestaña (Ctrl+Shift+T)" onClick={() => setMenuOpen((o) => !o)}>
            +
          </button>
          {menuOpen && (
            <ul className="menu">
              {SHELLS.map((s) => (
                <li key={s.kind} onClick={() => addTab(s.kind)}>
                  {s.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>
      <main className="content">
        {tabs.map((t) => (
          <TerminalView key={t.id} shell={t.shell} active={t.id === activeId} />
        ))}
        {tabs.length === 0 && (
          <div className="empty">
            <img src="/logo.png" alt="" />
            <p>Ctrl+Shift+T para abrir una terminal</p>
          </div>
        )}
      </main>
    </div>
  );
}
