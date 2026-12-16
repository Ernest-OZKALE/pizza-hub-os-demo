'use strict';

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data');
const DEFAULT_DB_PATH = path.join(DEFAULT_DATA_DIR, 'pizzahub.db');

let _db = null;
let _dbPath = DEFAULT_DB_PATH;

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function initSchema(db) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS tenants (
      tenant_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      license_key TEXT UNIQUE NOT NULL,
      plan TEXT NOT NULL DEFAULT 'pro',
      status TEXT NOT NULL DEFAULT 'active',
      expires_at TEXT NOT NULL DEFAULT '2027-12-31',
      contact_name TEXT DEFAULT '',
      contact_email TEXT DEFAULT '',
      stripe_customer_id TEXT DEFAULT '',
      stripe_subscription_id TEXT DEFAULT '',
      commitment_months INTEGER NOT NULL DEFAULT 0,
      commitment_end_at TEXT DEFAULT '',
      mrr_eur REAL NOT NULL DEFAULT 0,
      hardware_json TEXT NOT NULL DEFAULT '{}',
      raw_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenant_kv (
      namespace TEXT NOT NULL,
      tenant_id TEXT NOT NULL,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (namespace, tenant_id)
    );

    CREATE TABLE IF NOT EXISTS order_runtime (
      tenant_id TEXT NOT NULL,
      order_id INTEGER NOT NULL,
      kds_stage TEXT NOT NULL DEFAULT 'prep',
      lifecycle_status TEXT NOT NULL DEFAULT 'NEW',
      payment_status TEXT NOT NULL DEFAULT 'unpaid',
      is_priority INTEGER NOT NULL DEFAULT 0,
      is_paused INTEGER NOT NULL DEFAULT 0,
      revision INTEGER NOT NULL DEFAULT 1,
      duplicate_count INTEGER NOT NULL DEFAULT 0,
      client_uuid TEXT DEFAULT '',
      meta_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (tenant_id, order_id)
    );

    CREATE INDEX IF NOT EXISTS idx_order_runtime_uuid
      ON order_runtime (tenant_id, client_uuid);

    CREATE TABLE IF NOT EXISTS offline_idempotency (
      tenant_id TEXT NOT NULL,
      client_uuid TEXT NOT NULL,
      order_id INTEGER NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (tenant_id, client_uuid)
    );

    CREATE TABLE IF NOT EXISTS fiscal_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL,
      seq_num INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      order_id INTEGER DEFAULT 0,
      reference TEXT DEFAULT '',
      staff_name TEXT DEFAULT '',
      amount_ttc REAL NOT NULL DEFAULT 0,
      amount_ht REAL NOT NULL DEFAULT 0,
      amount_tva REAL NOT NULL DEFAULT 0,
      grand_total_ttc REAL NOT NULL DEFAULT 0,
      vat_json TEXT NOT NULL DEFAULT '{}',
      payment_json TEXT NOT NULL DEFAULT '{}',
      payload_json TEXT NOT NULL DEFAULT '{}',
      prev_hash TEXT NOT NULL,
      entry_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (tenant_id, seq_num)
    );

    CREATE INDEX IF NOT EXISTS idx_fiscal_ledger_tenant_date
      ON fiscal_ledger (tenant_id, created_at);

    CREATE TRIGGER IF NOT EXISTS trg_fiscal_ledger_no_update
    BEFORE UPDATE ON fiscal_ledger
    BEGIN
      SELECT RAISE(ABORT, 'FISCAL_LEDGER_IMMUTABLE');
    END;

    CREATE TRIGGER IF NOT EXISTS trg_fiscal_ledger_no_delete
    BEFORE DELETE ON fiscal_ledger
    BEGIN
      SELECT RAISE(ABORT, 'FISCAL_LEDGER_IMMUTABLE');
    END;

    CREATE TABLE IF NOT EXISTS z_closures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL,
      z_number TEXT NOT NULL,
      date_key TEXT NOT NULL,
      seq_num INTEGER NOT NULL DEFAULT 0,
      grand_total_ttc REAL NOT NULL DEFAULT 0,
      entry_hash TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL,
      closed_at TEXT NOT NULL,
      UNIQUE (tenant_id, z_number)
    );

    CREATE TABLE IF NOT EXISTS saas_pricing_catalog (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      catalog_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saas_quotes_orders (
      id TEXT PRIMARY KEY,
      tenant_id TEXT DEFAULT '',
      stripe_session_id TEXT DEFAULT '',
      stripe_customer_id TEXT DEFAULT '',
      stripe_subscription_id TEXT DEFAULT '',
      restaurant_name TEXT DEFAULT '',
      contact_name TEXT DEFAULT '',
      contact_email TEXT DEFAULT '',
      commitment_months INTEGER NOT NULL DEFAULT 0,
      monthly_ht REAL NOT NULL DEFAULT 0,
      upfront_ht REAL NOT NULL DEFAULT 0,
      hardware_cost_ht REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      quote_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS health_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL DEFAULT 'system',
      level TEXT NOT NULL DEFAULT 'warn',
      code TEXT NOT NULL,
      message TEXT NOT NULL,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_health_events_created
      ON health_events (created_at DESC);

    CREATE TABLE IF NOT EXISTS resellers (
      id TEXT PRIMARY KEY,
      company TEXT NOT NULL,
      contact_name TEXT NOT NULL DEFAULT '',
      email TEXT UNIQUE NOT NULL,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      commission_rate REAL NOT NULL DEFAULT 20,
      max_licenses INTEGER NOT NULL DEFAULT 25,
      white_label_name TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ingredients (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'g',
      stock_qty REAL NOT NULL DEFAULT 0,
      min_threshold REAL NOT NULL DEFAULT 0,
      unit_cost_ht REAL NOT NULL DEFAULT 0,
      auto_mode86 INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ingredients_tenant
      ON ingredients (tenant_id);

    CREATE TABLE IF NOT EXISTS recipe_bom (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL DEFAULT '',
      sell_price_ht REAL NOT NULL DEFAULT 0,
      ingredient_id TEXT NOT NULL,
      qty_per_unit REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE (tenant_id, product_id, ingredient_id)
    );

    CREATE INDEX IF NOT EXISTS idx_recipe_bom_tenant_product
      ON recipe_bom (tenant_id, product_id);

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL,
      ingredient_id TEXT NOT NULL,
      delta_qty REAL NOT NULL,
      reason TEXT NOT NULL DEFAULT 'adjust',
      order_id INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant
      ON stock_movements (tenant_id, id DESC);
  `);

  // Safe schema evolution for existing production DBs: ensure tenants.reseller_id exists
  try {
    const cols = db.prepare('PRAGMA table_info(tenants)').all();
    if (!cols.some((c) => c.name === 'reseller_id')) {
      db.exec("ALTER TABLE tenants ADD COLUMN reseller_id TEXT NOT NULL DEFAULT ''");
    }
  } catch (e) {}
}

function getDb(customPath = null) {
  const target = customPath || _dbPath || DEFAULT_DB_PATH;
  if (_db && _dbPath === target) {
    return _db;
  }
  if (_db) {
    try { _db.close(); } catch (e) {}
    _db = null;
  }
  _dbPath = target;
  ensureDir(path.dirname(target));
  _db = new DatabaseSync(target);
  initSchema(_db);
  return _db;
}

function closeDb() {
  if (_db) {
    try { _db.close(); } catch (e) {}
    _db = null;
  }
}

function getDbPath() {
  return _dbPath;
}

function dbReadTenants() {
  const db = getDb();
  const rows = db.prepare('SELECT raw_json FROM tenants ORDER BY CASE WHEN tenant_id = ? THEN 0 ELSE 1 END, created_at ASC').all('default');
  return rows.map((r) => {
    try { return JSON.parse(r.raw_json); } catch (e) { return null; }
  }).filter(Boolean);
}

function dbGetTenant(tenantId) {
  const db = getDb();
  const row = db.prepare('SELECT raw_json FROM tenants WHERE tenant_id = ?').get(String(tenantId || ''));
  if (!row) return null;
  try { return JSON.parse(row.raw_json); } catch (e) { return null; }
}

function dbUpsertTenant(t) {
  if (!t || !t.tenant_id) return;
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO tenants (
      tenant_id, name, license_key, plan, status, expires_at,
      contact_name, contact_email, stripe_customer_id, stripe_subscription_id,
      commitment_months, commitment_end_at, mrr_eur, hardware_json, reseller_id, raw_json,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(tenant_id) DO UPDATE SET
      name = excluded.name,
      license_key = excluded.license_key,
      plan = excluded.plan,
      status = excluded.status,
      expires_at = excluded.expires_at,
      contact_name = excluded.contact_name,
      contact_email = excluded.contact_email,
      stripe_customer_id = excluded.stripe_customer_id,
      stripe_subscription_id = excluded.stripe_subscription_id,
      commitment_months = excluded.commitment_months,
      commitment_end_at = excluded.commitment_end_at,
      mrr_eur = excluded.mrr_eur,
      hardware_json = excluded.hardware_json,
      reseller_id = excluded.reseller_id,
      raw_json = excluded.raw_json,
      updated_at = excluded.updated_at
  `).run(
    String(t.tenant_id),
    String(t.name || t.tenant_id),
    String(t.license_key || ''),
    String(t.plan || 'pro'),
    String(t.status || 'active'),
    String(t.expires_at || '2027-12-31'),
    String(t.contact_name || ''),
    String(t.contact_email || ''),
    String(t.stripe_customer_id || ''),
    String(t.stripe_subscription_id || ''),
    Number(t.commitment_months || 0),
    String(t.commitment_end_at || ''),
    Number(t.mrr_eur || 0),
    JSON.stringify(t.hardware || {}),
    String(t.reseller_id || ''),
    JSON.stringify(t),
    String(t.created_at || nowIso),
    nowIso
  );
}

function dbWriteTenants(list) {
  const db = getDb();
  const safeList = Array.isArray(list) ? list.filter((t) => t && t.tenant_id) : [];
  const ids = new Set(safeList.map((t) => String(t.tenant_id)));
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT tenant_id FROM tenants').all();
    const delStmt = db.prepare('DELETE FROM tenants WHERE tenant_id = ?');
    for (const row of existing) {
      if (!ids.has(row.tenant_id)) {
        delStmt.run(row.tenant_id);
      }
    }
    for (const t of safeList) {
      dbUpsertTenant(t);
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e) {}
    throw err;
  }
}

function dbGetKV(namespace, tenantId, fallback = null) {
  const db = getDb();
  const row = db.prepare('SELECT value_json FROM tenant_kv WHERE namespace = ? AND tenant_id = ?')
    .get(String(namespace), String(tenantId || 'default'));
  if (!row) return fallback;
  try { return JSON.parse(row.value_json); } catch (e) { return fallback; }
}

function dbSetKV(namespace, tenantId, value) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO tenant_kv (namespace, tenant_id, value_json, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(namespace, tenant_id) DO UPDATE SET
      value_json = excluded.value_json,
      updated_at = excluded.updated_at
  `).run(String(namespace), String(tenantId || 'default'), JSON.stringify(value), nowIso);
  return value;
}

function dbSaveOrderRuntime(tenantId, orderId, patch = {}) {
  const db = getDb();
  const tid = String(tenantId || 'default');
  const oid = Number(orderId);
  if (!Number.isInteger(oid) || oid <= 0) return null;
  const cur = dbGetOrderRuntime(tid, oid);
  const mergedMeta = { ...(cur?.meta || {}), ...(patch.meta || {}) };
  const next = {
    kds_stage: patch.kds_stage !== undefined ? String(patch.kds_stage) : (cur?.kds_stage || 'prep'),
    lifecycle_status: patch.lifecycle_status !== undefined ? String(patch.lifecycle_status) : (cur?.lifecycle_status || ''),
    payment_status: patch.payment_status !== undefined ? String(patch.payment_status) : (cur?.payment_status || ''),
    is_priority: patch.is_priority !== undefined ? (patch.is_priority ? 1 : 0) : (cur?.is_priority ? 1 : 0),
    is_paused: patch.is_paused !== undefined ? (patch.is_paused ? 1 : 0) : (cur?.is_paused ? 1 : 0),
    revision: patch.revision !== undefined ? Number(patch.revision) : (cur?.revision || 1),
    duplicate_count: patch.duplicate_count !== undefined ? Number(patch.duplicate_count) : (cur?.duplicate_count || 0),
    client_uuid: patch.client_uuid !== undefined ? String(patch.client_uuid) : (cur?.client_uuid || ''),
    meta: mergedMeta
  };
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO order_runtime (
      tenant_id, order_id, kds_stage, lifecycle_status, payment_status,
      is_priority, is_paused, revision, duplicate_count, client_uuid, meta_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(tenant_id, order_id) DO UPDATE SET
      kds_stage = excluded.kds_stage,
      lifecycle_status = excluded.lifecycle_status,
      payment_status = excluded.payment_status,
      is_priority = excluded.is_priority,
      is_paused = excluded.is_paused,
      revision = excluded.revision,
      duplicate_count = excluded.duplicate_count,
      client_uuid = excluded.client_uuid,
      meta_json = excluded.meta_json,
      updated_at = excluded.updated_at
  `).run(
    tid, oid, next.kds_stage, next.lifecycle_status, next.payment_status,
    next.is_priority, next.is_paused, next.revision, next.duplicate_count,
    next.client_uuid, JSON.stringify(next.meta), nowIso
  );
  return next;
}

