'use strict';

const crypto = require('crypto');
const { buildTenantScreenLinks } = require('./reseller-routes');
const { validatePublicHttpUrl } = require('../services/url-guard');

function registerHubCockpitRoutes(app, deps) {
  const {
    sqliteStore,
    requireAdminSecret,
    ensureSqliteBoot,
    getPublicBaseUrl,
    readTenants,
    writeTenants,
    normalizeTenantRecord
  } = deps;

  function readHubCustomSites() {
    ensureSqliteBoot();
    const list = sqliteStore.dbGetKV('hub_custom_sites', 'system', null);
    return Array.isArray(list) ? list : [];
  }

  function writeHubCustomSites(list) {
    ensureSqliteBoot();
    const clean = Array.isArray(list) ? list.slice(0, 100) : [];
    return sqliteStore.dbSetKV('hub_custom_sites', 'system', clean);
  }

  app.get('/admin/hub/overview', requireAdminSecret, (req, res) => {
    ensureSqliteBoot();
    const baseUrl = getPublicBaseUrl(req);
    const tenants = readTenants().map((t) => ({
      tenant_id: t.tenant_id,
      name: t.name,
      environment: t.environment || (t.tenant_id === 'default' ? 'demo' : 'production'),
      plan: t.plan,
      status: t.status,
      expires_at: t.expires_at,
      wp_url: t.wp_url || '',
      custom_domain: t.custom_domain || '',
      reseller_id: t.reseller_id || '',
      license_key: t.license_key,
      contact_name: t.contact_name || '',
      contact_email: t.contact_email || '',
      notes: t.notes || '',
      links: {
        storefront: t.wp_url || '',
        commander: t.wp_url ? `${t.wp_url}/commander/` : '',
        suivi_wp: t.wp_url ? `${t.wp_url}/suivi-commande/` : '',
        wp_admin: t.wp_url ? `${t.wp_url}/wp-admin/admin.php?page=pizza-hub-os` : '',
        ...buildTenantScreenLinks(baseUrl, t.tenant_id)
      }
    }));

    const resellersCount = sqliteStore.dbListResellers().length;
    const customSites = readHubCustomSites();

    const platformRoutes = [
      { id: 'landing', category: 'Plateforme SaaS', name: 'Landing Principale (Restaurateurs & Revendeurs)', url: `${baseUrl}/`, path: '/' },
      { id: 'guides_rest', category: 'Documentation', name: 'Guides Restaurateur', url: `${baseUrl}/guides?role=restaurateur`, path: '/guides?role=restaurateur' },
      { id: 'guides_rev', category: 'Documentation', name: 'Guides Revendeur & Formulaire', url: `${baseUrl}/guides?role=revendeur`, path: '/guides?role=revendeur' },
      { id: 'reseller_portal', category: 'Portail Partenaires', name: 'Dashboard Admin Revendeurs', url: `${baseUrl}/reseller.html`, path: '/reseller.html' },
      { id: 'updates_feed', category: 'Distribution WP', name: 'Flux Auto-Update Extensions (updates.json)', url: `${baseUrl}/downloads/updates.json`, path: '/downloads/updates.json' },
      { id: 'demo_borne', category: 'Raccourcis Démo', name: 'Démo Borne Tactile 32"', url: `${baseUrl}/demo/borne`, path: '/demo/borne' },
      { id: 'demo_pos', category: 'Raccourcis Démo', name: 'Démo Caisse POS Pro', url: `${baseUrl}/demo/pos`, path: '/demo/pos' },
      { id: 'demo_kds', category: 'Raccourcis Démo', name: 'Démo Écran Cuisine KDS', url: `${baseUrl}/demo/kds`, path: '/demo/kds' },
      { id: 'demo_tv', category: 'Raccourcis Démo', name: 'Démo TV Menu Board 4K', url: `${baseUrl}/demo/tv`, path: '/demo/tv' },
      { id: 'demo_driver', category: 'Raccourcis Démo', name: 'Démo Écran Mobile Livreur', url: `${baseUrl}/demo/driver`, path: '/demo/driver' }
    ];

    const cloudflareBlueprint = [
      { subdomain: 'pizzahub.nodecore.dev', role: 'Landing SaaS principale', service: 'http://127.0.0.1:3000', tunnel: 'pizzahub-tunnel', status: 'Actif' },
      { subdomain: 'cockpit.nodecore.dev', role: 'Grand Cockpit & Super-Admin', service: 'http://127.0.0.1:3000', tunnel: 'pizzahub-tunnel', status: 'Actif' },
      { subdomain: 'partenaires.nodecore.dev', role: 'Dashboard Admin Revendeurs', service: 'http://127.0.0.1:3000', tunnel: 'pizzahub-tunnel', status: 'Actif' },
      { subdomain: 'guides-pizza.nodecore.dev', role: 'Guides Restaurateur & Revendeur', service: 'http://127.0.0.1:3000', tunnel: 'pizzahub-tunnel', status: 'Actif' },
      { subdomain: 'demo-pizzeria.nodecore.dev', role: 'Démo Pizzeria (Slice Up)', service: 'Coolify / Traefik (WP #1)', tunnel: 'HomeLab', status: 'Actif' },
      { subdomain: 'demo-burger.nodecore.dev', role: 'Démo Burger (Burger Test)', service: 'Coolify / Traefik (WP #2)', tunnel: 'HomeLab', status: 'Actif' }
    ];

    res.json({
      base_url: baseUrl,
      counts: {
        total_tenants: tenants.length,
        demos: tenants.filter((t) => t.environment === 'demo').length,
        clients: tenants.filter((t) => t.environment === 'production').length,
        staging: tenants.filter((t) => t.environment === 'staging' || t.environment === 'internal').length,
        resellers: resellersCount,
        custom_sites: customSites.length
      },
      platform_routes: platformRoutes,
      tenants,
      custom_sites: customSites,
      cloudflare_blueprint: cloudflareBlueprint
    });
  });

  app.patch('/admin/hub/tenants/:tenantId', requireAdminSecret, (req, res) => {
    const tenants = readTenants();
    const idx = tenants.findIndex((t) => t.tenant_id === String(req.params.tenantId || ''));
    if (idx === -1) return res.status(404).json({ error: 'Site introuvable.' });
    const b = req.body || {};
    const next = { ...tenants[idx] };
    if (b.name !== undefined && String(b.name).trim()) next.name = String(b.name).trim().slice(0, 120);
    if (b.environment !== undefined && ['production', 'demo', 'staging', 'internal'].includes(b.environment)) {
      next.environment = b.environment;
    }
    if (b.wp_url !== undefined) {
      const wpCheck = validatePublicHttpUrl(b.wp_url, { allowPrivate: true });
      if (!wpCheck.ok) return res.status(400).json({ error: wpCheck.error });
      next.wp_url = wpCheck.url.slice(0, 240);
    }
    if (b.custom_domain !== undefined) {
      next.custom_domain = String(b.custom_domain || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').slice(0, 160);
    }
    if (b.notes !== undefined) next.notes = String(b.notes || '').trim().slice(0, 500);
    tenants[idx] = normalizeTenantRecord(next, next.tenant_id === 'default');
    writeTenants(tenants);
    res.json({ success: true, tenant: tenants[idx] });
  });

  app.post('/admin/hub/sites', requireAdminSecret, (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim().slice(0, 100);
    const url = String(b.url || '').trim().slice(0, 240);
    const category = String(b.category || 'Infrastructure').trim().slice(0, 50);
    const notes = String(b.notes || '').trim().slice(0, 240);
    if (!name || !/^https?:\/\/.+/i.test(url)) {
      return res.status(400).json({ error: 'Nom et URL valide (http:// ou https://) obligatoires.' });
    }
    const list = readHubCustomSites();
    const rec = {
      id: 'site_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex'),
      name,
      url,
      category,
      notes,
      created_at: new Date().toISOString()
    };
    list.push(rec);
    writeHubCustomSites(list);
    res.status(201).json({ success: true, site: rec });
  });

  app.delete('/admin/hub/sites/:id', requireAdminSecret, (req, res) => {
    const id = String(req.params.id || '');
    const list = readHubCustomSites();
    writeHubCustomSites(list.filter((s) => s.id !== id));
    res.json({ success: true });
  });

  app.post('/admin/hub/ping', requireAdminSecret, async (req, res) => {
    const target = String(req.body?.url || '').trim();
    let parsed;
    try { parsed = new URL(target); } catch (e) { return res.status(400).json({ error: 'URL invalide.' }); }
    const host = parsed.hostname.toLowerCase();
    const portStr = String(parsed.port || '');
    const isAllowedLocalWp = (host === '127.0.0.1' || host === 'localhost')
      && /^http:$/i.test(parsed.protocol)
      && ['', '80', '8080', '8085', '8086'].includes(portStr);
    const allowed = host === 'nodecore.dev' || host.endsWith('.nodecore.dev') || isAllowedLocalWp;
    if (!allowed) {
      return res.status(403).json({ error: 'Ping limité aux domaines du projet (*.nodecore.dev).' });
    }
    const t0 = Date.now();
    try {
      const r = await fetch(target, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(5000) });
      res.json({ ok: r.status >= 200 && r.status < 400, status: r.status, latency_ms: Date.now() - t0 });
    } catch (err) {
      res.json({ ok: false, status: 0, latency_ms: Date.now() - t0, error: err.message });
    }
  });
}

module.exports = { registerHubCockpitRoutes };
