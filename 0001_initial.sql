CREATE TABLE IF NOT EXISTS registrations (id TEXT PRIMARY KEY, receipt TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT NOT NULL, part1 INTEGER NOT NULL CHECK(part1 IN (0,1)), part2 INTEGER NOT NULL CHECK(part2 IN (0,1)), bring_masu INTEGER NOT NULL CHECK(bring_masu IN (0,1)), amount INTEGER NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL, CHECK(part1+part2>0));
CREATE INDEX IF NOT EXISTS registrations_created_at_idx ON registrations(created_at);
CREATE TABLE IF NOT EXISTS submission_limits (key TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at INTEGER NOT NULL);
