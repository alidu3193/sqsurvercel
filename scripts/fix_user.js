import Database from 'better-sqlite3';

const DB_PATH = ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/68fc33dd9faedb8ca0b91c8a7db8d3600e5d7a8c67868d68de3fc95680f6cda0.sqlite";

const db = new Database(DB_PATH);

const user = db.prepare('SELECT id FROM users WHERE login = ?').get('testmaster');
console.log('User ID:', user.id);

// Update master_initialized
db.prepare('UPDATE account_config SET value = ? WHERE key = ?').run(user.id, 'master_initialized');
console.log('Updated master_initialized');

// Check effective role
const row = db.prepare(`
  SELECT u.id, u.login, u.display_name,
    CASE
      WHEN u.role = 'master' AND EXISTS (
        SELECT 1 FROM account_config c WHERE c.key = 'master_initialized' AND c.value = u.id
      ) THEN 'master'
      WHEN u.role = 'master' OR ma.user_id IS NOT NULL THEN 'manager'
      ELSE 'operator'
    END AS role, u.active
  FROM users u
  LEFT JOIN manager_accounts ma ON ma.user_id = u.id
  WHERE u.login = ?
`).get('testmaster');
console.log('Effective role:', row);