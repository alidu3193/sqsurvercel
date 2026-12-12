/**
 * Script de migration du referentiel DATAS vers reference_catalog
 * 
 * Source : app_state.state_json -> shared.datas (version production actuelle)
 * Cible : table reference_catalog (nouvelle source de verite unique)
 * 
 * Ce script est IDEMPOTENT : peut etre relance sans dupliquer ni ecraser.
 * Il preserve TOUTES les lignes, y compris les doublons, dans l'ordre exact.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import Database from 'better-sqlite3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DB_PATH = process.env.DB_PATH || '.wrangler/state/v3/d1/miniflare-D1DatabaseObject/synthese_qualite.sqlite';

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

async function runMigration() {
  console.log('=== MIGRATION REFERENTIEL VERS REFERENCE_CATALOG ===\n');

  const db = new Database(DB_PATH);

  try {
    // 1. Verifier que la table reference_catalog existe
    const catalogExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='reference_catalog'").get();
    if (!catalogExists) {
      console.error('ERREUR: Table reference_catalog n\'existe pas. Appliquez d\'abord 0010_reference_catalog.sql');
      process.exit(1);
    }

    // 2. Recuperer les donnees source depuis app_state
    const appState = db.prepare("SELECT state_json, revision, updated_at FROM app_state WHERE id = 'main'").get();
    if (!appState) throw new Error('app_state non trouve');

    const state = JSON.parse(appState.state_json);
    const sharedDatas = state.shared?.datas || [];

    console.log('Source: app_state.shared.datas = ' + sharedDatas.length + ' lignes');
    console.log('Revision source: ' + appState.revision);

    // 3. Verifier si deja migre (comparer checksum)
    const existingCatalog = db.prepare('SELECT reference, designation, type FROM reference_catalog ORDER BY position_origin').all();
    if (existingCatalog.length > 0) {
      const formatRows = (arr) => arr.map(row => ({ reference: row[0] || row.reference || '', designation: row[1] || row.designation || '', type: row[2] || row.type || '' }));
      const checksumSource = computeChecksum(formatRows(sharedDatas));
      const checksumCatalog = computeChecksum(existingCatalog);
      
      if (checksumSource === checksumCatalog && sharedDatas.length === existingCatalog.length) {
        console.log('Migration deja effectuee (checksums identiques). Rien a faire.');
        return { migrated: false, reason: 'already_migrated', sourceCount: sharedDatas.length, catalogCount: existingCatalog.length };
      }
    }

    // 4. Inserer en lot (batch) avec transaction
    const insertStmt = db.prepare('INSERT INTO reference_catalog (reference, designation, type, position_origin, created_at) VALUES (?, ?, ?, ?, datetime("now"))');
    const insertBatch = db.transaction((rows) => {
      for (const row of rows) {
        insertStmt.run(row[0] || '', row[1] || '', row[2] || '', row[3] || 0);
      }
    });

    console.log('Insertion de ' + sharedDatas.length + ' lignes...');
    const startTime = Date.now();
    insertBatch(sharedDatas.map((row, idx) => [...row, idx]));
    const duration = Date.now() - startTime;

    // 5. Verification post-migration
    const catalogAfter = db.prepare('SELECT reference, designation, type FROM reference_catalog ORDER BY position_origin').all();
    const formatRows = (arr) => arr.map(row => ({ reference: row[0] || row.reference || '', designation: row[1] || row.designation || '', type: row[2] || row.type || '' }));
    const checksumSource = computeChecksum(formatRows(sharedDatas));
    const checksumCatalog = computeChecksum(catalogAfter);

    console.log('\nVERIFICATION POST-MIGRATION:');
    console.log('  Lignes inserees: ' + catalogAfter.length);
    console.log('  Duree: ' + duration + 'ms');
    console.log('  Checksum source: ' + checksumSource);
    console.log('  Checksum cible:  ' + checksumCatalog);
    
    if (checksumSource === checksumCatalog && sharedDatas.length === catalogAfter.length) {
      console.log('\nMIGRATION REUSSIE - Donnees identiques');
    } else {
      console.log('\nATTENTION: Difference detectee apres migration');
      console.log('  Lignes source: ' + sharedDatas.length + ', Lignes catalogue: ' + catalogAfter.length);
    }

    return { migrated: true, sourceCount: sharedDatas.length, catalogCount: catalogAfter.length, checksumSource, checksumCatalog, duration };

  } finally {
    db.close();
  }
}

runMigration().then(result => {
  console.log('\nTermine:', JSON.stringify(result, null, 2));
}).catch(err => {
  console.error('Erreur:', err);
  process.exit(1);
});