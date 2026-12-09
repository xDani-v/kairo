//! Sesiones de terminal sobre Windows ConPTY (vía `portable-pty`).
//!
//! Cada sesión tiene un hilo lector que envía los bytes crudos al frontend
//! mediante un `Channel` binario (sin JSON) y avisa con el evento `pty-exit`
//! cuando el proceso termina. Un hilo aparte espera al proceso hijo, porque
//! ConPTY no siempre cierra la tubería de salida cuando el hijo termina.

use base64::Engine;
use portable_pty::{native_pty_system, ChildKiller, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::Path;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Emitter, Manager, State};

struct Session {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    killer: Box<dyn ChildKiller + Send + Sync>,
}

#[derive(Default)]
pub struct Sessions {
    next_id: AtomicU32,
    map: Mutex<HashMap<u32, Session>>,
}

impl Sessions {
    fn lock(&self) -> std::sync::MutexGuard<'_, HashMap<u32, Session>> {
        self.map.lock().unwrap_or_else(|e| e.into_inner())
    }
}

#[derive(Clone, Serialize)]
struct PtyExit {
    id: u32,
    code: Option<u32>,
}

/// Integración de shell para PowerShell interactivo: emite al mostrar el prompt
/// el directorio actual (OSC 9;9), la marca de prompt (OSC 133;A) y la última
/// línea de historial (OSC 133;E). Envuelve el `prompt` existente (no lo reemplaza).
const PS_INTEGRATION: &str = r#"
$global:__kairo_prompt = $function:prompt
$global:__kairo_last = 0
function global:prompt {
  $e = [char]27
  $o = ''
  $h = Get-History -Count 1
  if ($h -and $h.Id -ne $global:__kairo_last) {
    $global:__kairo_last = $h.Id
    $o += "$e]133;E;$($h.CommandLine -replace '[\x00-\x1f]',' ')$e\"
  }
  $o += "$e]133;A$e\"
  if ($PWD.Provider.Name -eq 'FileSystem') { $o += "$e]9;9;$($PWD.ProviderPath)$e\" }
  [Console]::Write($o)
  & $global:__kairo_prompt
}
"#;

fn encode_powershell(script: &str) -> String {
    let bytes: Vec<u8> = script.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

/// Construye el comando del shell. Con `command` el shell ejecuta ese texto y
/// termina (modo no interactivo, usado por los pasos de Custom Commands).
fn shell_command(shell: &str, command: Option<&str>) -> Result<CommandBuilder, String> {
    let mut cmd = match shell {
        "powershell" => {
            let mut c = CommandBuilder::new("powershell.exe");
            c.arg("-NoLogo");
            match command {
                Some(text) => {
                    c.args(["-Command", text]);
                }
                None => {
                    let encoded = encode_powershell(PS_INTEGRATION);
                    c.args(["-NoExit", "-EncodedCommand", encoded.as_str()]);
                }
            }
            c
        }
        "cmd" => {
            let mut c = CommandBuilder::new("cmd.exe");
            match command {
                Some(text) => {
                    c.args(["/C", text]);
                }
                None => {
                    // Marca de prompt y directorio antes del prompt del usuario.
                    let user = std::env::var("PROMPT").unwrap_or_else(|_| "$P$G".into());
                    c.env("PROMPT", format!("$E]133;A$E\\$E]9;9;$P$E\\{user}"));
                }
            }
            c
        }
        "wsl" => {
            let mut c = CommandBuilder::new("wsl.exe");
            if let Some(text) = command {
                c.args(["-e", "sh", "-c", text]);
            }
            c
        }
        other => return Err(format!("Terminal no soportada: {other}")),
    };
    cmd.env("COLORTERM", "truecolor");
    Ok(cmd)
}

fn pty_size(cols: u16, rows: u16) -> PtySize {
    PtySize {
        rows: rows.max(1),
        cols: cols.max(1),
        pixel_width: 0,
        pixel_height: 0,
    }
}

#[tauri::command]
pub fn spawn_session(
    app: AppHandle,
    state: State<'_, Sessions>,
    shell: String,
    cwd: Option<String>,
    command: Option<String>,
    cols: u16,
    rows: u16,
    on_data: Channel<InvokeResponseBody>,
) -> Result<u32, String> {
    let mut cmd = shell_command(&shell, command.as_deref())?;

    // Directorio inicial: el indicado (si existe) o el perfil del usuario.
    let dir = cwd
        .filter(|d| !d.trim().is_empty())
        .or_else(|| std::env::var("USERPROFILE").ok());
    if let Some(dir) = dir {
        if !Path::new(&dir).is_dir() {
            return Err(format!("El directorio no existe: {dir}"));
        }
        cmd.cwd(dir);
    }

    let pair = native_pty_system()
        .openpty(pty_size(cols, rows))
        .map_err(|e| format!("No se pudo crear el ConPTY: {e}"))?;
    let mut child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("No se pudo iniciar {shell}: {e}"))?;
    drop(pair.slave);

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

    let killer = child.clone_killer();
    let id = state.next_id.fetch_add(1, Ordering::Relaxed) + 1;
    state.lock().insert(
        id,
        Session {
            master: pair.master,
            writer,
            killer,
        },
    );

    let reader_thread = std::thread::spawn(move || {
        let mut buf = [0u8; 16 * 1024];
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    if on_data
                        .send(InvokeResponseBody::Raw(buf[..n].to_vec()))
                        .is_err()
                    {
                        break;
                    }
                }
            }
        }
    });

    // Espera al hijo; al terminar libera el ConPTY (tras dejar drenar la salida
    // pendiente) y avisa al frontend.
    std::thread::spawn(move || {
        let code = child.wait().ok().map(|st| st.exit_code());
        std::thread::sleep(std::time::Duration::from_millis(150));
        let session = app.state::<Sessions>().lock().remove(&id);
        drop(session); // cierra el ConPTY, lo que da EOF al lector
        let _ = reader_thread.join();
        let _ = app.emit("pty-exit", PtyExit { id, code });
    });

    Ok(id)
}

#[tauri::command]
pub fn write_session(state: State<'_, Sessions>, id: u32, data: String) -> Result<(), String> {
    let mut map = state.lock();
    let s = map.get_mut(&id).ok_or("Sesión inexistente")?;
    s.writer
        .write_all(data.as_bytes())
        .and_then(|_| s.writer.flush())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn resize_session(
    state: State<'_, Sessions>,
    id: u32,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let map = state.lock();
    let s = map.get(&id).ok_or("Sesión inexistente")?;
    s.master
        .resize(pty_size(cols, rows))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn kill_session(state: State<'_, Sessions>, id: u32) {
    // Mata al hijo; el hilo de espera libera el ConPTY y emite `pty-exit`.
    if let Some(s) = state.lock().get_mut(&id) {
        let _ = s.killer.kill();
    }
}
