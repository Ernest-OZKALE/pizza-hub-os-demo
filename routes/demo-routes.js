'use strict';

function resolveActiveDemoTenant(readTenants) {
  const tenants = typeof readTenants === 'function' ? readTenants() : [];
  if (!Array.isArray(tenants) || tenants.length === 0) return null;
  const explicitDemo = tenants.find((t) => t && t.environment === 'demo' && t.status === 'active');
  if (explicitDemo) return explicitDemo;
  const fallbackDefault = tenants.find(
    (t) => t && t.tenant_id === 'default' && t.status !== 'suspended' && t.environment !== 'production'
  );
  return fallbackDefault || null;
}

function pickQuickSampleItems(products) {
  const list = Array.isArray(products) ? products : [];
  const available = list.filter((p) => {
    if (!p || !p.id || !p.name) return false;
    if (String(p.stock_status || 'instock').toLowerCase() === 'outofstock') return false;
    const price = Number(p.price ?? p.regular_price ?? 0);
    return Number.isFinite(price) && price > 0;
  });
  if (available.length === 0) return [];

  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const catText = (p) => norm((Array.isArray(p.categories) ? p.categories.map((c) => c?.slug || c?.name || '').join(' ') : '') + ' ' + p.name);

  const picked = [];
  const usedIds = new Set();
  const tryPick = (regex) => {
    const found = available.find((p) => !usedIds.has(p.id) && regex.test(catText(p)));
    if (found) {
      usedIds.add(found.id);
      picked.push(found);
    }
  };

  tryPick(/pizza|margherita|reine|diavola|fromage/);
  tryPick(/burger|smash|chicken|tacos/);
  tryPick(/boisson|coca|eau|ice|oasis|soda|drink/);
  tryPick(/dessert|tiramisu|cookie|fondant|mousse|frites|side/);

  for (const p of available) {
    if (picked.length >= 4) break;
    if (!usedIds.has(p.id)) {
      usedIds.add(p.id);
      picked.push(p);
    }
  }

  return picked.slice(0, 4).map((p) => ({
    id: Number(p.id),
    name: String(p.name).slice(0, 80),
    price: Number(Number(p.price ?? p.regular_price ?? 0).toFixed(2)),
    category: Array.isArray(p.categories) && p.categories[0]?.name ? String(p.categories[0].name).slice(0, 40) : ''
  }));
}

function sanitizeDemoOrderSummary(o) {
  if (!o || typeof o !== 'object') return null;
  const meta = Array.isArray(o.meta_data) ? o.meta_data : [];
  const getMeta = (k) => {
    const found = meta.find((m) => m && m.key === k);
    return found ? String(found.value || '') : '';
  };
  const stage = String(o.kds_stage || getMeta('_kds_stage') || 'prep').toLowerCase();
  const lifecycle = String(o.lifecycle_status || getMeta('_lifecycle_status') || (stage === 'awaiting_payment' ? 'AWAITING_PAYMENT' : 'NEW')).toUpperCase();
  const payStatus = String(o.payment_status || getMeta('_payment_status') || (stage === 'awaiting_payment' ? 'unpaid' : 'paid')).toLowerCase();
  const items = Array.isArray(o.line_items) ? o.line_items : [];
  const itemsCount = items.reduce((acc, it) => acc + Math.max(1, Number(it?.quantity) || 1), 0);
  return {
    id: Number(o.id),
    number: String(o.number || o.id),
    kds_stage: stage,
    lifecycle_status: lifecycle,
    payment_status: payStatus,
    total: Number(Number(o.total || 0).toFixed(2)),
    items_count: itemsCount,
    service_mode: String(o.service_mode || getMeta('_service_mode') || 'Sur place').slice(0, 40),
    date_created: String(o.date_created || '')
  };
}

function registerDemoRoutes(app, deps) {
  const {
    createRateLimiter,
    readTenants,
    getTenantState,
    readTenantConfig,
    readTenantCatalog,
    buildDefaultDemoCatalog
  } = deps || {};

  const publicDemoLimiter = typeof createRateLimiter === 'function'
    ? createRateLimiter({ windowMs: 60 * 1000, max: 90, message: 'Trop de requêtes sur l\'environnement de démonstration. Réessayez dans une minute.' })
    : (_req, _res, next) => next();

  app.get('/api/saas/demo-bootstrap', publicDemoLimiter, (_req, res) => {
    const demoTenant = resolveActiveDemoTenant(readTenants);
    if (!demoTenant) {
      return res.status(503).json({ error: 'Environnement de démonstration momentanément indisponible.' });
    }

    const tid = demoTenant.tenant_id;
    const tidEnc = encodeURIComponent(tid);
    const st = typeof getTenantState === 'function' ? getTenantState(demoTenant) : null;
    const cfg = typeof readTenantConfig === 'function' ? readTenantConfig(demoTenant) : null;
    const pinRequired = Boolean(cfg?.modules?.posEnablePinLock);

    let products = [];
    if (typeof readTenantCatalog === 'function') {
      const cat = readTenantCatalog(tid);
      if (cat && Array.isArray(cat.products) && cat.products.length > 0) {
        products = cat.products;
      }
    }
    if (products.length === 0 && st && Array.isArray(st.demoCatalog) && st.demoCatalog.length > 0) {
      products = st.demoCatalog;
    }
    if (products.length === 0 && typeof buildDefaultDemoCatalog === 'function') {
      products = buildDefaultDemoCatalog();
    }

    const rawOrders = st && Array.isArray(st.demoOrders) ? st.demoOrders : [];
    const recentOrders = rawOrders
      .slice(0, 12)
      .map(sanitizeDemoOrderSummary)
      .filter((x) => x && Number.isFinite(x.id) && x.kds_stage !== 'cancelled')
      .slice(0, 8);

    const displayName = String(
      st?.defaultSettings?.name || demoTenant.name || 'Restaurant Démo Pizza Hub OS'
    ).slice(0, 80);

    return res.json({
      tenant_id: tid,
      restaurant_name: displayName,
      demo_role: 'pos',
      restricted_sandbox: true,
      pin_required: pinRequired,
      pin_hint: pinRequired ? '1234' : '',
      screens: {
        kiosk: `/kiosk.html?tenant=${tidEnc}`,
        pos: `/pos.html?tenant=${tidEnc}`,
        kds: `/kitchen.kds2.html?tenant=${tidEnc}`,
        pickup: `/pickup.html?tenant=${tidEnc}`,
        tv: `/tv-menu.html?tenant=${tidEnc}`,
        table: `/app.html?tenant=${tidEnc}&table=4`,
        track: `/track.html?tenant=${tidEnc}`
      },
      quick_sample_items: pickQuickSampleItems(products),
      recent_orders: recentOrders
    });
  });
}

module.exports = {
  registerDemoRoutes,
  resolveActiveDemoTenant,
  pickQuickSampleItems,
  sanitizeDemoOrderSummary
};
