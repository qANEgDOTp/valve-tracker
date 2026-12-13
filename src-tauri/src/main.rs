#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                if let Some(monitor) = window.current_monitor()? {
                    let size = monitor
                        .work_area()
                        .size
                        .to_logical::<f64>(monitor.scale_factor());
                    if size.width <= 1440.0 || size.height <= 940.0 {
                        window.maximize()?;
                    }
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Dota Tracker failed to start");
}
