#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod pty;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(pty::Sessions::default())
        .invoke_handler(tauri::generate_handler![
            pty::spawn_session,
            pty::write_session,
            pty::resize_session,
            pty::kill_session,
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar Kairo");
}
