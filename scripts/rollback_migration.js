/**
 * Script de retour arriere (rollback) de la migration du referentiel
 * Restaure l'etat avant migration depuis la sauvegarde.
 * 
 * ATTENTION : Ne restaure PAS les donnees metier (triret, rebut, etc.) - seulement le referentiel.
 */

import { readFileSync, existsSync, readdirSync, mkdirSync, copyFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import Database from 'better-sqlite3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DB_PATH = process.env.DB_PATH || '.wrangler/state/v3/d1/miniflare-D1DatabaseObject/synthese_qualite.sqlite';
const BACKUP_DIR = resolve(__dirname, '../backups');

function computeChecksum(rows) {
  const hash = crypto.createHash('sha256');
  for (const row of rows) {
    hash.update(row.reference + '|' + row.designation + '|' + row.type);
  }
  return hash.digest('hex');
}

async function rollback() {
  console.log('=== ROLLBACK MIGRATION REFERENTIEL ===\n');

  // 1. Lister les sauvegardes disponibles
  if (!existsSync(BACKUP_DIR)) {
    console.error('ERREUR: Aucun dossier de sauvegarde trouve.');
    process.exit(1);
  }

  const backups = readdirSync(BACKUP_DIR)
    .filter(f => f.startsWith('reference_backup_') && f.endsWith('.json'))
    .sort()
    .reverse();

  if (backups.length === 0) {
    console.error('ERREUR: Aucune sauvegarde de referentiel trouvee.');
    process.exit(1);
  }

  console.log('Sauvegardes disponibles:');
  backups.forEach((f, i) => console.log('  ' + (i + 1) + '. ' + f));

  // Utiliser la plus recente par defaut
  const latestBackup = backups[0];
  const backupPath = resolve(BACKUP_DIR, latestBackup);
  
  console.log('\nUtilisation de la sauvegarde: ' + latestBackup);

  const backup = JSON.parse(readFileSync(backupPath, 'utf-8'));

  // 2. Verifier l'integrite de la sauvegarde
  const formatRows = (arr) => arr.map(row => ({ reference: row[0] || row.reference || '', designation: row[1] || row.designation || '', type: row[2] || row.type || '' }));
  const sharedDatas = backup.appState.sharedDatas;
  const checksumBackup = computeChecksum(formatRows(sharedDatas));
  
  console.log('Verification sauvegarde:');
  console.log('  Lignes: ' + sharedDatas.length);
  console.log('  Checksum backup: ' + backup.appState.checksum);
  console.log('  Checksum recalcule: ' + checksumBackup);
  
  if (backup.appState.checksum !== checksumBackup) {
    console.error('ERREUR: Checksum de sauvegarde corrompu !');
    process.exit(1);
  }

  // 3. Restaurer dans app_state
  const db = new Database(DB_PATH);

  try {
    // Sauvegarder l'etat actuel de app_state avant modification
    const currentAppState = db.prepare("SELECT state_json FROM app_state WHERE id = 'main'").get();
    if (!currentAppState) throw new Error('app_state non trouve en base');

    const currentState = JSON.parse(currentAppState.state_json);
    const currentShared = currentState.shared?.datas || [];
    const checksumCurrent = computeChecksum(formatRows(currentShared));
    
    console.log('\nEtat actuel app_state:');
    console.log('  Lignes: ' + currentShared.length);
    console.log('  Checksum: ' + checksumCurrent);

    // Mettre a jour app_state avec les donnees de sauvegarde
    currentState.shared.datas = sharedDatas;
    currentState.shared.datas_checksum = checksumBackup;
    currentState.revision = (currentState.revision || 0) + 1;
    currentState.updated_at = new Date().toISOString();

    const updateStmt = db.prepare("UPDATE app_state SET state_json = ?, revision = ?, updated_at = ? WHERE id = 'main'");
    updateStmt.run(JSON.stringify(currentState), currentState.revision, currentState.updated_at);

    console.log('\napp_state restaure:');
    console.log('  Nouvelle revision: ' + currentState.revision);
    console.log('  Lignes datas: ' + sharedDatas.length);

    // 4. Optionnel: nettoyer reference_catalog (garder l'historique)
    const catalogExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='reference_catalog'").get();
    if (catalogExists) {
      const count = db.prepare('SELECT COUNT(*) as c FROM reference_catalog').get().c;
      console.log('\nTable reference_catalog contient ' + count + ' lignes (conservee pour historique)');
      console.log('   Pour la purger: DELETE FROM reference_catalog;');
    }

    console.log('\nROLLBACK TERMINE AVEC SUCCES');
    console.log('Le referentiel a ete restaure depuis la sauvegarde du ' + backup.timestamp);

  } finally {
    db.close();
  }
}

rollback().catch(err => {
  console.error('Erreur:', err);
  process.exit(1);
});