import type { PaneInfo } from "./TerminalView";

interface Props {
  shellLabel: string;
  info?: PaneInfo;
}

export function StatusBar({ shellLabel, info }: Props) {
  const status = info?.status;
  return (
    <footer className="statusbar">
      <span>{shellLabel}</span>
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
