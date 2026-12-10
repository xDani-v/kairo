import type { PaneInfo } from "./TerminalView";

interface Props {
  shellLabel: string;
  info?: PaneInfo;
  onPickDir: () => void;
}

export function StatusBar({ shellLabel, info, onPickDir }: Props) {
  const status = info?.status;
  return (
    <footer className="statusbar">
      <span>{shellLabel}</span>
      <button
        className="pick"
        title={status === "running" ? "Hay un comando en ejecución" : "Cambiar de directorio (abre el explorador)"}
        disabled={status === "running" || status === "exited"}
        onClick={onPickDir}
      >
        📁 Cambiar directorio
      </button>
      {info?.cwd && <span className="cwd" title={info.cwd}>{info.cwd}</span>}
      <span className="spacer" />
      {status && (
        <span className={`state ${status}`}>
          {status === "running" ? "● ejecutando" : status === "exited" ? "■ finalizado" : "○ inactivo"}
        </span>
      )}
    </footer>
  );
}
