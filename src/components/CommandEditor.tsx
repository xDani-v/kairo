import { useState } from "react";
import { validateCommand, type CustomCommand, type Step } from "../lib/commands";
import { comboFromEvent } from "../lib/shortcuts";
import type { ShellProfile } from "../lib/pty";
import { pickDirectory } from "../lib/dialog";

interface Props {
  initial: CustomCommand;
  all: CustomCommand[];
  reserved: string[];
  shells: ShellProfile[];
  onSave: (c: CustomCommand) => void;
  onClose: () => void;
}

const MODE_LABEL: Record<Step["mode"], string> = {
  wait: "Ejecutar y esperar",
  newTab: "Terminal nueva",
  background: "Segundo plano",
};

export function CommandEditor({ initial, all, reserved, shells, onSave, onClose }: Props) {
  const [c, setC] = useState<CustomCommand>(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const set = <K extends keyof CustomCommand>(k: K, v: CustomCommand[K]) => setC((p) => ({ ...p, [k]: v }));

  const setStep = (i: number, patch: Partial<Step>) => set("steps", c.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const moveStep = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= c.steps.length) return;
    const steps = [...c.steps];
    [steps[i], steps[j]] = [steps[j], steps[i]];
    set("steps", steps);
  };

  const save = () => {
    const errs = validateCommand({ ...c, name: c.name.trim() }, all, reserved);
    if (errs.length) return setErrors(errs);
    onSave({ ...c, name: c.name.trim(), category: c.category.trim() });
  };

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="dialog wide" onMouseDown={(e) => e.stopPropagation()}>
        <h2>{all.some((x) => x.id === c.id) ? "Editar comando" : "Nuevo comando"}</h2>
        <div className="scroll">
          <label>Nombre<input value={c.name} onChange={(e) => set("name", e.target.value)} autoFocus /></label>
          <label>Descripción<input value={c.description} onChange={(e) => set("description", e.target.value)} /></label>
          <div className="row">
            <label>Terminal
              <select value={c.shell} onChange={(e) => set("shell", e.target.value as CustomCommand["shell"])}>
                {/* si el perfil guardado ya no existe en este equipo, se conserva visible */}
                {!shells.some((s) => s.kind === c.shell) && <option value={c.shell}>{c.shell}</option>}
                {shells.map((s) => <option key={s.kind} value={s.kind}>{s.label}</option>)}
              </select>
            </label>
            <label>Categoría<input value={c.category} onChange={(e) => set("category", e.target.value)} /></label>
          </div>
          <label>Directorio de trabajo
            <span className="row">
              <input value={c.cwd} placeholder="C:\Projects\ERP" onChange={(e) => set("cwd", e.target.value)} />
              <button onClick={() => void pickDirectory(c.cwd).then((d) => d && set("cwd", d))}>Examinar…</button>
            </span>
          </label>
          <div className="row">
            <label>Atajo (Alt o Ctrl+Shift + tecla)
              <input
                data-capture
                value={c.shortcut}
                placeholder="Pulsa la combinación…"
                readOnly
                onKeyDown={(e) => {
                  e.preventDefault();
                  if (e.key === "Backspace" || e.key === "Delete") return set("shortcut", "");
                  const combo = comboFromEvent(e.nativeEvent);
                  if (combo) set("shortcut", combo);
                }}
              />
            </label>
            <label className="check"><input type="checkbox" checked={c.favorite} onChange={(e) => set("favorite", e.target.checked)} />Favorito</label>
          </div>

          <h3>Parámetros <span className="hint">usa {"{{nombre}}"} en el directorio o en los pasos</span></h3>
          {c.params.map((p, i) => (
            <div className="row" key={i}>
              <input placeholder="nombre" value={p.name} onChange={(e) => set("params", c.params.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input placeholder="valor por defecto" value={p.default} onChange={(e) => set("params", c.params.map((x, j) => (j === i ? { ...x, default: e.target.value } : x)))} />
              <button onClick={() => set("params", c.params.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
          <button className="add" onClick={() => set("params", [...c.params, { name: "", default: "" }])}>+ Parámetro</button>

          <h3>Pasos</h3>
          {c.steps.map((s, i) => (
            <div className="step" key={i}>
              <span className="num">{i + 1}</span>
              <div className="step-body">
                <input placeholder="docker compose up -d" value={s.command} onChange={(e) => setStep(i, { command: e.target.value })} />
                <div className="row">
                  <select value={s.mode} onChange={(e) => setStep(i, { mode: e.target.value as Step["mode"] })}>
                    {(Object.keys(MODE_LABEL) as Step["mode"][]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
                  </select>
                  {s.mode === "wait" && (
                    <label className="check"><input type="checkbox" checked={s.continueOnError} onChange={(e) => setStep(i, { continueOnError: e.target.checked })} />Continuar si falla</label>
                  )}
                </div>
              </div>
              <button disabled={i === 0} onClick={() => moveStep(i, -1)}>↑</button>
              <button disabled={i === c.steps.length - 1} onClick={() => moveStep(i, 1)}>↓</button>
              <button disabled={c.steps.length === 1} onClick={() => set("steps", c.steps.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
          <button className="add" onClick={() => set("steps", [...c.steps, { command: "", mode: "wait", continueOnError: false }])}>+ Paso</button>
        </div>
        {errors.length > 0 && <ul className="errors">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        <div className="actions">
          <button onClick={onClose}>Cancelar</button>
          <button className="primary" onClick={save}>Guardar</button>
        </div>
      </div>
    </div>
  );
}
