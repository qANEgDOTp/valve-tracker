use crate::db::{now, sql, Result, Store};
use reqwest::{header::RETRY_AFTER, Client};
use rusqlite::{params, OptionalExtension, TransactionBehavior};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::collections::BTreeMap;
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
            .user_agent(concat!("ValveTracker/", env!("CARGO_PKG_VERSION")))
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
    game_mode: Option<i32>,
    match_mode: Option<i32>,
    last_hits: Option<u32>,
    denies: Option<u32>,
    net_worth: Option<u32>,
}

impl DeadlockMatch {
    fn fill_gaps(&mut self, old: &Self) {
        self.hero_id = self.hero_id.filter(|id| *id > 0).or(old.hero_id);
        self.start_time = self.start_time.filter(|time| *time > 0).or(old.start_time);
        self.match_duration_s = self
            .match_duration_s
            .filter(|seconds| *seconds > 0)
            .or(old.match_duration_s);
        self.player_kills = self.player_kills.or(old.player_kills);
        self.player_deaths = self.player_deaths.or(old.player_deaths);
        self.player_assists = self.player_assists.or(old.player_assists);
        self.player_match_outcome = match (self.player_match_outcome, old.player_match_outcome) {
            (None | Some(0), Some(previous)) => Some(previous),
            (outcome, _) => outcome,
        };
        self.game_mode = self.game_mode.filter(|mode| *mode > 0).or(old.game_mode);
        self.match_mode = self.match_mode.filter(|mode| *mode > 0).or(old.match_mode);
        self.last_hits = self.last_hits.or(old.last_hits);
        self.denies = self.denies.or(old.denies);
        self.net_worth = self.net_worth.or(old.net_worth);
    }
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
    images: Option<HeroImages>,
}

#[derive(Deserialize, Serialize)]
struct HeroImages {
    icon_image_small_webp: Option<String>,
    icon_hero_card_webp: Option<String>,
    top_bar_vertical_image_webp: Option<String>,
    background_image_webp: Option<String>,
}

#[derive(Deserialize, Serialize)]
struct MatchPlayer {
    account_id: Option<u32>,
    hero_id: Option<u32>,
    team: Option<String>,
    kills: Option<u32>,
    deaths: Option<u32>,
    assists: Option<u32>,
    net_worth: Option<u32>,
    last_hits: Option<u32>,
}

