'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-eco360-'));
const store = require('../db/sqlite-store');
store.getDb(path.join(tmpDir, 'eco360.db'));

const buzzerService = require('../services/buzzer-service');
const openingChecklist = require('../services/opening-checklist');
const saasBilling = require('../services/saas-billing');
const printBridge = require('../print-bridge/bridge');
const { registerOrdersKdsRoutes } = require('../routes/orders-kds-routes');
const { registerOpeningChecklistRoutes } = require('../routes/opening-checklist-routes');

function createMockApp() {
  const routes = new Map();
  const reg = (method, p, handlers) => {
    const list = Array.isArray(p) ? p : [p];
    for (const item of list) routes.set(`${method} ${item}`, handlers);
  };
  return {
    routes,
    get: (p, ...h) => reg('GET', p, h),
    post: (p, ...h) => reg('POST', p, h),
    patch: (p, ...h) => reg('PATCH', p, h),
    delete: (p, ...h) => reg('DELETE', p, h)
  };
}

async function runChain(handlers, req) {
  let statusCode = 200;
  let jsonBody = null;
  const res = {
    status(c) { statusCode = c; return this; },
    json(b) { jsonBody = b; return this; }
  };
  let idx = 0;
  const next = async () => {
    const fn = handlers[idx++];
    if (fn) await fn(req, res, next);
  };
  await next();
  return { statusCode, body: jsonBody };
}

test('Buzzer Service — sanitizes puck numbers, blocks non-HTTPS review URLs, and suggests next free buzzer', () => {
  assert.equal(buzzerService.sanitizeBuzzerNumber('Bipeur #14'), '14');
  assert.equal(buzzerService.sanitizeBuzzerNumber('  #07A '), '07A');
  assert.equal(buzzerService.sanitizeGoogleReviewUrl('javascript:alert(1)'), '');
  assert.equal(buzzerService.sanitizeGoogleReviewUrl('http://127.0.0.1/review'), '');
  assert.equal(buzzerService.sanitizeGoogleReviewUrl('https://g.page/r/CTest123/review'), 'https://g.page/r/CTest123/review');

  const orders = [
    { id: 101, status: 'processing', kds_stage: 'prep', bipper_number: '1' },
    { id: 102, status: 'processing', kds_stage: 'ready', bipper_number: '2' },
    { id: 103, status: 'completed', kds_stage: 'completed', bipper_number: '3' }
  ];
  const inUse = buzzerService.listActiveBuzzersInUse(orders, null);
  assert.deepEqual(inUse, ['1', '2']);
  assert.equal(buzzerService.suggestNextFreeBuzzer(orders, null, 24), '3');
});

test('Orders Buzzer & Google Review Track — rings buzzer in real time and exposes buzzer + Google 5★ URL on /track', async () => {
  const app = createMockApp();
  const emitted = [];
  const runtimeMap = new Map();
  const getOrderRuntimeMeta = (_st, oid) => {
    const k = Number(oid);
    if (!runtimeMap.has(k)) runtimeMap.set(k, { revision: 1 });
    return runtimeMap.get(k);
  };
  const tenantState = {
    orderStages: new Map([[501, 'ready']]),
    orderRuntimeMeta: runtimeMap,
    demoOrders: [
      { id: 501, number: '501', status: 'processing', total: '24.50', bipper_number: '12', line_items: [{ name: 'Regina', quantity: 1, total: '12.50' }] }
    ]
  };

  registerOrdersKdsRoutes(app, {
    getOrderRuntimeMeta,
    resolveOrderStage: (_st, o) => tenantState.orderStages.get(o.id) || 'prep',
    deriveOrderLifecycleStatus: () => 'READY',
    deriveOrderPaymentStatus: () => 'paid',
    deriveOrderChannel: () => 'Borne',
    computeDynamicEta: () => ({ eta_minutes: 0, queue_ahead: 0, active_kds_orders: 0 }),
    extractKdsOptionsFromItem: () => ({ removals: [], extras: [] }),
    readTenantConfig: () => ({
      modules: { enableGoogleReviewBoost: true, googleReviewIncentiveText: 'Merci pour vos 5 étoiles !' },
      design: { googleReviewUrl: 'https://g.page/r/CPizzaHub/review' }
    }),
    emitToTenant: (tid, evt, payload) => emitted.push({ tid, evt, payload })
  });

  const ringHandlers = app.routes.get('POST /api/orders/:id/ring-buzzer');
  const ringRes = await runChain(ringHandlers, {
    params: { id: '501' },
    body: {},
    tenant: { tenant_id: 'resto-a' },
    tenantState,
    staffSession: { name: 'Chef Marco', role: 'kds' }
  });
  assert.equal(ringRes.statusCode, 200);
  assert.equal(ringRes.body.bipper_number, '12');
  assert.equal(ringRes.body.ring_count, 1);
  assert.equal(emitted.some((e) => e.evt === 'buzzer:ring' && e.payload.bipper_number === '12'), true);

  const trackHandlers = app.routes.get('GET /api/orders/:id/track');
  const trackRes = await runChain(trackHandlers, {
    params: { id: '501' },
    tenant: { tenant_id: 'resto-a' },
    tenantState
  });
  assert.equal(trackRes.statusCode, 200);
  assert.equal(trackRes.body.bipper_number, '12');
  assert.equal(trackRes.body.buzzer_ring_count, 1);
  assert.equal(trackRes.body.google_review_url, 'https://g.page/r/CPizzaHub/review');
});

