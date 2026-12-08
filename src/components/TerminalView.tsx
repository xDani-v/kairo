import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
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

const FONT = "'JetBrains Mono', Consolas, monospace";

interface Props {
  shell: ShellKind;
  active: boolean;
}

export function TerminalView({ shell, active }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const termRef = useRef<Terminal | null>(null);

  useEffect(() => {
    const el = host.current!;
    let disposed = false;
    let sessionId: number | null = null;
    let unlistenExit: (() => void) | null = null;

    const term = new Terminal({
      fontFamily: FONT,
      fontSize: 14,
      cursorBlink: true,
      scrollback: 5000,
      allowProposedApi: true,
      theme: { background: "#0b0b0d", foreground: "#e6e6e9", cursor: "#e6e6e9" },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    termRef.current = term;
    fitRef.current = fit;

    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== "keydown" || !e.ctrlKey || !e.shiftKey) return true;
      if (e.code === "KeyC") {
        const sel = term.getSelection();
        if (sel) void navigator.clipboard.writeText(sel);
        return false;
      }
      if (e.code === "KeyV") {
        void navigator.clipboard.readText().then((t) => term.paste(t));
        return false;
      }
      return true;
    });

    const observer = new ResizeObserver(() => {
      if (el.clientWidth > 0) fit.fit();
    });

    (async () => {
      // La fuente debe estar cargada antes de medir las celdas.
      await document.fonts.load(`14px ${FONT}`).catch(() => undefined);
      if (disposed) return;
      term.open(el);
      try {
        term.loadAddon(new WebglAddon());
      } catch {
        /* sin WebGL: renderizador DOM/canvas por defecto */
      }
      fit.fit();

      try {
        const id = await spawnSession({
          shell,
          cols: term.cols,
          rows: term.rows,
          onData: (bytes) => term.write(bytes),
        });
        if (disposed) {
          void killSession(id);
          return;
        }
        sessionId = id;
        term.onData((d) => void writeSession(id, d).catch(() => undefined));
        term.onResize(({ cols, rows }) => void resizeSession(id, cols, rows));
        void resizeSession(id, term.cols, term.rows);
        const unlisten = await onSessionExit((exitId, code) => {
          if (exitId === id) {
            term.write(`\r\n\x1b[2m[Proceso finalizado${code === null ? "" : ` con código ${code}`}]\x1b[0m\r\n`);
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

  // Al volver a mostrar la pestaña: reajustar tamaño y devolver el foco.
  useEffect(() => {
    if (!active) return;
    requestAnimationFrame(() => {
      fitRef.current?.fit();
      termRef.current?.focus();
    });
  }, [active]);

  return <div ref={host} className="terminal-host" style={{ display: active ? "block" : "none" }} />;
}
