use crate::{
    api::Api,
    db::{now, sql, Result, Store},
};
use rusqlite::{params, OptionalExtension};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
const BATCH: usize = 300;
const FIELDS:&str="duration game_mode lobby_type hero_id start_time kills deaths assists gold_per_min xp_per_min last_hits hero_damage heroes item_0 item_1 item_2 item_3 item_4 item_5";

pub fn account_id(text: &str) -> Result<u32> {
    let msg = "Введите Account ID или SteamID64 из 17 цифр";
    let raw = text.trim();
    if raw.starts_with('0') || raw.len() > 17 || !raw.bytes().all(|x| x.is_ascii_digit()) {
        return Err(msg.into());
    }
    let mut id = raw.parse::<u64>().map_err(|_| msg)?;
    if raw.len() == 17 {
        id = id.checked_sub(76561197960265728).ok_or(msg)?;
    }
    if id == 0 || id >= u32::MAX as u64 {
        return Err(msg.into());
    }
    Ok(id as u32)
}
pub async fn sync(db: &Store, api: &Api, id: u32, notify: impl Fn(i64)) -> Result<()> {
    sync_history(db, api, id, false, notify).await
}

pub async fn sync_history(
    db: &Store,
    api: &Api,
    id: u32,
    full: bool,
    notify: impl Fn(i64),
) -> Result<()> {
    let _guard = api
        .syncing
        .try_lock()
        .map_err(|_| "Обновление уже выполняется")?;
    api.cancel.store(false, Ordering::Relaxed);
    let profile = api.fetch(db, &format!("players/{id}")).await?;
    db.profile(id, &profile)?;
    let (old_head, complete, days, _) = db.state(id)?;
    let cutoff = if days > 0 { now() - days * 86400 } else { 0 };
    let mut offset = 0;
    let mut newest = None;
    let mut backfill = false;
    let mut last_end = None;
    let extra = FIELDS
        .split_whitespace()
        .map(|field| format!("&project={field}"))
        .collect::<String>();
    loop {
        if api.cancel.load(Ordering::Relaxed) {
            return Err("Синхронизация остановлена. Загруженные страницы сохранены.".into());
        }
        let res = api
            .fetch(
                db,
                &format!("players/{id}/matches?limit={BATCH}&offset={offset}&significant=0{extra}"),
            )
            .await?;
        let page = res
            .as_array()
            .ok_or("OpenDota вернул неизвестный формат истории")?;
        if api.cancel.load(Ordering::Relaxed) {
            return Err("Синхронизация остановлена. Загруженные страницы сохранены.".into());
        }
        if offset == 0 && page.is_empty() {
            return Err("Нет открытых матчей. История может быть скрыта или пуста.".into());
        }
        if !page.is_empty() {
            let end = page.last().and_then(|m| m["match_id"].as_i64());
            if end.is_none() || last_end == end {
                return Err(
                    "OpenDota повторил страницу истории. Попробуйте обновить позже.".into(),
                );
            }
            last_end = end;
        }
        if offset == 0 {
            newest = page.first().and_then(|m| m["match_id"].as_i64());
        }
        let overlap = !full
            && !backfill
            && old_head > 0
            && page
                .iter()
                .any(|m| m["match_id"].as_i64() == Some(old_head));
        let too_old = days > 0
            && page
                .last()
                .and_then(|m| m["start_time"].as_i64())
                .is_some_and(|t| t < cutoff);
        let done = page.len() < BATCH || too_old || (overlap && complete);
        // Продвигаем границу новых матчей только после заполнения промежутка до старой границы.
        let boundary = if old_head == 0 || overlap || done {
            newest
        } else {
            None
        };
        let count = db.save_page(id, page, cutoff, boundary, done)?;
        notify(if full {
            offset + page.len() as i64
        } else {
            count
        });
        if done {
            return Ok(());
        }
        offset += page.len() as i64;
        if overlap && !complete {
            offset = offset.max(count);
            backfill = true;
        }
    }
}

pub async fn detail(db: &Store, api: &Api, id: u32, mid: i64, refresh: bool) -> Result<Value> {
    let result: Option<Option<String>> = db
        .open()?
        .query_row(
            "SELECT detail FROM matches WHERE account=?1 AND id=?2",
            params![id, mid],
            |r| r.get(0),
        )
        .optional()
        .map_err(sql)?;
    let cached: Option<Value> = match result {
        None => return Err("Матч не найден в текущем аккаунте".into()),
        Some(Some(data)) => serde_json::from_str(&data).ok(),
        _ => None,
    };
    if let Some(data) = &cached {
        if !refresh && data["schema"] == 2 {
            return Ok(data.clone());
        }
    }
    let response = api.fetch(db, &format!("matches/{mid}")).await;
    let m = match response {
        Ok(value) => value,
        Err(error) if !refresh && cached.is_some() => {
            let mut data = cached.unwrap();
            data["warning"] = json!(error);
            return Ok(data);
        }
        Err(error) => return Err(error),
    };
    if m["match_id"].as_i64() != Some(mid) {
        return Err("Ответ не соответствует выбранному матчу".into());
    }
    let players = m["players"]
        .as_array()
        .filter(|p| !p.is_empty())
        .ok_or("Составы команд недоступны")?;
    let fields="account_id hero_id player_slot kills deaths assists gold_per_min xp_per_min last_hits denies level hero_damage hero_healing tower_damage net_worth item_0 item_1 item_2 item_3 item_4 item_5 times lh_t gold_t xp_t purchase_log neutral_item_history party_id party_size";
    let roster = players
        .iter()
        .map(|p| {
            let mut row = json!({});
            for f in fields.split_whitespace() {
                row[f] = p[f].clone();
            }
            row["personaname"] = p["personaname"].clone();
            row["purchases"] = p["purchase_log"]
                .as_array()
                .map(|items| {
                    items
                        .iter()
                        .filter_map(|item| item["key"].as_str())
                        .collect::<Vec<_>>()
                })
                .into();
            row
        })
        .collect::<Vec<_>>();
    let purchases = roster
        .iter()
        .find(|p| p["account_id"].as_u64() == Some(id as u64))
        .map(|p| p["purchases"].clone());
    let saved = json!({"schema":2,"purchases":purchases,"players":roster,"radiant":m["radiant_score"],"dire":m["dire_score"]});
    db.open()?
        .execute(
            "UPDATE matches SET detail=?1 WHERE account=?2 AND id=?3",
            params![saved.to_string(), id, mid],
        )
        .map_err(sql)?;
    Ok(saved)
}
