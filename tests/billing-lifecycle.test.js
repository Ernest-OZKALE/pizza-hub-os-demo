'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const store = require('../db/sqlite-store');
const saasBilling = require('../services/saas-billing');

test('Chantier 5 — License Lifecycle State Machine (J-3, J0, Trial Expiry, Grace 7d, Past-Due Suspension & Stripe Sync)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-lifecycle-test-'));
  try {
    store.getDb(path.join(dir, 'test.db'));

    const fixedNow = new Date('2026-06-10T10:00:00Z');
    let tenants = [
      { tenant_id: 'default', name: 'Master', license_key: 'PH-DEV-MASTER', plan: 'lifetime', status: 'active', expires_at: '2099-12-31' },
      { tenant_id: 'trial-j3', name: 'Trial J3', license_key: 'PH-1111-1111', plan: 'trial', status: 'active', expires_at: '2026-06-12', contact_email: 'j3@resto.fr' },
      { tenant_id: 'trial-j0', name: 'Trial J0', license_key: 'PH-2222-2222', plan: 'trial', status: 'active', expires_at: '2026-06-10', contact_email: 'j0@resto.fr' },
      { tenant_id: 'trial-old', name: 'Trial Old', license_key: 'PH-3333-3333', plan: 'trial', status: 'active', expires_at: '2026-06-09', contact_email: 'old@resto.fr' },
      { tenant_id: 'pro-expired', name: 'Pro Overdue', license_key: 'PH-4444-4444', plan: 'pro', status: 'active', expires_at: '2026-06-09', stripe_subscription_id: 'sub_test_1' },
      { tenant_id: 'grace-ended', name: 'Grace Over', license_key: 'PH-5555-5555', plan: 'pro', status: 'past_due', expires_at: '2026-06-09', stripe_subscription_id: 'sub_test_2' }
    ];
    store.dbWriteTenants(tenants);

    const sentEmails = [];
    const sentAlerts = [];
    const readTenants = () => store.dbReadTenants();
    const writeTenants = (list) => store.dbWriteTenants(list);

    // 1st pass
    const r1 = await saasBilling.evaluateLicenseLifecycle({
      readTenants,
      writeTenants,
      sendEmail: async (m) => sentEmails.push(m),
      sendAdminAlert: async (a) => sentAlerts.push(a),
      now: fixedNow
    });

    const byId = Object.fromEntries(readTenants().map((t) => [t.tenant_id, t]));
    assert.equal(byId['default'].status, 'active', 'Master lifetime tenant untouched');
    assert.equal(byId['trial-j3'].status, 'active');
    assert.equal(byId['trial-j0'].status, 'active');
    assert.equal(byId['trial-old'].status, 'expired', 'Expired trial transitions to expired');
    assert.equal(byId['pro-expired'].status, 'past_due', 'Expired pro enters 7-day grace');
    assert.equal(byId['pro-expired'].expires_at, '2026-06-17', 'Grace window is exactly +7 days');
    assert.equal(byId['grace-ended'].status, 'suspended', 'Past-due past grace transitions to suspended');
    assert.equal(sentEmails.length, 2, 'J-3 and J0 emails sent once');
    assert.ok(r1.actions.some((a) => a.action === 'reminder_j3'));
    assert.ok(r1.actions.some((a) => a.action === 'reminder_j0'));

    // 2nd pass on same day MUST be idempotent (zero duplicate reminder emails)
    const r2 = await saasBilling.evaluateLicenseLifecycle({
      readTenants,
      writeTenants,
      sendEmail: async (m) => sentEmails.push(m),
      sendAdminAlert: async (a) => sentAlerts.push(a),
      now: fixedNow
    });
    assert.equal(sentEmails.length, 2, 'Idempotent: no duplicate J-3 or J0 emails');
    assert.equal(r2.actions.length, 0);

    // 3rd check: Stripe subscription.updated reactivates past_due -> active
    const syncOut = saasBilling.handleSaasStripeEvent({
      type: 'customer.subscription.updated',
      data: { object: { id: 'sub_test_1', status: 'active', current_period_end: Math.floor(Date.parse('2026-07-10T00:00:00Z') / 1000) } }
    }, { readTenants, writeTenants });
    assert.equal(syncOut.action, 'subscription_synced');
    assert.equal(syncOut.status, 'active');
    assert.equal(store.dbGetTenant('pro-expired').status, 'active');
  } finally {
    store.closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
