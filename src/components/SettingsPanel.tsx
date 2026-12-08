import { DEFAULT_SETTINGS, type Settings } from "../lib/settings";

interface Props {
  settings: Settings;
  onChange: (s: Settings) => void;
  onClose: () => void;
}

export function SettingsPanel({ settings, onChange, onClose }: Props) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="dialog" onMouseDown={(e) => e.stopPropagation()}>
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
          <input value={settings.startDir} placeholder="C:\Projects" onChange={(e) => set("startDir", e.target.value)} />
        </label>
        <p className="hint">El directorio inicial se aplica a las terminales nuevas.</p>
        <div className="actions">
          <button onClick={() => onChange(DEFAULT_SETTINGS)}>Restablecer</button>
          <button onClick={onClose}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}
