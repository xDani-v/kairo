import { runHeadless } from "./pty";

// Acciones del sistema (navegador, Explorador, VS Code) lanzadas con un PowerShell
// sin ventana. Los textos van entre comillas simples con ' duplicado, y nunca se
// ejecuta nada que venga de la salida de la terminal: solo se abren URLs http(s)
// y se *muestran* rutas en el Explorador.

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

function run(command: string) {
  void runHeadless({ shell: "powershell", command, onOutput: () => undefined }).catch(() => undefined);
}

export function openUrl(url: string) {
  if (/^https?:\/\/\S+$/i.test(url)) run(`Start-Process ${q(url)}`);
}

/** Abre una carpeta en el Explorador de Windows. */
export const openFolder = (dir: string) => run(`Start-Process explorer.exe -ArgumentList ('"' + ${q(dir)} + '"')`);

/** Muestra un archivo o carpeta seleccionado en el Explorador (no lo ejecuta). */
export const revealInExplorer = (path: string) =>
  run(`Start-Process explorer.exe -ArgumentList ('/select,"' + ${q(path)} + '"')`);

export const openInVSCode = (dir: string) => run(`code ${q(dir)}`);
