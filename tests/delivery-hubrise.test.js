'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const store = require('../db/sqlite-store');
const deliv = require('../services/delivery-hubrise');

test('Chantier 9 — Delivery Zones Quote, HubRise HMAC Webhook Normalization & Driver Mission Lifecycle', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-deliv-test-'));
  try {
    store.getDb(path.join(dir, 'test.db'));
    const tid = 'demo-burger';

    // 1. Dynamic Delivery Zones & Quote
    deliv.saveDeliveryZones(tid, [
      { id: 'z1', label: 'Centre-ville', postcodes: ['93170', '75020'], fee_eur: 2.9, free_above_eur: 30, min_order_eur: 15, eta_min: 25 }
    ]);
    const q1 = deliv.quoteDeliveryFee(tid, '93170', 20);
    assert.equal(q1.deliverable, true);
    assert.equal(q1.fee_eur, 2.9);
    assert.equal(q1.meets_min, true);

    const qFree = deliv.quoteDeliveryFee(tid, '75020', 35);
    assert.equal(qFree.fee_eur, 0, 'Delivery fee waived above threshold');
    assert.equal(qFree.free_waived, true);

    const qLow = deliv.quoteDeliveryFee(tid, '93170', 10);
    assert.equal(qLow.meets_min, false);

    const qOut = deliv.quoteDeliveryFee(tid, '69001', 40);
    assert.equal(qOut.deliverable, false);

    // 2. HubRise HMAC Verification & Normalization
    const secret = 'hr-secret-key-99';
    deliv.saveHubriseConfig(tid, { enabled: true, location_id: 'loc-1', webhook_secret: secret });
    assert.equal(deliv.getHubriseConfig(tid, false).webhook_secret, undefined, 'Secret must be masked');

    const payload = {
      order_id: 'UB-8841',
      channel: 'Uber Eats',
      service_type: 'delivery',
      customer: { first_name: 'Lina', last_name: 'B.', phone: '0611223344', address_1: '12 rue Victor Hugo', postal_code: '93170', city: 'Bagnolet' },
      items: [{ product_name: 'Double Smash', quantity: 2, price: '11.50 EUR' }],
      delivery_charge: '2.50 EUR',
      total: '25.50 EUR'
    };
    const raw = JSON.stringify(payload);
    const sig = crypto.createHmac('sha256', secret).update(raw).digest('hex');
    assert.equal(deliv.verifyHubriseSignature(raw, sig, secret), true);
    assert.equal(deliv.verifyHubriseSignature(raw, sig + '0', secret), false);

    const norm = deliv.normalizeHubriseOrder(payload);
    assert.equal(norm.source_channel, 'ubereats');
    assert.equal(norm.total_ttc, 25.5);
    assert.equal(norm.items.length, 1);

    // 3. Driver Mission Lifecycle
    const m = deliv.createDriverMission(tid, norm);
    assert.equal(m.status, 'assigned');
    assert.ok(m.maps_url.includes('google.com/maps'));

    const m2 = deliv.updateDriverMissionStatus(tid, m.id, { status: 'picked_up', driver_name: 'Mehdi' });
    assert.equal(m2.status, 'picked_up');
    const m3 = deliv.updateDriverMissionStatus(tid, m.id, { status: 'delivered' });
    assert.equal(m3.status, 'delivered');
  } finally {
    store.closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
