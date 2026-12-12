/**
 * Script de sauvegarde et verification d'integrite du referentiel
 * A executer AVANT toute migration destructive.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import Database from 'better-sqlite3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DB_PATH = process.env.DB_PATH || '.wrangler/state/v3/d1/miniflare-D1DatabaseObject/synthese_qualite.sqlite';
const BACKUP_DIR = resolve(__dirname, '../backups');

function normalizeReference(ref) {
  return String(ref || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function computeChecksum(rows) {
  const hash = crypto.createHash('sha256');
  for (const row of rows) {
    hash.update(row.reference + '|' + row.designation + '|' + row.type);
  }
  return hash.digest('hex');
}

async function backupAndVerify() {
  console.log('=== SAUVEGARDE ET VERIFICATION REFERENTIEL ===\n');

  if (!existsSync(BACKUP_DIR)) {
    mkdirSync(BACKUP_DIR, { recursive: true });
  }

  const db = new Database(DB_PATH, { readonly: true });

  try {
    // 1. Recuperer depuis app_state (source actuelle production)
    const appState = db.prepare("SELECT state_json, revision, updated_at FROM app_state WHERE id = 'main'").get();
    if (!appState) throw new Error('app_state non trouve');

    const state = JSON.parse(appState.state_json);
    const sharedDatas = state.shared?.datas || [];

    console.log('Source app_state.shared.datas: ' + sharedDatas.length + ' lignes');
    console.log('Revision: ' + appState.revision + ', Mise a jour: ' + appState.updated_at);

    // 2. Recuperer depuis HTML seed (fallback)
    const htmlPath = resolve(__dirname, '../public/index.html');
    const html = readFileSync(htmlPath, 'utf-8');
    const seedMatch = html.match(/<script id="seed" type="application\/json">([\s\S]*?)<\/script>/);
    let seedDatas = [];
    if (seedMatch) {
      try {
        seedDatas = JSON.parse(seedMatch[1]).datas || [];
      } catch (e) {
        console.warn('Impossible de parser le seed HTML');
      }
    }
    console.log('Source HTML #seed: ' + seedDatas.length + ' lignes');

    // 3. Recuperer depuis reference_catalog si deja migre
    const catalogExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='reference_catalog'").get();
    let catalogDatas = [];
    if (catalogExists) {
      catalogDatas = db.prepare('SELECT reference, designation, type FROM reference_catalog ORDER BY position_origin').all();
      console.log('Table reference_catalog: ' + catalogDatas.length + ' lignes');
    }

    // 4. Calculer checksums
    const formatRows = (arr) => arr.map(row => ({
      reference: row[0] || row.reference || '',
      designation: row[1] || row.designation || '',
      type: row[2] || row.type || ''
    }));

    const checksumAppState = computeChecksum(formatRows(sharedDatas));
    const checksumSeed = computeChecksum(formatRows(seedDatas));
    const checksumCatalog = catalogDatas.length ? computeChecksum(catalogDatas) : 'N/A';

    console.log('\nEMPREINTES SHA256:');
    console.log('  app_state.shared.datas: ' + checksumAppState);
    console.log('  HTML #seed:             ' + checksumSeed);
    if (catalogDatas.length) console.log('  reference_catalog:        ' + checksumCatalog);

    // 5. Comparer les sources
    console.log('\nCOMPARAISON:');
    if (sharedDatas.length === seedDatas.length && checksumAppState === checksumSeed) {
      console.log('  OK: app_state et HTML seed IDENTIQUES');
    } else {
      console.log('  ATTENTION: app_state et HTML seed DIFFERENTS');
      console.log('     Lignes app_state: ' + sharedDatas.length + ', Lignes seed: ' + seedDatas.length);
      console.log('     Checksums egaux: ' + (checksumAppState === checksumSeed));
    }

    if (catalogDatas.length) {
      if (sharedDatas.length === catalogDatas.length && checksumAppState === checksumCatalog) {
        console.log('  OK: app_state et reference_catalog IDENTIQUES (migration deja faite)');
      } else {
        console.log('  ATTENTION: app_state et reference_catalog DIFFERENTS');
      }
    }

    // 6. Analyser doublons
    const refCounts = new Map();
    for (const row of sharedDatas) {
      const key = (row[0] || '') + '|' + (row[1] || '') + '|' + (row[2] || '');
      refCounts.set(key, (refCounts.get(key) || 0) + 1);
    }
    const duplicates = [...refCounts.entries()].filter(([, count]) => count > 1);
    console.log('\nDoublons detectes: ' + duplicates.length + ' groupes (' + duplicates.reduce((s, [, c]) => s + c - 1, 0) + ' lignes en trop)');
    if (duplicates.length > 0) {
      console.log('   Exemples:');
      for (const [key, count] of duplicates.slice(0, 5)) {
        console.log('      "' + key + '" x ' + count);
      }
    }

    // 7. Sauvegarder tout
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backup = {
      timestamp,
      appState: {
        revision: appState.revision,
        updated_at: appState.updated_at,
        sharedDatas,
        checksum: checksumAppState
      },
      htmlSeed: {
        datas: seedDatas,
        checksum: checksumSeed
      },
      referenceCatalog: catalogDatas.length ? {
        datas: catalogDatas,
        checksum: checksumCatalog
      } : null,
      duplicates: duplicates.map(([key, count]) => ({ key, count }))
    };

    const backupFile = resolve(BACKUP_DIR, 'reference_backup_' + timestamp + '.json');
    writeFileSync(backupFile, JSON.stringify(backup, null, 2));
    console.log('\nSauvegarde complete: ' + backupFile);

    // 8. Sauvegarde binaire de la base D1 (copie fichier)
    const dbBackupFile = resolve(BACKUP_DIR, 'd1_backup_' + timestamp + '.sqlite');
    copyFileSync(DB_PATH, dbBackupFile);
    console.log('Sauvegarde base D1: ' + dbBackupFile);

    console.log('\nSAUVEGARDE ET VERIFICATION TERMINEES');
    console.log('   Fichier de reference pour rollback: ' + backupFile);

    return { backupFile, dbBackupFile, checksumAppState, sharedDatasLength: sharedDatas.length };

  } finally {
    db.close();
  }
}

backupAndVerify().catch(err => {
  console.error('Erreur:', err);
  process.exit(1);
});