function dbGetOrderRuntime(tenantId, orderId) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM order_runtime WHERE tenant_id = ? AND order_id = ?')
    .get(String(tenantId || 'default'), Number(orderId));
  if (!row) return null;
  let meta = {};
  try { meta = JSON.parse(row.meta_json || '{}'); } catch (e) {}
  return {
    order_id: row.order_id,
    kds_stage: row.kds_stage,
    lifecycle_status: row.lifecycle_status,
    payment_status: row.payment_status,
    is_priority: Boolean(row.is_priority),
    is_paused: Boolean(row.is_paused),
    revision: Number(row.revision || 1),
    duplicate_count: Number(row.duplicate_count || 0),
    client_uuid: row.client_uuid || '',
    meta
  };
}

function dbLoadTenantOrderRuntimeRows(tenantId) {
  const db = getDb();
  return db.prepare('SELECT * FROM order_runtime WHERE tenant_id = ? ORDER BY updated_at DESC LIMIT 500')
    .all(String(tenantId || 'default'))
    .map((row) => {
      let meta = {};
      try { meta = JSON.parse(row.meta_json || '{}'); } catch (e) {}
      return {
        order_id: Number(row.order_id),
        kds_stage: row.kds_stage,
        lifecycle_status: row.lifecycle_status,
        payment_status: row.payment_status,
        is_priority: Boolean(row.is_priority),
        is_paused: Boolean(row.is_paused),
        revision: Number(row.revision || 1),
        duplicate_count: Number(row.duplicate_count || 0),
        client_uuid: row.client_uuid || '',
        meta
      };
    });
}

