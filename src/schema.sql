CREATE TABLE IF NOT EXISTS concept(
  seq INTEGER PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  english TEXT NOT NULL,
  summary TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload))
);
CREATE INDEX IF NOT EXISTS title ON concept(english COLLATE NOCASE);
CREATE TABLE IF NOT EXISTS label(
  term TEXT NOT NULL COLLATE NOCASE,
  seq INTEGER NOT NULL REFERENCES concept(seq),
  PRIMARY KEY(term,seq)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS collection(
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL
);
-- Exactly one target, with independent referential integrity and reverse indexes.
CREATE TABLE IF NOT EXISTS member(
  parent TEXT NOT NULL REFERENCES collection(id),
  pos INTEGER NOT NULL,
  concept TEXT REFERENCES concept(id),
  child TEXT REFERENCES collection(id),
  CHECK ((concept IS NULL) <> (child IS NULL)),
  PRIMARY KEY(parent,pos)
) WITHOUT ROWID;
CREATE UNIQUE INDEX IF NOT EXISTS concept_parents ON member(concept,parent) WHERE concept IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS collection_parents ON member(child,parent) WHERE child IS NOT NULL;

-- Materialized depth-first order, deduplicated per root. Rebuilt in the import transaction.
CREATE TABLE IF NOT EXISTS flat(
  parent TEXT NOT NULL REFERENCES collection(id),
  pos INTEGER NOT NULL,
  concept TEXT NOT NULL REFERENCES concept(id),
  PRIMARY KEY(parent,pos), UNIQUE(parent,concept)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS flat_parents ON flat(concept,parent);
CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(tokens,content='',tokenize='ascii');
CREATE VIRTUAL TABLE IF NOT EXISTS group_search USING fts5(tokens,content='',tokenize='ascii');

-- Extension point only. No relation taxonomy or inferred edges in v1.
CREATE TABLE IF NOT EXISTS relation(
  source TEXT NOT NULL REFERENCES concept(id),
  kind TEXT NOT NULL,
  target TEXT NOT NULL REFERENCES concept(id),
  context TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(context)),
  PRIMARY KEY(source,kind,target)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS incoming ON relation(target,kind,source);
PRAGMA user_version=1;
