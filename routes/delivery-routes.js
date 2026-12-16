'use strict';

const deliv = require('../services/delivery-hubrise');

function registerDeliveryRoutes(app, deps) {
  const { requireTenantOperator, resolveTenantFromReq, io } = deps;

  function getTid(req) {
    if (req.tenant?.tenant_id) return req.tenant.tenant_id;
    if (typeof resolveTenantFromReq === 'function') {
      const t = resolveTenantFromReq(req);
      if (t && t.tenant_id) return t.tenant_id;
    }
    return String(req.query?.tenant || req.headers['x-tenant-id'] || 'default').trim() || 'default';
  }

  // Zones & calcul frais (publics pour le panier client)
  app.get('/api/delivery/zones', (req, res) => {
    const tid = getTid(req);
    res.json({ success: true, zones: deliv.getDeliveryZones(tid) });
  });

  app.post('/api/delivery/quote', (req, res) => {
    const tid = getTid(req);
    const quote = deliv.quoteDeliveryFee(tid, req.body?.postcode, req.body?.subtotal_eur);
    res.json(quote);
  });

  app.post('/api/delivery/zones', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = getTid(req);
    const zones = deliv.saveDeliveryZones(tid, req.body?.zones || []);
    res.json({ success: true, zones });
  });

  // Passerelle HubRise (Uber Eats / Deliveroo / Just Eat)
  app.get('/api/integrations/hubrise/config', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = getTid(req);
    res.json({ success: true, config: deliv.getHubriseConfig(tid, false) });
  });

  app.post('/api/integrations/hubrise/config', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = getTid(req);
    const saved = deliv.saveHubriseConfig(tid, req.body || {});
    res.json({ success: true, config: saved });
  });

  app.post('/api/integrations/hubrise/webhook', (req, res) => {
    const tid = getTid(req);
    const cfg = deliv.getHubriseConfig(tid, true);
    if (!cfg.enabled) {
      return res.status(403).json({ error: 'Passerelle HubRise désactivée pour cet établissement.' });
    }
    if (!String(cfg.webhook_secret || '').trim()) {
      return res.status(403).json({ error: 'Secret webhook HubRise requis pour activer la réception.' });
    }
    const sig = req.headers['x-hubrise-signature'] || req.headers['x-webhook-signature'] || '';
    const raw = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body || {});
    if (!deliv.isHubriseWebhookAuthorized(cfg, raw, sig)) {
      return res.status(401).json({ error: 'Signature webhook HubRise invalide.' });
    }
    const normalized = deliv.normalizeHubriseOrder(req.body || {});
    let mission = null;
    if (normalized.service_type === 'delivery' || normalized.address) {
      mission = deliv.createDriverMission(tid, {
        order_id: normalized.external_id,
        source_channel: normalized.source_channel,
        customer_name: normalized.customer_name,
        customer_phone: normalized.customer_phone,
        address: normalized.address,
        postcode: normalized.postcode,
        customer_note: normalized.customer_note,
        total_ttc: normalized.total_ttc,
        payment_status: 'paid'
      });
    }
    if (io) {
      io.to(`tenant:${tid}:ops`).emit('aggregator:order', { order: normalized, mission });
    }
    res.status(201).json({ success: true, order: normalized, mission });
  });

  // Écran Mobile Livreur (/driver.html) — rôle 'driver' autorisé ici uniquement
  app.get('/api/driver/missions', requireTenantOperator({ roles: ['manager', 'pos', 'kds', 'driver'] }), (req, res) => {
    const tid = getTid(req);
    const status = String(req.query?.status || 'all');
    res.json({ success: true, missions: deliv.listDriverMissions(tid, status) });
  });

  app.post('/api/driver/missions', requireTenantOperator({ roles: ['manager', 'pos', 'kds'] }), (req, res) => {
    const tid = getTid(req);
    const mission = deliv.createDriverMission(tid, req.body || {});
    res.status(201).json({ success: true, mission });
  });

  app.patch('/api/driver/missions/:id', requireTenantOperator({ roles: ['manager', 'pos', 'kds', 'driver'] }), (req, res) => {
    try {
      const tid = getTid(req);
      const mission = deliv.updateDriverMissionStatus(tid, req.params.id, req.body || {});
      res.json({ success: true, mission });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });
}

module.exports = { registerDeliveryRoutes };
