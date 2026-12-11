import { useState } from "react";
import type { SessionRecord } from "../lib/sessions";
import { shellLabel } from "../lib/pty";
import { copyText } from "../lib/clipboard";

interface Props {
  session: SessionRecord;
  onRename: (title: string) => void;
  onPaste: (command: string) => void;
  onOpenTerminal: (cwd?: string) => void;
  onOpenFolder: (cwd: string) => void;
  onOpenVSCode: (cwd: string) => void;
  onClose: () => void;
}

const PREVIEW_LINES = 8;

export function SessionDialog({ session, onRename, onPaste, onOpenTerminal, onOpenFolder, onOpenVSCode, onClose }: Props) {
  const [title, setTitle] = useState(session.title);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const lastCwd = [...session.entries].reverse().find((e) => e.cwd)?.cwd;

  const toggle = (i: number) =>
    setExpanded((s) => {
      const n = new Set(s);
      n.has(i) ? n.delete(i) : n.add(i);
      return n;
    });

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="dialog wide" onMouseDown={(e) => e.stopPropagation()}>
        <input
          className="title-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => (title.trim() ? onRename(title) : setTitle(session.title))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          title="Editar título"
        />
        <p className="hint">
          {shellLabel(session.shell)} · iniciada {new Date(session.startedAt).toLocaleString()} · {session.entries.length} comando(s)
        </p>
        <div className="scroll transcript">
          {session.entries.map((e, i) => {
            const lines = e.output.split("\n");
            const long = lines.length > PREVIEW_LINES;
            const text = long && !expanded.has(i) ? lines.slice(0, PREVIEW_LINES).join("\n") + "\n…" : e.output;
            return (
              <div className="entry" key={i}>
                <div className="entry-cmd">
                  <span className="prompt">❯</span>
                  <code>{e.command}</code>
                  <span className="hint">{new Date(e.at).toLocaleTimeString()}</span>
                  <button title="Pegar en la terminal activa (sin ejecutar)" onClick={() => onPaste(e.command)}>Pegar</button>
                  <button title="Copiar comando" onClick={() => void copyText(e.command)}>Copiar</button>
                </div>
                {e.cwd && <div className="hint cwd-line">{e.cwd}</div>}
                {e.output && (
                  <>
                    <pre className="tail">{text}</pre>
                    <button className="add" onClick={() => void copyText(e.output)}>Copiar salida</button>
                  </>
                )}
                {long && <button className="add" onClick={() => toggle(i)}>{expanded.has(i) ? "Ver menos" : `Ver todo (${lines.length} líneas)`}</button>}
              </div>
            );
          })}
        </div>
        <div className="actions">
          {lastCwd && <button title={lastCwd} onClick={() => onOpenFolder(lastCwd)}>Explorador</button>}
          {lastCwd && <button title={lastCwd} onClick={() => onOpenVSCode(lastCwd)}>VS Code</button>}
          <button onClick={() => onOpenTerminal(lastCwd)}>Abrir terminal{lastCwd ? " en el último directorio" : ""}</button>
          <button onClick={onClose}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}
