'use strict';

const crypto = require('crypto');
const openingChecklist = require('../services/opening-checklist');

/**
 * Pizza Hub OS — Routes Assistant « Checklist Ouverture Restaurant 360° » & Demandes Packs Terrain
 */
function registerOpeningChecklistRoutes(app, deps = {}) {
  const pass = (_req, _res, next) => next();
  const requireTenantOperator = typeof deps.requireTenantOperator === 'function' ? deps.requireTenantOperator : () => pass;
  const {
    sqliteStore = { dbGetKV: () => null, dbSetKV: () => {} },
    saasBilling = null,
    readSaasLeads = () => [],
    writeSaasLeads = () => {}
  } = deps;

  app.get('/api/tenant/opening-checklist', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    try {
      const data = openingChecklist.getTenantOpeningChecklist(req.tenant.tenant_id, sqliteStore);
      const catalog = saasBilling && typeof saasBilling.getSaasCatalog === 'function'
        ? saasBilling.getSaasCatalog()
        : { hardware: [] };
      res.json({
        ...data,
        tenant_name: req.tenant.name || req.tenant.tenant_id,
        catalog_packs: catalog.hardware || []
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/tenant/opening-checklist', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    try {
      const updated = openingChecklist.saveTenantOpeningChecklist(req.tenant.tenant_id, req.body || {}, sqliteStore);
      res.json({ success: true, ...updated });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/tenant/opening-checklist/request-pack', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    try {
      const b = req.body || {};
      const packId = String(b.pack_id || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
      const mode = String(b.preferred_mode || 'lease').toLowerCase() === 'buy' ? 'Achat + Pose' : 'Leasing mensuel';
      const phone = String(b.contact_phone || req.tenant.owner_phone || '').trim().slice(0, 30);
      const message = String(b.message || '').trim().slice(0, 300);

      const catalog = saasBilling && typeof saasBilling.getSaasCatalog === 'function'
        ? saasBilling.getSaasCatalog()
        : { hardware: [] };
      const packObj = (catalog.hardware || []).find((h) => h.id === packId);
      const packLabel = packObj ? packObj.name : (String(b.pack_name || packId || 'Pack Terrain 360°').slice(0, 120));

      const leads = readSaasLeads();
      const leadEntry = {
        id: 'lead_pack_' + crypto.randomBytes(5).toString('hex'),
        created_at: new Date().toISOString(),
        restaurant_name: `${req.tenant.name || req.tenant.tenant_id} (${req.tenant.tenant_id})`,
        contact_name: String(b.contact_name || req.staffSession?.name || 'Gérant Restaurant').slice(0, 80),
        email: String(b.contact_email || req.tenant.owner_email || `${req.tenant.tenant_id}@tenant.local`).slice(0, 120),
        phone,
        city: `[PACK TERRAIN • ${mode}] ${packLabel}${message ? ' — ' + message : ''}`.slice(0, 220),
        source: 'opening_checklist_pack',
        pack_id: packId,
        tenant_id: req.tenant.tenant_id,
        status: 'new'
      };
      leads.unshift(leadEntry);
      writeSaasLeads(leads.slice(0, 500));

      res.json({
        success: true,
        lead_id: leadEntry.id,
        pack_name: packLabel,
        message: `Votre demande pour « ${packLabel} » (${mode}) est bien transmise à notre équipe technique.`
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = { registerOpeningChecklistRoutes };
