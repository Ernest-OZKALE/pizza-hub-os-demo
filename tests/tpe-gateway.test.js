'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const store = require('../db/sqlite-store');
const tpe = require('../services/tpe-gateway');

test('Chantier 7 — TPE Gateway config masking, payment lifecycle, cancellation & tenant isolation', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-tpe-test-'));
  try {
    store.getDb(path.join(dir, 'test.db'));

    // 1. Save config & verify API key is NEVER leaked in public view
    const saved = tpe.saveTenantTpeConfig('tenant-a', {
      enabled: true,
      provider: 'simulator',
      reader_id: 'READER-A1',
      api_key: 'super-secret-tpe-key'
    });
    assert.equal(saved.enabled, true);
    assert.equal(saved.provider, 'simulator');
    assert.equal(saved.has_api_key, true);
    assert.equal(saved.api_key, undefined, 'Raw API key must never be exposed');

    // 2. Succeeded & declined flows
    const okPay = await tpe.startTpePayment('tenant-a', { amount_eur: 24.5, order_id: 101, simulate_outcome: 'succeeded' });
    assert.equal(okPay.status, 'succeeded');
    assert.equal(okPay.amount_eur, 24.5);

    const decPay = await tpe.startTpePayment('tenant-a', { amount_eur: 15, order_id: 102, simulate_outcome: 'declined' });
    assert.equal(decPay.status, 'declined');

    // 3. Pending -> Cancel flow
    const pendPay = await tpe.startTpePayment('tenant-a', { amount_eur: 31, order_id: 103, simulate_outcome: 'pending' });
    assert.equal(pendPay.status, 'pending');

    // 4. Tenant B MUST get 403 trying to read or cancel Tenant A's payment
    await assert.rejects(
      () => tpe.getTpePaymentStatus('tenant-b', pendPay.payment_id),
      (err) => err.statusCode === 403
    );
    await assert.rejects(
      () => tpe.cancelTpePayment('tenant-b', pendPay.payment_id),
      (err) => err.statusCode === 403
    );

    // 5. Tenant A cancels pending payment cleanly, cannot cancel already succeeded payment
    const cancelled = await tpe.cancelTpePayment('tenant-a', pendPay.payment_id);
    assert.equal(cancelled.status, 'cancelled');

    await assert.rejects(
      () => tpe.cancelTpePayment('tenant-a', okPay.payment_id),
      (err) => err.statusCode === 409
    );
  } finally {
    store.closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
