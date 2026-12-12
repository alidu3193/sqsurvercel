-- 0011: sécurise les imports DATAS avec une zone de préparation.
-- Les lignes sont chargées ici avant le remplacement atomique du catalogue actif.
CREATE TABLE IF NOT EXISTS reference_catalog_staging (
  import_id TEXT NOT NULL,
  position_origin INTEGER NOT NULL,
  reference TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT '',
  reference_normalized TEXT NOT NULL,
  PRIMARY KEY (import_id, position_origin)
);

CREATE INDEX IF NOT EXISTS idx_ref_catalog_staging_import
  ON reference_catalog_staging(import_id, position_origin);
