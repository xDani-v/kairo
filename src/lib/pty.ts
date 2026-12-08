import { Channel, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export type ShellKind = "powershell" | "cmd" | "wsl";

export const SHELLS: { kind: ShellKind; label: string }[] = [
  { kind: "powershell", label: "PowerShell" },
  { kind: "cmd", label: "CMD" },
  { kind: "wsl", label: "WSL" },
];

export function spawnSession(opts: {
  shell: ShellKind;
  cwd?: string;
  cols: number;
  rows: number;
  onData: (bytes: Uint8Array) => void;
}): Promise<number> {
  const channel = new Channel<ArrayBuffer>();
  channel.onmessage = (buf) => opts.onData(new Uint8Array(buf));
  return invoke<number>("spawn_session", {
    shell: opts.shell,
    cwd: opts.cwd ?? null,
    cols: opts.cols,
    rows: opts.rows,
    onData: channel,
  });
}

export const writeSession = (id: number, data: string) =>
  invoke<void>("write_session", { id, data });

export const resizeSession = (id: number, cols: number, rows: number) =>
  invoke<void>("resize_session", { id, cols, rows });

export const killSession = (id: number) => invoke<void>("kill_session", { id });

export function onSessionExit(
  cb: (id: number, code: number | null) => void,
): Promise<UnlistenFn> {
  return listen<{ id: number; code: number | null }>("pty-exit", (e) =>
    cb(e.payload.id, e.payload.code),
  );
}
