import { useState } from "react";
import { DEFAULT_SETTINGS, type Settings } from "../lib/settings";
import { pickDirectory } from "../lib/dialog";
import { PRESETS, isCustomized, presetById, type ThemeColors } from "../lib/theme";
import { ACTIONS, bindingError, comboFromEvent, type ActionId } from "../lib/shortcuts";

interface Props {
  settings: Settings;
  /** Atajos de comandos personalizados, para evitar choques. */
  commandShortcuts: string[];
  onClearHistory: () => void;
  onChange: (s: Settings) => void;
  onClose: () => void;
}

export function SettingsPanel({ settings, commandShortcuts, onClearHistory, onChange, onClose }: Props) {
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const [cleared, setCleared] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="dialog wide settings" onMouseDown={(e) => e.stopPropagation()}>
        <h2>Configuración</h2>
        <label>
          Fuente
          <input value={settings.fontFamily} onChange={(e) => set("fontFamily", e.target.value)} />
        </label>
        <label>
          Tamaño
          <input
            type="number" min={8} max={32} value={settings.fontSize}
            onChange={(e) => set("fontSize", Math.min(32, Math.max(8, Number(e.target.value) || 14)))}
          />
        </label>
        <label>
          Cursor
          <select value={settings.cursorStyle} onChange={(e) => set("cursorStyle", e.target.value as Settings["cursorStyle"])}>
            <option value="block">Bloque</option>
            <option value="bar">Barra</option>
            <option value="underline">Subrayado</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.cursorBlink} onChange={(e) => set("cursorBlink", e.target.checked)} />
          Cursor parpadeante
        </label>
        <label>
          Directorio inicial (vacío = carpeta de usuario)
          <span className="row">
            <input value={settings.startDir} placeholder="C:\Projects" onChange={(e) => set("startDir", e.target.value)} />
            <button onClick={() => void pickDirectory(settings.startDir).then((d) => d && set("startDir", d))}>Examinar…</button>
          </span>
        </label>
        <p className="hint">El directorio inicial se aplica a las terminales nuevas.</p>
        <label className="check">
          <input type="checkbox" checked={settings.saveHistory} onChange={(e) => set("saveHistory", e.target.checked)} />
          Guardar historial de sesiones (se omiten los comandos que parecen contener credenciales)
        </label>
        <div>
          <button onClick={() => { onClearHistory(); setCleared(true); }}>Borrar todo el historial</button>
          {cleared && <span className="hint"> Historial borrado.</span>}
        </div>

        <label className="check">
          <input type="checkbox" checked={settings.restoreSession} onChange={(e) => set("restoreSession", e.target.checked)} />
          Restaurar pestañas, paneles y directorios al abrir Kairo (los procesos no se restauran)
        </label>
        <label>
          Avisar al terminar comandos que tarden al menos (segundos; 0 = nunca)
          <input type="number" min={0} max={36000} value={settings.notifySeconds}
            onChange={(e) => set("notifySeconds", Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
        </label>
        <p className="hint">Solo avisa si Kairo o la pestaña no están en primer plano. Zoom: Ctrl +, Ctrl −, Ctrl 0 o Ctrl+rueda. Ctrl+clic abre URLs y muestra rutas en el Explorador.</p>

        <h3>Tema</h3>
        <label>
          Paleta {isCustomized(settings.theme) && <span className="hint">(colores personalizados)</span>}
          <select
            value={settings.theme.preset}
            onChange={(e) => set("theme", { preset: e.target.value, ...presetById(e.target.value).colors })}
          >
            {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <div className="colors">
          {([["background", "Fondo"], ["foreground", "Texto"], ["cursor", "Cursor"], ["selectionBackground", "Selección"]] as [keyof ThemeColors, string][]).map(([k, name]) => (
            <label key={k} className="color">
              <input type="color" value={settings.theme[k]} onChange={(e) => set("theme", { ...settings.theme, [k]: e.target.value })} />
              {name}
            </label>
          ))}
        </div>

        <h3>Atajos de teclado</h3>
        <p className="hint">Haz clic en un atajo y pulsa la combinación (Alt o Ctrl+Shift + tecla). Retroceso lo restablece.</p>
        <div className="shortcuts">
          {ACTIONS.map((a) => (
            <label key={a.id}>
              {a.label}
              <input
                data-capture
                readOnly
                value={settings.shortcuts[a.id]}
                onKeyDown={(e) => {
                  e.preventDefault();
                  const id: ActionId = a.id;
                  const apply = (combo: string) => {
                    setShortcutError(null);
                    onChange({ ...settings, shortcuts: { ...settings.shortcuts, [id]: combo } });
                  };
                  if (e.key === "Backspace" || e.key === "Delete") return apply(a.default);
                  const combo = comboFromEvent(e.nativeEvent);
                  if (!combo) return;
                  const bad = bindingError(combo);
                  const taken =
                    ACTIONS.find((o) => o.id !== id && settings.shortcuts[o.id] === combo)?.label ??
                    (commandShortcuts.includes(combo) ? "un comando personalizado" : null);
                  if (bad) setShortcutError(bad);
                  else if (taken) setShortcutError(`${combo} ya lo usa: ${taken}.`);
                  else apply(combo);
                }}
              />
            </label>
          ))}
        </div>
        {shortcutError && <p className="errors">{shortcutError}</p>}
        <div className="actions">
          <button onClick={() => onChange(DEFAULT_SETTINGS)}>Restablecer</button>
          <button onClick={onClose}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}
