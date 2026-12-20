use crate::{
    api::Api,
    db::{now, sql, Result, Store},
};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{Manager, State};

#[derive(Serialize)]
pub struct Rating {
    id: i64,
    time: i64,
    value: u32,
}

impl Store {
    pub fn ratings(&self, id: u32) -> Result<Vec<Rating>> {
        let db = self.open()?;
        let mut q = db
            .prepare("SELECT id,time,value FROM ratings WHERE account=?1 ORDER BY time,id")
            .map_err(sql)?;
        let rows = q
            .query_map([id], |r| {
                Ok(Rating {
                    id: r.get(0)?,
                    time: r.get(1)?,
                    value: r.get(2)?,
                })
            })
            .map_err(sql)?;
        rows.collect::<rusqlite::Result<_>>().map_err(sql)
    }
    pub fn edit_rating(&self, id: u32, record: Option<i64>, value: u32) -> Result<()> {
        if value > 50000 {
            return Err("Укажите MMR от 0 до 50 000".into());
        }
        let db = self.open()?;
        if let Some(record) = record {
            if db
                .execute(
                    "UPDATE ratings SET value=?1 WHERE id=?2 AND account=?3",
                    params![value, record, id],
                )
                .map_err(sql)?
                != 1
            {
                return Err("Запись не найдена".into());
            }
        } else {
            db.execute(
                "INSERT INTO ratings(account,time,value) VALUES (?1,?2,?3)",
                params![id, now() * 1000, value],
            )
            .map_err(sql)?;
        }
        Ok(())
    }
    pub fn preferences(&self, id: u32, days: u32, interval: u32) -> Result<()> {
        if ![0, 90, 180, 365].contains(&days) || ![0, 15, 30, 60, 180].contains(&interval) {
            return Err("Некорректный период".into());
        }
        let mut db = self.open()?;
        let tx = db.transaction().map_err(sql)?;
        tx.execute("UPDATE accounts SET interval=?2,complete=CASE WHEN days<>?1 THEN 0 ELSE complete END,days=?1 WHERE id=?3",params![days,interval,id]).map_err(sql)?;
        if days > 0 {
            tx.execute(
                "DELETE FROM matches WHERE account=?1 AND started<?2",
                params![id, now() - i64::from(days) * 86400],
            )
            .map_err(sql)?;
        }
        tx.commit().map_err(sql)
    }
}
#[tauri::command]
pub async fn ratings(db: State<'_, Store>, id: u32) -> Result<Vec<Rating>> {
    db.ratings(id)
}
#[tauri::command]
pub async fn edit_rating(
    db: State<'_, Store>,
    id: u32,
    record: Option<i64>,
    value: u32,
) -> Result<Vec<Rating>> {
    db.edit_rating(id, record, value)?;
    db.ratings(id)
}
#[tauri::command]
pub async fn goal(db: State<'_, Store>, id: u32, value: Option<u32>) -> Result<()> {
    if value.is_some_and(|n| n == 0 || n > 50000) {
        return Err("Укажите цель от 1 до 50 000".into());
    }
    db.open()?
        .execute(
            "UPDATE accounts SET goal=?1 WHERE id=?2",
            params![value, id],
        )
        .map_err(sql)?;
    Ok(())
}
#[tauri::command]
pub async fn settings(
    db: State<'_, Store>,
    api: State<'_, Api>,
    id: u32,
    days: u32,
    interval: u32,
) -> Result<()> {
    let _guard = api
        .syncing
        .try_lock()
        .map_err(|_| "Дождитесь завершения синхронизации")?;
    db.preferences(id, days, interval)
}
#[derive(Deserialize, Copy, Clone, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum MatchGroup {
    Ranked,
    Allpick,
    Other,
    Opendota,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GroupRules {
    ranked_lobbies: Vec<u64>,
    excluded_modes: Vec<u64>,
    all_pick_modes: Vec<u64>,
    balanced_lobbies: Vec<u64>,
    balanced_modes: Vec<u64>,
    min_duration_exclusive: u64,
}

impl GroupRules {
    fn classify(&self, m: &Value) -> MatchGroup {
        if m["lobby_type"].as_u64() == Some(0)
            && m["game_mode"]
                .as_u64()
                .is_some_and(|v| self.all_pick_modes.contains(&v))
        {
            return MatchGroup::Allpick;
        }
        if m["lobby_type"]
            .as_u64()
            .is_some_and(|v| self.ranked_lobbies.contains(&v))
            && !m["game_mode"]
                .as_u64()
                .is_some_and(|v| self.excluded_modes.contains(&v))
        {
            MatchGroup::Ranked
        } else {
            MatchGroup::Other
        }
    }

