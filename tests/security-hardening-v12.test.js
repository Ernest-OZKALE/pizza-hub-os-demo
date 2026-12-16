'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const store = require('../db/sqlite-store');
const { registerSaasBillingRoutes } = require('../routes/saas-billing-routes');

test('RLS Tenant-Scoped Store strictly isolates tenant A from tenant B', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-rls-'));
  store.getDb(path.join(tmpDir, 'rls.db'));

  const tenantA = store.createTenantScopedStore('resto-alpha');
  const tenantB = store.createTenantScopedStore('resto-beta');

  tenantA.setKV('secret_notes', { revenue: 12000, owner: 'Alice' });
  tenantB.setKV('secret_notes', { revenue: 99000, owner: 'Bob' });
  tenantA.saveOrderRuntime(501, { kds_stage: 'prep', payment_status: 'paid' });

  assert.deepEqual(tenantA.getKV('secret_notes'), { revenue: 12000, owner: 'Alice' });
  assert.deepEqual(tenantB.getKV('secret_notes'), { revenue: 99000, owner: 'Bob' });
  assert.equal(tenantB.getOrderRuntime(501), null, 'Tenant B ne doit jamais lire une commande de Tenant A');
  assert.throws(() => store.createTenantScopedStore('../etc/passwd'), /invalide/i);
});

test('Demo session enforces least privilege (role pos, never manager) in server.js', () => {
  const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  const idx = src.indexOf("app.post('/api/pos/session'");
  assert.ok(idx > 0);
  const block = src.slice(idx, idx + 2600);
  assert.match(block, /role:\s*'pos',\s*staffId:\s*'demo_pos'/);
  assert.equal(/role:\s*'manager',\s*staffId:\s*'demo_pos'/.test(block), false, 'Le mode démo ne doit jamais accorder le rôle manager');
});

test('SaaS checkout rejects XSS payloads and deduplicates double-click via Idempotency-Key', async () => {
  let createCalls = 0;
  const handlers = {};
  const fakeApp = {
    get: () => {},
    post: (p, ...fns) => { handlers[Array.isArray(p) ? p[0] : p] = fns[fns.length - 1]; }
  };

  registerSaasBillingRoutes(fakeApp, {
    saasBilling: {
      getSaasCatalog: () => ({}),
      calculateSaasBundleQuote: () => ({}),
      createSaasCheckoutSession: async () => {
        createCalls += 1;
        return { order_id: 'ORD_' + createCalls, checkout_url: 'https://checkout.stripe.com/test', quote: { monthly_ht: 89 } };
      }
    },
    StripeLib: null,
    createRateLimiter: () => (_req, _res, next) => next(),
    requireAdminSecret: (_req, _res, next) => next(),
    requireTenantOperator: () => (_req, _res, next) => next(),
    getPublicBaseUrl: () => 'https://pizza.nodecore.dev',
    readSaasLeads: () => [],
    writeSaasLeads: () => {},
    getSmtpConfig: () => ({ configured: false }),
    createSmtpTransporter: () => null,
    readTenants: () => [],
    writeTenants: () => {},
    normalizeTenantRecord: (t) => t,
    generateAutoTenantId: () => 't1',
    generateLicenseKey: () => 'PH-1',
    sqliteStore: {}
  });

  const checkout = handlers['/api/saas/checkout'];

  // 1. XSS rejected
  let xssStatus = 200;
  await checkout({ headers: {}, body: { restaurant_name: '<script>alert(1)</script>', email: 'a@b.fr' } }, {
    status(c) { xssStatus = c; return this; },
    json() { return this; }
  });
  assert.equal(xssStatus, 400);

  // 2. Double-click idempotency
  const req1 = { headers: { 'idempotency-key': 'idem-test-123' }, body: { restaurant_name: 'Pizza Roma', contact_name: 'Marc', email: 'marc@roma.fr' } };
  let out1 = null;
  let out2 = null;
  await checkout(req1, { status() { return this; }, json(p) { out1 = p; return this; } });
  await checkout(req1, { status() { return this; }, json(p) { out2 = p; return this; } });

  assert.equal(createCalls, 1, 'Un double-clic avec la même clé d\'idempotence ne doit créer qu\'une seule session');
  assert.equal(out1.order_id, 'ORD_1');
  assert.equal(out2.order_id, 'ORD_1');
  assert.equal(out2.idempotent_replay, true);
});

