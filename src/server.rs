use crate::{api, catalog};
use anyhow::Result;
use axum::{
    extract::{Path, Query, State},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use serde_json::{json, Value};
use std::{path::PathBuf, sync::Arc};

type Db = Arc<PathBuf>;
async fn read(
    path: Db,
    run: impl FnOnce(&rusqlite::Connection) -> Result<Option<Value>> + Send + 'static,
) -> Response {
    let task = tokio::task::spawn_blocking(move || -> Result<Option<Value>> {
        let mut db = catalog::open(&path)?;
        let tx = db.transaction()?;
        run(&tx)
    })
    .await;
    match task {
        Ok(Ok(Some(v))) => Json(v).into_response(),
        Ok(Ok(None)) => StatusCode::NOT_FOUND.into_response(),
        err => {
            eprintln!("{err:?}");
            StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}

async fn static_file(path: String) -> Response {
    let mime = match path.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "css" => "text/css",
        "js" => "text/javascript",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "woff2" => "font/woff2",
        "gif" => "image/gif",
        _ => return StatusCode::NOT_FOUND.into_response(),
    };
    let file = if path.starts_with("media/") {
        PathBuf::from(path)
    } else {
        PathBuf::from("dist").join(path)
    };
    match tokio::task::spawn_blocking(move || std::fs::read(file)).await {
        Ok(Ok(bytes)) => ([(header::CONTENT_TYPE, mime)], bytes).into_response(),
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}
async fn asset(Path((dir, name)): Path<(String, String)>) -> Response {
    if !matches!(dir.as_str(), "assets" | "media")
        || !name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
    {
        return StatusCode::NOT_FOUND.into_response();
    }
    static_file(format!("{dir}/{name}")).await
}
pub async fn run(path: PathBuf) -> Result<()> {
    let router = Router::new()
        .route(
            "/api/groups",
            get(|State(db): State<Db>| read(db, |c| api::groups(c).map(Some))),
        )
        .route(
            "/api/concepts",
            get(
                |State(db): State<Db>, Query(f): Query<api::Filter>| async move {
                    if f.groups.split(',').count() > 64 || f.q.chars().count() > 128 {
                        return StatusCode::BAD_REQUEST.into_response();
                    }
                    read(db, move |c| api::browse(c, &f).map(Some)).await
                },
            ),
        )
        .route(
            "/api/concepts/{id}",
            get(|State(db): State<Db>, Path(id): Path<String>| read(db, move |c| api::get(c, &id))),
        )
        .route(
            "/api/concepts/{id}/relationships",
            get(|| async { Json(json!([])) }),
        )
        .route("/", get(|| static_file("index.html".into())))
        .route("/mark.svg", get(|| static_file("mark.svg".into())))
        .route("/{dir}/{name}", get(asset))
        .with_state(Arc::new(path));
    let port = std::env::var("PORT").unwrap_or_else(|_| "3210".to_string());
    let listener = tokio::net::TcpListener::bind(format!("127.0.0.1:{port}")).await?;
    println!("ConceptBase http://{}", listener.local_addr()?);
    axum::serve(listener, router).await?;
    Ok(())
}
