'use strict';

/**
 * Pizza Hub OS — Routes Configuration Tenant, Thème V8, Catalogue, Produits, Recettes & Statut Service.
 * Conserve SEC-040 (requireTenantOperator('manager') sur POST /api/tenant/theme et POST /api/tenant/config).
 */

let axiosPkg = null;
try { axiosPkg = require('axios'); } catch (e) {}

function registerTenantCatalogConfigRoutes(app, deps = {}) {
  const axios = deps.axios || axiosPkg;
  const pass = (_req, _res, next) => next();
  const requireTenantOperator = typeof deps.requireTenantOperator === 'function' ? deps.requireTenantOperator : () => pass;
  const {
    requireValidLicense = pass,
    licenseVerifyLimiter = pass,
    readTenantRecipes = () => ({ updated_at: null, recipes: {} }),
    writeTenantRecipes = () => ({ updated_at: null, recipes: {} }),
    normalizeRecipeEntry = (x) => x,
    normalizeText = (s) => String(s || ''),
    checkTenantLicense = () => ({ ok: true }),
    getConnectedScreenCount = () => 0,
    readTenantService = () => ({}),
    writeTenantService = () => ({}),
    computeAvailableSlots = () => [],
    readTenantTheme = () => ({}),
    writeTenantTheme = () => ({}),
    readTenantConfig = () => ({}),
    writeTenantConfig = () => ({}),
    writeTenantCatalog = () => ({ products: [], categories: [] }),
    resolveTenantProductsList = async () => ({ products: [], categories: [], source: 'demo' }),
    hasTenantOperatorOrLicense = () => false,
    buildDefaultTrialSettings = () => ({}),
    emitToTenant = () => {}
  } = deps;

  app.get('/api/recipes', requireTenantOperator({ roles: ['manager', 'pos', 'kds'] }), (req, res) => {
    const data = readTenantRecipes(req.tenant.tenant_id);
    res.json({
      tenant_id: req.tenant.tenant_id,
      updated_at: data.updated_at,
      count: Object.keys(data.recipes || {}).length,
      recipes: data.recipes || {}
    });
  });

  app.post('/api/recipes', requireValidLicense, (req, res) => {
    try {
      const tid = req.tenant.tenant_id;
      const body = req.body || {};
      const mode = String(body.mode || (body.recipe ? 'merge' : 'replace')).toLowerCase();
      const current = readTenantRecipes(tid);
      const nextMap = mode === 'merge' ? { ...(current.recipes || {}) } : {};

      if (body.recipe && typeof body.recipe === 'object') {
        const norm = normalizeRecipeEntry(body.recipe);
        if (!norm) {
          return res.status(400).json({ error: 'Fiche recette invalide (product_id ou name requis).' });
        }
        const key = norm.product_id > 0 ? String(norm.product_id) : normalizeText(norm.name);
        if (norm.ingredients.length === 0 && !norm.tip && !norm.station) {
          delete nextMap[key];
        } else {
          nextMap[key] = norm;
        }
      } else if (Array.isArray(body.recipes)) {
        body.recipes.forEach((entry) => {
          const norm = normalizeRecipeEntry(entry);
          if (norm) {
            const key = norm.product_id > 0 ? String(norm.product_id) : normalizeText(norm.name);
            nextMap[key] = norm;
          }
        });
      } else if (body.recipes && typeof body.recipes === 'object') {
        Object.entries(body.recipes).forEach(([k, entry]) => {
          const norm = normalizeRecipeEntry(entry, k);
          if (norm) {
            const key = norm.product_id > 0 ? String(norm.product_id) : String(k);
            if (mode === 'merge' && norm.ingredients.length === 0 && !norm.tip && !norm.station) {
              delete nextMap[key];
            } else {
              nextMap[key] = norm;
            }
          }
        });
      } else {
        return res.status(400).json({ error: 'Champ recipes (objet ou tableau) ou recipe requis.' });
      }

      const saved = writeTenantRecipes(tid, nextMap);
      const count = Object.keys(saved.recipes || {}).length;
      console.log(`📖 [${tid}] Fiches recettes synchronisées (${count} fiches, mode=${mode})`);
      emitToTenant(tid, 'recipes_updated', {
        tenant_id: tid,
        updated_at: saved.updated_at,
        count,
        recipes: saved.recipes
      });
      return res.json({
        success: true,
        tenant_id: tid,
        updated_at: saved.updated_at,
        count,
        recipes: saved.recipes
      });
    } catch (err) {
      console.error('[POST /api/recipes] Erreur:', err.message);
      return res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/license/verify', licenseVerifyLimiter, (req, res) => {
    res.json({
      valid: true,
      tenant_id: req.tenant.tenant_id,
      name: req.tenant.name,
      plan: req.tenant.plan,
      status: req.tenant.status,
      expires_at: req.tenant.expires_at,
      modules: req.tenant.modules,
      max_screens: req.tenant.max_screens,
      connected_screens: getConnectedScreenCount(req.tenant.tenant_id)
    });
  });


  app.get(['/api/service', '/api/service/slots'], async (req, res) => {
    const tid = req.tenant.tenant_id;
    const svc = readTenantService(tid);
    const counts = {};
    try {
      const { data } = await req.tenantState.wcApi.get('/orders?status=processing&per_page=50');
      if (Array.isArray(data)) {
        data.forEach((o) => {
          const meta = (o.meta_data || []).find((m) => m && (m.key === '_scheduled_slot' || m.key === 'Créneau'));
          const lbl = meta ? String(meta.value || '').trim() : '';
          if (lbl && lbl !== 'ASAP') counts[lbl] = (counts[lbl] || 0) + 1;
        });
      }
    } catch (e) {}
    res.json({
      tenant_id: tid,
      ...svc,
      slots: computeAvailableSlots(tid, counts)
    });
  });


  app.get('/api/tenant/theme', (req, res) => {
    const cfg = readTenantTheme(req.tenant);
    res.json({ tenant_id: req.tenant.tenant_id, ...cfg });
  });

  app.post('/api/tenant/theme', requireTenantOperator('manager'), (req, res) => {
    const saved = writeTenantTheme(req.tenant, req.body || {});
    emitToTenant(req.tenant.tenant_id, 'theme_updated', saved);
    res.json({ success: true, tenant_id: req.tenant.tenant_id, ...saved });
  });


  const { KIOSK_STUDIO_PRESETS } = require('../services/kiosk-studio-presets');

  app.get('/api/kiosk/presets', (_req, res) => {
    res.json({ presets: KIOSK_STUDIO_PRESETS });
  });

  app.get('/api/kiosk/runtime-config', (req, res) => {
    const cfg = readTenantConfig(req.tenant);
    res.json({
      tenant_id: req.tenant.tenant_id,
      updatedAt: cfg.updatedAt,
      modules: cfg.modules,
      design: cfg.design
    });
  });

  app.post('/api/kiosk/reload', requireTenantOperator('manager'), (req, res) => {
    emitToTenant(req.tenant.tenant_id, 'kiosk:reload', {
      at: new Date().toISOString(),
      reason: 'manual_studio_reload'
    });
    res.json({ ok: true, tenant_id: req.tenant.tenant_id });
  });

  app.get('/api/tenant/config', (req, res) => {
    const cfg = readTenantConfig(req.tenant);
    res.json({ tenant_id: req.tenant.tenant_id, ...cfg });
  });

  app.post('/api/tenant/config', requireTenantOperator('manager'), (req, res) => {
    const saved = writeTenantConfig(req.tenant, req.body || {});
    if (req.body?.design) {
      writeTenantTheme(req.tenant, {
        themeId: saved.design.themeId,
        brandName: saved.design.brandName,
        tagline: saved.design.tagline,
        logoUrl: saved.design.logoUrl,
        primaryColorOverride: saved.design.primaryColorOverride,
        secondaryColorOverride: saved.design.secondaryColorOverride
      });
    }
    emitToTenant(req.tenant.tenant_id, 'config:updated', saved);
    res.json({ success: true, ...saved });
  });


  app.get('/api/tenant/health', requireTenantOperator(), (req, res) => {
    const st = req.tenantState || {};
    res.json({
      ok: !st.lastWcSyncError,
      tenant_id: req.tenant.tenant_id,
      wc_configured: Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret),
      wc_sync_error: st.lastWcSyncError || null
    });
  });

  // Calcul Multi-TVA Restauration France (5,5 % / 10 % / 20 %)

  app.post('/api/service', requireTenantOperator(), (req, res) => {
    const tenant = req.tenant;
    const check = checkTenantLicense(tenant);
    if (!tenant || !check.ok) {
      return res.status(402).json({ error: check?.message || 'Licence invalide', code: 'LICENSE_BLOCKED' });
    }
    const providedKey = String(req.headers['x-license-key'] || '').trim();
    const appMod = String(req.headers['x-app-module'] || req.query?.module || '').toLowerCase();
    const keyValid = providedKey && providedKey === String(tenant.license_key || '').trim();
    if (!keyValid && appMod !== 'kds' && appMod !== 'pos') {
      return res.status(402).json({ error: 'Clé de licence requise ou action réservée KDS/Admin.', code: 'LICENSE_KEY_REQUIRED' });
    }

    const tid = tenant.tenant_id;
    const cur = readTenantService(tid);
    const body = req.body || {};
    const next = { ...body };
    if (body.delta_minutes !== undefined) {
      next.prep_time_minutes = cur.prep_time_minutes + (parseInt(body.delta_minutes, 10) || 0);
    }
    const saved = writeTenantService(tid, next);
    const payload = { tenant_id: tid, ...saved, slots: computeAvailableSlots(tid) };
    emitToTenant(tid, 'service_status_updated', payload);
    emitToTenant(tid, 'store_status_changed', { status: saved.orders_paused ? 'paused' : 'active', message: saved.pause_message });
    return res.json({ success: true, ...payload });
  });


  app.post('/api/catalog/sync', requireTenantOperator(), (req, res) => {
    const body = req.body || {};
    const products = Array.isArray(body.products) ? body.products : [];
    const categories = Array.isArray(body.categories) ? body.categories : [];
    if (!products.length) {
      return res.status(400).json({ error: 'Catalogue vide (products requis).' });
    }
    const saved = writeTenantCatalog(req.tenant.tenant_id, { categories, products });
    req.tenantState.syncedCatalog = saved;
    emitToTenant(req.tenant.tenant_id, 'catalog_updated', { count: saved.products.length, updated_at: saved.updated_at });
    res.json({ success: true, tenant_id: req.tenant.tenant_id, count: saved.products.length, categories_count: saved.categories.length });
  });


  app.get('/api/catalog', async (req, res) => {
    try {
      const resolved = await resolveTenantProductsList(req);
      res.json({
        tenant_id: req.tenant.tenant_id,
        source: resolved.source,
        count: resolved.products.length,
        categories: resolved.categories,
        products: resolved.products
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/products', async (req, res) => {
    try {
      const resolved = await resolveTenantProductsList(req);
      res.json(resolved.products);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });


  app.get('/api/settings', async (req, res) => {
    const isOp = hasTenantOperatorOrLicense(req, req.tenant);
    const tCfg = readTenantConfig(req.tenant) || { modules: {}, design: {} };
    const cfgReviewUrl = String(tCfg.design?.googleReviewUrl || tCfg.modules?.googleReviewUrl || '').trim();
    const cfgEnableReview = tCfg.modules?.enableGoogleReviewBoost !== false;
    const cfgIncentive = String(tCfg.modules?.googleReviewIncentiveText || 'Votre avis 5★ aide énormément notre équipe !');
    const filterSettings = (raw) => {
      const copy = raw && typeof raw === 'object' ? { ...raw } : {};
      if (!isOp) {
        delete copy.hardware;
        delete copy.notifications;
      }
      const branding = copy.branding && typeof copy.branding === 'object' ? { ...copy.branding } : {};
      const finalReviewUrl = String(branding.google_review_url || copy.google_review_url || cfgReviewUrl || '').trim();
      if (finalReviewUrl && cfgEnableReview) {
        branding.google_review_url = finalReviewUrl;
        branding.google_review_incentive = cfgIncentive;
        copy.google_review_url = finalReviewUrl;
        copy.google_review_incentive = cfgIncentive;
      }
      copy.branding = branding;
      return copy;
    };
    try {
      if (!req.tenant?.wp_url) {
        if (!req.tenantState.defaultSettings) {
          req.tenantState.defaultSettings = buildDefaultTrialSettings(req.tenant);
        }
        return res.json(filterSettings(req.tenantState.defaultSettings));
      }
      const response = await axios.get(`${req.tenant.wp_url}/wp-json/pizza-hub/v1/settings`, {
        headers: isOp && req.tenant.license_key ? { 'x-license-key': req.tenant.license_key } : {},
        timeout: 5000
      });
      res.json(filterSettings(response.data));
    } catch (error) {
      if (req.tenant?.plan === 'trial' || !req.tenant?.wp_url) {
        return res.json(filterSettings(req.tenantState.defaultSettings || buildDefaultTrialSettings(req.tenant)));
      }
      res.status(500).json({ error: 'Erreur configuration' });
    }
  });

  app.post('/api/settings-updated', requireTenantOperator({ roles: ['manager', 'pos'] }), async (req, res) => {
    try {
      const response = await axios.get(`${req.tenant.wp_url}/wp-json/pizza-hub/v1/settings`, {
        headers: { 'x-license-key': req.tenant.license_key || '' },
        timeout: 5000
      });
      const fullData = response.data && typeof response.data === 'object' ? { ...response.data } : {};
      const safePublic = { ...fullData };
      delete safePublic.hardware;
      delete safePublic.notifications;
      io.to(`tenant:${req.tenant.tenant_id}:ops`).emit('settings_updated', fullData);
      io.to(`tenant:${req.tenant.tenant_id}:public`).emit('settings_updated', safePublic);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
}

module.exports = { registerTenantCatalogConfigRoutes };
