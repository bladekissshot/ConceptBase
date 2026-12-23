use crate::catalog::query_tokens;
use anyhow::Result;
use rusqlite::{params_from_iter, Connection, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Default, Deserialize)]
#[serde(default)]
pub struct Filter {
    pub q: String,
    pub groups: String,
    pub direct: String,
    pub ids: Option<String>,
    pub sort: String,
    pub page: u32,
}
fn brief(r: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    Ok(
        json!({"id":r.get::<_,String>(0)?,"name":r.get::<_,String>(1)?,
 "english":r.get::<_,String>(2)?,"summary":r.get::<_,String>(3)?,"type":r.get::<_,String>(4)?}),
    )
}
pub fn groups(db: &Connection) -> Result<Value> {
    let mut s = db.prepare(
        "SELECT g.id,g.name,g.description,g.icon,
 (SELECT count(*) FROM flat f WHERE f.parent=g.id)
 FROM collection g ORDER BY rowid",
    )?;
    let list = s
        .query_map([], |r| {
            Ok(json!({
              "id":r.get::<_,String>(0)?,
              "name":r.get::<_,String>(1)?,
              "description":r.get::<_,String>(2)?,
              "icon":r.get::<_,String>(3)?,
              "count":r.get::<_,i64>(4)?
            }))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let mut nav = db.prepare(
        "SELECT COALESCE(c.id,g.id),COALESCE(c.name,g.name),g.icon
         FROM member m LEFT JOIN concept c ON c.id=m.concept
         LEFT JOIN collection g ON g.id=m.child WHERE m.parent='home' ORDER BY m.pos",
    )?;
    let home = nav
        .query_map([], |r| {
            let icon: Option<String> = r.get(2)?;
            Ok(
                json!({"id":r.get::<_,String>(0)?, "name":r.get::<_,String>(1)?,
            "type":if icon.is_some() {"collection"} else {"concept"}, "icon":icon}),
            )
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(json!({"groups":list,"home":home}))
}
pub fn get(db: &Connection, id: &str) -> Result<Option<Value>> {
    let Some(doc) = db
        .query_row("SELECT payload FROM concept WHERE id=?", [id], |r| {
            r.get::<_, String>(0)
        })
        .optional()?
    else {
        return Ok(None);
    };
    let mut c: Value = serde_json::from_str(&doc)?;
    let mut parents = db.prepare("SELECT parent FROM member WHERE concept=?")?;
    c["groups"] = json!(parents
        .query_map([id], |r| r.get::<_, String>(0))?
        .collect::<rusqlite::Result<Vec<_>>>()?);
    Ok(Some(c))
}
const PAGE: u32 = 12;
// Stream exact labels first and then FTS rowids in import order. Only the
// requested page needs concept payload access, even on very broad queries.
fn text_page(db: &Connection, terms: &str, needle: &str, offset: u32) -> Result<Value> {
    let count: i64 = db.query_row(
        "SELECT count(*) FROM search WHERE search MATCH ?",
        [terms],
        |r| r.get(0),
    )?;
    let mut stmt = db.prepare(
        "WITH hits(seq) AS (
            SELECT seq FROM label WHERE term=?1
            UNION ALL
            SELECT rowid FROM search WHERE search MATCH ?2
               AND rowid NOT IN (SELECT seq FROM label WHERE term=?1)
         )
         SELECT c.id,c.name,c.english,c.summary,'concept'
         FROM hits CROSS JOIN concept c ON c.seq=hits.seq LIMIT ?3 OFFSET ?4",
    )?;
    let rows = stmt
        .query_map(rusqlite::params![needle, terms, PAGE, offset], brief)?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(json!({"items":rows,"count":count,"size":PAGE,"matching":[]}))
}
pub fn browse(db: &Connection, f: &Filter) -> Result<Value> {
    let offset = f.page.saturating_sub(1).saturating_mul(PAGE);
    if !f.direct.is_empty() {
        let count: i64 = db.query_row(
            "SELECT count(*) FROM member WHERE parent=?",
            [&f.direct],
            |r| r.get(0),
        )?;
        let mut q = db.prepare(
            "SELECT coalesce(c.id,g.id),coalesce(c.name,g.name),coalesce(c.english,''),
  coalesce(c.summary,g.description),iif(m.child IS NULL,'concept','collection')
  FROM member m LEFT JOIN concept c ON c.id=m.concept LEFT JOIN collection g ON g.id=m.child
  WHERE m.parent=? ORDER BY m.pos LIMIT ? OFFSET ?",
        )?;
        let rows = q
            .query_map(rusqlite::params![f.direct, PAGE, offset], brief)?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        return Ok(json!({"items":rows,"count":count,"size":PAGE}));
    }
    let mut params = Vec::<String>::new();
    let mut sets = Vec::new();
    let needle = f.q.trim();
    let mut matching = Vec::new();
    if !needle.is_empty() {
        let terms = query_tokens(needle);
        sets.push(
            "SELECT id FROM concept WHERE seq IN (SELECT rowid FROM search WHERE search MATCH ?)
   UNION SELECT m.concept FROM group_search JOIN collection g ON g.rowid=group_search.rowid
   JOIN member m ON m.parent=g.id WHERE group_search MATCH ? AND m.concept IS NOT NULL",
        );
        params.extend([terms.clone(), terms.clone()]);
        matching=db.prepare("SELECT g.id FROM group_search JOIN collection g ON g.rowid=group_search.rowid WHERE group_search MATCH ?")?
  .query_map([terms],|r|r.get::<_,String>(0))?.collect::<rusqlite::Result<_>>()?;
    }
    if !needle.is_empty() && matching.is_empty() && f.groups.is_empty() && f.ids.is_none() {
        return text_page(db, &params[0], needle, offset);
    }
    let groups: Vec<_> = f.groups.split(',').filter(|s| !s.is_empty()).collect();
    for group in &groups {
        sets.push("SELECT concept AS id FROM flat WHERE parent=?");
        params.push(group.to_string());
    }
    if let Some(ids) = &f.ids {
        sets.push("SELECT value AS id FROM json_each(?)");
        params.push(serde_json::to_string(&ids.split(',').collect::<Vec<_>>())?);
    }
    let mut order = match f.sort.as_str() {
        "az" => "c.english COLLATE NOCASE,c.seq",
        "reverse" => "c.seq DESC",
        _ => "c.seq",
    };
    let mut from = String::from("FROM concept c");
    if !sets.is_empty() {
        if groups.len() == 1 && sets.len() == 1 {
            from = "FROM flat f JOIN concept c ON c.id=f.concept WHERE f.parent=?".into();
            if f.sort.is_empty() {
                order = "f.pos";
            }
        } else {
            from = format!(
                "FROM concept c WHERE c.id IN ({})",
                sets.join(" INTERSECT ")
            );
        }
    }
    let count: i64 = db.query_row(
        &format!("SELECT count(*) {from}"),
        params_from_iter(params.iter()),
        |r| r.get(0),
    )?;
    if !needle.is_empty() {
        order = "(c.seq IN (SELECT seq FROM label WHERE term=?)) DESC,c.seq";
        params.push(needle.to_owned());
    }
    let sql=format!("SELECT c.id,c.name,c.english,c.summary,'concept' {from} ORDER BY {order} LIMIT {PAGE} OFFSET {offset}");
    let rows = db
        .prepare(&sql)?
        .query_map(params_from_iter(params.iter()), brief)?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(json!({"items":rows,"count":count,"size":PAGE,"matching":matching}))
}
