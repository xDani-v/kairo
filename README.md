# Kairo

Terminal moderna y liviana para Windows. Tauri 2 (Rust) + React/TypeScript + xterm.js, con **Windows ConPTY** (vía el crate `portable-pty`).

Requisitos completos: [instrucciones.md](instrucciones.md).

## Estado (Etapa 2)

Implementado: pestañas, PowerShell / CMD / WSL sobre ConPTY, colores ANSI/Unicode, paneles divididos, búsqueda en la salida, Command Palette, configuración (fuente, tamaño, cursor, directorio inicial; se guarda en `localStorage`), copiar/pegar, JetBrains Mono, logo e iconos.
Pendiente: **Custom Commands**, almacenamiento SQLite, historial, atajos personalizables, barra lateral, indicadores de directorio/estado, pruebas de rendimiento.

| Atajo | Acción |
|---|---|
| Ctrl+Shift+T | Nueva pestaña (PowerShell) |
| Ctrl+Shift+D / E | Dividir a la derecha / hacia abajo |
| Ctrl+Shift+W | Cerrar panel (o pestaña si es el último) |
| Ctrl+Shift+F | Buscar en la salida |
| Ctrl+Shift+C / V | Copiar / pegar |
| Ctrl+Shift+P | Command Palette |
| Ctrl+Shift+, | Configuración |

Los paneles usan disposición plana (todos en una misma dirección por pestaña), sin árbol anidado.

> Todavía **no se ha ejecutado ninguna compilación** del código Rust. El primer run de GitHub Actions es la verificación real.

## Arquitectura

```
React (xterm.js) ── invoke / Channel binario ──▶ Rust (src-tauri/src/pty.rs) ──▶ ConPTY ──▶ powershell.exe | cmd.exe | wsl.exe
                 ◀── evento "pty-exit" ───────
```

- `spawn_session` crea el ConPTY y un hilo lector; los bytes crudos van al frontend por un `Channel` binario (sin JSON/base64). xterm.js decodifica UTF-8.
- `write_session` / `resize_session` / `kill_session` operan por `id` de sesión.
- Una sesión = un ConPTY; el cierre de pestaña mata el proceso y libera el ConPTY.

Decisiones:
- **xterm.js** (con WebGL) para emular y renderizar: reescribir un emulador VT no se justifica.
- **portable-pty** envuelve ConPTY, evita FFI manual.
- SQLite se difiere hasta la etapa de Custom Commands/historial.

Riesgos de ConPTY: requiere Windows 10 1809+; reescribe/filtra algunas secuencias de escape; `ClosePseudoConsole` puede bloquear si no se drena la salida (el hilo lector sigue drenando hasta el cierre).

## Estructura

```
src/                 Frontend (React + TS)
src-tauri/           Backend Rust y configuración Tauri
  assets/logo_kairo.png   Logo fuente oficial
  icons/                  Generados con `npm run icons`
.github/workflows/build.yml
logo_kairo.png       Original entregado (en realidad es JPEG); ver nota abajo
```

Nota logo: el `logo_kairo.png` original es un JPEG con extensión `.png`. Se convirtió sin cambios de diseño a PNG real en `src-tauri/assets/logo_kairo.png` (fuente de los iconos y de `public/logo.png`).

## Desarrollo local

Solo con Node.js puedes editar y validar el frontend:

```
npm install
npm run typecheck
npm run build        # solo compila el frontend (dist/)
```

`npm run dev` abre el frontend en un navegador, pero sin Tauri no hay terminal (los `invoke` fallan).

Para `npm run tauri dev` / `tauri build` necesitas instalar: [Rust](https://rustup.rs) (toolchain `stable-msvc`), Visual Studio Build Tools con "Desarrollo para el escritorio con C++", y WebView2 (ya viene en Windows 11). No es necesario para usar GitHub Actions.

Regenerar iconos tras cambiar el logo: `npm run icons`.

## Compilar con GitHub Actions

1. Crea un repositorio en GitHub y sube el proyecto:
   ```
   git init && git add . && git commit -m "Kairo: etapa 1"
   git branch -M main
   git remote add origin https://github.com/<usuario>/kairo.git
   git push -u origin main
   ```
2. Cada push a `main` (y cada PR) ejecuta `.github/workflows/build.yml` en `windows-latest`.
3. **Descargar el instalador**: pestaña *Actions* → ejecución → sección *Artifacts* → `kairo-windows-installer` (contiene el `.exe` NSIS). Los logs quedan en la misma ejecución. También puedes lanzarlo a mano con *Run workflow*.
4. **Publicar una versión oficial**: sube la versión en `package.json`, `src-tauri/tauri.conf.json` y `src-tauri/Cargo.toml`, y luego:
   ```
   git tag v0.1.0
   git push origin v0.1.0
   ```
   El workflow crea una Release **en borrador** con el instalador adjunto; revísala y publícala desde *Releases*.

Para generar también MSI, cambia `"targets": ["nsis"]` a `["nsis", "msi"]` en `tauri.conf.json` (y sube también `*.msi` al artifact).

Tras el primer build exitoso, `src-tauri/Cargo.lock` se habrá generado en el runner, no en el repositorio; genera el tuyo con `cargo generate-lockfile` cuando instales Rust, o déjalo así.
