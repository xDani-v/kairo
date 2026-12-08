import { useState } from "react";
import type { CustomCommand } from "../lib/commands";

interface Props {
  commands: CustomCommand[];
  onRun: (c: CustomCommand) => void;
  onEdit: (c: CustomCommand) => void;
  onDuplicate: (c: CustomCommand) => void;
  onDelete: (c: CustomCommand) => void;
  onToggleFavorite: (c: CustomCommand) => void;
  onNew: () => void;
  onImportExport: () => void;
}

export function Sidebar({ commands, onRun, onEdit, onDuplicate, onDelete, onToggleFavorite, onNew, onImportExport }: Props) {
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const groups = new Map<string, CustomCommand[]>();
  const add = (g: string, c: CustomCommand) => groups.set(g, [...(groups.get(g) ?? []), c]);
  commands.filter((c) => c.favorite).forEach((c) => add("★ Favoritos", c));
  [...commands]
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((c) => add(c.category || "Sin categoría", c));
  const order = [...groups.keys()].sort((a, b) => (a.startsWith("★") ? -1 : b.startsWith("★") ? 1 : a.localeCompare(b)));

  return (
    <aside className="sidebar">
      <div className="side-head">
        <strong>Comandos</strong>
        <button title="Nuevo comando" onClick={onNew}>+</button>
      </div>
      <div className="side-list">
        {commands.length === 0 && <p className="hint pad">Aún no hay comandos. Crea uno con «+» o importa una configuración.</p>}
        {order.map((g) => (
          <section key={g}>
            <h3>{g}</h3>
            {groups.get(g)!.map((c) => (
              <div key={g + c.id} className="cmd" title={c.description}>
                <button className="run" onClick={() => onRun(c)} title="Ejecutar">▶</button>
                <span className="cmd-name">
                  {c.name}
                  {c.shortcut && <kbd>{c.shortcut}</kbd>}
                </span>
                <span className="cmd-actions">
                  <button title="Favorito" onClick={() => onToggleFavorite(c)}>{c.favorite ? "★" : "☆"}</button>
                  <button title="Editar" onClick={() => onEdit(c)}>✎</button>
                  <button title="Duplicar" onClick={() => onDuplicate(c)}>⧉</button>
                  {confirmId === c.id ? (
                    <button className="danger" onClick={() => { setConfirmId(null); onDelete(c); }} onBlur={() => setConfirmId(null)} autoFocus>¿Eliminar?</button>
                  ) : (
                    <button title="Eliminar" onClick={() => setConfirmId(c.id)}>🗑</button>
                  )}
                </span>
              </div>
            ))}
          </section>
        ))}
      </div>
      <div className="side-foot">
        <button onClick={onImportExport}>Importar / Exportar</button>
      </div>
    </aside>
  );
}
