-- Migration 0005 — noms de permissions explicites.
-- Le Worker accepte aussi les anciennes clés en lecture (voir LEGACY_PERMISSION_KEYS),
-- cette migration nettoie la base pour éviter de conserver deux noms en parallèle.

INSERT OR REPLACE INTO user_permissions (user_id, permission, allowed)
  SELECT user_id, 'deleteRows', allowed FROM user_permissions WHERE permission = 'rebutDelete';
DELETE FROM user_permissions WHERE permission = 'rebutDelete';

INSERT OR REPLACE INTO user_permissions (user_id, permission, allowed)
  SELECT user_id, 'exportData', allowed FROM user_permissions WHERE permission = 'sharedExport';
DELETE FROM user_permissions WHERE permission = 'sharedExport';

INSERT OR REPLACE INTO user_permissions (user_id, permission, allowed)
  SELECT user_id, 'editValidatedRows', allowed FROM user_permissions WHERE permission = 'validatedEdit';
DELETE FROM user_permissions WHERE permission = 'validatedEdit';

INSERT OR REPLACE INTO user_permissions (user_id, permission, allowed)
  SELECT user_id, 'transferStock', allowed FROM user_permissions WHERE permission = 'logisticsTransfer';
DELETE FROM user_permissions WHERE permission = 'logisticsTransfer';
