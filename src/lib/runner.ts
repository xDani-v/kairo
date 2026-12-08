import { fill, type CustomCommand } from "./commands";
import { killSession, runHeadless } from "./pty";

export type StepStatus = "pending" | "running" | "ok" | "failed" | "background" | "opened" | "skipped" | "cancelled";

export interface StepState {
  label: string;
  status: StepStatus;
  code?: number | null;
  /** Últimas líneas de salida (sin secuencias ANSI). */
  tail: string;
  /** Id de sesión mientras el proceso corre (para detenerlo). */
  sessionId?: number;
}

export interface RunState {
  title: string;
  steps: StepState[];
  finished: boolean;
  error?: string;
}

export interface RunHooks {
  onUpdate: (s: RunState) => void;
  openTab: (opts: { shell: CustomCommand["shell"]; cwd?: string; input: string; title: string }) => void;
}

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b[()][A-Za-z0-9]/g;
const TAIL_LINES = 30;

function appendTail(tail: string, chunk: string): string {
  const text = (tail + chunk.replace(ANSI, "")).replace(/\r(?!\n)/g, "\n");
  return text.split("\n").slice(-TAIL_LINES).join("\n");
}

/** Ejecuta los pasos de un comando en orden. Devuelve una función para cancelar. */
export function runCommand(cmd: CustomCommand, values: Record<string, string>, hooks: RunHooks): { cancel: () => void } {
  const cwd = fill(cmd.cwd, values) || undefined;
  const state: RunState = {
    title: cmd.name,
    steps: cmd.steps.map((s) => ({ label: fill(s.command, values), status: "pending", tail: "" })),
    finished: false,
  };
  let cancelled = false;
  const emit = () => hooks.onUpdate({ ...state, steps: state.steps.map((s) => ({ ...s })) });
  const set = (i: number, patch: Partial<StepState>) => {
    Object.assign(state.steps[i], patch);
    emit();
  };

  const cancel = () => {
    cancelled = true;
    for (const s of state.steps) if (s.status === "running" && s.sessionId !== undefined) void killSession(s.sessionId);
  };

  (async () => {
    emit();
    for (let i = 0; i < cmd.steps.length; i++) {
      const step = cmd.steps[i];
      const text = state.steps[i].label;
      if (cancelled) {
        set(i, { status: "cancelled" });
        continue;
      }
      if (step.mode === "newTab") {
        hooks.openTab({ shell: cmd.shell, cwd, input: text, title: cmd.name });
        set(i, { status: "opened" });
        continue;
      }
      try {
        set(i, { status: "running" });
        const proc = await runHeadless({
          shell: cmd.shell,
          cwd,
          command: text,
          onOutput: (chunk) => {
            state.steps[i].tail = appendTail(state.steps[i].tail, chunk);
            emit();
          },
        });
        state.steps[i].sessionId = proc.id;
        if (step.mode === "background") {
          set(i, { status: "background" });
          void proc.done.then((code) => set(i, { status: code === 0 ? "ok" : "failed", code, sessionId: undefined }));
          continue;
        }
        emit();
        const code = await proc.done;
        await new Promise((r) => setTimeout(r, 100)); // deja llegar la última salida
        if (cancelled) {
          set(i, { status: "cancelled", code, sessionId: undefined });
        } else if (code === 0 || step.continueOnError) {
          set(i, { status: "ok", code, sessionId: undefined });
        } else {
          set(i, { status: "failed", code, sessionId: undefined });
          state.error = `El paso ${i + 1} falló${code === null ? "" : ` (código ${code})`}. Secuencia detenida.`;
          for (let j = i + 1; j < cmd.steps.length; j++) state.steps[j].status = "skipped";
          break;
        }
      } catch (e) {
        set(i, { status: "failed" });
        state.error = `No se pudo ejecutar el paso ${i + 1}: ${String(e)}`;
        for (let j = i + 1; j < cmd.steps.length; j++) state.steps[j].status = "skipped";
        break;
      }
    }
    state.finished = true;
    emit();
  })();

  return { cancel };
}
