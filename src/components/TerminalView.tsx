import { useEffect, useRef, useState } from "react";
import { Terminal, type IMarker } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebglAddon } from "@xterm/addon-webgl";
import { WebLinksAddon } from "@xterm/addon-web-links";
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
import { copyText, pasteText } from "../lib/clipboard";
import { cdCommand } from "../lib/dialog";
import { comboFromEvent } from "../lib/shortcuts";
import { clipOutput, type Entry } from "../lib/sessions";
import { xtermTheme } from "../lib/theme";
import { openUrl, revealInExplorer } from "../lib/external";

// Rutas de Windows (sin espacios) detectadas en la salida: Ctrl+clic las muestra en el Explorador.
const PATH_RE = /[A-Za-z]:\\(?:[^\\/:*?"<>|\s]+\\)*[^\\/:*?"<>|\s]*/g;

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
  /** Un comando terminó (solo shells con integración): comando, salida renderizada y directorio. */
  onEntry: (entry: Entry) => void;
  /** Un comando terminó tras `seconds` segundos (para avisar si fue largo). */
  onFinish: (info: { command?: string; seconds: number }) => void;
  /** Zoom de la fuente: +1 / -1, o 0 para restablecer. */
  onZoom: (delta: number) => void;
  /** El directorio viene de una sesión restaurada: si ya no existe, se abre en el directorio por defecto. */
  softCwd?: boolean;
}

