'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { registerModularRoutes } = require('../routes');

test('Chantier 6 — Modular routes/ register all expected SaaS, Reseller, Cockpit & Health endpoints', () => {
  const registered = [];
  const makeRegistrar = (method) => (routePath) => {
    const paths = Array.isArray(routePath) ? routePath : [routePath];
    paths.forEach((p) => registered.push(`${method} ${p}`));
  };
  const fakeApp = {
    get: makeRegistrar('GET'),
    post: makeRegistrar('POST'),
    patch: makeRegistrar('PATCH'),
    delete: makeRegistrar('DELETE')
  };
  const noop = () => {};
  const fakeMw = () => noop;

  registerModularRoutes(fakeApp, {
    saasBilling: {},
    resellerPortal: {},
    sqliteStore: {},
    backupManager: {},
    watchdog: {},
    StripeLib: null,
    createRateLimiter: () => noop,
    requireAdminSecret: noop,
    requireTenantOperator: fakeMw,
    ensureSqliteBoot: noop,
    getPublicBaseUrl: () => 'https://pizzahub.nodecore.dev',
    readTenants: () => [],
    writeTenants: noop,
    normalizeTenantRecord: (t) => t,
    generateAutoTenantId: () => 'demo-1',
    generateLicenseKey: () => 'PH-0000-0000',
    readSaasLeads: () => [],
    writeSaasLeads: noop,
    tenantStates: {},
    getSmtpConfig: () => ({ configured: false, from: '' }),
    createSmtpTransporter: () => null
  });

  const required = [
    'GET /api/saas/catalog',
    'GET /api/saas/demo-bootstrap',
    'POST /api/saas/quote',
    'POST /api/saas/checkout',
    'POST /api/saas/partners/apply',
    'POST /api/saas/stripe/webhook',
    'GET /api/tenant/billing-status',
    'POST /api/tenant/billing-portal',
    'POST /admin/billing/run-lifecycle',
    'POST /api/reseller/login',
    'GET /api/reseller/me',
    'GET /api/reseller/tenants',
    'POST /api/reseller/tenants',
    'PATCH /api/reseller/tenants/:tenantId',
    'GET /admin/resellers',
    'POST /admin/resellers',
    'GET /admin/hub/overview',
    'PATCH /admin/hub/tenants/:tenantId',
    'POST /admin/hub/sites',
    'DELETE /admin/hub/sites/:id',
    'POST /admin/hub/ping',
    'GET /admin/health/overview',
    'POST /admin/backups/run',
    'GET /admin/tenants',
    'POST /admin/tenants',
    'POST /api/trials/auto',
    'POST /api/payments/create-intent',
    'POST /api/payments/webhook',
    'POST /api/staff/verify',
    'POST /api/promos/validate',
    'POST /api/loyalty/earn',
    'POST /api/loyalty/redeem',
    'GET /api/pos/cash-drawer',
    'POST /api/pos/reports/z',
    'POST /api/pos/table-bills/:id/pay',
    'GET /api/pos/daily-z',
    'GET /api/tenant/config',
    'POST /api/tenant/config',
    'GET /api/products',
    'POST /api/orders',
    'PATCH /api/orders/:id/stage',
    'POST /api/orders/:id/cancel'
  ];

  for (const r of required) {
    assert.ok(registered.includes(r), `Missing modular route: ${r}`);
  }
  assert.ok(registered.length >= 100, `Expected >= 100 modular routes, got ${registered.length}`);
});
