'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const store = require('../db/sqlite-store');
const resellerPortal = require('../services/reseller-portal');

function makeTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-reseller-test-'));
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
      notes: t.notes || '',
      created_at: t.created_at || new Date().toISOString()
    }),
    generateAutoTenantId: (name, existing) => {
      let id = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + (counter++);
      while (existing.has(id)) id += 'x';
      return id;
    },
    generateLicenseKey: () => `PH-TEST-${String(1000 + counter++).slice(-4)}`
  };
}

test('Reseller Portal: auth, token tampering, suspension revocation, strict isolation and quota', () => {
  const { dir } = makeTempDb();
  try {
    const helpers = makeTenantHelpers();

    // Seed a direct platform tenant (reseller_id === '')
    helpers.writeTenants([
      helpers.normalizeTenantRecord({
        tenant_id: 'default',
        name: 'Direct Platform Restaurant',
        license_key: 'PH-DEV-MASTER',
        plan: 'lifetime',
        status: 'active',
        reseller_id: ''
      })
    ]);

    // 1. Create two distinct resellers (Reseller A with quota=2, Reseller B with quota=5)
    const createdA = resellerPortal.createResellerAccount({
      company: 'CHR Partner Alpha',
      contact_name: 'Alice',
      email: 'alpha@partner.fr',
      commission_rate: 25,
      max_licenses: 2
    });
    assert.ok(createdA.generated_password, 'Should generate temporary password');

    const createdB = resellerPortal.createResellerAccount({
      company: 'CHR Partner Beta',
      contact_name: 'Bob',
      email: 'beta@partner.fr',
      password: 'BetaStrongPassword123',
      commission_rate: 20,
      max_licenses: 5
    });
    assert.equal(createdB.generated_password, null, 'Custom password should not return generated_password');

    // 2. Authenticate Reseller A & verify signed token
    const authA = resellerPortal.authenticateReseller('alpha@partner.fr', createdA.generated_password);
    assert.ok(authA && authA.token, 'Reseller A should authenticate with generated password');
    assert.equal(resellerPortal.authenticateReseller('alpha@partner.fr', 'wrong-pass'), null);

    const verifiedA = resellerPortal.verifyResellerToken(authA.token);
    assert.equal(verifiedA.id, createdA.reseller.id);
    // Tampered token must be rejected
    assert.equal(resellerPortal.verifyResellerToken(authA.token + 'tamper'), null);

    // 3. Reseller A creates 2 tenants (reaches quota=2), Reseller B creates 1 tenant
    const tA1 = resellerPortal.createTenantForReseller(verifiedA, { name: 'Pizzeria Roma', mode: 'pro', mrr_eur: 89 }, helpers);
    const tA2 = resellerPortal.createTenantForReseller(verifiedA, { name: 'Bistrot Nord', mode: 'trial' }, helpers);
    assert.equal(tA1.reseller_id, verifiedA.id);
    assert.equal(tA2.reseller_id, verifiedA.id);

    // 3rd creation for Reseller A must fail with 403 quota reached
    assert.throws(
      () => resellerPortal.createTenantForReseller(verifiedA, { name: 'Over Quota Pizza' }, helpers),
      (err) => err.statusCode === 403 && /Quota atteint/.test(err.message)
    );

    const verifiedB = store.dbGetResellerById(createdB.reseller.id);
    const tB1 = resellerPortal.createTenantForReseller(verifiedB, { name: 'Burger Sud', mode: 'pro', mrr_eur: 99 }, helpers);
    assert.equal(tB1.reseller_id, verifiedB.id);

    // 4. Strict multi-reseller isolation: A only sees A's 2 tenants, never B's or direct platform tenant
    const allTenants = helpers.readTenants();
    const listA = resellerPortal.listOwnedTenants(verifiedA, allTenants);
    const listB = resellerPortal.listOwnedTenants(verifiedB, allTenants);
    assert.deepEqual(listA.map((t) => t.tenant_id).sort(), [tA1.tenant_id, tA2.tenant_id].sort());
    assert.deepEqual(listB.map((t) => t.tenant_id), [tB1.tenant_id]);

    // Reseller A MUST get 403 when trying to modify Reseller B's tenant or direct platform tenant 'default'
    assert.throws(
      () => resellerPortal.updateTenantForReseller(verifiedA, tB1.tenant_id, { status: 'suspended' }, helpers),
      (err) => err.statusCode === 403
    );
    assert.throws(
      () => resellerPortal.updateTenantForReseller(verifiedA, 'default', { status: 'suspended' }, helpers),
      (err) => err.statusCode === 403
    );

    // Reseller A CAN update its own tenant
    const updatedA1 = resellerPortal.updateTenantForReseller(verifiedA, tA1.tenant_id, { regenerate_key: true, extend_days: 30 }, helpers);
    assert.notEqual(updatedA1.license_key, tA1.license_key);

    // 5. KPI / Commission math check (89 EUR MRR * 25% = 22.25 EUR)
    const statsA = resellerPortal.computeResellerStats(verifiedA, helpers.readTenants());
    assert.equal(statsA.total_tenants, 2);
    assert.equal(statsA.active_licenses, 1);
    assert.equal(statsA.trial_licenses, 1);
    assert.equal(statsA.total_mrr_ht, 89);
    assert.equal(statsA.estimated_commission_ht, 22.25);

    // 6. Suspending Reseller A immediately invalidates their existing token
    resellerPortal.updateResellerAccount(verifiedA.id, { status: 'suspended' });
    assert.equal(resellerPortal.verifyResellerToken(authA.token), null, 'Suspended reseller token must be rejected immediately');
  } finally {
    store.closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