export function TerminalView({ shell, cwd, softCwd, initialInput, settings, visible, focused, onFocus, onInfo, onEntry, onFinish, onZoom }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const searchRef = useRef<SearchAddon | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const cbRef = useRef({ onInfo, onEntry, onFinish, onZoom });
  cbRef.current = { onInfo, onEntry, onFinish, onZoom };

  const sessionRef = useRef<number | null>(null);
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
      theme: xtermTheme(s.theme),
    });
    const fit = new FitAddon();
    const search = new SearchAddon();
    term.loadAddon(fit);
    term.loadAddon(search);
    // Ctrl+clic en una URL http(s) la abre en el navegador.
    term.loadAddon(new WebLinksAddon((e, uri) => e.ctrlKey && openUrl(uri)));
    term.registerLinkProvider({
      provideLinks(y, callback) {
        const line = term.buffer.active.getLine(y - 1);
        if (!line) return callback(undefined);
        const text = line.translateToString(true);
        const links = [...text.matchAll(PATH_RE)].flatMap((m) => {
          const path = m[0].replace(/[.,;:)\]]+$/, "");
          if (path.length < 4) return [];
          const x = (m.index ?? 0) + 1;
          return [{ range: { start: { x, y }, end: { x: x + path.length - 1, y } }, text: path, activate: (ev: MouseEvent) => ev.ctrlKey && revealInExplorer(path) }];
        });
        callback(links.length ? links : undefined);
      },
    });
    termRef.current = term;
    fitRef.current = fit;
    searchRef.current = search;

    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== "keydown") return true;
      const combo = comboFromEvent(e);
      const sc = settingsRef.current.shortcuts;
      // Zoom: Ctrl +, Ctrl -, Ctrl 0 (la rueda con Ctrl se maneja aparte).
      const zoomBy: Record<string, number> = { "Ctrl+Equal": 1, "Ctrl+Shift+Equal": 1, "Ctrl+NumpadAdd": 1, "Ctrl+Minus": -1, "Ctrl+NumpadSubtract": -1, "Ctrl+0": 0, "Ctrl+Numpad0": 0 };
      if (combo && combo in zoomBy) {
        cbRef.current.onZoom(zoomBy[combo]);
        return false;
      }
      if (combo === sc.prevBlock || combo === sc.nextBlock) {
        jump(combo === sc.prevBlock ? -1 : 1);
        return false;
      }
      // Ctrl+C con texto seleccionado copia (como Windows Terminal); sin selección interrumpe.
      if (combo === sc.copy || (combo === "Ctrl+C" && term.hasSelection())) {
        const sel = term.getSelection();
        if (sel) void copyText(sel);
        term.clearSelection();
        return false;
      }
      if (combo === sc.paste) {
        void pasteText().then((t) => t && term.paste(t));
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
    // La salida de un comando es el texto renderizado entre dos marcas de prompt.
    let integrated = false;
    let pending: { command: string; cwd?: string } | null = null;
    let promptMark: IMarker | null = null;
    let curCwd: string | undefined;
    let runStart: number | null = null; // instante en que se pulsó Enter
    // Marcas de prompt vivas, para saltar entre comandos.
    const marks: IMarker[] = [];
    const jump = (dir: -1 | 1) => {
      const live = marks.filter((m) => m.line >= 0);
      const top = term.buffer.active.viewportY;
      if (dir < 0) {
        const target = [...live].reverse().find((m) => m.line < top);
        if (target) term.scrollToLine(target.line);
      } else {
        const target = live.find((m) => m.line > top);
        if (target) term.scrollToLine(target.line);
        else term.scrollToBottom();
      }
    };
    const outputSince = (from: IMarker, to: IMarker): string => {
      const buf = term.buffer.active;
      const lines: string[] = [];
      for (let i = from.line + 1; i < to.line; i++) {
        const l = buf.getLine(i);
        if (!l) continue;
        const t = l.translateToString(true);
        if (l.isWrapped && lines.length) lines[lines.length - 1] += t;
        else lines.push(t);
      }
      return lines.join("\n").trim();
    };
    // Etiqueta «Copiar» en la línea del comando: copia toda su salida sin seleccionarla.
    const addCopyBadge = (from: IMarker, to: IMarker) => {
      const deco = term.registerDecoration({ marker: from, anchor: "right", x: 1, width: 10, height: 1 });
      deco?.onRender((el) => {
        if (el.dataset.bound) return;
        el.dataset.bound = "1";
        el.classList.add("copy-badge");
        el.textContent = "Copiar";
        el.title = "Copiar la salida de este comando";
        el.addEventListener("mousedown", (e) => e.stopPropagation()); // no iniciar una selección
        el.addEventListener("click", () => {
          // Se relee del búfer (sin recortar); si la salida ya salió del historial de la terminal no hay nada que copiar.
          const text = from.line >= 0 && to.line >= 0 ? outputSince(from, to) : "";
          if (!text) {
            el.textContent = "Sin salida";
          } else {
            void copyText(text);
            el.textContent = "Copiado ✓";
            el.classList.add("done");
          }
          setTimeout(() => {
            el.textContent = "Copiar";
            el.classList.remove("done");
          }, 1500);
        });
      });
    };
    term.parser.registerOscHandler(133, (data) => {
      if (data.startsWith("E;")) {
        pending = { command: data.slice(2), cwd: curCwd }; // cwd todavía es el del comando ejecutado
      } else if (data === "A") {
        integrated = true;
        const mark = term.registerMarker(0);
        if (promptMark && mark && promptMark.line >= 0) {
          const output = outputSince(promptMark, mark);
          if (pending) cbRef.current.onEntry({ command: pending.command, output: clipOutput(output), cwd: pending.cwd, at: Date.now() });
          if (output) addCopyBadge(promptMark, mark);
        }
        if (runStart !== null) {
          cbRef.current.onFinish({ command: pending?.command, seconds: (Date.now() - runStart) / 1000 });
          runStart = null;
        }
        pending = null;
        // Los marcadores no se liberan a mano: xterm los descarta cuando su línea sale del historial.
        promptMark = mark ?? null;
        if (mark) {
          marks.push(mark);
          mark.onDispose(() => {
            const i = marks.indexOf(mark);
            if (i >= 0) marks.splice(i, 1);
          });
        }
        cbRef.current.onInfo({ status: "idle" });
      }
      return true;
    });
    term.parser.registerOscHandler(9, (data) => {
      if (!data.startsWith("9;")) return false;
      curCwd = data.slice(2).replace(/^"|"$/g, "");
      cbRef.current.onInfo({ cwd: curCwd });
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
      el.addEventListener(
        "wheel",
        (e) => {
          if (!e.ctrlKey) return;
          e.preventDefault();
          e.stopPropagation();
          cbRef.current.onZoom(e.deltaY < 0 ? 1 : -1);
        },
        { passive: false, capture: true },
      );

      try {
        const startDir = cwd || settingsRef.current.startDir || undefined;
        const open = (dir?: string) =>
          spawnSession({ shell, cwd: dir, cols: term.cols, rows: term.rows, onData: (bytes) => term.write(bytes) });
        const id = await open(startDir).catch((e) => {
          if (softCwd && startDir) return open(undefined); // carpeta restaurada que ya no existe
          throw e;
        });
        if (disposed) {
          void killSession(id);
          return;
        }
        sessionId = id;
        sessionRef.current = id;
        term.onData((d) => {
          if (integrated && d.includes("\r")) {
            runStart ??= Date.now();
            cbRef.current.onInfo({ status: "running" });
          }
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
    term.options.theme = xtermTheme(settings.theme);
    fitRef.current?.fit();
  }, [settings.fontFamily, settings.fontSize, settings.cursorStyle, settings.cursorBlink, settings.theme]);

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

  // Cambiar de directorio desde el selector de carpetas: escribe el `cd` en el panel activo.
  useEffect(() => {
    if (!visible || !focused) return;
    const go = (e: Event) => {
      const id = sessionRef.current;
      const cmd = cdCommand(shell, (e as CustomEvent<string>).detail);
      if (id === null || !cmd) return;
      // Esc borra lo que hubiera escrito en la línea (PowerShell/CMD); en bash haría de prefijo Alt.
      const clear = shell.startsWith("wsl") || shell === "gitbash" ? "" : "\x1b";
      void writeSession(id, clear + cmd + "\r").catch(() => undefined);
      termRef.current?.focus();
    };
    window.addEventListener("kairo:cd", go);
    return () => window.removeEventListener("kairo:cd", go);
  }, [visible, focused, shell]);

  // Clic derecho: copia si hay selección; si no, pega (como Windows Terminal).
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const term = termRef.current;
    if (!term) return;
    if (term.hasSelection()) {
      void copyText(term.getSelection());
      term.clearSelection();
    } else {
      void pasteText().then((t) => t && term.paste(t));
    }
  };

  const closeSearch = () => {
    setSearchOpen(false);
    searchRef.current?.clearDecorations();
    termRef.current?.focus();
  };

  return (
    <div className={`pane ${focused ? "focused" : ""}`} onMouseDown={onFocus} onContextMenu={onContextMenu}>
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
