# Kairo

Terminal moderna y liviana para Windows. Tauri 2 (Rust) + React/TypeScript + xterm.js, con **Windows ConPTY** (vía el crate `portable-pty`).

Requisitos completos: [instrucciones.md](instrucciones.md).

## Estado (Etapa 5)

Implementado: pestañas (renombrables y reordenables), paneles anidados, perfiles de shell (PowerShell, PowerShell 7, CMD, Git Bash, WSL y cada distro), búsqueda, Command Palette, temas, zoom, enlaces clicables, saltos entre comandos, restauración de sesión, avisos de comandos largos, Custom Commands, historial de sesiones, indicadores de directorio/estado, atajos personalizables y pruebas de rendimiento.
Pendiente: IA opcional (reservada para versiones futuras), selector de archivos para importar/exportar, redimensionar paneles arrastrando, colapsar la salida de un comando (xterm no permite ocultar líneas del búfer).

Los workflows de las etapas 1–4 compilaron correctamente en GitHub Actions; la Etapa 5 está pendiente de su primer build.

## Novedades de la Etapa 5

- **Pestañas:** doble clic para renombrar; arrastrar para reordenar.
- **Paneles anidados:** `Ctrl+Shift+D / E` dividen el panel activo en cualquier dirección y profundidad (hasta 16 paneles). El panel nuevo abre en el directorio del que se dividió. Reparto a partes iguales (sin redimensionar arrastrando).
- **Restaurar sesión:** al abrir, vuelven las pestañas, paneles, títulos y directorios (si un directorio ya no existe se abre en el de por defecto). Los procesos no se restauran. Desactivable en Configuración.
- **Zoom:** `Ctrl +`, `Ctrl −`, `Ctrl 0` y `Ctrl+rueda`.
- **Temas:** Kairo, Dracula, Tokyo Night, Solarized Dark y Claro, más ajuste de fondo, texto, cursor y selección. Colorea también la interfaz.
- **Enlaces:** `Ctrl+clic` en una URL http(s) la abre en el navegador; en una ruta de Windows (sin espacios) la *muestra* en el Explorador. Nunca se ejecuta nada desde la salida.
- **Explorador / VS Code:** en una sesión del historial y en la Command Palette («Abrir directorio actual en…»). VS Code requiere `code` en el PATH.
- **Avisos:** notificación de Windows al terminar un comando que tardó al menos N segundos (30 por defecto, 0 = nunca) cuando Kairo o esa pestaña no están en primer plano. Solo en shells con integración (PowerShell, CMD, Git Bash).
- **Saltar entre comandos:** `Ctrl+Shift+↑ / ↓` van al comando anterior/siguiente (editables).
- **Perfiles:** PowerShell 7, Git Bash y cada distro de WSL se detectan al abrir el menú «+» y aparecen también en el editor de comandos. Git Bash tiene directorio y estado; WSL no.

## Indicadores e historial (integración de shell)

Kairo lee secuencias OSC que el shell emite en cada prompt: directorio actual (OSC 9;9), prompt listo (133;A) y último comando (133;E).
- **PowerShell**: se envuelve la función `prompt` existente (no se reemplaza; el perfil del usuario se respeta). Da directorio, estado e historial de sesiones.
- **CMD**: se antepone la secuencia a la variable `PROMPT`. Da directorio y estado, pero no historial.
- **Git Bash**: `PROMPT_COMMAND` con directorio y estado (sin historial).
- **WSL**: sin integración; la barra de estado solo muestra el shell.

Estado «ejecutando» = desde Enter hasta el siguiente prompt. 
## Historial de sesiones (barra lateral)

`Ctrl+Shift+B` abre la barra lateral; la pestaña **Historial** lista las sesiones de terminal, agrupadas por día, como conversaciones:
- Cada sesión (una por panel) recibe como título su primer comando. **Doble clic o ✎ para renombrar**; también se edita dentro de la sesión.
- Al abrirla se ve el registro completo: cada comando con su hora, directorio y salida (se pueden pegar o copiar sin ejecutar) y «Abrir terminal» en el último directorio.
- Búsqueda por título o por comando, eliminación individual y «Borrar todo el historial» en Configuración.

**Copiar sin seleccionar:** cada comando terminado muestra una etiqueta *Copiar* en su línea; al pulsarla copia toda su salida y muestra *Copiado ✓* (PowerShell y CMD). Si la salida ya salió del historial de la terminal (5000 líneas) no hay nada que copiar.

La salida se toma del texto ya renderizado entre dos prompts (marcadores de xterm), no de los bytes crudos. Limitaciones: solo PowerShell registra comandos (CMD y WSL no); las aplicaciones de pantalla completa (vim, Claude Code…) pueden dejar salida poco legible; salidas largas se recortan (8000 caracteres) y hay un tope de 200 comandos por sesión y ~2 MB en total. Se guarda en `localStorage`; se omiten los comandos que parecen contener credenciales (`password`, `token`, `secret`, `api key`…) y se puede desactivar en Configuración.

## Pruebas y rendimiento

- `npm test`: pruebas unitarias de la lógica (parámetros, validación, importación, atajos). Corren en CI.
- `npm run perf`: lanza `kairo.exe` ya compilado y mide inicio, memoria (todo el árbol: Kairo + WebView2 + shell) y CPU en reposo (10 s). Falla si supera los objetivos:

| Métrica | Objetivo inicial |
|---|---|
| Inicio hasta ventana principal | ≤ 3000 ms |
| Memoria (1 pestaña PowerShell inactiva) | ≤ 350 MB |
| CPU en reposo | ≤ 3 % |

Los umbrales son valores de partida, a recalibrar con las primeras mediciones reales. En CI el paso corre tras el build con `continue-on-error` y escribe la tabla en el resumen de la ejecución.

## Custom Commands

Crear, editar, duplicar, eliminar, favoritos, categorías, parámetros `{{nombre}}`, atajo por comando e importar/exportar (JSON pegado/copiado). Se guardan en `localStorage`.

Cada paso tiene un modo:
- **Ejecutar y esperar**: corre como proceso propio (ConPTY sin ventana) en el directorio del comando; si termina con código ≠ 0 la secuencia se detiene y se muestra el error con las últimas líneas de salida (salvo «Continuar si falla»). Los pasos no comparten estado de shell (un `cd` no pasa al siguiente; usa el directorio de trabajo).
- **Terminal nueva**: abre una pestaña interactiva y escribe el comando (p. ej. `opencode`).
- **Segundo plano**: proceso oculto, no se espera; se puede detener desde el diálogo.

Seguridad: nada se ejecuta sin pulsar «Ejecutar» en un diálogo que muestra los pasos; los atajos y la importación solo abren/guardan, nunca ejecutan. Los valores de parámetros no pueden contener metacaracteres de shell (``& | ; < > ` $ ( ) " ' ^ % !``).

Atajos por defecto (todos editables en Configuración; deben llevar Alt o Ctrl+Shift):

| Atajo | Acción |
|---|---|
| Ctrl+Shift+T | Nueva pestaña (PowerShell) |
| Ctrl+Shift+D / E | Dividir a la derecha / hacia abajo |
| Ctrl+Shift+W | Cerrar panel (o pestaña si es el último) |
| Ctrl+Shift+F | Buscar en la salida |
| Ctrl+Shift+↑ / ↓ | Comando anterior / siguiente |
| Ctrl+Shift+C / V | Copiar / pegar |
| Ctrl+Shift+P | Command Palette |
| Ctrl+Shift+B | Barra lateral de comandos |
| Ctrl+Shift+H | Historial (barra lateral) |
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
