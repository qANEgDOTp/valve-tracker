use super::{api::Api, db::Store, sync};
use serde_json::json;

pub(crate) struct Temp(pub(crate) Store);
impl Temp {
    pub(crate) fn new() -> Self {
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
        let teams = sync::detail(db, &api, id, mid, false).await.unwrap();
        println!("players: {}", teams["players"].as_array().unwrap().len());
        assert_eq!(teams, sync::detail(db, &api, id, mid, false).await.unwrap());
        let key = "items:blink".to_string();
        let icon = api.image(db, key.clone()).await.unwrap();
        assert!(icon.starts_with("data:image/png"));
        assert_eq!(icon, api.image(db, key).await.unwrap());
    });
}

#[test]
fn manual_entries_survive_cleanup() {
    let temp = Temp::new();
    let db = &temp.0;
    for id in [12, 23] {
        db.profile(id, &json!({"profile":{"account_id":id}}))
            .unwrap();
    }
    db.edit_rating(12, None, 4100).unwrap();
    assert!(db.edit_rating(23, Some(1), 42).is_err());
    db.edit_rating(12, Some(1), 4200).unwrap();
    db.clear(12).unwrap();
    assert!(db.ratings(23).unwrap().is_empty());
    let ratings = serde_json::to_value(db.ratings(12).unwrap()).unwrap();
    assert_eq!(ratings[0]["value"], 4200);
    assert!(db.edit_rating(12, None, 50001).is_err());
}

#[test]
fn disk_history_and_csv() {
    let temp = Temp::new();
    let db = &temp.0;
    db.profile(1, &json!({"profile":{"account_id":1}})).unwrap();
    let time = crate::db::now();
    let rows=(1..=20000).map(|i|json!({"match_id":i,"hero_id":1,"kills":4,"deaths":1,"assists":3,"radiant_win":true,"player_slot":128,"start_time":time-1000*i})).collect::<Vec<_>>();
    db.save_page(1, &rows, 0, Some(20000), true).unwrap();
    let reopened = Store::new(db.0.parent().unwrap().to_owned()).unwrap();
    let snapshot = reopened.snapshot(1).unwrap();
    assert_eq!(
        serde_json::from_str::<Vec<serde_json::Value>>(&snapshot)
            .unwrap()
            .len(),
        20000
    );
    let export = crate::personal::csv(&reopened, 1, crate::personal::MatchGroup::Other).unwrap();
    assert_eq!(export.lines().count(), 20001);
    assert!(export.contains("Anti-Mage;Поражение;4;1;3;7,00;"));
    assert!(db.preferences(1, 1, 2).is_err());
    db.preferences(1, 90, 30).unwrap();
    let state = db.state(1).unwrap();
    assert!(state.3 > 7700 && state.3 < 7800 && !state.1);
}
#[test]
fn csv_respects_groups_in_existing_history() {
    use crate::personal::{csv, MatchGroup::*};
    let Temp(ref db) = Temp::new();
    db.profile(1, &json!({"profile":{"account_id":1}})).unwrap();
    let rows = [
        json!({"match_id":1, "lobby_type":7, "game_mode":22, "duration":900,"radiant_win":true}),
        json!({"match_id":2, "lobby_type":12, "game_mode":19}),
        json!({"match_id":3, "lobby_type":0, "game_mode":22, "duration":900,"radiant_win":true}),
        json!({"match_id":4, "lobby_type":7, "game_mode":23}),
        json!({"match_id":5, "lobby_type":6, "game_mode":2}),
        json!({"match_id":6, "lobby_type":7, "game_mode":19}),
        json!({"match_id":7, "game_mode":22, "duration":900,"radiant_win":true}),
    ];
    db.save_page(1, &rows, 0, Some(7), true).unwrap();
    let exported_ids = |group| {
        csv(db, 1, group)
            .unwrap()
            .lines()
            .skip(1)
            .map(|line| line.split(';').next().unwrap().parse::<u32>().unwrap())
            .collect::<Vec<_>>()
    };
    assert_eq!(exported_ids(Ranked), vec![5, 1]);
    assert_eq!(exported_ids(Other), vec![7, 6, 4, 2]);
    assert_eq!(exported_ids(Allpick), vec![3]);
    assert_eq!(exported_ids(Opendota), vec![3, 1]);
    assert_eq!(db.state(1).unwrap().3, 7);
    assert!(csv(db, 2, Ranked).is_err());
}
#[test]
fn offline_cache_and_quota() {
    let temp = Temp::new();
    let db = &temp.0;
    db.profile(1, &json!({"profile":{"account_id":1}})).unwrap();
    db.save_page(
        1,
        &[json!({"match_id":55,"start_time":1000,"player_slot":128,"hero_id":1})],
        0,
        Some(55),
        true,
    )
    .unwrap();
    let c = db.open().unwrap();
    c.execute("UPDATE quota SET until_time=?1", [crate::db::now() + 600])
        .unwrap();
    c.execute(
        "UPDATE matches SET detail=?1",
        [json!({"players":[
            {"player_slot":128,"hero_id":1,"hero_damage":4200},
            {"player_slot":0,"hero_id":2,"hero_damage":10000}
        ],"purchases":["blink"]}).to_string()],
    )
    .unwrap();
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap();
    rt.block_on(async {
        let api = Api::new().unwrap();
        assert!(sync::sync(db, &api, 1, |_| {})
            .await
            .unwrap_err()
            .contains("Лимит"));
        assert_eq!(
            sync::detail(db, &api, 1, 55, false).await.unwrap()["purchases"][0],
            "blink"
        );
        let history: serde_json::Value = serde_json::from_str(&db.snapshot(1).unwrap()).unwrap();
        assert_eq!(history[0]["purchases"][0], "blink");
        assert_eq!(history[0]["hero_damage"], 4200);
        assert_eq!(history[0]["cached_heroes"]["128"]["hero_id"], 1);
        assert_eq!(history[0]["cached_heroes"]["0"]["hero_id"], 2);
        assert!(sync::detail(db, &api, 2, 55, false).await.is_err());
        assert!(api.image(db, "heroes:../test".into()).await.is_err());
    });
    assert!(db.profile(1, &json!({"profile":null})).is_err());
    assert_eq!(db.state(1).unwrap().3, 1);
}

