'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const store = require('../db/sqlite-store');
const { migrateJsonToSqlite } = require('../db/migrate-json-to-sqlite');
const backupManager = require('../services/backup-manager');
const saasBilling = require('../services/saas-billing');
const fiscalLedger = require('../services/fiscal-ledger');
const watchdog = require('../services/watchdog');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-v10-test-'));
const dbPath = path.join(tmpRoot, 'pizzahub-test.db');
const backupDir = path.join(tmpRoot, 'backups');

test.after(() => {
  store.closeDb();
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch (e) {}
});

test('Lot 1 — SQLite WAL init, JSON migration, persistence across reopen & AES-256-GCM encrypted backup', () => {
  const fakeDataDir = path.join(tmpRoot, 'data');
  fs.mkdirSync(fakeDataDir, { recursive: true });
  const fakeTenants = path.join(tmpRoot, 'tenants.json');
  fs.writeFileSync(fakeTenants, JSON.stringify([
    { tenant_id: 'default', name: 'Main Test', license_key: 'PH-AAAA-1111', plan: 'lifetime', status: 'active' },
    { tenant_id: 'burger-1', name: 'Burger Test', license_key: 'PH-BBBB-2222', plan: 'pro', status: 'active' }
  ]));
  fs.writeFileSync(path.join(fakeDataDir, 'config-burger-1.json'), JSON.stringify({ modules: { posEnablePinLock: false } }));

  const mig = migrateJsonToSqlite({ dataDir: fakeDataDir, tenantsFile: fakeTenants, dbPath, force: true });
  assert.equal(mig.skipped, false);
  assert.equal(mig.stats.tenants, 2);
  assert.equal(mig.stats.kv_entries, 1);

  // Persist order runtime & reopen DB to prove zero RAM loss across restarts
  store.dbSaveOrderRuntime('burger-1', 474, { kds_stage: 'oven', lifecycle_status: 'PREPARING', is_priority: true });
  store.closeDb();
  store.getDb(dbPath);

  const restored = store.dbGetOrderRuntime('burger-1', 474);
  assert.equal(restored.kds_stage, 'oven');
  assert.equal(restored.lifecycle_status, 'PREPARING');
  assert.equal(restored.is_priority, true);

  const check = store.dbQuickCheck();
  assert.equal(check.ok, true);
  assert.equal(check.journal_mode, 'wal');

  // Encrypted backup & verifiable decrypt
  const bkp = backupManager.runEncryptedBackup({ dbPath, backupDir, secret: 'test-secret-32' });
  assert.equal(bkp.ok, true);
  assert.ok(fs.existsSync(bkp.full_path));
  const decryptedPath = path.join(tmpRoot, 'restored.db');
  const dec = backupManager.decryptBackupToFile(bkp.full_path, decryptedPath, 'test-secret-32');
  assert.equal(dec.ok, true);
  assert.equal(fs.readFileSync(decryptedPath).subarray(0, 15).toString('ascii'), 'SQLite format 3');
});

test('Lot 2 — SaaS Single Subscription + Hardware/Commitment Quote & Stripe Webhook Lifecycle', () => {
  // 24m lease: 1 subscription (89) + 1 kiosk (89) + 1 pos_pack (39) = 217 HT/m, setup 290 HT
  const q24 = saasBilling.calculateSaasBundleQuote({
    commitment_months: 24,
    hardware_mode: 'lease',
    hardware_quantities: { kiosk_27: 1, pos_pack: 1 }
  });
  assert.equal(q24.software_monthly_ht, 89);
  assert.equal(q24.hardware_monthly_lease_ht, 128);
  assert.equal(q24.monthly_ht, 217);
  assert.equal(q24.setup_fee_ht, 290);
  assert.ok(q24.profitability.gross_margin_pct > 60, 'Expected healthy >60% gross margin');
  assert.ok(q24.profitability.payback_months < 12, 'Expected hardware payback under 12 months');

  // No-commitment lease automatically switches to cash purchase to protect cashflow
  const q0 = saasBilling.calculateSaasBundleQuote({
    commitment_months: 0,
    hardware_mode: 'lease',
    hardware_quantities: { kiosk_27: 1 }
  });
  assert.equal(q0.lease_forced_to_buy, true);
  assert.equal(q0.hardware_mode, 'buy');
  assert.equal(q0.hardware_upfront_ht, 1890);

  // Full Stripe webhook lifecycle: checkout -> paid -> payment_failed -> deleted
  const helpers = {
    readTenants: () => store.dbReadTenants(),
    writeTenants: (l) => store.dbWriteTenants(l),
    normalizeTenantRecord: (t) => ({ status: 'active', plan: 'pro', ...t }),
    generateAutoTenantId: () => 'smash-stripe-1',
    generateLicenseKey: () => 'PH-STRP-9999'
  };

  const r1 = saasBilling.handleSaasStripeEvent({
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_1',
        customer: 'cus_test_1',
        subscription: 'sub_test_1',
        metadata: {
          restaurant_name: 'Smash Stripe',
          contact_name: 'Alice',
          contact_email: 'alice@smash.fr',
          commitment_months: '24',
          monthly_ht: '217'
        }
      }
    }
  }, helpers);
  assert.equal(r1.action, 'activated');
  assert.equal(r1.tenant_id, 'smash-stripe-1');

  const r2 = saasBilling.handleSaasStripeEvent({
    type: 'invoice.payment_failed',
    data: { object: { customer: 'cus_test_1', subscription: 'sub_test_1' } }
  }, helpers);
  assert.equal(r2.action, 'marked_past_due');
  assert.equal(store.dbGetTenant('smash-stripe-1').status, 'past_due');

  const r3 = saasBilling.handleSaasStripeEvent({
    type: 'invoice.paid',
    data: { object: { customer: 'cus_test_1', subscription: 'sub_test_1' } }
  }, helpers);
  assert.equal(r3.action, 'renewed');
  assert.equal(store.dbGetTenant('smash-stripe-1').status, 'active');

  const r4 = saasBilling.handleSaasStripeEvent({
    type: 'customer.subscription.deleted',
    data: { object: { id: 'sub_test_1', customer: 'cus_test_1' } }
  }, helpers);
  assert.equal(r4.action, 'suspended');
  assert.equal(store.dbGetTenant('smash-stripe-1').status, 'suspended');
});