function dbFindOfflineIdempotency(tenantId, clientUuid) {
  const uuid = String(clientUuid || '').trim();
  if (!uuid) return null;
  const db = getDb();
  const row = db.prepare('SELECT order_id, response_json, created_at FROM offline_idempotency WHERE tenant_id = ? AND client_uuid = ?')
    .get(String(tenantId || 'default'), uuid);
  if (!row) return null;
  try {
    return { order_id: row.order_id, response: JSON.parse(row.response_json), created_at: row.created_at };
  } catch (e) {
    return { order_id: row.order_id, response: null, created_at: row.created_at };
  }
}

function dbSaveOfflineIdempotency(tenantId, clientUuid, orderId, responseObj) {
  const uuid = String(clientUuid || '').trim();
  if (!uuid) return;
  const db = getDb();
  db.prepare(`
    INSERT OR IGNORE INTO offline_idempotency (tenant_id, client_uuid, order_id, response_json, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(String(tenantId || 'default'), uuid, Number(orderId || 0), JSON.stringify(responseObj || {}), new Date().toISOString());
}

function dbGetSaasCatalog() {
  const db = getDb();
  const row = db.prepare('SELECT catalog_json FROM saas_pricing_catalog WHERE id = 1').get();
  if (!row) return null;
  try { return JSON.parse(row.catalog_json); } catch (e) { return null; }
}

function dbSaveSaasCatalog(catalogObj) {
  const db = getDb();
  db.prepare(`
    INSERT INTO saas_pricing_catalog (id, catalog_json, updated_at)
    VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET catalog_json = excluded.catalog_json, updated_at = excluded.updated_at
  `).run(JSON.stringify(catalogObj), new Date().toISOString());
  return catalogObj;
}

function dbSaveSaasOrder(rec) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO saas_quotes_orders (
      id, tenant_id, stripe_session_id, stripe_customer_id, stripe_subscription_id,
      restaurant_name, contact_name, contact_email, commitment_months,
      monthly_ht, upfront_ht, hardware_cost_ht, status, quote_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      tenant_id = excluded.tenant_id,
      stripe_session_id = excluded.stripe_session_id,
      stripe_customer_id = excluded.stripe_customer_id,
      stripe_subscription_id = excluded.stripe_subscription_id,
      status = excluded.status,
      quote_json = excluded.quote_json,
      updated_at = excluded.updated_at
  `).run(
    String(rec.id),
    String(rec.tenant_id || ''),
    String(rec.stripe_session_id || ''),
    String(rec.stripe_customer_id || ''),
    String(rec.stripe_subscription_id || ''),
    String(rec.restaurant_name || ''),
    String(rec.contact_name || ''),
    String(rec.contact_email || ''),
    Number(rec.commitment_months || 0),
    Number(rec.monthly_ht || 0),
    Number(rec.upfront_ht || 0),
    Number(rec.hardware_cost_ht || 0),
    String(rec.status || 'pending'),
    JSON.stringify(rec.quote || rec),
    String(rec.created_at || nowIso),
    nowIso
  );
}

