use super::{api::Api, db::Store, sync};
use serde_json::json;

struct Temp(Store);
impl Temp {
    fn new() -> Self {
        let name = format!(
            "tracker-test-{}-{:?}",
            std::process::id(),
            std::thread::current().id()
        )
        .replace(['(', ')'], "");
        Self(Store::new(std::env::temp_dir().join(name)).unwrap())
    }
}
impl Drop for Temp {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0 .0);
        if let Some(dir) = self.0 .0.parent() {
            let _ = std::fs::remove_dir(dir);
        }
    }
}

#[test]
fn ids() {
    assert_eq!(sync::account_id("76561198047011640").unwrap(), 86745912);
    assert_eq!(sync::account_id("86745912").unwrap(), 86745912);
    for value in [
        "0",
        "",
        "  ",
        "-35",
        "238?x",
        "76561197960265728",
        "4294967295",
        "76561209999999999",
    ] {
        assert!(sync::account_id(value).is_err());
    }
}
#[test]
fn upsert_and_rollback() {
    let Temp(ref db) = Temp::new();
    for id in [21, 22] {
        db.profile(
            id,
            &json!({"profile":{"account_id":id,"personaname":"Игрок"}}),
        )
        .unwrap();
        for _ in 0..2 {
            assert_eq!(
                db.save_page(
                    id,
                    &[json!({"match_id":1,"start_time":100})],
                    0,
                    Some(1),
                    true
                )
                .unwrap(),
                1
            );
        }
    }
    assert!(db
        .save_page(21, &[json!({"match_id":2}), json!({})], 0, None, false)
        .is_err());
    assert_eq!(db.state(21).unwrap().3, 1);
    db.clear(21).unwrap();
    assert_eq!(db.state(21).unwrap().3, 0);
    assert_eq!(db.state(22).unwrap().3, 1);
}
#[test]
#[ignore = "uses public OpenDota data"]
fn live_sync() {
    let temp = Temp::new();
    let db = &temp.0;
    let id = 86745912;
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap();
    rt.block_on(async {
        let api = Api::new().unwrap();
        db.profile(id, &json!({"profile":{"account_id":id}}))
            .unwrap();
        db.open()
            .unwrap()
            .execute("UPDATE accounts SET days=90", [])
            .unwrap();
        sync::sync(db, &api, id, |count| println!("saved: {count}"))
            .await
            .unwrap();
        let rows: Vec<serde_json::Value> = serde_json::from_str(&db.snapshot(id).unwrap()).unwrap();
        let first = &rows[0];
        assert!(
            first["hero_id"].is_number()
                && first["start_time"].is_number()
                && first["duration"].is_number()
        );
        let mid = first["match_id"].as_i64().unwrap();
        let teams = sync::detail(db, &api, id, mid).await.unwrap();
        println!("players: {}", teams["players"].as_array().unwrap().len());
        assert_eq!(teams, sync::detail(db, &api, id, mid).await.unwrap());
        let key = "items:blink".to_string();
        let icon = api.image(db, key.clone()).await.unwrap();
        assert!(icon.starts_with("data:image/png"));
        assert_eq!(icon, api.image(db, key).await.unwrap());
    });
}
