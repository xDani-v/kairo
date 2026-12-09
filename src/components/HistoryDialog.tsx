import { useState } from "react";
import { clearHistory, loadHistory } from "../lib/history";

interface Props {
  onPick: (command: string) => void;
  onClose: () => void;
}

/** Historial de comandos: al elegir uno se pega en la terminal activa SIN ejecutarlo. */
export function HistoryDialog({ onPick, onClose }: Props) {
  const [items, setItems] = useState(loadHistory);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const shown = items.filter((c) => c.toLowerCase().includes(q.toLowerCase())).slice(0, 200);

  return (
    <div className="overlay top" onMouseDown={onClose}>
      <div className="dialog palette" onMouseDown={(e) => e.stopPropagation()}>
        <input
          autoFocus
          placeholder="Buscar en el historial…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowDown") setSel((s) => Math.min(s + 1, shown.length - 1));
            else if (e.key === "ArrowUp") setSel((s) => Math.max(s - 1, 0));
            else if (e.key === "Enter" && shown[sel]) onPick(shown[sel]);
          }}
        />
        <ul>
          {shown.map((c, i) => (
            <li key={c} className={i === sel ? "sel" : ""} onClick={() => onPick(c)}>
              <code className="hist">{c}</code>
            </li>
          ))}
          {shown.length === 0 && <li className="none">Sin resultados (el historial se registra desde PowerShell)</li>}
        </ul>
        <div className="actions">
          <span className="hint grow">Enter pega el comando sin ejecutarlo</span>
          <button onClick={() => { clearHistory(); setItems([]); }}>Borrar historial</button>
        </div>
      </div>
    </div>
  );
}