    fn includes(&self, m: &Value, group: MatchGroup) -> bool {
        if group != MatchGroup::Opendota {
            return self.classify(m) == group;
        }
        m["lobby_type"]
            .as_u64()
            .is_some_and(|v| self.balanced_lobbies.contains(&v))
            && m["game_mode"]
                .as_u64()
                .is_some_and(|v| self.balanced_modes.contains(&v))
            && m["radiant_win"].is_boolean()
            && m["duration"]
                .as_u64()
                .is_some_and(|v| v > self.min_duration_exclusive)
    }
}

pub fn csv(db: &Store, id: u32, group: MatchGroup) -> Result<String> {
    let rules: GroupRules = serde_json::from_str(include_str!("../../src/data/match-groups.json"))
        .map_err(|_| "Не удалось загрузить правила для режимов игры")?;
    let catalog: Value = serde_json::from_str(include_str!("../../src/data/catalog.json"))
        .map_err(|_| "Справочник недоступен")?;
    let data: Vec<Value> =
        serde_json::from_str(&db.snapshot(id)?).map_err(|_| "Ошибка чтения истории")?;
    let mut csv=String::from("\u{feff}Матч;Дата UTC;Герой;Результат;Убийства;Смерти;Помощь;KDA;GPM;XPM;Крипы;Длительность (сек);ID режима;ID лобби;ID предметов\r\n");
    let c = db.open()?;
    let mut stamp = c.prepare("SELECT datetime(?1,'unixepoch')").map_err(sql)?;
    let mut written = false;
    for m in data.into_iter().filter(|m| rules.includes(m, group)) {
        written = true;
        let n = |k: &str| m[k].as_u64();
        let s = |k: &str| n(k).map(|v| v.to_string()).unwrap_or_default();
        let time = stamp
            .query_row([n("start_time")], |r| r.get::<_, Option<String>>(0))
            .map_err(sql)?
            .unwrap_or_default();
        let outcome = match (n("player_slot"), m["radiant_win"].as_bool()) {
            (Some(slot), Some(w)) if slot < 256 => {
                if (slot < 128) == w {
                    "Победа"
                } else {
                    "Поражение"
                }
            }
            _ => "",
        };
        let hero = s("hero_id");
        let label = catalog["heroes"][&hero][1].as_str().unwrap_or(&hero);
        let items = (0..6)
            .filter_map(|i| n(&format!("item_{i}")))
            .filter(|v| *v > 0)
            .map(|v| v.to_string())
            .collect::<Vec<_>>()
            .join(" ");
        let kda = match (n("kills"), n("deaths"), n("assists")) {
            (Some(k), Some(d), Some(a)) => {
                format!("{:.2}", (k as f64 + a as f64) / d.max(1) as f64).replace('.', ",")
            }
            _ => String::new(),
        };
        csv.push_str(
            &[
                s("match_id"),
                time,
                label.into(),
                outcome.into(),
                s("kills"),
                s("deaths"),
                s("assists"),
                kda,
                s("gold_per_min"),
                s("xp_per_min"),
                s("last_hits"),
                s("duration"),
                s("game_mode"),
                s("lobby_type"),
                items,
            ]
            .join(";"),
        );
        csv.push_str("\r\n");
    }
    if !written {
        return Err("В выбранной группе пока нет матчей".into());
    }
    Ok(csv)
}
#[tauri::command]
pub async fn export_csv(
    app: tauri::AppHandle,
    db: State<'_, Store>,
    id: u32,
    group: MatchGroup,
) -> Result<String> {
    use std::io::Write;
    if db.state(id)?.3 == 0 {
        return Err("В истории нет матчей".into());
    }
    let output = csv(&db, id, group)?;
    let label = match group {
        MatchGroup::Ranked => "ranked",
        MatchGroup::Other => "other",
        MatchGroup::Allpick => "allpick",
        MatchGroup::Opendota => "opendota",
    };
    let file = app
        .path()
        .download_dir()
        .map_err(|_| "Не найдена папка загрузок")?
        .join(format!("ValveTracker-{id}-{label}-{}.csv", now()));
    std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&file)
        .and_then(|mut f| f.write_all(output.as_bytes()))
        .map_err(|_| "Не удалось создать файл в загрузках. Повторите позже.")?;
    Ok(file.display().to_string())
}
