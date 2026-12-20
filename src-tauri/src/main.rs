#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;
mod api;
mod commands;
mod db;
mod deadlock;
mod personal;
mod sync;
mod teammates;
#[cfg(test)]
mod tests;

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let store =
                db::Store::new(app.path().app_local_data_dir()?).map_err(std::io::Error::other)?;
            app.manage(store);
            app.manage(api::Api::new()?);
            app.manage(deadlock::DeadlockApi::new()?);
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
        .invoke_handler(tauri::generate_handler![
            commands::accounts,
            commands::history,
            commands::update,
            commands::cancel,
            commands::image,
            commands::clear,
            commands::detail,
            deadlock::deadlock_snapshot,
            deadlock::deadlock_match,
            teammates::teammates,
            teammates::teammate_matches,
            teammates::teammate_rosters,
            teammates::open_teammate_profile,
            personal::ratings,
            personal::edit_rating,
            personal::goal,
            personal::settings,
            personal::export_csv
        ])
        .run(tauri::generate_context!())
        .expect("Valve Tracker failed to start");
}
