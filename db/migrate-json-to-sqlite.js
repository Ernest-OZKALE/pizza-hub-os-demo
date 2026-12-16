'use strict';

const fs = require('fs');
const path = require('path');
const store = require('./sqlite-store');

const KV_PATTERNS = [
  { regex: /^config-(.+)\.json$/, ns: 'config' },
  { regex: /^theme-(.+)\.json$/, ns: 'theme' },
  { regex: /^service-(.+)\.json$/, ns: 'service' },
  { regex: /^catalog_(.+)\.json$/, ns: 'catalog' },
  { regex: /^recipes-(.+)\.json$/, ns: 'recipes' },
  { regex: /^promos-(.+)\.json$/, ns: 'promos' },
  { regex: /^loyalty-(.+)\.json$/, ns: 'loyalty' },
  { regex: /^staff-(.+)\.json$/, ns: 'staff' },
  { regex: /^payments-(.+)\.json$/, ns: 'payments' },
  { regex: /^push-(.+)\.json$/, ns: 'push' },
  { regex: /^daily_z-(.+)\.json$/, ns: 'daily_z' },
  { regex: /^z_closures-(.+)\.json$/, ns: 'z_closures' },
  { regex: /^cancellations-(.+)\.json$/, ns: 'cancellations' },
  { regex: /^cash_drawer-(.+)\.json$/, ns: 'cash_drawer' },
  { regex: /^table_bills-(.+)\.json$/, ns: 'table_bills' },
  { regex: /^sales-(.+)\.json$/, ns: 'sales' }
];

function safeReadJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (e) {
    return null;
  }
}

function migrateJsonToSqlite(options = {}) {
  const dataDir = options.dataDir || path.join(__dirname, '..', 'data');
  const tenantsFile = options.tenantsFile || path.join(__dirname, '..', 'tenants.json');
  const dbPath = options.dbPath || path.join(dataDir, 'pizzahub.db');
  const force = Boolean(options.force);

  const db = store.getDb(dbPath);
  const alreadyMigrated = store.dbGetKV('system', '_meta', null);
  if (alreadyMigrated && alreadyMigrated.migrated_v10 && !force) {
    return { skipped: true, reason: 'already_migrated', migrated_at: alreadyMigrated.migrated_at };
  }

  const backupDir = path.join(dataDir, 'backup_pre_sqlite');
  if (fs.existsSync(dataDir) && !fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
    if (fs.existsSync(tenantsFile)) {
      fs.copyFileSync(tenantsFile, path.join(backupDir, 'tenants.json'));
    }
    for (const f of fs.readdirSync(dataDir)) {
      if (f.endsWith('.json')) {
        try { fs.copyFileSync(path.join(dataDir, f), path.join(backupDir, f)); } catch (e) {}
      }
    }
  }

  const stats = { tenants: 0, kv_entries: 0, leads: 0 };

  // 1. Migrate tenants.json
  if (fs.existsSync(tenantsFile)) {
    const rawTenants = safeReadJson(tenantsFile);
    if (Array.isArray(rawTenants) && rawTenants.length > 0) {
      const existing = store.dbReadTenants();
      if (existing.length === 0 || force) {
        store.dbWriteTenants(rawTenants);
        stats.tenants = rawTenants.length;
      }
    }
  }

  // 2. Migrate data/*.json KV files
  if (fs.existsSync(dataDir)) {
    const files = fs.readdirSync(dataDir).filter((f) => f.endsWith('.json'));
    for (const fname of files) {
      const fullPath = path.join(dataDir, fname);
      if (fname === 'saas_leads.json') {
        const leads = safeReadJson(fullPath);
        if (Array.isArray(leads)) {
          store.dbSetKV('saas_leads', 'global', leads);
          stats.leads = leads.length;
        }
        continue;
      }
      for (const pat of KV_PATTERNS) {
        const m = fname.match(pat.regex);
        if (m && m[1]) {
          const val = safeReadJson(fullPath);
          if (val !== null) {
            const cur = store.dbGetKV(pat.ns, m[1], null);
            if (cur === null || force) {
              store.dbSetKV(pat.ns, m[1], val);
              stats.kv_entries++;
            }
          }
          break;
        }
      }
    }
  }

  const meta = {
    migrated_v10: true,
    migrated_at: new Date().toISOString(),
    stats
  };
  store.dbSetKV('system', '_meta', meta);
  return { skipped: false, ...meta };
}

if (require.main === module) {
  const res = migrateJsonToSqlite({ force: process.argv.includes('--force') });
  console.log('[SQLite Migration]', JSON.stringify(res, null, 2));
}

module.exports = { migrateJsonToSqlite };
