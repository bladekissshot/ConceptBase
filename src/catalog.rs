use anyhow::{ensure, Context, Result};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::path::Path;

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Catalog {
    pub concepts: Vec<Value>,
    pub collections: Vec<Group>,
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Group {
    id: String,
    name: String,
    #[serde(default)]
    description: String,
    #[serde(default)]
    icon: String,
    #[serde(default)]
    items: Vec<Item>,
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Item {
    #[serde(rename = "type")]
    kind: String,
    id: String,
}

pub fn open(path: &Path) -> Result<Connection> {
    let db = Connection::open(path)?;
    db.busy_timeout(std::time::Duration::from_secs(5))?;
    db.pragma_update(None, "foreign_keys", "ON")?;
    Ok(db)
}

// A Unicode scalar per FTS position. Hex escapes keep punctuation literal and
// make even one- and two-character Chinese phrases valid indexed searches.
fn encode(s: &str) -> String {
    use std::fmt::Write;
    let mut out = String::new();
    for ch in s
        .chars()
        .flat_map(char::to_lowercase)
        .filter(|x| !x.is_whitespace())
    {
        write!(out, "x{:x} ", ch as u32).unwrap();
    }
    out
}
pub fn query_tokens(s: &str) -> String {
    s.split_whitespace()
        .map(|t| format!("\"{}\"", encode(t)))
        .collect::<Vec<_>>()
        .join(" AND ")
}
fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id
            .bytes()
            .all(|ch| ch.is_ascii_alphanumeric() || ch == b'-' || ch == b'_')
}
fn required<'a>(v: &'a Value, key: &str) -> Result<&'a str> {
    v[key]
        .as_str()
        .filter(|s| !s.trim().is_empty())
        .with_context(|| format!("{} 缺少 {key}", v["id"]))
}
fn terms(v: &Value) -> Result<(String, String)> {
    let mut words = vec![required(v, "name")?, required(v, "summary")?];
    let mut english = "";
    for k in ["aliases", "searchPhrases"] {
        if let Some(values) = v.get(k) {
            let list = values
                .as_array()
                .context("aliases / searchPhrases 应是数组")?;
            for (i, t) in list.iter().enumerate() {
                let word = t.as_str().context("检索词必须是文字")?;
                if k == "aliases" && i == 0 {
                    english = word;
                }
                words.push(word);
            }
        }
    }
    if let Some(body) = v.get("description") {
        words.push(body.as_str().context("正文应为文字")?)
    }
    ensure!(v.get("tags").is_none(), "请将旧标签迁移到集合");
    if let Some(examples) = v.get("examples") {
        for e in examples.as_array().context("示例应是数组")? {
            let kind = required(e, "type")?;
            ensure!(
                matches!(kind, "text" | "image" | "link" | "demo"),
                "未知示例类型 {kind}"
            );
            let content = required(e, "content")?;
            if kind == "image" || kind == "link" {
                ensure!(
                    content.starts_with("https://") || content.starts_with("/media/"),
                    "资源地址应以 https:// 或 /media/ 开头"
                );
            }
            for field in ["title", "prompt", "model"] {
                if e.get(field).is_some() {
                    required(e, field)?;
                }
            }
        }
    }
    Ok((
        english.to_owned(),
        words
            .into_iter()
            .map(encode)
            .collect::<Vec<_>>()
            .join("sep "),
    ))
}

impl Catalog {
    pub fn read(path: &Path) -> Result<Self> {
        Ok(serde_json::from_str(
            std::fs::read_to_string(path)?.trim_start_matches('\u{feff}'),
        )?)
    }

