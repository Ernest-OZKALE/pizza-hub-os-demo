'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const { createTenantCrmService } = require('../services/tenant-crm');

test('Vouchers (Single-Use Commercial Gesture) & Formation CSP compliance', () => {
  // 1. Verify formation.html has zero inline scripts or inline event handlers
  const htmlPath = path.join(__dirname, '..', 'public', 'formation.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('/assets/js/formation-app.js'), 'formation.html should load external formation-app.js');
  assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, 'formation.html must have 0 inline <script> tags');
  assert.equal(/\son[a-z]+\s*=/i.test(html), false, 'formation.html must have 0 inline event handlers');

  // 2. Verify formation-app.js parses cleanly
  const jsPath = path.join(__dirname, '..', 'public', 'assets', 'js', 'formation-app.js');
  const jsSrc = fs.readFileSync(jsPath, 'utf8');
  assert.doesNotThrow(() => new vm.Script(jsSrc, { filename: 'formation-app.js' }));

  // 3. Verify single-use voucher metadata persistence and max_uses=1 enforcement
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-voucher-test-'));
  try {
    const tenantStates = { demo: {} };
    const crm = createTenantCrmService({
      dataDir: tmpDir,
      ensureDataDir: () => fs.mkdirSync(tmpDir, { recursive: true }),
      sanitizeTenantId: (t) => String(t || 'default').replace(/[^a-z0-9_-]/gi, ''),
      getTenantDataFile: (kind, tid) => path.join(tmpDir, `${kind}-${tid}.json`),
      tenantStates
    });

    const futureDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const saved = crm.writeTenantPromos('demo', {
      codes: [{
        code: 'AVOIR-7K3M',
        type: 'fixed',
        value: 10,
        min_cart: 0,
        expires_at: futureDate,
        max_uses: 1,
        uses: 0,
        active: true,
        label: 'Geste commercial (-10,00 €)',
        is_voucher: true,
        reason: 'Oubli boisson',
        order_id: '142',
        created_by: 'Marc',
        created_at: new Date().toISOString()
      }]
    });
    assert.equal(saved.codes[0].is_voucher, true);
    assert.equal(saved.codes[0].reason, 'Oubli boisson');
    assert.equal(saved.codes[0].order_id, '142');

    // First validation succeeds for -10 EUR
    const ev1 = crm.evaluatePromosForTenant('demo', 'AVOIR-7K3M', 24.5);
    assert.equal(ev1.valid, true);
    assert.equal(ev1.code_discount, 10);

    // After marking as used once (uses=1 >= max_uses=1), second validation is rejected
    saved.codes[0].uses = 1;
    crm.writeTenantPromos('demo', saved);
    const ev2 = crm.evaluatePromosForTenant('demo', 'AVOIR-7K3M', 24.5);
    assert.equal(ev2.valid, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
