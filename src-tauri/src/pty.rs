//! Sesiones de terminal sobre Windows ConPTY (vía `portable-pty`).
//!
//! Cada sesión tiene un hilo lector que envía los bytes crudos al frontend
//! mediante un `Channel` binario (sin JSON) y avisa con el evento `pty-exit`
//! cuando el proceso termina.

use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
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
    child: Box<dyn Child + Send + Sync>,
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

fn shell_command(shell: &str) -> Result<CommandBuilder, String> {
    match shell {
        "powershell" => {
            let mut cmd = CommandBuilder::new("powershell.exe");
            cmd.arg("-NoLogo");
            Ok(cmd)
        }
        "cmd" => Ok(CommandBuilder::new("cmd.exe")),
        "wsl" => Ok(CommandBuilder::new("wsl.exe")),
        other => Err(format!("Terminal no soportada: {other}")),
    }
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
    cols: u16,
    rows: u16,
    on_data: Channel<InvokeResponseBody>,
) -> Result<u32, String> {
    let mut cmd = shell_command(&shell)?;
    cmd.env("COLORTERM", "truecolor");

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
    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("No se pudo iniciar {shell}: {e}"))?;
    drop(pair.slave);

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

    let id = state.next_id.fetch_add(1, Ordering::Relaxed) + 1;
    state.lock().insert(
        id,
        Session {
            master: pair.master,
            writer,
            child,
        },
    );

    std::thread::spawn(move || {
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
        // Fin de la salida: recoger el código de salida y liberar la sesión.
        let session = app.state::<Sessions>().lock().remove(&id);
        let code = session.and_then(|mut s| s.child.wait().ok().map(|st| st.exit_code()));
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
    // Al quitarla del mapa se cierra el ConPTY; kill() asegura que el hijo termine.
    if let Some(mut s) = state.lock().remove(&id) {
        let _ = s.child.kill();
    }
}
