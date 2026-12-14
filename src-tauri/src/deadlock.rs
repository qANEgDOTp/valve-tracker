use crate::db::{now, sql, Result, Store};
use reqwest::{header::RETRY_AFTER, Client};
use rusqlite::{params, OptionalExtension};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::time::{Duration, SystemTime};
use tauri::State;
use tokio::sync::Mutex;

const BASE: &str = "https://api.deadlock-api.com";
const MATCH_TTL: i64 = 300;
const PROFILE_TTL: i64 = 86400;
const HERO_TTL: i64 = 7 * PROFILE_TTL;

pub struct DeadlockApi {
    client: Client,
    cooldown: Mutex<i64>,
}

impl DeadlockApi {
    pub fn new() -> std::result::Result<Self, reqwest::Error> {
        let client = Client::builder()
            .https_only(true)
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(6))
            .timeout(Duration::from_secs(15))
            .user_agent(concat!("DotaTracker/", env!("CARGO_PKG_VERSION")))
            .build()?;
        Ok(Self {
            client,
            cooldown: Mutex::new(0),
        })
    }

    async fn get<T: DeserializeOwned>(&self, path: &str, cooldown: &mut i64) -> Result<T> {
        if *cooldown > now() {
            return Err(format!(
                "Deadlock API просит повторить запрос через {} с.",
                *cooldown - now()
            ));
        }
        let mut response = self
            .client
            .get(format!("{BASE}{path}"))
            .send()
            .await
            .map_err(|e| {
                if e.is_timeout() {
                    "Deadlock API не ответил вовремя."
                } else {
                    "Нет связи с Deadlock API."
                }
            })?;
        let status = response.status();
        if matches!(status.as_u16(), 429 | 503 | 504) {
            let retry = response
                .headers()
                .get(RETRY_AFTER)
                .and_then(|v| v.to_str().ok())
                .and_then(|value| {
                    value.parse::<u64>().ok().or_else(|| {
                        httpdate::parse_http_date(value)
                            .ok()?
                            .duration_since(SystemTime::now())
                            .ok()
                            .map(|duration| duration.as_secs().saturating_add(1))
                    })
                })
                .unwrap_or(60)
                .max(1);
            *cooldown = now().saturating_add(i64::try_from(retry).unwrap_or(i64::MAX));
            return Err(format!(
                "Deadlock API временно недоступен (HTTP {status}). Повтори запрос позже."
            ));
        }
        if !status.is_success() {
            return Err(format!("Ошибка Deadlock API (HTTP {}).", status.as_u16()));
        }
        let mut body = Vec::new();
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|_| "Ответ Deadlock API прервался.")?
        {
            if body.len() + chunk.len() > 12_000_000 {
                return Err("Ответ Deadlock API превышает допустимый размер.".into());
            }
            body.extend_from_slice(&chunk);
        }
        serde_json::from_slice(&body)
            .map_err(|_| "Deadlock API вернул неизвестный формат данных.".into())
    }
}

#[derive(Deserialize, Serialize)]
struct DeadlockMatch {
    account_id: u32,
    match_id: u64,
    hero_id: Option<u32>,
    start_time: Option<u64>,
    match_duration_s: Option<u32>,
    player_kills: Option<u32>,
    player_deaths: Option<u32>,
    player_assists: Option<u32>,
    player_match_outcome: Option<i32>,
}

#[derive(Deserialize)]
struct SteamProfile {
    account_id: u32,
    personaname: Option<String>,
    avatarfull: Option<String>,
}

#[derive(Deserialize, Serialize)]
struct Profile {
    name: Option<String>,
    avatar: Option<String>,
}

#[derive(Deserialize, Serialize)]
struct Hero {
    id: u32,
    name: String,
}

#[derive(Serialize)]
pub struct Snapshot {
    matches: Option<Vec<DeadlockMatch>>,
    saved: Option<i64>,
    profile: Option<Profile>,
    heroes: Vec<Hero>,
    warnings: Vec<String>,
}

