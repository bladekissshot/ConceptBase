mod api;
mod catalog;
mod server;
#[cfg(test)]
mod tests;

use anyhow::{ensure, Result};
use catalog::Catalog;
use std::io::Write;
use std::path::PathBuf;

#[tokio::main]
async fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let command = args.first().map(String::as_str).unwrap_or("serve");
    let file = args
        .get(1)
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("data/seed.json"));
    if command == "check" {
        Catalog::read(&file)?.save(&mut rusqlite::Connection::open_in_memory()?)?;
        println!("数据校验通过");
        return Ok(());
    }
    let path = PathBuf::from(
        std::env::var_os("CONCEPTBASE_DB").unwrap_or_else(|| "data/conceptbase.sqlite".into()),
    );
    let mut db = catalog::open(&path)?;
    db.pragma_update(None, "journal_mode", "WAL")?;
    let version: i64 = db.pragma_query_value(None, "user_version", |r| r.get(0))?;
    ensure!(version <= 1, "数据库版本过新");
    match command {
        "import" => {
            ensure!(args.len() == 2, "import 需要指定文件");
            Catalog::read(&file)?.save(&mut db)?;
            println!("已导入 {}", path.display());
        }
        "export" => {
            ensure!(
                args.len() == 2 && version == 1,
                "export 需要指定新文件，且数据库已初始化"
            );
            let tx = db.transaction()?;
            let data = serde_json::to_vec_pretty(&Catalog::export(&tx)?)?;
            std::fs::File::create_new(file)?.write_all(&data)?;
        }
        "serve" => {
            if version == 0 {
                Catalog::read(&file)?.save(&mut db)?
            }
            drop(db);
            server::run(path).await?;
        }
        _ => anyhow::bail!("用法: conceptbase [serve|check 文件|import 文件|export 文件]"),
    }
    Ok(())
}
