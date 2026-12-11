import { Channel, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export type ShellKind = "powershell" | "pwsh" | "cmd" | "wsl" | "gitbash" | `wsl:${string}`;

export interface ShellProfile {
  kind: ShellKind;
  label: string;
}

/** Siempre disponibles; el resto (PowerShell 7, Git Bash, distros de WSL) se detecta. */
export const BASE_SHELLS: ShellProfile[] = [
  { kind: "powershell", label: "PowerShell" },
  { kind: "cmd", label: "CMD" },
  { kind: "wsl", label: "WSL" },
];

export const isShellKind = (v: unknown): v is ShellKind =>
  typeof v === "string" && /^(powershell|pwsh|cmd|wsl|gitbash|wsl:[\w.\- ]+)$/.test(v);

export function shellLabel(kind: ShellKind): string {
  const base = BASE_SHELLS.find((s) => s.kind === kind);
  if (base) return base.label;
  if (kind === "pwsh") return "PowerShell 7";
  if (kind === "gitbash") return "Git Bash";
  return kind.startsWith("wsl:") ? `WSL: ${kind.slice(4)}` : kind;
}

/** Perfiles base + los detectados en el equipo (se consulta una sola vez). */
let detected: Promise<ShellProfile[]> | null = null;
export function loadShells(): Promise<ShellProfile[]> {
  detected ??= invoke<ShellProfile[]>("list_shells")
    .then((extra) => [...BASE_SHELLS, ...extra])
    .catch(() => BASE_SHELLS);
  return detected;
}

export function spawnSession(opts: {
  shell: ShellKind;
  cwd?: string;
  command?: string; // si se indica, el shell ejecuta el texto y termina
  cols: number;
  rows: number;
  onData: (bytes: Uint8Array) => void;
}): Promise<number> {
  const channel = new Channel<ArrayBuffer>();
  channel.onmessage = (buf) => opts.onData(new Uint8Array(buf));
  return invoke<number>("spawn_session", {
    shell: opts.shell,
    cwd: opts.cwd ?? null,
    command: opts.command ?? null,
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

/** Ejecuta un comando en un ConPTY sin interfaz y entrega su salida y código de salida. */
export async function runHeadless(opts: {
  shell: ShellKind;
  cwd?: string;
  command: string;
  onOutput: (text: string) => void;
}): Promise<{ id: number; done: Promise<number | null> }> {
  const decoder = new TextDecoder();
  const exits = new Map<number, number | null>();
  let id: number | null = null;
  let resolve!: (code: number | null) => void;
  const done = new Promise<number | null>((r) => (resolve = r));

  // El listener se registra antes de crear la sesión para no perder una salida inmediata.
  const unlisten = await onSessionExit((eid, code) => {
    exits.set(eid, code);
    if (eid === id) resolve(code);
  });
  try {
    id = await spawnSession({
      shell: opts.shell,
      cwd: opts.cwd,
      command: opts.command,
      cols: 200,
      rows: 30,
      onData: (b) => opts.onOutput(decoder.decode(b, { stream: true })),
    });
  } catch (e) {
    unlisten();
    throw e;
  }
  if (exits.has(id)) resolve(exits.get(id)!);
  void done.then(unlisten);
  return { id, done };
}
