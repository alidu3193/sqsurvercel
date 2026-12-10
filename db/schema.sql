CREATE TABLE account_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE app_session_state (
  session_id TEXT PRIMARY KEY REFERENCES app_sessions(id) ON DELETE CASCADE,
  base_revision INTEGER NOT NULL,
  baseline_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE app_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE app_state (
  id TEXT PRIMARY KEY CHECK (id = 'main'),
  revision INTEGER NOT NULL DEFAULT 0,
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  resource_id TEXT,
  outcome TEXT NOT NULL,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
, actor_label TEXT NOT NULL DEFAULT '');

CREATE TABLE auth_login_attempts (
  client_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  window_started_at INTEGER NOT NULL,
  blocked_until INTEGER
);

CREATE TABLE "d1_migrations"(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE logistics_rows (
  id TEXT PRIMARY KEY,
  location_id TEXT NOT NULL,
  reference TEXT NOT NULL,
  row_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE monthly_rows (
  id TEXT PRIMARY KEY,
  period TEXT NOT NULL,
  source_session_id TEXT,
  source_user_id TEXT REFERENCES users(id),
  row_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE monthly_synthesis_ops (
  operation_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
, source_session_id TEXT, synthesis_date TEXT, source_rows_json TEXT NOT NULL DEFAULT '[]');

CREATE TABLE recovery_grants (
  token_hash TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

CREATE TABLE recovery_pin_attempts (
  client_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  window_started_at INTEGER NOT NULL,
  blocked_until INTEGER
);

CREATE TABLE reference_items (
  reference TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(reference, designation, type)
);

CREATE TABLE scrap_rows (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT REFERENCES users(id),
  row_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE triret_rows (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES app_sessions(id),
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  row_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE user_permissions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission TEXT NOT NULL,
  allowed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id, permission)
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  login TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operator' CHECK(role IN ('master','operator')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
, deleted_at TEXT);

CREATE INDEX idx_app_sessions_user_id ON app_sessions(user_id);

CREATE INDEX idx_monthly_period ON monthly_rows(period);

CREATE INDEX idx_monthly_synthesis_ops_user_created
  ON monthly_synthesis_ops(user_id, created_at);

CREATE INDEX idx_triret_owner ON triret_rows(owner_session_id, created_at);

CREATE UNIQUE INDEX idx_users_login_normalized ON users(lower(login));

CREATE TABLE manager_accounts (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);