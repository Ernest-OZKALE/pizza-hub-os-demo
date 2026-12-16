'use strict';

function buildTenantScreenLinks(baseUrl, tenantId) {
  const tid = encodeURIComponent(tenantId);
  return {
    kiosk: `${baseUrl}/kiosk.html?tenant=${tid}`,
    pos: `${baseUrl}/pos.html?tenant=${tid}`,
    kds: `${baseUrl}/kitchen.kds2.html?tenant=${tid}`,
    tv: `${baseUrl}/tv-menu.html?tenant=${tid}`,
    app: `${baseUrl}/app.html?tenant=${tid}`,
    track: `${baseUrl}/track.html?tenant=${tid}`,
    driver: `${baseUrl}/driver.html?tenant=${tid}`
  };
}

function registerResellerRoutes(app, deps) {
  const {
    resellerPortal,
    sqliteStore,
    createRateLimiter,
    requireAdminSecret,
    ensureSqliteBoot,
    getPublicBaseUrl,
    readTenants,
    writeTenants,
    normalizeTenantRecord,
    generateAutoTenantId,
    generateLicenseKey,
    readSaasLeads,
    writeSaasLeads,
    getSmtpConfig,
    createSmtpTransporter
  } = deps;

  const resellerAuthLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Trop de tentatives de connexion revendeur. Réessayez dans 15 minutes.'
  });

  function requireResellerAuth(req, res, next) {
    const auth = String(req.headers.authorization || '').trim();
    const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
    const token = bearer || String(req.headers['x-reseller-token'] || '').trim();
    if (!token) {
      return res.status(401).json({ error: 'Authentification revendeur requise.' });
    }
    const reseller = resellerPortal.verifyResellerToken(token);
    if (!reseller) {
      return res.status(401).json({ error: 'Session revendeur expirée ou compte suspendu.' });
    }
    req.reseller = reseller;
    return next();
  }

  app.post('/api/reseller/login', resellerAuthLimiter, (req, res) => {
    try {
      ensureSqliteBoot();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      if (!email || !password) {
        return res.status(400).json({ error: 'Email et mot de passe obligatoires.' });
      }
      const authResult = resellerPortal.authenticateReseller(email, password);
      if (!authResult) {
        return res.status(401).json({ error: 'Identifiants revendeur incorrects.' });
      }
      const stats = resellerPortal.computeResellerStats(authResult.reseller, readTenants());
      res.json({ ...authResult, stats });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.get('/api/reseller/me', requireResellerAuth, (req, res) => {
    const baseUrl = getPublicBaseUrl(req);
    const pub = resellerPortal.sanitizeResellerPublic(req.reseller);
    const stats = resellerPortal.computeResellerStats(req.reseller, readTenants());
    res.json({
      reseller: pub,
      stats,
      downloads: {
        plugin: `${baseUrl}/downloads/pizza-hub-manager.zip`,
        theme: `${baseUrl}/downloads/pizza-hub-storefront.zip`,
        print_bridge: `${baseUrl}/downloads/pizza-hub-print-bridge.zip`
      }
    });
  });

  app.post('/api/reseller/password', requireResellerAuth, (req, res) => {
    try {
      const currentPassword = String(req.body?.current_password || '');
      const newPassword = String(req.body?.new_password || '');
      if (!resellerPortal.verifyPassword(currentPassword, req.reseller.password_hash)) {
        return res.status(400).json({ error: 'Le mot de passe actuel est incorrect.' });
      }
      if (newPassword.length < 8) {
        return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' });
      }
      resellerPortal.updateResellerAccount(req.reseller.id, { password: newPassword });
      res.json({ success: true, message: 'Mot de passe mis à jour avec succès.' });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.get('/api/reseller/tenants', requireResellerAuth, (req, res) => {
    const baseUrl = getPublicBaseUrl(req);
    const all = readTenants();
    const owned = resellerPortal.listOwnedTenants(req.reseller, all).map((t) => ({
      ...t,
      health: resellerPortal.computeTenantHealth(t),
      links: buildTenantScreenLinks(baseUrl, t.tenant_id)
    }));
    const stats = resellerPortal.computeResellerStats(req.reseller, all);
    res.json({ tenants: owned, stats });
  });

  app.post('/api/reseller/tenants', requireResellerAuth, (req, res) => {
    try {
      const baseUrl = getPublicBaseUrl(req);
      const created = resellerPortal.createTenantForReseller(req.reseller, req.body || {}, {
        readTenants,
        writeTenants,
        normalizeTenantRecord,
        generateAutoTenantId,
        generateLicenseKey
      });
      const stats = resellerPortal.computeResellerStats(req.reseller, readTenants());
      res.status(201).json({
        success: true,
        tenant: {
          ...created,
          links: buildTenantScreenLinks(baseUrl, created.tenant_id)
        },
        stats
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.patch('/api/reseller/tenants/:tenantId', requireResellerAuth, (req, res) => {
    try {
      const baseUrl = getPublicBaseUrl(req);
      const updated = resellerPortal.updateTenantForReseller(req.reseller, req.params.tenantId, req.body || {}, {
        readTenants,
        writeTenants,
        normalizeTenantRecord,
        generateLicenseKey
      });
      const stats = resellerPortal.computeResellerStats(req.reseller, readTenants());
      res.json({
        success: true,
        tenant: {
          ...updated,
          health: resellerPortal.computeTenantHealth(updated),
          links: buildTenantScreenLinks(baseUrl, updated.tenant_id)
        },
        stats
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.get('/api/reseller/blueprints', requireResellerAuth, (req, res) => {
    const blueprints = resellerPortal.listBlueprintsForReseller(req.reseller.id);
    res.json({ blueprints });
  });

  app.post('/api/reseller/blueprints', requireResellerAuth, (req, res) => {
    try {
      const bp = resellerPortal.saveBlueprintFromTenant(req.reseller, req.body || {}, { readTenants });
      res.status(201).json({ success: true, blueprint: bp });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.delete('/api/reseller/blueprints/:bpId', requireResellerAuth, (req, res) => {
    try {
      resellerPortal.deleteBlueprintForReseller(req.reseller.id, req.params.bpId);
      res.json({ success: true });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post('/api/reseller/blueprints/:bpId/apply', requireResellerAuth, (req, res) => {
    try {
      const targetTenantId = String(req.body?.target_tenant_id || '').trim();
      const updated = resellerPortal.applyBlueprintToTenant(req.reseller, req.params.bpId, targetTenantId, {
        readTenants,
        writeTenants,
        normalizeTenantRecord
      });
      res.json({ success: true, tenant: updated });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.get('/admin/resellers', requireAdminSecret, (req, res) => {
    ensureSqliteBoot();
    const allTenants = readTenants();
    const resellers = sqliteStore.dbListResellers().map((r) => ({
      ...resellerPortal.sanitizeResellerPublic(r),
      stats: resellerPortal.computeResellerStats(r, allTenants)
    }));
    const applications = readSaasLeads().filter((l) => l.type === 'reseller');
    res.json({ resellers, applications });
  });

  app.post('/admin/resellers', requireAdminSecret, async (req, res) => {
    try {
      ensureSqliteBoot();
      const b = req.body || {};
      const created = resellerPortal.createResellerAccount(b);

      if (b.lead_id) {
        const leads = readSaasLeads();
        const idx = leads.findIndex((l) => l.id === b.lead_id);
        if (idx !== -1) {
          leads[idx].status = 'approved';
          leads[idx].reseller_id = created.reseller.id;
          leads[idx].approved_at = new Date().toISOString();
          writeSaasLeads(leads);
        }
      }

      let emailSent = false;
      try {
        const smtp = getSmtpConfig();
        const transporter = createSmtpTransporter();
        if (smtp.configured && transporter && created.generated_password) {
          const portalUrl = `${getPublicBaseUrl(req)}/reseller.html`;
          await transporter.sendMail({
            from: smtp.from,
            to: created.reseller.email,
            subject: 'Votre accès Dashboard Admin Revendeur — Pizza Hub OS',
            text: `Bonjour ${created.reseller.contact_name || created.reseller.company},\n\nVotre espace Partenaire Revendeur Pizza Hub OS est ouvert.\n\nConnexion Dashboard Admin Licences : ${portalUrl}\nIdentifiant : ${created.reseller.email}\nMot de passe temporaire : ${created.generated_password}\nQuota initial : ${created.reseller.max_licenses} licences\nCommission partenaire : ${created.reseller.commission_rate} %\n\nPensez à personnaliser votre mot de passe dès votre première connexion.`
          });
          emailSent = true;
        }
      } catch (mailErr) {}

      res.status(201).json({
        success: true,
        ...created,
        email_sent: emailSent,
        portal_url: `${getPublicBaseUrl(req)}/reseller.html`
      });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.patch('/admin/resellers/:id', requireAdminSecret, (req, res) => {
    try {
      ensureSqliteBoot();
      const result = resellerPortal.updateResellerAccount(req.params.id, req.body || {});
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.delete('/admin/resellers/:id', requireAdminSecret, (req, res) => {
    ensureSqliteBoot();
    const id = String(req.params.id || '');
    const tenants = readTenants();
    const attached = tenants.filter((t) => String(t.reseller_id || '') === id);
    if (attached.length > 0 && req.query.force !== '1') {
      return res.status(409).json({
        error: `Ce revendeur possède encore ${attached.length} licence(s) rattachée(s). Suspendez son compte ou confirmez la suppression forcée (les licences seront conservées en direct).`
      });
    }
    if (attached.length > 0) {
      const next = tenants.map((t) => (String(t.reseller_id || '') === id ? { ...t, reseller_id: '' } : t));
      writeTenants(next);
    }
    const deleted = sqliteStore.dbDeleteReseller(id);
    if (!deleted) return res.status(404).json({ error: 'Revendeur introuvable.' });
    res.json({ success: true, detached_tenants: attached.length });
  });
}

module.exports = { registerResellerRoutes, buildTenantScreenLinks };