#[derive(Deserialize, Serialize)]
pub struct MatchDetails {
    match_id: u64,
    winning_team: Option<String>,
    not_scored: Option<bool>,
    players: Vec<MatchPlayer>,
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

fn merge_history(
    db: &Store,
    key: &str,
    id: u32,
    rows: Vec<DeadlockMatch>,
) -> Result<(Vec<DeadlockMatch>, i64)> {
    if !rows.is_empty() && !rows.iter().any(|row| row.account_id == id) {
        return Err("Ответ Deadlock API не соответствует выбранному аккаунту.".into());
    }
    let mut conn = db.open()?;
    // Read the current archive again inside the write transaction, including updates by another app instance.
    let tx = conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(sql)?;
    let previous: Option<String> = tx
        .query_row("SELECT data FROM deadlock_cache WHERE key=?1", [key], |r| {
            r.get(0)
        })
        .optional()
        .map_err(sql)?;
    let previous: Vec<DeadlockMatch> = previous
        .map(|raw| serde_json::from_str(&raw))
        .transpose()
        .map_err(|_| "Кэш истории Deadlock повреждён. Сохранённая запись оставлена как есть.")?
        .unwrap_or_default();
    let mut combined: BTreeMap<_, _> = previous
        .into_iter()
        .filter(|row| row.account_id == id && row.match_id > 0)
        .map(|row| (row.match_id, row))
        .collect();
    for mut row in rows
        .into_iter()
        .filter(|row| row.account_id == id && row.match_id > 0)
    {
        if let Some(old) = combined.get(&row.match_id) {
            row.fill_gaps(old);
        }
        combined.insert(row.match_id, row);
    }
    let mut rows: Vec<_> = combined.into_values().collect();
    rows.sort_unstable_by(|a, b| {
        b.start_time
            .cmp(&a.start_time)
            .then(b.match_id.cmp(&a.match_id))
    });
    let saved = now();
    let data =
        serde_json::to_string(&rows).map_err(|_| "Не удалось подготовить историю Deadlock.")?;
    tx.execute(
        "INSERT OR REPLACE INTO deadlock_cache(key,saved,data) VALUES(?1,?2,?3)",
        params![key, saved, data],
    )
    .map_err(sql)?;
    tx.commit().map_err(sql)?;
    Ok((rows, saved))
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
    let mut heroes = read_cache::<Vec<Hero>>(db, "heroes:v2")?;
    let old_heroes = read_cache::<Vec<Hero>>(db, "heroes")?;
    let mut warnings = Vec::new();

    if refresh || !fresh(history.as_ref(), MATCH_TTL) {
        let path = format!("/v1/players/{id}/match-history");
        match api
            .get(&path, &mut cooldown)
            .await
            .and_then(|rows| merge_history(db, &matches_key, id, rows))
        {
            Ok(entry) => history = Some(entry),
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
            Ok(rows) => heroes = Some(write_cache(db, "heroes:v2", rows)?),
            Err(error) => remember(&mut warnings, error),
        }
    }
    let (matches, saved) = history.map_or((None, None), |(rows, saved)| (Some(rows), Some(saved)));
    Ok(Snapshot {
        matches,
        saved,
        profile: profile.and_then(|(profile, _)| profile),
        heroes: heroes
            .or(old_heroes)
            .map_or_else(Vec::new, |(heroes, _)| heroes),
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

#[tauri::command]
pub async fn deadlock_match(
    db: State<'_, Store>,
    api: State<'_, DeadlockApi>,
    id: u32,
    mid: u64,
) -> Result<MatchDetails> {
    match_details(&db, &api, id, mid).await
}

pub async fn match_details(
    db: &Store,
    api: &DeadlockApi,
    id: u32,
    mid: u64,
) -> Result<MatchDetails> {
    let history = read_cache::<Vec<DeadlockMatch>>(db, &format!("history:{id}"))?;
    if mid == 0
        || !history.is_some_and(|(rows, _)| {
            rows.iter()
                .any(|row| row.account_id == id && row.match_id == mid)
        })
    {
        return Err("Матч отсутствует в сохранённой истории аккаунта.".into());
    }
    let mut cooldown = api.cooldown.lock().await;
    let key = format!("details:{mid}");
    if let Some((details, _)) = read_cache::<MatchDetails>(db, &key)? {
        return Ok(details);
    }
    let path = format!("/v1/matches/metadata?match_ids={mid}&limit=1&include_player_info=true&include_player_kda=true");
    let mut details = api.get::<Vec<MatchDetails>>(&path, &mut cooldown).await?;
    let Some(value) = details
        .pop()
        .filter(|value| value.match_id == mid && !value.players.is_empty())
    else {
        return Err("Нет данных о составах для этого матча.".into());
    };
    Ok(write_cache(db, &key, value)?.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tests::Temp;
    use serde_json::json;

    #[test]
    fn archive_survives_partial_and_empty_responses() {
        let temp = Temp::new();
        let db = &temp.0;
        let key = "history:42";
        // Start with a 0.6.0 cache entry that predates the extended history fields.
        write_cache(db, key, json!([
            {"account_id":42,"match_id":10,"hero_id":8,"start_time":123,"player_kills":5,"player_match_outcome":1},
            {"account_id":42,"match_id":9,"start_time":100,"player_match_outcome":2}
        ])).unwrap();
        let update = serde_json::from_value(json!([
            {"account_id":42,"match_id":11,"start_time":200,"last_hits":0},
            {"account_id":42,"match_id":10,"player_assists":7,"game_mode":1,"player_match_outcome":0},
            {"account_id":99,"match_id":12,"start_time":300}
        ])).unwrap();
        let (rows, _) = merge_history(db, key, 42, update).unwrap();
        assert_eq!(
            rows.iter().map(|row| row.match_id).collect::<Vec<_>>(),
            [11, 10, 9]
        );
        assert_eq!(rows[0].last_hits, Some(0));
        assert_eq!(rows[1].hero_id, Some(8));
        assert_eq!(rows[1].player_kills, Some(5));
        assert_eq!(rows[1].player_assists, Some(7));
        assert_eq!(rows[1].player_match_outcome, Some(1));
        merge_history(db, key, 42, vec![]).unwrap();
        let (saved, _) = read_cache::<Vec<DeadlockMatch>>(db, key).unwrap().unwrap();
        assert_eq!(
            serde_json::to_value(rows).unwrap(),
            serde_json::to_value(saved).unwrap()
        );
        let wrong_account =
            serde_json::from_value(json!([{"account_id":99,"match_id":13}])).unwrap();
        assert!(merge_history(db, key, 42, wrong_account).is_err());
        assert!(read_cache::<Vec<DeadlockMatch>>(db, "history:99")
            .unwrap()
            .is_none());
        assert_eq!(db.snapshot(42).unwrap(), "[]");
    }
}
