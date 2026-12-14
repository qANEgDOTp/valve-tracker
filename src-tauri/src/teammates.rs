use crate::{
    api::Api,
    db::{now, sql, Result, Store},
};
use rusqlite::{params, OptionalExtension};
use serde_json::{json, Value};
use tauri::State;

async fn cached(
    db: &Store,
    api: &Api,
    id: u32,
    peer: u32,
    page: u32,
    path: String,
    refresh: bool,
) -> Result<Value> {
    let record: Option<(i64, String)> = db
        .open()?
        .query_row(
            "SELECT saved,data FROM teammates_cache WHERE account=?1 AND peer=?2 AND page=?3",
            params![id, peer, page],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(sql)?;
    let record =
        record.and_then(|(saved, data)| Some((saved, serde_json::from_str::<Value>(&data).ok()?)));
    if let Some((saved, data)) = &record {
        if !refresh && now() - saved < 6 * 3600 {
            return Ok(json!({"rows":data,"saved":saved}));
        }
    }
    let response = match api.fetch(db, &path).await {
        Ok(data) if data.is_array() => Ok(data),
        Ok(_) => Err("OpenDota вернула неизвестный формат".into()),
        Err(error) => Err(error),
    };
    match response {
        Ok(data) => {
            let saved = now();
            let mut connection = db.open()?;
            let tx = connection.transaction().map_err(sql)?;
            tx.execute(
                "INSERT OR REPLACE INTO teammates_cache VALUES(?1,?2,?3,?4,?5)",
                params![id, peer, page, saved, data.to_string()],
            )
            .map_err(sql)?;
            // При обновлении первой страницы прежние смещения могут измениться.
            if peer != 0 && page == 0 {
                tx.execute(
                    "DELETE FROM teammates_cache WHERE account=?1 AND peer=?2 AND page>0",
                    params![id, peer],
                )
                .map_err(sql)?;
            }
            tx.commit().map_err(sql)?;
            Ok(json!({"rows":data,"saved":saved}))
        }
        Err(error) => record
            .map(|(saved, data)| json!({"rows":data,"saved":saved,"warning":error.clone()}))
            .ok_or(error),
    }
}

fn validate(db: &Store, id: u32) -> Result<()> {
    if db
        .open()?
        .query_row("SELECT 1 FROM accounts WHERE id=?1", [id], |_| Ok(()))
        .optional()
        .map_err(sql)?
        .is_none()
    {
        return Err("Аккаунт не подключён".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn teammates(
    db: State<'_, Store>,
    api: State<'_, Api>,
    id: u32,
    refresh: bool,
) -> Result<Value> {
    validate(&db, id)?;
    cached(
        &db,
        &api,
        id,
        0,
        0,
        format!("players/{id}/peers?significant=1"),
        refresh,
    )
    .await
}

#[tauri::command]
pub async fn teammate_matches(
    db: State<'_, Store>,
    api: State<'_, Api>,
    id: u32,
    peer: u32,
    page: u32,
    refresh: bool,
) -> Result<Value> {
    validate(&db, id)?;
    if peer == 0 || peer == u32::MAX || peer == id || page > 10000 {
        return Err("Неверный игрок или страница".into());
    }
    let offset = page * 30;
    let path = format!("players/{id}/matches?with_account_id={peer}&significant=1&limit=30&offset={offset}&project=heroes&project=hero_id&project=start_time");
    cached(&db, &api, id, peer, page, path, refresh).await
}

#[tauri::command]
pub async fn teammate_rosters(db: State<'_, Store>, id: u32) -> Result<Vec<Value>> {
    let c = db.open()?;
    let mut query = c
        .prepare(
            "SELECT m.id, json_group_array(json_object(
         'account_id',json_extract(p.value,'$.account_id'),
         'player_slot',json_extract(p.value,'$.player_slot'),
         'party_id',json_extract(p.value,'$.party_id'),
         'party_size',json_extract(p.value,'$.party_size')))
         FROM matches m, json_each(m.detail,'$.players') p
         WHERE m.account=?1 AND m.detail IS NOT NULL GROUP BY m.id",
        )
        .map_err(sql)?;
    let rows = query
        .query_map([id], |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(sql)?;
    rows.map(|row| {
        let (id, players) = row.map_err(sql)?;
        let players: Value = serde_json::from_str(&players).map_err(|_| "Ошибка чтения состава")?;
        Ok(json!({"id":id,"players":players}))
    })
    .collect()
}

#[tauri::command]
pub fn open_teammate_profile(peer: u32) -> Result<()> {
    if peer == 0 || peer == u32::MAX {
        return Err("Неверный Account ID".into());
    }
    let system = std::env::var_os("SystemRoot").ok_or("Не найдена папка Windows")?;
    let handler = std::path::PathBuf::from(system)
        .join("System32")
        .join("rundll32.exe");
    std::process::Command::new(handler)
        .args([
            "url.dll,FileProtocolHandler",
            &format!("https://www.opendota.com/players/{peer}"),
        ])
        .spawn()
        .map_err(|_| "Не удалось открыть профиль в браузере".to_owned())?;
    Ok(())
}
