use super::{api::*, catalog::*};
use rusqlite::Connection;
use serde_json::{json, Value};
fn sample() -> Catalog {
    serde_json::from_str(include_str!("../data/seed.json")).unwrap()
}
fn db() -> Connection {
    let mut d = Connection::open_in_memory().unwrap();
    sample().save(&mut d).unwrap();
    d
}
fn search(d: &Connection, s: &str) -> Value {
    browse(
        d,
        &Filter {
            q: s.into(),
            ..Default::default()
        },
    )
    .unwrap()
}
#[test]
fn search_and_browse() {
    let d = db();
    for word in [
        "骨",
        "骨架",
        "灰色占位块",
        "skeleton loader",
        "SKELETON",
        "加载反馈",
    ] {
        assert_eq!(search(&d, word)["items"][0]["id"], "skeleton", "{word}");
    }
    for word in ["'", "\"", "-", "*( OR", "中文不存在"] {
        assert_eq!(search(&d, word)["count"], 0)
    }
    let both = browse(
        &d,
        &Filter {
            groups: "design,frontend".into(),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(both["count"], 7);
    let direct = browse(
        &d,
        &Filter {
            direct: "ui".into(),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(direct["items"][2]["type"], "collection");
    let detail = get(&d, "skeleton").unwrap().unwrap();
    assert_eq!(detail["groups"], json!(["loading", "ui"]));
    assert_eq!(search(&d, "")["count"], 24);
    assert_eq!(
        browse(
            &d,
            &Filter {
                ids: Some("".into()),
                ..Default::default()
            }
        )
        .unwrap()["count"],
        0
    );
}
#[test]
fn atomic_validation() {
    let mut d = db();
    let old = serde_json::to_value(Catalog::export(&d).unwrap()).unwrap();
    assert_eq!(old, serde_json::to_value(sample()).unwrap());
    for id in ["ui", "frontend", "missing", "loading"] {
        let mut invalid = old.clone();
        invalid["collections"][7]["items"]
            .as_array_mut()
            .unwrap()
            .push(json!({"type":"collection","id":id}));
        assert!(serde_json::from_value::<Catalog>(invalid)
            .unwrap()
            .save(&mut d)
            .is_err());
        assert_eq!(
            serde_json::to_value(Catalog::export(&d).unwrap()).unwrap(),
            old
        );
    }
    let mut modified = old.clone();
    modified["collections"][7]["items"]
        .as_array_mut()
        .unwrap()
        .remove(0);
    d.execute(
        "INSERT INTO relation(source,kind,target) VALUES('skeleton','test','glass')",
        [],
    )
    .unwrap();
    serde_json::from_value::<Catalog>(modified)
        .unwrap()
        .save(&mut d)
        .unwrap();
    assert_eq!(
        get(&d, "skeleton").unwrap().unwrap()["groups"],
        json!(["loading"])
    );
    assert_eq!(
        browse(
            &d,
            &Filter {
                groups: "ui".into(),
                ..Default::default()
            }
        )
        .unwrap()["count"],
        5
    );
    assert_eq!(
        d.query_row("SELECT count(*) FROM relation", [], |r| r.get::<_, i32>(0))
            .unwrap(),
        1
    );
}
#[test]
#[ignore = "generated scale fixture"]
fn scale() {
    use std::time::Instant;
    let file = std::env::temp_dir().join(format!(
        "conceptbase-benchmark-{}-{}.sqlite",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    let mut d = open(&file).unwrap();
    let mut data = sample();
    for i in 0..100_000 {
        data.concepts.push(json!({"id":format!("item-{i}"),"name":format!("空间示例{i}"),"summary":"一条搜索性能测试用的介绍文本，用来测试分页与索引查找。","aliases":[format!("Example {i}")]}));
    }
    let start = Instant::now();
    data.save(&mut d).unwrap();
    println!("Import {:?}", start.elapsed());
    drop(data);
    d.execute_batch("INSERT INTO relation(source,kind,target) SELECT id,'sample','glass' FROM concept WHERE seq>24;").unwrap();
    for s in ["泛光", "灰色占位块", "Example 99999", "空间", ""] {
        let start = Instant::now();
        let out = search(&d, s);
        println!("{s}: {} results in {:?}", out["count"], start.elapsed());
        assert!(out["count"].as_u64().unwrap() > 0);
    }
    for sql in [
        "SELECT target FROM relation WHERE source='item-500' LIMIT 10",
        "SELECT source FROM relation WHERE target='glass' LIMIT 10",
    ] {
        let plan: String = d
            .query_row(&format!("EXPLAIN QUERY PLAN {sql}"), [], |r| r.get(3))
            .unwrap();
        assert!(plan.contains("SEARCH"));
        println!("{plan}");
    }
    drop(d);
    std::fs::remove_file(file).unwrap();
}
