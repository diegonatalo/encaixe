//! Encaixe on the desktop: a window that opens the published site. The site gets
//! no access to the computer, and the page shown without a connection is in `desktop/ui/`.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod downloads;
mod offline;
mod window;

use tauri::Manager;

fn main() {
    let mut builder = tauri::Builder::default();
    // Tests run beside the user's own app, each with its profile.
    if window::test_profile().is_none() {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    }
    builder
        .plugin(tauri_plugin_opener::init())
        .setup(|app| Ok(window::open(app.handle())?))
        .run(tauri::generate_context!())
        .expect("error while running Encaixe");
}
