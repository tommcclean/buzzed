-- owner is the SHA-256 of a browser's secret ID, so the database never holds anything that could be used to sign in as somebody.
CREATE TABLE owners (owner TEXT PRIMARY KEY, seen INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX owners_seen ON owners (seen);
CREATE TABLE quizzes (owner TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (owner, id)) WITHOUT ROWID;
CREATE TABLE ai_use (day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who)) WITHOUT ROWID;
