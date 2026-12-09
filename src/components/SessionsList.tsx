import { useState } from "react";
import { searchSessions, type SessionRecord } from "../lib/sessions";
import { SHELLS } from "../lib/pty";

interface Props {
  sessions: SessionRecord[];
  onOpen: (s: SessionRecord) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

function dayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Ayer";
  return d.toLocaleDateString();
}

export function SessionsList({ sessions, onOpen, onRename, onDelete }: Props) {
  const [q, setQ] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const shown = searchSessions(sessions, q);
  const groups = new Map<string, SessionRecord[]>();
  shown.forEach((s) => groups.set(dayLabel(s.updatedAt), [...(groups.get(dayLabel(s.updatedAt)) ?? []), s]));

  const commit = () => {
    if (editId) onRename(editId, draft);
    setEditId(null);
  };

  return (
    <>
      <div className="side-search">
        <input placeholder="Buscar sesiones…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="side-list">
        {sessions.length === 0 && (
          <p className="hint pad">Aún no hay sesiones. Los comandos que ejecutes en PowerShell o CMD aparecerán aquí.</p>
        )}
        {[...groups].map(([day, items]) => (
          <section key={day}>
            <h3>{day}</h3>
            {items.map((s) => (
              <div key={s.id} className="cmd session" onClick={() => editId !== s.id && onOpen(s)}>
                <span className="cmd-name">
                  {editId === s.id ? (
                    <input
                      autoFocus
                      className="inline"
                      value={draft}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={commit}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commit();
                        else if (e.key === "Escape") setEditId(null);
                      }}
                    />
                  ) : (
                    <>
                      <span
                        className="title"
                        title="Doble clic para renombrar"
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditId(s.id);
                          setDraft(s.title);
                        }}
                      >
                        {s.title}
                      </span>
                      <span className="hint meta">
                        {SHELLS.find((x) => x.kind === s.shell)?.label} · {s.entries.length} cmd · {new Date(s.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </>
                  )}
                </span>
                <span className="cmd-actions" onClick={(e) => e.stopPropagation()}>
                  <button title="Renombrar" onClick={() => { setEditId(s.id); setDraft(s.title); }}>✎</button>
                  {confirmId === s.id ? (
                    <button className="danger" autoFocus onClick={() => { setConfirmId(null); onDelete(s.id); }} onBlur={() => setConfirmId(null)}>¿Eliminar?</button>
                  ) : (
                    <button title="Eliminar" onClick={() => setConfirmId(s.id)}>🗑</button>
                  )}
                </span>
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
