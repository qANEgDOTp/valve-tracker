use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

pub type Result<T> = std::result::Result<T, String>;
pub fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}
pub fn sql(e: rusqlite::Error) -> String {
    format!("Ошибка локальной базы данных: {e}")
}

pub struct Store(pub PathBuf);
impl Store {
    pub fn open(&self) -> Result<Connection> {
        let c = Connection::open(&self.0).map_err(sql)?;
        c.busy_timeout(Duration::from_secs(4)).map_err(sql)?;
        c.execute_batch("PRAGMA foreign_keys=ON;").map_err(sql)?;
        Ok(c)
    }
    pub fn new(dir: PathBuf) -> Result<Self> {
        std::fs::create_dir_all(&dir).map_err(|_| "Нет доступа к папке данных")?;
        let db = Self(dir.join("tracker.sqlite3"));
        db.open()?.execute_batch("
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS accounts(
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, avatar TEXT, rank INTEGER, synced INTEGER,
      head INTEGER DEFAULT 0, complete INTEGER DEFAULT 0, days INTEGER DEFAULT 0,
      interval INTEGER DEFAULT 0, goal INTEGER);
    CREATE TABLE IF NOT EXISTS matches(
      account INTEGER REFERENCES accounts(id), id INTEGER NOT NULL, started INTEGER NOT NULL,
      data TEXT NOT NULL, detail TEXT, PRIMARY KEY(account,id));
    CREATE INDEX IF NOT EXISTS recent ON matches(account,started DESC);
    CREATE TABLE IF NOT EXISTS ratings(id INTEGER PRIMARY KEY, account INTEGER REFERENCES accounts(id),
       time INTEGER NOT NULL, value INTEGER NOT NULL CHECK(value BETWEEN 0 AND 50000));
    CREATE TABLE IF NOT EXISTS images(key TEXT PRIMARY KEY, mime TEXT, bytes BLOB, at INTEGER);
    CREATE TABLE IF NOT EXISTS quota(id INTEGER PRIMARY KEY, day INTEGER, used INTEGER, until_time INTEGER);
    CREATE TABLE IF NOT EXISTS deadlock_cache(
      key TEXT PRIMARY KEY, saved INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS teammates_cache(
      account INTEGER REFERENCES accounts(id), peer INTEGER, page INTEGER, saved INTEGER,
      data TEXT NOT NULL, PRIMARY KEY(account,peer,page));
    INSERT OR IGNORE INTO quota VALUES (1,0,0,0);
    PRAGMA user_version=1;").map_err(sql)?;
        Ok(db)
    }
    pub fn list(&self) -> Result<Vec<Value>> {
        let c = self.open()?;
        let mut q=c.prepare("SELECT id,name,avatar,rank,synced,days,interval,goal,complete FROM accounts ORDER BY id").map_err(sql)?;
        let rows=q.query_map([],|r|Ok(json!({"id":r.get::<_,u32>(0)?,"name":r.get::<_,String>(1)?,
      "avatar":r.get::<_,Option<String>>(2)?,"tier":r.get::<_,Option<u32>>(3)?,"synced":r.get::<_,Option<i64>>(4)?,
      "days":r.get::<_,u32>(5)?,"interval":r.get::<_,u32>(6)?,"goal":r.get::<_,Option<u32>>(7)?,
      "complete":r.get::<_,bool>(8)?}))).map_err(sql)?;
        rows.collect::<rusqlite::Result<_>>().map_err(sql)
    }
    pub fn snapshot(&self, account: u32) -> Result<String> {
        let c = self.open()?;
        let mut q = c
            .prepare("SELECT CASE WHEN detail IS NULL THEN data ELSE json_set(
                data, '$.purchases', json_extract(detail,'$.purchases'),
                '$.hero_damage', COALESCE(json_extract(data,'$.hero_damage'), (
                    SELECT json_extract(p.value,'$.hero_damage') FROM json_each(detail,'$.players') p
                    WHERE json_extract(p.value,'$.player_slot') = json_extract(data,'$.player_slot') LIMIT 1
                )),
                '$.cached_heroes', json((
                    SELECT json_group_object(json_extract(p.value,'$.player_slot'),
                        json_object('hero_id',json_extract(p.value,'$.hero_id')))
                    FROM json_each(detail,'$.players') p
                    WHERE json_type(p.value,'$.player_slot') = 'integer'
                ))
            ) END FROM matches WHERE account=?1 ORDER BY started DESC,id DESC")
            .map_err(sql)?;
        let mut rows = q.query([account]).map_err(sql)?;
        let mut result = String::from("[");
        while let Some(row) = rows.next().map_err(sql)? {
            if result.len() > 1 {
                result.push(',');
            }
            result.push_str(&row.get::<_, String>(0).map_err(sql)?);
        }
        result.push(']');
        Ok(result)
    }
    pub fn state(&self, id: u32) -> Result<(i64, bool, i64, i64)> {
        Ok(self
            .open()?
            .query_row(
                "SELECT head,complete,days,(SELECT COUNT(*) FROM matches WHERE account=?1)
       FROM accounts WHERE id=?1",
                [id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()
            .map_err(sql)?
            .unwrap_or_default())
    }
    pub fn profile(&self, id: u32, info: &Value) -> Result<()> {
        let p = &info["profile"];
        if p["account_id"].as_u64() != Some(id as u64) {
            return Err(
                "Профиль не найден или закрыт. Проверьте ID и доступность статистики.".into(),
            );
        }
        let name = p["personaname"]
            .as_str()
            .filter(|n| !n.trim().is_empty())
            .map(|s| s.chars().take(64).collect::<String>())
            .unwrap_or_else(|| format!("Игрок {id}"));
        let avatar = p["avatarfull"]
            .as_str()
            .and_then(|s| s.rsplit('/').next())
            .and_then(|f| f.strip_suffix("_full.jpg"))
            .filter(|s| s.len() == 40 && s.bytes().all(|c| c.is_ascii_hexdigit()));
        self.open()?
            .execute(
                "INSERT INTO accounts(id,name,avatar,rank) VALUES(?1,?2,?3,?4)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,avatar=excluded.avatar,rank=excluded.rank",
                params![
                    id,
                    name,
                    avatar,
                    info["rank_tier"].as_u64().filter(|t| *t <= 85)
                ],
            )
            .map_err(sql)?;
        Ok(())
    }
    pub fn save_page(
        &self,
        id: u32,
        page: &[Value],
        cutoff: i64,
        head: Option<i64>,
        done: bool,
    ) -> Result<i64> {
        let mut c = self.open()?;
        let tx = c.transaction().map_err(sql)?;
        {
            let mut stmt=tx.prepare("INSERT INTO matches(account,id,started,data) VALUES(?1,?2,?3,?4)
       ON CONFLICT(account,id) DO UPDATE SET started=excluded.started,data=excluded.data WHERE data<>excluded.data").map_err(sql)?;
            for m in page {
                let mid = m["match_id"]
                    .as_i64()
                    .filter(|i| *i > 0 && *i < 9_007_199_254_740_992)
                    .ok_or("Некорректный ID матча")?;
                let time = m["start_time"].as_i64().unwrap_or(0);
                if time >= cutoff {
                    stmt.execute(params![id, mid, time, m.to_string()])
                        .map_err(sql)?;
                }
            }
        }
        if let Some(first) = head {
            tx.execute(
                "UPDATE accounts SET head=?1 WHERE id=?2",
                params![first, id],
            )
            .map_err(sql)?;
        }
        if done {
            tx.execute(
                "DELETE FROM matches WHERE account=?1 AND started<?2",
                params![id, cutoff],
            )
            .map_err(sql)?;
            tx.execute(
                "UPDATE accounts SET complete=1,synced=?1 WHERE id=?2",
                params![now(), id],
            )
            .map_err(sql)?;
        }
        let n = tx
            .query_row("SELECT COUNT(*) FROM matches WHERE account=?1", [id], |r| {
                r.get(0)
            })
            .map_err(sql)?;
        tx.commit().map_err(sql)?;
        Ok(n)
    }
    pub fn clear(&self, id: u32) -> Result<()> {
        let mut c = self.open()?;
        let tx = c.transaction().map_err(sql)?;
        tx.execute("DELETE FROM teammates_cache WHERE account=?1", [id]).map_err(sql)?;
        tx.execute("DELETE FROM matches WHERE account=?1", [id])
            .map_err(sql)?;
        tx.execute(
            "UPDATE accounts SET head=0,complete=0,synced=NULL WHERE id=?1",
            [id],
        )
        .map_err(sql)?;
        tx.execute("DELETE FROM images", []).map_err(sql)?;
        tx.commit().map_err(sql)
    }
}
