import { useEffect, useRef, useState } from "react";
import { fill, validateValues, type CustomCommand } from "../lib/commands";
import { killSession, shellLabel } from "../lib/pty";
import { runCommand, type RunHooks, type RunState, type StepStatus } from "../lib/runner";

const ICON: Record<StepStatus, string> = {
  pending: "○", running: "◐", ok: "✓", failed: "✗", background: "⇄", opened: "⧉", skipped: "–", cancelled: "–",
};
const TEXT: Record<StepStatus, string> = {
  pending: "pendiente", running: "ejecutando", ok: "correcto", failed: "falló", background: "en segundo plano",
  opened: "terminal abierta", skipped: "omitido", cancelled: "cancelado",
};

interface Props {
  command: CustomCommand;
  openTab: RunHooks["openTab"];
  onClose: () => void;
}

/** Diálogo de ejecución: primero pide confirmación (y parámetros), luego muestra el progreso. */
export function RunDialog({ command, openTab, onClose }: Props) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(command.params.map((p) => [p.name, p.default])));
  const [run, setRun] = useState<RunState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const runRef = useRef<RunState | null>(null);
  runRef.current = run;

  const running = run !== null && !run.finished;

  const start = () => {
    const err = validateValues(values);
    if (err) return setError(err);
    setError(null);
    cancelRef.current = runCommand(command, values, { onUpdate: setRun, openTab }).cancel;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !running) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [running, onClose]);

  const failedStep = run?.steps.find((s) => s.status === "failed");

  return (
    <div className="overlay" onMouseDown={() => !running && onClose()}>
      <div className="dialog wide" onMouseDown={(e) => e.stopPropagation()}>
        <h2>{command.name}</h2>
        {command.description && <p className="hint">{command.description}</p>}
        <p className="hint">
          {shellLabel(command.shell)} · {fill(command.cwd, values) || "directorio inicial por defecto"}
        </p>

        {run === null && command.params.map((p) => (
          <label key={p.name}>{p.name}
            <input value={values[p.name]} onChange={(e) => setValues({ ...values, [p.name]: e.target.value })} />
          </label>
        ))}

        <ol className="steps">
          {(run?.steps ?? command.steps.map((s) => ({ label: fill(s.command, values), status: "pending" as StepStatus, tail: "", sessionId: undefined, code: undefined }))).map((s, i) => (
            <li key={i} className={s.status}>
              <div className="step-line">
                <span className="icon">{ICON[s.status]}</span>
                <code>{s.label}</code>
                {run && <span className="hint">{TEXT[s.status]}{s.code != null && s.code !== 0 ? ` (${s.code})` : ""}</span>}
                {s.status === "background" && s.sessionId !== undefined && (
                  <button onClick={() => void killSession(s.sessionId!)}>Detener</button>
                )}
              </div>
              {(s.status === "running" || s.status === "failed") && s.tail.trim() && <pre className="tail">{s.tail}</pre>}
            </li>
          ))}
        </ol>

        {(error || run?.error) && <p className="errors">{error ?? run?.error}</p>}
        {run?.finished && !run.error && !failedStep && <p className="hint">Secuencia terminada.</p>}

        <div className="actions">
          {run === null && (
            <>
              <button onClick={onClose}>Cancelar</button>
              <button className="primary" autoFocus onClick={start}>Ejecutar</button>
            </>
          )}
          {running && <button onClick={() => cancelRef.current?.()}>Cancelar ejecución</button>}
          {run?.finished && <button onClick={onClose}>Cerrar</button>}
        </div>
      </div>
    </div>
  );
}
