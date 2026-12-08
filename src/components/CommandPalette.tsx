import { useState } from "react";

export interface PaletteAction {
  label: string;
  hint?: string;
  run: () => void;
}

export function CommandPalette({ actions, onClose }: { actions: PaletteAction[]; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const items = actions.filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));

  const run = (a?: PaletteAction) => {
    if (!a) return;
    onClose();
    a.run();
  };

  return (
    <div className="overlay top" onMouseDown={onClose}>
      <div className="dialog palette" onMouseDown={(e) => e.stopPropagation()}>
        <input
          autoFocus
          placeholder="Escribe un comando…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowDown") setSel((s) => Math.min(s + 1, items.length - 1));
            else if (e.key === "ArrowUp") setSel((s) => Math.max(s - 1, 0));
            else if (e.key === "Enter") run(items[sel]);
          }}
        />
        <ul>
          {items.map((a, i) => (
            <li key={a.label} className={i === sel ? "sel" : ""} onClick={() => run(a)}>
              <span>{a.label}</span>
              {a.hint && <kbd>{a.hint}</kbd>}
            </li>
          ))}
          {items.length === 0 && <li className="none">Sin resultados</li>}
        </ul>
      </div>
    </div>
  );
}
