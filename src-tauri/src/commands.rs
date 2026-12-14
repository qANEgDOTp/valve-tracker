use crate::{
    api::Api,
    db::{Result, Store},
    sync,
};
use serde_json::Value;
use tauri::{ipc::Channel, State};

#[tauri::command]
pub async fn accounts(db: State<'_, Store>) -> Result<Vec<Value>> {
    db.list()
}
#[tauri::command]
pub async fn history(db: State<'_, Store>, id: u32) -> Result<String> {
    db.snapshot(id)
}
#[tauri::command]
pub async fn update(
    db: State<'_, Store>,
    api: State<'_, Api>,
    account: String,
    progress: Channel<i64>,
    full: Option<bool>,
) -> Result<()> {
    let id = sync::account_id(&account)?;
    let notify = |n| {
        let _ = progress.send(n);
    };
    if full.unwrap_or(false) {
        sync::sync_history(&db, &api, id, true, notify).await
    } else {
        sync::sync(&db, &api, id, notify).await
    }
}
#[tauri::command]
pub fn cancel(api: State<'_, Api>) {
    api.cancel.store(true, std::sync::atomic::Ordering::Relaxed);
}
#[tauri::command]
pub async fn image(db: State<'_, Store>, api: State<'_, Api>, key: String) -> Result<String> {
    api.image(&db, key).await
}
#[tauri::command]
pub async fn detail(
    db: State<'_, Store>,
    api: State<'_, Api>,
    id: u32,
    mid: i64,
    refresh: Option<bool>,
) -> Result<Value> {
    sync::detail(&db, &api, id, mid, refresh.unwrap_or(false)).await
}
#[tauri::command]
pub async fn clear(db: State<'_, Store>, api: State<'_, Api>, id: u32) -> Result<()> {
    let _guard = api
        .syncing
        .try_lock()
        .map_err(|_| "Дождитесь завершения загрузки")?;
    db.clear(id)
}
