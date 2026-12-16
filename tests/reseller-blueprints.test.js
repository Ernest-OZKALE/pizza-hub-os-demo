'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const store = require('../db/sqlite-store');
const resellerPortal = require('../services/reseller-portal');

function makeTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-reseller-bp-'));
  const dbPath = path.join(dir, 'test.db');
  store.getDb(dbPath);
  return { dir, dbPath };
}

function makeTenantHelpers() {
  let counter = 1;
  return {
    readTenants: () => store.dbReadTenants(),
    writeTenants: (list) => store.dbWriteTenants(list),
    normalizeTenantRecord: (t) => ({
      tenant_id: t.tenant_id,
      name: t.name,
      license_key: t.license_key,
      plan: t.plan || 'trial',
      status: t.status || 'active',
      expires_at: t.expires_at || '2027-12-31',
      contact_name: t.contact_name || '',
      contact_email: t.contact_email || '',
      wp_url: t.wp_url || '',
      mrr_eur: Number(t.mrr_eur || 0),
      reseller_id: String(t.reseller_id || ''),
      modules: (t.modules && typeof t.modules === 'object') ? t.modules : {},
      notes: t.notes || '',
      created_at: t.created_at || new Date().toISOString()
    }),
    generateAutoTenantId: (name, existing) => {
      let id = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + (counter++);
      while (existing.has(id)) id += 'x';
      return id;
    },
    generateLicenseKey: () => `PH-BP-${String(1000 + counter++).slice(-4)}`
  };
}

test('Reseller Blueprints & Tenant Health: strict anti-IDOR isolation, clone on create & health alerts', () => {
  const { dir } = makeTempDb();
  try {
    const helpers = makeTenantHelpers();
    const resA = resellerPortal.createResellerAccount({
      company: 'Partner A',
      contact_name: 'Alice',
      email: 'a@bp-test.fr',
      password: 'PasswordA1234',
      max_licenses: 10
    }).reseller;
    const resB = resellerPortal.createResellerAccount({
      company: 'Partner B',
      contact_name: 'Bob',
      email: 'b@bp-test.fr',
      password: 'PasswordB1234',
      max_licenses: 10
    }).reseller;

    const tA1 = resellerPortal.createTenantForReseller(resA, { name: 'Trattoria Modele', mode: 'pro' }, helpers);
    const tA2 = resellerPortal.createTenantForReseller(resA, { name: 'Trattoria Cible', mode: 'pro' }, helpers);
    const tB1 = resellerPortal.createTenantForReseller(resB, { name: 'Burger Autre', mode: 'pro' }, helpers);

    // Customize tA1 modules
    const all = helpers.readTenants();
    const idx = all.findIndex((t) => t.tenant_id === tA1.tenant_id);
    all[idx].modules = { kioskPreset: 'trattoria', kioskPrimaryColor: '#8B2635', kioskShowUpsell: true };
    helpers.writeTenants(all);

    // 1. Save blueprint from owned tenant succeeds
    const bp = resellerPortal.saveBlueprintFromTenant(resA, {
      name: 'Pack Pizzeria Premium',
      source_tenant_id: tA1.tenant_id
    }, helpers);
    assert.ok(bp.id.startsWith('bp_'));
    assert.equal(bp.preset, 'trattoria');
    assert.equal(bp.modules.kioskPrimaryColor, '#8B2635');

    // 2. Anti-IDOR: Reseller A cannot save blueprint from Reseller B's tenant
    assert.throws(
      () => resellerPortal.saveBlueprintFromTenant(resA, { name: 'Vol', source_tenant_id: tB1.tenant_id }, helpers),
      (err) => err.statusCode === 403
    );

    // 3. Apply blueprint to owned tenant tA2
    const updatedA2 = resellerPortal.applyBlueprintToTenant(resA, bp.id, tA2.tenant_id, helpers);
    assert.equal(updatedA2.modules.kioskPreset, 'trattoria');
    assert.equal(updatedA2.modules.kioskPrimaryColor, '#8B2635');

    // 4. Anti-IDOR: Reseller A cannot apply blueprint to Reseller B's tenant
    assert.throws(
      () => resellerPortal.applyBlueprintToTenant(resA, bp.id, tB1.tenant_id, helpers),
      (err) => err.statusCode === 403
    );

    // 5. Clone blueprint directly on new tenant creation
    const tA3 = resellerPortal.createTenantForReseller(resA, {
      name: 'Trattoria Clone',
      mode: 'trial',
      blueprint_id: bp.id
    }, helpers);
    assert.equal(tA3.modules.kioskPreset, 'trattoria');
    assert.equal(tA3.modules.kioskPrimaryColor, '#8B2635');

    // 6. Delete blueprint
    assert.equal(resellerPortal.listBlueprintsForReseller(resA.id).length, 1);
    resellerPortal.deleteBlueprintForReseller(resA.id, bp.id);
    assert.equal(resellerPortal.listBlueprintsForReseller(resA.id).length, 0);

    // 7. Tenant Health alerts
    const tomorrow = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    const farFuture = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
    assert.equal(resellerPortal.computeTenantHealth({ status: 'active', expires_at: farFuture }).alert_level, 'ok');
    assert.equal(resellerPortal.computeTenantHealth({ status: 'active', expires_at: tomorrow }).alert_level, 'expiring');
    assert.equal(resellerPortal.computeTenantHealth({ status: 'active', expires_at: yesterday }).alert_level, 'expired');
    assert.equal(resellerPortal.computeTenantHealth({ status: 'suspended', expires_at: farFuture }).alert_level, 'suspended');
  } finally {
    store.closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
