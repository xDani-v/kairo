import { open } from "@tauri-apps/plugin-dialog";

/** Abre el explorador de Windows para elegir una carpeta. null si se cancela. */
export async function pickDirectory(defaultPath?: string): Promise<string | null> {
  const dir = await open({ directory: true, multiple: false, defaultPath: defaultPath || undefined });
  return typeof dir === "string" ? dir : null;
}

/** Comando para entrar a `dir` en cada shell (ruta entrecomillada de forma segura). */
export function cdCommand(shell: "powershell" | "cmd" | "wsl", dir: string): string | null {
  switch (shell) {
    case "powershell":
      return `Set-Location -LiteralPath '${dir.replace(/'/g, "''")}'`;
    case "cmd":
      return `cd /d "${dir}"`;
    case "wsl": {
      const m = /^([A-Za-z]):[\\/]?(.*)$/.exec(dir);
      if (!m) return null; // p. ej. rutas de red (UNC): WSL no las traduce
      const path = `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g, "/")}`;
      return `cd '${path.replace(/'/g, "'\\''")}'`;
    }
  }
}