test('Compliance check: light-mode landing, custom 404, TV Studio, CNIL cookie banner & full legal page', () => {
  const landing = fs.readFileSync(path.join(ROOT, 'public', 'landing.html'), 'utf8');
  const legal = fs.readFileSync(path.join(ROOT, 'public', 'legal.html'), 'utf8');
  const notFound = fs.readFileSync(path.join(ROOT, 'public', '404.html'), 'utf8');
  const tvStudio = fs.readFileSync(path.join(ROOT, 'public', 'tv-studio.html'), 'utf8');
  const cookieJs = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'js', 'cookie-consent.js'), 'utf8');

  assert.equal(landing.includes('#111113'), false, 'La landing page ne doit pas utiliser de bande dark mode');
  assert.equal(landing.includes('2026'), true, 'Le copyright doit être à jour (2026)');
  assert.equal(landing.includes('slashed-zero'), true, 'Les chiffres/codes doivent utiliser slashed-zero');
  assert.equal(landing.includes('100svh') || landing.includes('82svh'), true, 'Les hauteurs doivent utiliser svh');
  assert.equal(landing.includes('hanging-punctuation'), true, 'Les guillemets doivent être suspendus');
  assert.equal(landing.includes('cookie-consent.js'), true);

  for (const sec of ['id="mentions"', 'id="confidentialite"', 'id="cgv"', 'id="remboursement"', 'id="cookies"']) {
    assert.equal(legal.includes(sec), true, `Section légale manquante: ${sec}`);
  }
  assert.equal(cookieJs.includes('Tout refuser'), true);
  assert.equal(cookieJs.includes('Tout accepter'), true);
  assert.equal(notFound.includes('404'), true);
  assert.equal(tvStudio.includes('diner-damier'), true);
  assert.equal(tvStudio.includes('fresh-desserts'), true);
});

test('Local IP Lock & Universal Screen Pairing block leaked URLs from external devices', () => {
  const deviceAuth = require('../services/device-auth');
  const tid = 'prod-local-guard';

  // 1. Activer verrou IP locale + appairage obligatoire Borne/TV/Retrait
  deviceAuth.updateLocalLockConfig(tid, {
    local_lock_enabled: true,
    require_screen_pairing: true,
    allowed_ips: ['82.64.10.20']
  });

  // Un tiers depuis l'extérieur qui a récupéré le lien est bloqué sur tous les écrans
  for (const role of ['pos', 'kds', 'kiosk', 'tv', 'pickup']) {
    const ext = deviceAuth.checkLocalAccess(tid, '185.12.44.99', { screenRole: role, session: null });
    assert.equal(ext.allowed, false, `Un tiers externe ne doit jamais ouvrir ${role}`);
    assert.equal(ext.reason, 'ip_blocked');
  }

  // Même sur l'IP locale du restaurant, un appareil non appairé est bloqué sur Borne / TV / Retrait
  const unpairedTv = deviceAuth.checkLocalAccess(tid, '82.64.10.20', { screenRole: 'tv', session: null });
  assert.equal(unpairedTv.allowed, false);
  assert.equal(unpairedTv.reason, 'pairing_required');

  // Appairage 1-clic depuis WordPress -> autorisé
  const cred = deviceAuth.createPairingCode(tid, { role: 'tv', label: 'TV Comptoir' });
  const consumed = deviceAuth.consumePairingCredential(tid, { token: cred.token, expectedRole: 'tv' });
  assert.ok(consumed);
  const sess = deviceAuth.buildDeviceSessionClaims(tid, { role: consumed.role, staffId: 'paired_tv', name: 'TV Comptoir' });
  assert.equal(deviceAuth.checkLocalAccess(tid, '82.64.10.20', { screenRole: 'tv', session: sess }).allowed, true);

  // Révocation instantanée depuis WordPress -> immédiatement rebloqué
  deviceAuth.revokeDeviceSessions(tid, 'all');
  assert.equal(deviceAuth.checkLocalAccess(tid, '82.64.10.20', { screenRole: 'tv', session: sess }).allowed, false);

  // Vérifier que server.js déclare les routes protégées AVANT express.static
  const srv = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.ok(srv.indexOf("enforceLocalScreenProtection('kiosk')") < srv.indexOf('app.use(express.static('));
});

