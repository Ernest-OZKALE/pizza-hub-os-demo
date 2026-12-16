'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const {
  registerDemoRoutes,
  resolveActiveDemoTenant,
  pickQuickSampleItems,
  sanitizeDemoOrderSummary
} = require('../routes/demo-routes');

test('Demo bootstrap strictly isolates demo tenant and never leaks secrets or PII', () => {
  const prodTenant = {
    tenant_id: 'prod-alpha',
    name: 'Restaurant Production',
    environment: 'production',
    status: 'active',
    license_key: 'PH-SECRET-PROD-KEY',
    wc_secret: 'cs_super_secret_prod',
    contact_email: 'owner@prod.example'
  };
  const demoTenant = {
    tenant_id: 'demo-sandbox',
    name: 'Pizza Hub Démo',
    environment: 'demo',
    status: 'active',
    license_key: 'PH-SECRET-DEMO-KEY',
    wc_secret: 'cs_super_secret_demo',
    contact_email: 'demo@internal.example'
  };

  assert.equal(resolveActiveDemoTenant(() => [prodTenant]), null);
  assert.equal(resolveActiveDemoTenant(() => [prodTenant, demoTenant]).tenant_id, 'demo-sandbox');

  const handlers = {};
  const fakeApp = {
    get: (p, ...fns) => { handlers[`GET ${p}`] = fns[fns.length - 1]; }
  };

  registerDemoRoutes(fakeApp, {
    readTenants: () => [prodTenant, demoTenant],
    getTenantState: () => ({
      defaultSettings: { name: 'Pizzeria Démo' },
      demoOrders: [
        {
          id: 1042,
          number: '1042',
          kds_stage: 'awaiting_payment',
          total: '26.40',
          billing: { email: 'alice@private.test', phone: '0600000000', address_1: '10 rue Privée' },
          line_items: [{ product_id: 1, name: 'Margherita', quantity: 2 }]
        }
      ]
    }),
    readTenantConfig: () => ({ modules: { posEnablePinLock: false } }),
    readTenantCatalog: () => ({
      products: [
        { id: 10, name: 'Pizza Margherita', price: '12.50', stock_status: 'instock', categories: [{ slug: 'pizzas', name: 'Pizzas' }] },
        { id: 11, name: 'Pizza Rupture', price: '14.00', stock_status: 'outofstock', categories: [{ slug: 'pizzas', name: 'Pizzas' }] },
        { id: 12, name: 'Coca-Cola 33cl', price: '3.00', stock_status: 'instock', categories: [{ slug: 'boissons', name: 'Boissons' }] }
      ]
    })
  });

  let statusCode = 200;
  let body = null;
  handlers['GET /api/saas/demo-bootstrap']({}, {
    status(c) { statusCode = c; return this; },
    json(payload) { body = payload; return this; }
  });

  assert.equal(statusCode, 200);
  assert.equal(body.tenant_id, 'demo-sandbox');
  assert.equal(body.pin_required, false);
  assert.equal(body.pin_hint, '');
  assert.equal(body.screens.kiosk, '/kiosk.html?tenant=demo-sandbox');
  assert.equal(body.screens.pos, '/pos.html?tenant=demo-sandbox');
  assert.equal(body.screens.kds, '/kitchen.kds2.html?tenant=demo-sandbox');
  assert.equal(body.screens.pickup, '/pickup.html?tenant=demo-sandbox');
  assert.equal(body.quick_sample_items.length, 2);
  assert.equal(body.quick_sample_items.some((p) => p.id === 11), false);

  const rawJson = JSON.stringify(body);
  assert.equal(rawJson.includes('PH-SECRET'), false, 'Aucune clé de licence ne doit fuiter');
  assert.equal(rawJson.includes('cs_super_secret'), false, 'Aucun secret WooCommerce ne doit fuiter');
  assert.equal(rawJson.includes('alice@private.test'), false, 'Aucun email client ne doit fuiter');
  assert.equal(rawJson.includes('0600000000'), false, 'Aucun téléphone client ne doit fuiter');
  assert.equal(rawJson.includes('10 rue Privée'), false, 'Aucune adresse client ne doit fuiter');
});

test('Demo bootstrap returns 503 when only production tenants exist', () => {
  const handlers = {};
  const fakeApp = {
    get: (p, ...fns) => { handlers[`GET ${p}`] = fns[fns.length - 1]; }
  };
  registerDemoRoutes(fakeApp, {
    readTenants: () => [{ tenant_id: 'prod-only', environment: 'production', status: 'active' }]
  });

  let statusCode = 200;
  let body = null;
  handlers['GET /api/saas/demo-bootstrap']({}, {
    status(c) { statusCode = c; return this; },
    json(payload) { body = payload; return this; }
  });

  assert.equal(statusCode, 503);
  assert.ok(body && body.error);
});

test('pickQuickSampleItems and sanitizeDemoOrderSummary handle edge cases cleanly', () => {
  assert.deepEqual(pickQuickSampleItems([]), []);
  assert.equal(sanitizeDemoOrderSummary(null), null);
  const summary = sanitizeDemoOrderSummary({ id: 77, total: '19.50', line_items: [{ quantity: 2 }, { quantity: 1 }] });
  assert.equal(summary.id, 77);
  assert.equal(summary.items_count, 3);
  assert.equal(summary.total, 19.5);
});

test('Landing & Guided Demo adhere to strict editorial anti-slop rules and CSP hygiene', () => {
  const files = [
    'public/landing.html',
    'public/demo.html',
    'public/assets/js/landing-app.js',
    'public/assets/js/demo-app.js'
  ];

  for (const rel of files) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    // Zero em dash in rendered copy (allow regex cleanup in JS)
    const strippedForDash = content.replace(/\\s\*—\\s\*/g, '');
    assert.equal(strippedForDash.includes('—'), false, `${rel} ne doit pas contenir de tiret cadratin`);
    assert.equal(/[→←]|&rarr;|&larr;/.test(content), false, `${rel} ne doit pas contenir de flèche décorative`);
    assert.equal(/[•]|&bull;/.test(content), false, `${rel} ne doit pas contenir de séparateur puce`);
    assert.equal(/[✨🚀🎨🛡️]/.test(content), false, `${rel} ne doit pas contenir d'emoji décoratif`);
    assert.equal(/\bborder-l-4\b|\bblur-3xl\b|Instrument Serif/.test(content), false, `${rel} contient un motif visuel interdit`);
    assert.equal(/\b(simple|simplement|vrai|vraiment|v[ée]ritable|v[ée]ritablement)\b/i.test(content), false, `${rel} contient un mot banni`);
  }
});
