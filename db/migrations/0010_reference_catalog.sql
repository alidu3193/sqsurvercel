-- Migration 0010 — Table reference_catalog pour centraliser le référentiel DATAS
-- Cette table devient l'unique source de vérité pour le référentiel.
-- L'ancien stockage dans app_state.shared.datas sera supprimé après migration validée.

CREATE TABLE IF NOT EXISTS reference_catalog (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT '',
  position_origin INTEGER NOT NULL,           -- ordre original préservé (0-based)
  reference_normalized TEXT NOT NULL,         -- normalisée pour recherche exacte (uppercase, alphanum only)
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Index pour recherches performantes
CREATE INDEX IF NOT EXISTS idx_ref_catalog_ref_norm ON reference_catalog(reference_normalized);
CREATE INDEX IF NOT EXISTS idx_ref_catalog_designation ON reference_catalog(designation);
CREATE INDEX IF NOT EXISTS idx_ref_catalog_type ON reference_catalog(type);
CREATE INDEX IF NOT EXISTS idx_ref_catalog_position ON reference_catalog(position_origin);

-- Table d'historique des opérations sur le référentiel (réservée au Master)
CREATE TABLE IF NOT EXISTS reference_catalog_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  actor_label TEXT NOT NULL,
  action TEXT NOT NULL,                       -- 'import', 'restore', 'create', 'update', 'delete'
  lines_before INTEGER NOT NULL,
  lines_after INTEGER NOT NULL,
  checksum_before TEXT,                       -- SHA256 du catalogue avant
  checksum_after TEXT,                        -- SHA256 du catalogue après
  metadata_json TEXT,                         -- détails (fichier, version, etc.)
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ref_catalog_history_actor ON reference_catalog_history(actor_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ref_catalog_history_action ON reference_catalog_history(action);