function dbListSaasOrders(limit = 50) {
  const db = getDb();
  return db.prepare('SELECT * FROM saas_quotes_orders ORDER BY created_at DESC LIMIT ?').all(Number(limit) || 50)
    .map((r) => {
      let quote = {};
      try { quote = JSON.parse(r.quote_json || '{}'); } catch (e) {}
      return { ...r, quote };
    });
}

function dbAppendHealthEvent(tenantId, level, code, message, meta = {}) {
  const db = getDb();
  db.prepare(`
    INSERT INTO health_events (tenant_id, level, code, message, meta_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(String(tenantId || 'system'), String(level || 'warn'), String(code || 'EVENT'), String(message || ''), JSON.stringify(meta || {}), new Date().toISOString());
  // Keep latest 1000 health events
  db.exec('DELETE FROM health_events WHERE id NOT IN (SELECT id FROM health_events ORDER BY id DESC LIMIT 1000)');
}

function dbListHealthEvents(limit = 50) {
  const db = getDb();
  return db.prepare('SELECT * FROM health_events ORDER BY id DESC LIMIT ?').all(Number(limit) || 50)
    .map((r) => {
      let meta = {};
      try { meta = JSON.parse(r.meta_json || '{}'); } catch (e) {}
      return { ...r, meta };
    });
}

function dbQuickCheck() {
  const db = getDb();
  const row = db.prepare('PRAGMA quick_check').get();
  const mode = db.prepare('PRAGMA journal_mode').get();
  const sizeBytes = fs.existsSync(_dbPath) ? fs.statSync(_dbPath).size : 0;
  return {
    ok: row && (row.quick_check === 'ok' || Object.values(row)[0] === 'ok'),
    journal_mode: mode ? Object.values(mode)[0] : 'unknown',
    db_path: _dbPath,
    size_kb: Math.round(sizeBytes / 102.4) / 10
  };
}

function dbListResellers() {
  const db = getDb();
  return db.prepare('SELECT * FROM resellers ORDER BY created_at DESC').all();
}

function dbGetResellerById(id) {
  const db = getDb();
  return db.prepare('SELECT * FROM resellers WHERE id = ?').get(String(id || '')) || null;
}

function dbGetResellerByEmail(email) {
  const db = getDb();
  return db.prepare('SELECT * FROM resellers WHERE lower(email) = lower(?)').get(String(email || '').trim()) || null;
}

function dbUpsertReseller(rec) {
  if (!rec || !rec.id) return null;
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO resellers (
      id, company, contact_name, email, phone, password_hash,
      commission_rate, max_licenses, white_label_name, status, notes,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      company = excluded.company,
      contact_name = excluded.contact_name,
      email = excluded.email,
      phone = excluded.phone,
      password_hash = excluded.password_hash,
      commission_rate = excluded.commission_rate,
      max_licenses = excluded.max_licenses,
      white_label_name = excluded.white_label_name,
      status = excluded.status,
      notes = excluded.notes,
      updated_at = excluded.updated_at
  `).run(
    String(rec.id),
    String(rec.company || ''),
    String(rec.contact_name || ''),
    String(rec.email || '').trim().toLowerCase(),
    String(rec.phone || ''),
    String(rec.password_hash || ''),
    Number(rec.commission_rate ?? 20),
    Math.max(1, parseInt(rec.max_licenses ?? 25, 10) || 25),
    String(rec.white_label_name || ''),
    ['active', 'suspended'].includes(rec.status) ? rec.status : 'active',
    String(rec.notes || ''),
    String(rec.created_at || nowIso),
    nowIso
  );
  return dbGetResellerById(rec.id);
}

