-- Graine de developpement LOCAL uniquement (jamais en production).
-- Cree la ligne d'etat initiale ; les sections vides sont completees
-- automatiquement par le Worker (appStateView).
INSERT INTO app_state (id, revision, state_json, updated_at)
VALUES ('main', 0, '{"shared":{},"private":{},"rowLocks":[]}', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;
