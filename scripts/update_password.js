import Database from 'better-sqlite3';
import crypto from 'crypto';

const DB_PATH = ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/68fc33dd9faedb8ca0b91c8a7db8d3600e5d7a8c67868d68de3fc95680f6cda0.sqlite";

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const iterations = 100000;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), { name: 'PBKDF2' }, false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
  
  function bytesToBase64(bytes) {
    return Buffer.from(bytes).toString('base64');
  }
  
  return 'pbkdf2-sha256$' + iterations + '$' + bytesToBase64(salt) + '$' + bytesToBase64(new Uint8Array(derived));
}

async function main() {
  const hash = await hashPassword('password123456');
  console.log('Generated hash:', hash);
  
  const db = new Database(DB_PATH);
  db.prepare('UPDATE users SET password_hash = ? WHERE login = ?').run(hash, 'testmaster');
  console.log('Password updated');
  
  // Verify
  const row = db.prepare('SELECT password_hash FROM users WHERE login = ?').get('testmaster');
  console.log('Stored hash:', row.password_hash);
}

main().catch(console.error);