fn read_cache<T: DeserializeOwned>(db: &Store, key: &str) -> Result<Option<(T, i64)>> {
    let row: Option<(String, i64)> = db
        .open()?
        .query_row(
            "SELECT data,saved FROM deadlock_cache WHERE key=?1",
            [key],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(sql)?;
    Ok(row.and_then(|(data, saved)| serde_json::from_str(&data).ok().map(|value| (value, saved))))
}

fn write_cache<T: Serialize>(db: &Store, key: &str, value: T) -> Result<(T, i64)> {
    let saved = now();
    let json = serde_json::to_string(&value).map_err(|_| "Не удалось подготовить кэш Deadlock.")?;
    db.open()?
        .execute(
            "INSERT OR REPLACE INTO deadlock_cache(key,saved,data) VALUES(?1,?2,?3)",
            params![key, saved, json],
        )
        .map_err(sql)?;
    Ok((value, saved))
}

fn fresh<T>(entry: Option<&(T, i64)>, ttl: i64) -> bool {
    entry.is_some_and(|(_, saved)| now().saturating_sub(*saved) < ttl)
}

fn remember(warnings: &mut Vec<String>, error: String) {
    if !warnings.contains(&error) {
        warnings.push(error);
    }
}

fn avatar_hash(url: &str) -> Option<String> {
    let name = url
        .strip_prefix("https://avatars.steamstatic.com/")?
        .strip_suffix("_full.jpg")?;
    (name.len() == 40 && name.bytes().all(|ch| ch.is_ascii_hexdigit())).then(|| name.to_owned())
}

fn normalize_matches(mut rows: Vec<DeadlockMatch>, id: u32) -> Result<Vec<DeadlockMatch>> {
    if !rows.is_empty() && !rows.iter().any(|row| row.account_id == id) {
        return Err("Ответ Deadlock API не соответствует выбранному аккаунту.".into());
    }
    rows.retain(|row| row.account_id == id && row.match_id > 0);
    rows.sort_unstable_by(|a, b| {
        b.match_id
            .cmp(&a.match_id)
            .then(b.start_time.cmp(&a.start_time))
    });
    rows.dedup_by_key(|row| row.match_id);
    rows.sort_unstable_by(|a, b| {
        b.start_time
            .cmp(&a.start_time)
            .then(b.match_id.cmp(&a.match_id))
    });
    Ok(rows)
}

pub async fn snapshot(db: &Store, api: &DeadlockApi, id: u32, refresh: bool) -> Result<Snapshot> {
    let connected = db
        .open()?
        .query_row("SELECT 1 FROM accounts WHERE id=?1", [id], |_| Ok(()))
        .optional()
        .map_err(sql)?
        .is_some();
    if id == 0 || !connected {
        return Err("Сначала подключи Steam-аккаунт.".into());
    }
    let mut cooldown = api.cooldown.lock().await;
    let matches_key = format!("history:{id}");
    let profile_key = format!("profile:{id}");
    let mut history = read_cache::<Vec<DeadlockMatch>>(db, &matches_key)?;
    let mut profile = read_cache::<Option<Profile>>(db, &profile_key)?;
    let mut heroes = read_cache::<Vec<Hero>>(db, "heroes")?;
    let mut warnings = Vec::new();

    if refresh || !fresh(history.as_ref(), MATCH_TTL) {
        let path = format!("/v1/players/{id}/match-history");
        match api
            .get(&path, &mut cooldown)
            .await
            .and_then(|rows| normalize_matches(rows, id))
        {
            Ok(rows) => history = Some(write_cache(db, &matches_key, rows)?),
            Err(error) => remember(&mut warnings, error),
        }
    }
    if !fresh(profile.as_ref(), PROFILE_TTL)
        || (refresh && profile.as_ref().is_some_and(|(p, _)| p.is_none()))
    {
        let path = format!("/v1/players/steam?account_ids={id}");
        match api.get::<Vec<SteamProfile>>(&path, &mut cooldown).await {
            Ok(rows) => {
                let value = rows
                    .into_iter()
                    .find(|row| row.account_id == id)
                    .map(|row| Profile {
                        name: row.personaname.filter(|name| !name.trim().is_empty()),
                        avatar: row.avatarfull.as_deref().and_then(avatar_hash),
                    });
                profile = Some(write_cache(db, &profile_key, value)?);
            }
            Err(error) => remember(&mut warnings, error),
        }
    }
    if history
        .as_ref()
        .is_some_and(|(rows, _)| rows.iter().any(|row| row.hero_id.is_some()))
        && !fresh(heroes.as_ref(), HERO_TTL)
    {
        match api
            .get::<Vec<Hero>>("/v1/assets/heroes?language=english", &mut cooldown)
            .await
        {
            Ok(rows) => heroes = Some(write_cache(db, "heroes", rows)?),
            Err(error) => remember(&mut warnings, error),
        }
    }
    let (matches, saved) = history.map_or((None, None), |(rows, saved)| (Some(rows), Some(saved)));
    Ok(Snapshot {
        matches,
        saved,
        profile: profile.and_then(|(profile, _)| profile),
        heroes: heroes.map_or_else(Vec::new, |(heroes, _)| heroes),
        warnings,
    })
}

#[tauri::command]
pub async fn deadlock_snapshot(
    db: State<'_, Store>,
    api: State<'_, DeadlockApi>,
    id: u32,
    refresh: bool,
) -> Result<Snapshot> {
    snapshot(&db, &api, id, refresh).await
}
