-- Scan results keyed by a hash of the images. No images, names, devices or IPs.
CREATE TABLE scan_cache (
  hash TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  result TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX scan_cache_day ON scan_cache (day);

-- Aggregate counters: scans, cache hits, errors and models per day.
CREATE TABLE stats (
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (day, name)
) WITHOUT ROWID;

-- Today's limits. Ids are keyed hashes that change daily; older rows are deleted.
CREATE TABLE quota (
  day TEXT NOT NULL,
  id TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (day, id)
) WITHOUT ROWID;
