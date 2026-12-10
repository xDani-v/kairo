import { useState } from "react";
import { copyText } from "../lib/clipboard";
import { exportCommands, importCommands, type CustomCommand } from "../lib/commands";

interface Props {
  commands: CustomCommand[];
  onImport: (c: CustomCommand[]) => void;
  onClose: () => void;
}

export function ImportExportDialog({ commands, onImport, onClose }: Props) {
  const [text, setText] = useState(() => exportCommands(commands));
  const [msg, setMsg] = useState<string | null>(null);

  const doImport = () => {
    try {
      const list = importCommands(text);
      onImport(list);
      setMsg(`${list.length} comando(s) importado(s). Se añadieron sin atajos y no se ejecutan hasta que tú lo pidas.`);
    } catch (e) {
      setMsg(`Error: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="dialog wide" onMouseDown={(e) => e.stopPropagation()}>
        <h2>Importar / Exportar</h2>
        <p className="hint">Para exportar, copia el JSON. Para importar, pega aquí un JSON exportado y pulsa Importar. Revisa siempre los pasos de comandos que no sean tuyos.</p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} rows={14} />
        {msg && <p className="hint">{msg}</p>}
        <div className="actions">
          <button onClick={() => void copyText(exportCommands(commands)).then(() => setMsg("Copiado al portapapeles."))}>Copiar exportación</button>
          <button onClick={doImport}>Importar</button>
          <button onClick={onClose}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}