test('Opening Checklist 360° — persists progress per tenant without cross-tenant leakage & creates pack lead', async () => {
  const app = createMockApp();
  const leads = [];
  registerOpeningChecklistRoutes(app, {
    sqliteStore: store,
    saasBilling,
    readSaasLeads: () => leads,
    writeSaasLeads: (next) => { leads.length = 0; leads.push(...next); }
  });

  const postH = app.routes.get('POST /api/tenant/opening-checklist');
  const getH = app.routes.get('GET /api/tenant/opening-checklist');
  const reqPackH = app.routes.get('POST /api/tenant/opening-checklist/request-pack');

  const saveA = await runChain(postH, {
    tenant: { tenant_id: 'tenant-alpha', name: 'Alpha Pizza' },
    body: { toggle_id: 'cctv_cameras', done: true }
  });
  assert.equal(saveA.statusCode, 200);
  assert.equal(saveA.body.summary.done_count, 1);

  const readB = await runChain(getH, {
    tenant: { tenant_id: 'tenant-beta', name: 'Beta Burger' }
  });
  assert.equal(readB.body.summary.done_count, 0, 'Isolation stricte inter-tenants sur la checklist');
  assert.equal(readB.body.catalog_packs.length, 14, 'Les 14 packs hybrides doivent être exposés');

  const leadRes = await runChain(reqPackH, {
    tenant: { tenant_id: 'tenant-alpha', name: 'Alpha Pizza', owner_email: 'contact@alpha.fr' },
    staffSession: { name: 'Ernest' },
    body: { pack_id: 'cctv_pack', preferred_mode: 'lease', contact_phone: '0601020304', message: '4 caméras salle + caisse' }
  });
  assert.equal(leadRes.statusCode, 200);
  assert.equal(leads.length, 1);
  assert.match(leads[0].city, /Vidéoprotection IP Pro/);
});

test('SaaS Hybrid Catalog 14 Packs & Print Bridge ESC/POS — merges new packs & prints Buzzer + Google Review QR', () => {
  // Simuler un ancien catalogue SQLite à 2 entrées avec prix modifié
  store.dbSaveSaasCatalog({
    currency: 'EUR',
    vat_rate: 20,
    trial_days: 14,
    subscription: { monthly_24m_ht: 89 },
    setup: { fee_ht: 290 },
    hardware: [
      { id: 'kiosk_27', name: 'Borne Custom', category: 'borne', supplier_cost_ht: 1200, buy_price_ht: 1990, lease_12m_ht: 139, lease_24m_ht: 95, lease_36m_ht: 69, max_qty: 10 }
    ]
  });

  const cat = saasBilling.getSaasCatalog();
  assert.equal(cat.hardware.length, 14, 'getSaasCatalog doit fusionner les nouvelles références sans perdre les anciennes');
  const kiosk = cat.hardware.find((h) => h.id === 'kiosk_27');
  assert.equal(kiosk.buy_price_ht, 1990, 'Le prix personnalisé existant doit être préservé');
  assert.equal(kiosk.category, 'caisse_salle');

  const quoteLease = saasBilling.calculateSaasBundleQuote({
    commitment_months: 24,
    hardware_mode: 'lease',
    hardware_quantities: { cctv_pack: 1, buzzer_pack: 1, brand_print_pack: 1 }
  });
  assert.equal(quoteLease.hardware_monthly_lease_ht, 59 + 15 + 25);
  assert.equal(quoteLease.hardware_upfront_ht, 0);

  const quoteBuy = saasBilling.calculateSaasBundleQuote({
    commitment_months: 12,
    hardware_mode: 'buy',
    hardware_quantities: { cctv_pack: 1, social_media_pack: 1 }
  });
  assert.equal(quoteBuy.hardware_upfront_ht, 1190 + 390);

  const escpos = printBridge.buildEscPosPayload({
    brand_name: 'Pizza Hub',
    order_id: 1042,
    buzzer_number: '18',
    total: 22.9,
    track_url: 'https://pizza.nodecore.dev/track.html?order=1042',
    google_review_url: 'https://g.page/r/CPizzaHub/review',
    items: [{ qty: 1, name: 'Margherita', total: 12.9 }]
  });
  const ascii = escpos.toString('latin1');
  assert.match(ascii, /BIPEUR #18/);
  assert.match(ascii, /5 etoiles sur Google/);
  assert.match(ascii, /https:\/\/g\.page\/r\/CPizzaHub\/review/);
});