    // Validate the DAG before computing any flattened scopes. A shared subgraph
    // is visited once per root, not once for each possible path to that root.
    fn flatten<'a>(root: &'a str, groups: &HashMap<&'a str, &'a Group>) -> Result<Vec<&'a str>> {
        let mut active = Vec::new();
        let mut visited = HashSet::new();
        let mut seen = HashSet::new();
        let mut order = Vec::new();
        let mut stack = vec![("collection", root)];
        while let Some((kind, id)) = stack.pop() {
            match kind {
                "end" => {
                    active.pop();
                }
                "concept" => {
                    if seen.insert(id) {
                        order.push(id)
                    }
                }
                _ => {
                    if active.contains(&id) {
                        active.push(id);
                        anyhow::bail!("集合循环: {}", active.join(" → "));
                    }
                    if !visited.insert(id) {
                        continue;
                    }
                    active.push(id);
                    stack.push(("end", id));
                    for item in groups[id].items.iter().rev() {
                        stack.push((&item.kind, &item.id));
                    }
                }
            }
        }
        Ok(order)
    }

    pub fn save(&self, db: &mut Connection) -> Result<()> {
        let tx = db.transaction()?;
        let ver: i64 = tx.pragma_query_value(None, "user_version", |row| row.get(0))?;
        ensure!(ver <= 1, "数据库版本过新");
        tx.execute_batch(include_str!("schema.sql"))?;
        let groups: HashMap<_, _> = self
            .collections
            .iter()
            .map(|g| (g.id.as_str(), g))
            .collect();
        let ids: HashSet<_> = self
            .concepts
            .iter()
            .map(|c| required(c, "id"))
            .collect::<Result<_>>()?;
        ensure!(
            groups.len() == self.collections.len() && ids.len() == self.concepts.len(),
            "存在重复 ID"
        );
        let mut errors = Vec::new();
        for g in &self.collections {
            ensure!(
                valid_id(&g.id) && !g.name.trim().is_empty(),
                "无效集合 {}",
                g.id
            );
            let mut direct = HashSet::new();
            for i in &g.items {
                ensure!(
                    direct.insert((&i.kind, &i.id)),
                    "{} 中存在重复成员 {}",
                    g.id,
                    i.id
                );
                if !match i.kind.as_str() {
                    "concept" => ids.contains(i.id.as_str()),
                    "collection" => groups.contains_key(i.id.as_str()),
                    _ => false,
                } {
                    errors.push(format!("{} → {}:{}", g.id, i.kind, i.id))
                }
            }
        }
        ensure!(errors.is_empty(), "失效引用: {}", errors.join(", "));
        // Replace snapshots atomically. Preserve future edges by stable ID, never
        // silently discard them when a snapshot omits a referenced concept.
        tx.execute_batch(
            "PRAGMA defer_foreign_keys=ON;
   DELETE FROM flat; DELETE FROM member; DELETE FROM label; DELETE FROM collection; DELETE FROM concept;
   INSERT INTO search(search) VALUES('delete-all');
   INSERT INTO group_search(group_search) VALUES('delete-all');",
        )?;
        {
            let mut add = tx.prepare(
                "INSERT INTO concept(seq,id,name,english,summary,payload) VALUES (?,?,?,?,?,?)",
            )?;
            let mut index = tx.prepare("INSERT INTO search(rowid,tokens) VALUES(?,?)")?;
            let mut label = tx.prepare("INSERT OR IGNORE INTO label VALUES(?,?)")?;
            for (i, c) in self.concepts.iter().enumerate() {
                let id = required(c, "id")?;
                ensure!(valid_id(id), "无效 ID {id}");
                let (english, tokens) = terms(c).with_context(|| format!("词条 {id}"))?;
                add.execute(params![
                    i + 1,
                    id,
                    required(c, "name")?,
                    english,
                    required(c, "summary")?,
                    c.to_string()
                ])?;
                index.execute(params![i + 1, tokens])?;
                label.execute(params![required(c, "name")?, i + 1])?;
                if let Some(aliases) = c["aliases"].as_array() {
                    for alias in aliases {
                        label.execute(params![alias.as_str(), i + 1])?;
                    }
                }
            }
            let mut direct = tx.prepare("INSERT INTO member VALUES(?,?,?,?)")?;
            let mut flat = tx.prepare("INSERT INTO flat VALUES(?,?,?)")?;
            for g in &self.collections {
                tx.execute(
                    "INSERT INTO collection VALUES(?,?,?,?)",
                    params![g.id, g.name, g.description, g.icon],
                )?;
                tx.execute(
                    "INSERT INTO group_search(rowid,tokens) VALUES(?,?)",
                    params![tx.last_insert_rowid(), encode(&g.name)],
                )?;
                for (p, i) in g.items.iter().enumerate() {
                    direct.execute(params![
                        g.id,
                        p,
                        (i.kind == "concept").then_some(&i.id),
                        (i.kind == "collection").then_some(&i.id)
                    ])?;
                }
                for (p, id) in Self::flatten(&g.id, &groups)?.iter().enumerate() {
                    flat.execute(params![g.id, p, id])?;
                }
            }
        }
        tx.commit()?;
        Ok(())
    }

    pub fn export(db: &Connection) -> Result<Self> {
        let mut q = db.prepare("SELECT payload FROM concept ORDER BY seq")?;
        let concepts = q
            .query_map([], |r| r.get::<_, String>(0))?
            .map(|v| Ok(serde_json::from_str(&v?)?))
            .collect::<Result<_>>()?;
        let mut q = db.prepare("SELECT * FROM collection ORDER BY rowid")?;
        let mut members =
            db.prepare("SELECT concept,child FROM member WHERE parent=? ORDER BY pos")?;
        let collections = q
            .query_map([], |r| {
                let id: String = r.get(0)?;
                let items = members
                    .query_map([&id], |m| {
                        Ok(if let Some(cid) = m.get::<_, Option<String>>(0)? {
                            Item {
                                kind: "concept".into(),
                                id: cid,
                            }
                        } else {
                            Item {
                                kind: "collection".into(),
                                id: m.get(1)?,
                            }
                        })
                    })?
                    .collect::<rusqlite::Result<Vec<_>>>()?;
                Ok(Group {
                    id,
                    name: r.get(1)?,
                    description: r.get(2)?,
                    icon: r.get(3)?,
                    items,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(Self {
            concepts,
            collections,
        })
    }
}