#[test]
#[ignore = "uses the linked account provided for this run"]
fn live_deadlock_history_and_offline_cache() {
    let id: u32 = std::env::var("VALVE_TRACKER_DEADLOCK_TEST_ID").unwrap().parse().unwrap();
    let directory = Temp::new();
    let db = &directory.0;
    db.profile(id, &json!({"profile":{"account_id":id}})).unwrap();
    let runtime = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
    runtime.block_on(async {
        let api = crate::deadlock::DeadlockApi::new().unwrap();
        let snapshot = crate::deadlock::snapshot(db,&api,id,true).await.unwrap();
        let data = serde_json::to_value(&snapshot).unwrap();
        let rows = data["matches"].as_array().expect("public match history");
        assert!(!rows.is_empty());
        let wins = rows.iter().filter(|row| row["player_match_outcome"] == 1).count();
        let losses = rows.iter().filter(|row| row["player_match_outcome"] == 2).count();
        println!("Deadlock: {} matches, {wins} wins, {losses} losses, profile={}", rows.len(), data["profile"]["name"].is_string());
        let names = data["heroes"].as_array().unwrap();
        assert!(names.iter().any(|hero| hero["images"]["icon_image_small_webp"].is_string()));
        assert!(data["profile"]["name"].is_string());
        if let Ok(mid) = std::env::var("VALVE_TRACKER_DEADLOCK_TEST_MATCH") {
            let mid: u64 = mid.parse().unwrap();
            assert!(rows.iter().any(|row| row["match_id"] == mid));
            let details = crate::deadlock::match_details(db,&api,id,mid).await.unwrap();
            let details = serde_json::to_value(details).unwrap();
            assert!(details["players"].as_array().unwrap().iter().any(|player| player["account_id"] == id));
            let cached = crate::deadlock::match_details(db,&api,id,mid).await.unwrap();
            assert_eq!(details,serde_json::to_value(cached).unwrap());
        }
        let cached = crate::deadlock::snapshot(db,&api,id,false).await.unwrap();
        assert_eq!(data, serde_json::to_value(cached).unwrap());
        assert_eq!(db.snapshot(id).unwrap(), "[]");
    });
}

#[test]
#[ignore = "checks interrupted pagination against the public API"]
fn live_resume_two_pages() {
    let temp = Temp::new();
    let db = &temp.0;
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap();
    rt.block_on(async {
        let api = Api::new().unwrap();
        let id = 86745912;
        for page in [1, 2] {
            let result = sync::sync(db, &api, id, |count| {
                if count >= page * 300 {
                    api.cancel.store(true, std::sync::atomic::Ordering::Relaxed);
                }
            })
            .await;
            if let Err(e) = result {
                assert!(e.contains("остановлена"), "{e}");
            }
            let (_, done, _, n) = db.state(id).unwrap();
            println!("page {page} · {n} matches");
            assert!(n >= page * 300);
            if done {
                break;
            }
        }
        let rows: Vec<serde_json::Value> = serde_json::from_str(&db.snapshot(id).unwrap()).unwrap();
        let mid = rows.iter().find(|m| m["game_mode"] == 22).unwrap()["match_id"]
            .as_i64()
            .unwrap();
        let teams = sync::detail(db, &api, id, mid, false).await.unwrap();
        println!(
            "roster · {} players",
            teams["players"].as_array().unwrap().len()
        );
        assert_eq!(teams["players"].as_array().unwrap().len(), 10);
    });
}