function dbDeleteReseller(id) {
  const db = getDb();
  const res = db.prepare('DELETE FROM resellers WHERE id = ?').run(String(id || ''));
  return Number(res.changes || 0) > 0;
}

// Isolation Row-Level par tenant_id : empêche toute lecture ou écriture croisée entre restaurants
function createTenantScopedStore(tenantId) {
  const cleanTid = String(tenantId || '').trim();
  if (!cleanTid || !/^[a-z0-9_-]{1,64}$/i.test(cleanTid)) {
    throw new Error('Identifiant tenant invalide pour le cloisonnement BDD.');
  }
  return Object.freeze({
    tenantId: cleanTid,
    getKV: (namespace, fallback = null) => dbGetKV(cleanTid, namespace, fallback),
    setKV: (namespace, value) => dbSetKV(cleanTid, namespace, value),
    getOrderRuntime: (orderId) => dbGetOrderRuntime(cleanTid, orderId),
    saveOrderRuntime: (orderId, rt) => dbSaveOrderRuntime(cleanTid, orderId, rt),
    listOrderRuntimes: (limit = 400) => dbLoadTenantOrderRuntimeRows(cleanTid, limit),
    findOfflineIdempotency: (clientUuid) => dbFindOfflineIdempotency(cleanTid, clientUuid),
    saveOfflineIdempotency: (clientUuid, orderId, resp) => dbSaveOfflineIdempotency(cleanTid, clientUuid, orderId, resp)
  });
}

module.exports = {
  getDb,
  closeDb,
  getDbPath,
  createTenantScopedStore,
  dbReadTenants,
  dbGetTenant,
  dbUpsertTenant,
  dbWriteTenants,
  dbGetKV,
  dbSetKV,
  dbSaveOrderRuntime,
  dbGetOrderRuntime,
  dbLoadTenantOrderRuntimeRows,
  dbFindOfflineIdempotency,
  dbSaveOfflineIdempotency,
  dbGetSaasCatalog,
  dbSaveSaasCatalog,
  dbSaveSaasOrder,
  dbListSaasOrders,
  dbAppendHealthEvent,
  dbListHealthEvents,
  dbQuickCheck,
  dbListResellers,
  dbGetResellerById,
  dbGetResellerByEmail,
  dbUpsertReseller,
  dbDeleteReseller
};