test('Lot 3 — Fiscal Ledger SHA-256 Chain, Immutability Triggers, DGFIP 18-col FEC & Attestation', () => {
  const tid = 'burger-1';
  const e1 = fiscalLedger.appendFiscalEvent(tid, 'SALE', {
    order_id: 501,
    amount_ttc: 22.00,
    amount_ht: 20.00,
    amount_tva: 2.00,
    vat_breakdown: { rates: { '10': { ht: 20.00, tva: 2.00, ttc: 22.00 } } },
    payment: { payment_method: 'cb' }
  });
  const e2 = fiscalLedger.appendFiscalEvent(tid, 'CANCELLATION', {
    order_id: 502,
    amount_ttc: 5.50,
    refunded: true,
    vat_breakdown: { rates: { '10': { ht: 5.00, tva: 0.50, ttc: 5.50 } } },
    payment: { payment_method: 'cod' }
  });
  const e3 = fiscalLedger.appendFiscalEvent(tid, 'Z_CLOSURE', {
    reference: 'Z-20261127-01',
    amount_ttc: 16.50
  });

  assert.equal(e1.seq_num, 1);
  assert.equal(e2.prev_hash, e1.entry_hash);
  assert.equal(e3.grand_total_ttc, 16.50);

  const verify = fiscalLedger.verifyFiscalChain(tid);
  assert.equal(verify.valid, true);
  assert.equal(verify.checked_entries, 3);
  assert.equal(verify.grand_total_ttc, 16.50);

  // Immutability triggers MUST block UPDATE and DELETE
  const db = store.getDb();
  assert.throws(() => db.prepare('UPDATE fiscal_ledger SET amount_ttc = 0 WHERE seq_num = 1').run(), /FISCAL_LEDGER_IMMUTABLE/);
  assert.throws(() => db.prepare('DELETE FROM fiscal_ledger WHERE seq_num = 1').run(), /FISCAL_LEDGER_IMMUTABLE/);

  // DGFIP FEC export MUST have 18 tab-separated columns & balanced lines
  const fec = fiscalLedger.generateFecExport(tid);
  const lines = fec.content.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  assert.ok(lines.length >= 4);
  for (const line of lines) {
    assert.equal(line.split('\t').length, 18, 'Every FEC row must have exactly 18 columns');
  }

  const html = fiscalLedger.generateAttestationHtml({ tenant_id: tid, name: 'Burger Test' }, verify);
  assert.ok(html.includes('BOI-LETTRE-000242'));
  assert.ok(html.includes(verify.last_hash));
});

test('Lot 4 — Offline POS Idempotency by client_uuid', () => {
  const uuid = 'off-uuid-abc-123';
  assert.equal(store.dbFindOfflineIdempotency('burger-1', uuid), null);
  store.dbSaveOfflineIdempotency('burger-1', uuid, 777, { id: 777, total: '14.90' });
  // Second insert with same UUID is ignored cleanly
  store.dbSaveOfflineIdempotency('burger-1', uuid, 888, { id: 888, total: '99.90' });
  const hit = store.dbFindOfflineIdempotency('burger-1', uuid);
  assert.equal(hit.order_id, 777);
  assert.equal(hit.response.total, '14.90');
});

test('Lot 5 — Watchdog System Health & Alert Throttling', async () => {
  const health = watchdog.collectSystemHealth({
    tenants: [{ tenant_id: 'yolo-63ea', name: 'Street Smash' }],
    tenantStates: { 'yolo-63ea': { lastWcSyncError: { code: 401, message: 'Unauthorized', order_id: 1001 } } }
  });
  assert.equal(health.ok, false);
  assert.equal(health.wc_issues.length, 1);
  assert.equal(health.wc_issues[0].code, 401);

  const a1 = await watchdog.sendAlert({ tenantId: 'yolo-63ea', code: 'WC_401', title: 'Test', message: '401' });
  const a2 = await watchdog.sendAlert({ tenantId: 'yolo-63ea', code: 'WC_401', title: 'Test', message: '401' });
  assert.equal(a1.sent, true);
  assert.equal(a2.throttled, true);
});
