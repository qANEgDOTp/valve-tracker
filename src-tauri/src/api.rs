use crate::db::{now, sql, Result, Store};
use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::{header::RETRY_AFTER, Client, Response};
use rusqlite::{params, OptionalExtension};
use serde_json::Value;
use std::time::{Duration, Instant, SystemTime};
use tokio::sync::Mutex;

pub struct Api {
    client: Client,
    next: Mutex<Instant>,
    pub syncing: Mutex<()>,
    pub cancel: std::sync::atomic::AtomicBool,
}
fn network(e: reqwest::Error) -> String {
    if e.is_timeout() {
        "Сервер не ответил вовремя. Попробуйте позже.".into()
    } else {
        "Нет соединения с сервером. Сохранённые данные доступны без сети.".into()
    }
}
async fn read(mut response: Response, limit: usize) -> Result<Vec<u8>> {
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(network)? {
        if bytes.len() + chunk.len() > limit {
            return Err("Слишком большой ответ сервера".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}
impl Api {
    pub fn new() -> std::result::Result<Self, reqwest::Error> {
        let client = Client::builder()
            .https_only(true)
            .redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_secs(30))
            .connect_timeout(Duration::from_secs(9))
            .user_agent(concat!(
                "ValveTracker/",
                env!("CARGO_PKG_VERSION"),
                " (personal desktop stats)"
            ))
            .build()?;
        Ok(Self {
            client,
            next: Mutex::new(Instant::now()),
            syncing: Mutex::new(()),
            cancel: false.into(),
        })
    }
    pub async fn fetch(&self, db: &Store, path: &str) -> Result<Value> {
        let mut next = self.next.lock().await;
        tokio::time::sleep(next.saturating_duration_since(Instant::now())).await;
        let day = now() / 86400;
        let n = db
            .open()?
            .execute(
                "UPDATE quota SET used=CASE WHEN day=?1 THEN used+1 ELSE 1 END,day=?1
       WHERE id=1 AND until_time<=?2 AND (day<>?1 OR used<1500)",
                params![day, now()],
            )
            .map_err(sql)?;
        if n == 0 {
            return Err("Лимит запросов. Обновление временно приостановлено.".into());
        }
        *next = Instant::now() + Duration::from_millis(1150);
        let res = self
            .client
            .get(format!("https://api.opendota.com/api/{path}"))
            .send()
            .await
            .map_err(network)?;
        let code = res.status().as_u16();
        let exhausted = |key: &str| res.headers().get(key).is_some_and(|n| n == "0");
        let wait = if exhausted("x-rate-limit-remaining-day") {
            86400 - now() % 86400
        } else if code == 429 || exhausted("x-rate-limit-remaining-minute") {
            65
        } else {
            0
        };
        let retry = res
            .headers()
            .get(RETRY_AFTER)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| {
                v.parse::<i64>().ok().or_else(|| {
                    httpdate::parse_http_date(v)
                        .ok()?
                        .duration_since(SystemTime::now())
                        .ok()
                        .map(|d| d.as_secs() as i64 + 1)
                })
            })
            .unwrap_or(0);
        if wait.max(retry) > 0 {
            db.open()?
                .execute(
                    "UPDATE quota SET until_time=?1 WHERE id=1",
                    [now().saturating_add(wait.max(retry))],
                )
                .map_err(sql)?;
        }
        match code {
            200 => {}
            429 => return Err("OpenDota ограничил запросы. Повторите обновление позже.".into()),
            401 | 403 | 404 => {
                return Err(
                    "OpenDota не нашёл публичных данных. Проверьте ID и видимость профиля.".into(),
                )
            }
            _ => return Err(format!("Ошибка OpenDota (HTTP {code}). Повторите позже.")),
        }
        drop(next);
        serde_json::from_slice(&read(res, 12_000_000).await?)
            .map_err(|_| "Не удалось прочитать ответ OpenDota".into())
    }
    pub async fn image(&self, db: &Store, key: String) -> Result<String> {
        let (kind, part) = key.split_once(':').ok_or("Неверное изображение")?;
        if part.is_empty()
            || part.len() > 64
            || !part.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
        {
            return Err("Неверный код изображения".into());
        }
        let cdn = "https://cdn.steamstatic.com/apps/dota2";
        let url=match kind{
     "avatar" if part.len()==40&&part.bytes().all(|c|c.is_ascii_hexdigit())=>format!("https://avatars.steamstatic.com/{part}_full.jpg"),
     "heroes"|"items"=>format!("{cdn}/images/dota_react/{kind}/{part}.png"),
     "render"=>format!("{cdn}/videos/dota_react/heroes/renders/{part}.png"),
     "rank" if matches!(part,"1"|"2"|"3"|"4"|"5"|"6"|"7"|"8")=>format!("https://raw.githubusercontent.com/odota/web/master/public/assets/images/dota2/rank_icons/rank_icon_{part}.png"),
     _=>return Err("Неизвестный тип изображения".into())
   };
        let cached: Option<(String, Vec<u8>)> = db
            .open()?
            .query_row("SELECT mime,bytes FROM images WHERE key=?1", [&key], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .optional()
            .map_err(sql)?;
        let (mime, data) = if let Some(pair) = cached {
            pair
        } else {
            let res = self.client.get(url).send().await.map_err(network)?;
            if !res.status().is_success() {
                return Err("Изображение недоступно".into());
            }
            let bytes = read(res, 5_000_000).await?;
            let mime = if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
                "png"
            } else if bytes.starts_with(&[255, 216, 255]) {
                "jpeg"
            } else {
                return Err("Неизвестный формат".into());
            };
            let c = db.open()?;
            c.execute(
                "INSERT OR REPLACE INTO images VALUES(?1,?2,?3,?4)",
                params![key, mime, bytes, now()],
            )
            .map_err(sql)?;
            c.execute("DELETE FROM images WHERE key IN (SELECT key FROM images ORDER BY at DESC LIMIT -1 OFFSET 900)",[]).map_err(sql)?;
            (mime.to_string(), bytes)
        };
        Ok(format!(
            "data:image/{mime};base64,{}",
            STANDARD.encode(data)
        ))
    }
}
