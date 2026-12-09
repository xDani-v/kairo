import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebglAddon } from "@xterm/addon-webgl";
import "@xterm/xterm/css/xterm.css";
import {
  killSession,
  onSessionExit,
  resizeSession,
  spawnSession,
  writeSession,
  type ShellKind,
} from "../lib/pty";
import { fontStack, type Settings } from "../lib/settings";
import { comboFromEvent } from "../lib/shortcuts";

export interface PaneInfo {
  cwd?: string;
  /** Solo se conoce si el shell tiene integración (PowerShell, CMD). */
  status?: "idle" | "running" | "exited";
}

interface Props {
  shell: ShellKind;
  cwd?: string;
  initialInput?: string;
  settings: Settings;
  visible: boolean; // la pestaña está a la vista
  focused: boolean; // es el panel activo de la pestaña
  onFocus: () => void;
  onInfo: (patch: PaneInfo) => void;
  onCommand: (command: string) => void;
}

export function TerminalView({ shell, cwd, initialInput, settings, visible, focused, onFocus, onInfo, onCommand }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const searchRef = useRef<SearchAddon | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const cbRef = useRef({ onInfo, onCommand });
  cbRef.current = { onInfo, onCommand };

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const el = host.current!;
    const s = settingsRef.current;
    let disposed = false;
    let sessionId: number | null = null;
    let unlistenExit: (() => void) | null = null;

    const term = new Terminal({
      fontFamily: fontStack(s),
      fontSize: s.fontSize,
      cursorStyle: s.cursorStyle,
      cursorBlink: s.cursorBlink,
      scrollback: 5000,
      allowProposedApi: true,
      theme: { background: "#0b0b0d", foreground: "#e6e6e9", cursor: "#e6e6e9" },
    });
    const fit = new FitAddon();
    const search = new SearchAddon();
    term.loadAddon(fit);
    term.loadAddon(search);
    termRef.current = term;
    fitRef.current = fit;
    searchRef.current = search;

    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== "keydown") return true;
      const combo = comboFromEvent(e);
      const sc = settingsRef.current.shortcuts;
      if (combo === sc.copy) {
        const sel = term.getSelection();
        if (sel) void navigator.clipboard.writeText(sel);
        return false;
      }
      if (combo === sc.paste) {
        void navigator.clipboard.readText().then((t) => term.paste(t));
        return false;
      }
      if (combo === sc.find) {
        setSearchOpen(true);
        return false;
      }
      return true;
    });

    // Integración de shell: OSC 133;A = prompt listo, 133;E;<cmd> = comando ejecutado,
    // OSC 9;9;<ruta> = directorio actual.
    let integrated = false;
    term.parser.registerOscHandler(133, (data) => {
      if (data === "A") {
        integrated = true;
        cbRef.current.onInfo({ status: "idle" });
      } else if (data.startsWith("E;")) {
        cbRef.current.onCommand(data.slice(2));
      }
      return true;
    });
    term.parser.registerOscHandler(9, (data) => {
      if (!data.startsWith("9;")) return false;
      cbRef.current.onInfo({ cwd: data.slice(2).replace(/^"|"$/g, "") });
      return true;
    });

    const observer = new ResizeObserver(() => {
      if (el.clientWidth > 0) fit.fit();
    });

    (async () => {
      // La fuente debe estar cargada antes de medir las celdas.
      await document.fonts.load(`${s.fontSize}px ${fontStack(s)}`).catch(() => undefined);
      if (disposed) return;
      term.open(el);
      try {
        term.loadAddon(new WebglAddon());
      } catch {
        /* sin WebGL: renderizador por defecto */
      }
      fit.fit();

      try {
        const id = await spawnSession({
          shell,
          cwd: cwd || settingsRef.current.startDir || undefined,
          cols: term.cols,
          rows: term.rows,
          onData: (bytes) => term.write(bytes),
        });
        if (disposed) {
          void killSession(id);
          return;
        }
        sessionId = id;
        term.onData((d) => {
          if (integrated && d.includes("\r")) cbRef.current.onInfo({ status: "running" });
          void writeSession(id, d).catch(() => undefined);
        });
        term.onResize(({ cols, rows }) => void resizeSession(id, cols, rows));
        void resizeSession(id, term.cols, term.rows);
        if (initialInput) void writeSession(id, initialInput + "\r").catch(() => undefined);
        const unlisten = await onSessionExit((exitId, code) => {
          if (exitId === id) {
            cbRef.current.onInfo({ status: "exited" });
            term.write(
              `\r\n\x1b[2m[Proceso finalizado${code === null ? "" : ` con código ${code}`}]\x1b[0m\r\n`,
            );
          }
        });
        if (disposed) unlisten();
        else unlistenExit = unlisten;
      } catch (err) {
        term.write(`\x1b[31mError al iniciar la terminal: ${String(err)}\x1b[0m\r\n`);
      }
      observer.observe(el);
    })();

    return () => {
      disposed = true;
      observer.disconnect();
      unlistenExit?.();
      if (sessionId !== null) void killSession(sessionId);
      term.dispose();
    };
  }, [shell]);

  // Aplicar cambios de configuración a terminales abiertas.
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.fontFamily = fontStack(settings);
    term.options.fontSize = settings.fontSize;
    term.options.cursorStyle = settings.cursorStyle;
    term.options.cursorBlink = settings.cursorBlink;
    fitRef.current?.fit();
  }, [settings.fontFamily, settings.fontSize, settings.cursorStyle, settings.cursorBlink]);

  // Al mostrar la pestaña o enfocar el panel: reajustar y dar foco.
  useEffect(() => {
    if (!visible || !focused) return;
    requestAnimationFrame(() => {
      fitRef.current?.fit();
      if (!searchOpen) termRef.current?.focus();
    });
  }, [visible, focused]);

  // Acción "Buscar" de la Command Palette: solo responde el panel activo.
  useEffect(() => {
    if (!visible || !focused) return;
    const open = () => setSearchOpen(true);
    window.addEventListener("kairo:find", open);
    return () => window.removeEventListener("kairo:find", open);
  }, [visible, focused]);

  // Pegar texto desde el historial (sin ejecutarlo): solo responde el panel activo.
  useEffect(() => {
    if (!visible || !focused) return;
    const paste = (e: Event) => {
      termRef.current?.paste((e as CustomEvent<string>).detail);
      termRef.current?.focus();
    };
    window.addEventListener("kairo:paste", paste);
    return () => window.removeEventListener("kairo:paste", paste);
  }, [visible, focused]);

  const closeSearch = () => {
    setSearchOpen(false);
    searchRef.current?.clearDecorations();
    termRef.current?.focus();
  };

  return (
    <div className={`pane ${focused ? "focused" : ""}`} onMouseDown={onFocus}>
      <div ref={host} className="terminal-host" />
      {searchOpen && (
        <div className="search">
          <input
            autoFocus
            placeholder="Buscar"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              searchRef.current?.findNext(e.target.value, { incremental: true });
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeSearch();
              else if (e.key === "Enter") {
                if (e.shiftKey) searchRef.current?.findPrevious(query);
                else searchRef.current?.findNext(query);
              }
            }}
          />
          <button title="Anterior (Shift+Enter)" onClick={() => searchRef.current?.findPrevious(query)}>↑</button>
          <button title="Siguiente (Enter)" onClick={() => searchRef.current?.findNext(query)}>↓</button>
          <button title="Cerrar (Esc)" onClick={closeSearch}>×</button>
        </div>
      )}
    </div>
  );
}
