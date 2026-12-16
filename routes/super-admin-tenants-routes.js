'use strict';

/**
 * Pizza Hub OS — Routes Super-Admin Tenants, Leads, Auto-Trials & SMTP.
 * Extrait de server.js (Directive 3 GEMINI.md) sans changement fonctionnel ni sécurité.
 */

function registerSuperAdminTenantsRoutes(app, deps = {}) {
  const pass = (_req, _res, next) => next();
  const {
    requireAdminSecret = pass,
    publicSignupLimiter = pass,
    readTenants = () => [],
    writeTenants = () => {},
    readSaasLeads = () => [],
    writeSaasLeads = () => {},
    tenantStates = {},
    emitToTenant = () => {},
    extendTenantExpiry = (t) => t,
    maskTenantForAdmin = (t) => t,
    generateAutoTenantId = () => 'demo-1',
    generateLicenseKey = () => 'PH-0000-0000',
    normalizeTenantRecord = (t) => t,
    normalizeModules = (m) => m,
    sanitizeTenantId = (s) => s,
    validatePublicHttpUrl = () => ({ ok: true, url: '' }),
    checkTenantLicense = () => ({ ok: true }),
    checkTenantModule = () => ({ ok: true }),
    getTenantState = () => ({}),
    buildDefaultTrialSettings = () => ({}),
    buildDefaultDemoCatalog = () => [],
    getPublicBaseUrl = () => 'https://pizzahub.nodecore.dev',
    sendWelcomeTrialEmail = async () => ({ sent: false, reason: '' }),
    getSmtpConfig = () => ({ configured: false, installed: false, host: '', port: 587, user: '', from: '' }),
    createSmtpTransporter = () => null,
    DEFAULT_MODULES = {},
    ALLOWED_PLANS = ['trial', 'starter', 'pro', 'multi', 'lifetime'],
    io = null
  } = deps;

  app.get('/admin/tenants/export', requireAdminSecret, (_req, res) => {
    const list = readTenants();
    const payload = JSON.stringify(list, null, 2);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="tenants-backup.json"');
    res.send(payload);
  });

  app.post('/admin/tenants/bulk', requireAdminSecret, (req, res) => {
    const body = req.body || {};
    const ids = Array.isArray(body.ids) ? body.ids.map((x) => String(x).trim()).filter(Boolean) : [];
    const action = String(body.action || '').trim();
    if (!ids.length || !['suspend', 'activate', 'extend', 'delete'].includes(action)) {
      return res.status(400).json({ error: 'Paramètres bulk invalides.' });
    }

    let list = readTenants();
    let affected = 0;

    if (action === 'delete') {
      const deletable = new Set(ids.filter((id) => id !== 'default'));
      const prevLen = list.length;
      list = list.filter((t) => {
        if (deletable.has(t.tenant_id)) {
          delete tenantStates[t.tenant_id];
          emitToTenant(t.tenant_id, 'license_blocked', { reason: 'deleted', message: 'Licence supprimée.' });
          return false;
        }
        return true;
      });
      affected = prevLen - list.length;
    } else {
      const idSet = new Set(ids);
      list = list.map((t) => {
        if (!idSet.has(t.tenant_id)) return t;
        affected += 1;
        const copy = { ...t };
        if (action === 'suspend') {
          copy.status = 'suspended';
          emitToTenant(copy.tenant_id, 'license_blocked', { reason: 'suspended', message: 'Licence suspendue.' });
        } else if (action === 'activate') {
          copy.status = 'active';
          emitToTenant(copy.tenant_id, 'license_restored', { tenant_id: copy.tenant_id });
        } else if (action === 'extend') {
          extendTenantExpiry(copy, body.duration || '+30d');
          emitToTenant(copy.tenant_id, 'license_restored', { tenant_id: copy.tenant_id });
        }
        return copy;
      });
    }

    writeTenants(list);
    res.json({ success: true, affected, tenants: list.map(maskTenantForAdmin) });
  });

  async function handleAutoTrialSignup(req, res) {
    const b = req.body || {};
    const hasScript = (v) => /<\s*\/?\s*script|javascript:|on[a-z]+\s*=/i.test(String(v || ''));
    if (hasScript(b.restaurant_name) || hasScript(b.contact_name) || hasScript(b.email)) {
      return res.status(400).json({ error: 'Caractères non autorisés détectés dans le formulaire.' });
    }
    const restaurant_name = String(b.restaurant_name || '').replace(/[<>]/g, '').trim().slice(0, 80);
    const contact_name = String(b.contact_name || '').replace(/[<>]/g, '').trim().slice(0, 80);
    const email = String(b.email || '').trim().toLowerCase().slice(0, 160);
    const phone = String(b.phone || '').trim().slice(0, 32);
    const plan = String(b.plan || 'Pro').trim().slice(0, 40);

    if (!restaurant_name || !contact_name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Merci de renseigner le nom du restaurant, votre nom et une adresse email valide.' });
    }

    const tenants = readTenants();
    const leads = readSaasLeads();

    const existingTenant = tenants.find(
      (t) => t.tenant_id !== 'default' && String(t.contact_email || '').trim().toLowerCase() === email && t.status !== 'suspended'
    );
    if (existingTenant) {
      return res.status(409).json({
        error: 'Un essai gratuit est déjà actif pour cette adresse email. Vérifiez votre boîte mail ou contactez notre équipe.',
        already_exists: true
      });
    }

    const tenantId = generateAutoTenantId(restaurant_name, tenants);
    let licenseKey = generateLicenseKey();
    while (tenants.some((t) => t.license_key === licenseKey)) {
      licenseKey = generateLicenseKey();
    }

    const expiresDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const newTenant = normalizeTenantRecord({
      tenant_id: tenantId,
      name: restaurant_name,
      contact_name,
      contact_email: email,
      plan: 'trial',
      status: 'active',
      license_key: licenseKey,
      expires_at: expiresDate,
      modules: { ...DEFAULT_MODULES },
      max_screens: plan.toLowerCase().includes('multi') ? 0 : 10,
      notes: `Essai auto 14j — Offre ${plan}${phone ? ' • Tél: ' + phone : ''}`,
      wp_url: '',
      wc_key: '',
      wc_secret: ''
    });

    tenants.push(newTenant);
    writeTenants(tenants);

    const st = getTenantState(newTenant);
    st.defaultSettings = buildDefaultTrialSettings(newTenant);
    st.demoCatalog = buildDefaultDemoCatalog();
    if (!Array.isArray(st.demoOrders)) st.demoOrders = [];

    const baseUrl = getPublicBaseUrl(req);
    const tidEnc = encodeURIComponent(newTenant.tenant_id);
    const links = {
      kiosk: `${baseUrl}/kiosk.html?tenant=${tidEnc}`,
      pos: `${baseUrl}/pos.html?tenant=${tidEnc}`,
      kds: `${baseUrl}/kitchen.kds2.html?tenant=${tidEnc}`,
      tv: `${baseUrl}/tv-menu.html?tenant=${tidEnc}`,
      app: `${baseUrl}/app.html?tenant=${tidEnc}`,
      downloads: {
        plugin: `${baseUrl}/downloads/pizza-hub-manager.zip`,
        theme: `${baseUrl}/downloads/pizza-hub-storefront.zip`,
        print_bridge: `${baseUrl}/downloads/pizza-hub-print-bridge.zip`
      }
    };

    const lead = {
      id: 'lead_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      restaurant_name,
      contact_name,
      email,
      phone,
      plan,
      status: 'auto_converted',
      tenant_id: newTenant.tenant_id,
      license_key: newTenant.license_key,
      expires_at: newTenant.expires_at,
      email_sent: false,
      created_at: new Date().toISOString(),
      converted_at: new Date().toISOString()
    };

    const mailResult = await sendWelcomeTrialEmail({ tenant: newTenant, lead, baseUrl });
    lead.email_sent = Boolean(mailResult.sent);
    if (!mailResult.sent && mailResult.reason) {
      lead.email_note = mailResult.reason;
    }

    leads.unshift(lead);
    writeSaasLeads(leads.slice(0, 500));

    return res.status(201).json({
      success: true,
      lead,
      tenant: {
        tenant_id: newTenant.tenant_id,
        name: newTenant.name,
        license_key: newTenant.license_key,
        plan: newTenant.plan,
        expires_at: newTenant.expires_at
      },
      email_sent: lead.email_sent,
      email_note: mailResult.reason || '',
      links
    });
  }

  app.post('/api/leads', publicSignupLimiter, handleAutoTrialSignup);
  app.post('/api/trials/auto', publicSignupLimiter, handleAutoTrialSignup);

  app.get('/admin/smtp/status', requireAdminSecret, (_req, res) => {
    const cfg = getSmtpConfig();
    res.json({
      configured: cfg.configured,
      installed: cfg.installed,
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      from: cfg.from
    });
  });

  app.post('/admin/smtp/test', requireAdminSecret, async (req, res) => {
    const cfg = getSmtpConfig();
    if (!cfg.configured) {
      const msg = 'SMTP non configuré dans .env (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM).';
      console.error('❌ Test SMTP impossible :', msg);
      return res.status(400).json({ error: msg });
    }
    const to = String(req.body?.to || cfg.user || '').trim();
    if (!to || !to.includes('@')) {
      return res.status(400).json({ error: 'Adresse email destinataire invalide.' });
    }
    try {
      const transporter = createSmtpTransporter();
      const replyTo = String(process.env.SMTP_REPLY_TO || cfg.user || cfg.from).trim();
      const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const safeHost = escHtml(cfg.host);
      const safeFrom = escHtml(cfg.from);
      const info = await transporter.sendMail({
        from: cfg.from,
        replyTo,
        to,
        subject: 'Confirmation de configuration - Pizza Hub OS',
        text: [
          'Configuration SMTP opérationnelle.',
          'Votre serveur Pizza Hub OS envoie bien les emails automatiques de bienvenue.',
          `Hôte : ${cfg.host}:${cfg.port}`,
          `Expéditeur : ${cfg.from}`
        ].join('\n'),
        html: `<div style="font-family:Inter,Arial,sans-serif;padding:20px;color:#0F172A;line-height:1.5;">
        <h2 style="margin:0 0 8px;color:#16A34A;">Configuration SMTP opérationnelle</h2>
        <p style="margin:0;">Votre serveur <strong>Pizza Hub OS</strong> envoie bien les emails automatiques de bienvenue.</p>
        <p style="margin:12px 0 0;font-size:12px;color:#64748B;">Hôte : ${safeHost}:${cfg.port} &bull; Expéditeur : ${safeFrom}</p>
      </div>`
      });
      const msgId = info?.messageId || 'n/a';
      const okMsg = `✅ Email test envoyé à ${to} (messageId: ${msgId})`;
      console.log(okMsg);
      return res.json({ success: true, to, messageId: msgId, message: okMsg });
    } catch (err) {
      const detail = err.response ? `${err.message} — ${err.response}` : (err.message || 'Erreur SMTP inconnue');
      console.error(`❌ Échec envoi email test SMTP (${cfg.host}:${cfg.port} -> ${to}):`, detail);
      return res.status(500).json({ error: `Échec SMTP (${cfg.host}:${cfg.port}) : ${detail}` });
    }
  });

  app.get('/admin/leads', requireAdminSecret, (_req, res) => {
    res.json(readSaasLeads());
  });

  app.post('/admin/leads/:id/convert', requireAdminSecret, (req, res) => {
    const leads = readSaasLeads();
    const lead = leads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Demande introuvable.' });
    if (lead.status === 'converted' && lead.license_key) {
      return res.json({ success: true, already_converted: true, lead });
    }

    const tenants = readTenants();
    const baseSlug = lead.restaurant_name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24) || ('essai-' + Date.now().toString(36));
    let tenantId = baseSlug;
    let suffix = 2;
    while (tenants.some((t) => t.tenant_id === tenantId)) {
      tenantId = `${baseSlug}-${suffix++}`;
    }

    let licenseKey = generateLicenseKey();
    while (tenants.some((t) => t.license_key === licenseKey)) {
      licenseKey = generateLicenseKey();
    }

    const expiresDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const newTenant = normalizeTenantRecord({
      tenant_id: tenantId,
      name: lead.restaurant_name,
      contact_name: lead.contact_name,
      contact_email: lead.email,
      contact_phone: lead.phone,
      plan: 'trial',
      status: 'active',
      license_key: licenseKey,
      expires_at: expiresDate,
      wp_url: '',
      wc_key: '',
      wc_secret: '',
      max_screens: 10
    });
    tenants.push(newTenant);
    writeTenants(tenants);
    getTenantState(newTenant);

    lead.status = 'converted';
    lead.tenant_id = newTenant.tenant_id;
    lead.license_key = newTenant.license_key;
    lead.converted_at = new Date().toISOString();
    writeSaasLeads(leads);

    res.status(201).json({ success: true, lead, tenant: newTenant });
  });

  app.get('/admin/tenants', requireAdminSecret, (_req, res) => {
    const list = readTenants().map(maskTenantForAdmin);
    res.json(list);
  });

  app.post('/admin/tenants', requireAdminSecret, (req, res) => {
    const body = req.body || {};
    const list = readTenants();
    const baseId = sanitizeTenantId(body.tenant_id || body.name || `client-${Date.now()}`);
    if (!baseId) {
      return res.status(400).json({ error: 'Identifiant tenant invalide.' });
    }
    if (list.some((t) => t.tenant_id === baseId)) {
      return res.status(409).json({ error: `Le tenant '${baseId}' existe déjà.` });
    }

    let licenseKey = String(body.license_key || '').trim() || generateLicenseKey();
    while (list.some((t) => t.license_key === licenseKey)) {
      licenseKey = generateLicenseKey();
    }

    const originsRaw = Array.isArray(body.allowed_origins)
      ? body.allowed_origins
      : String(body.allowed_origins || '').split(',').map((s) => s.trim()).filter(Boolean);

    const plan = ALLOWED_PLANS.includes(body.plan) ? body.plan : 'pro';
    const defaultMods = plan === 'starter'
      ? { ...DEFAULT_MODULES, kiosk: false, pos: false, tv: false, mobile_app: false }
      : { ...DEFAULT_MODULES };

    const wpCheck = validatePublicHttpUrl(body.wp_url || '', { allowPrivate: true });
    if (!wpCheck.ok) {
      return res.status(400).json({ error: wpCheck.error });
    }

    const created = normalizeTenantRecord({
      tenant_id: baseId,
      name: String(body.name || baseId).trim(),
      license_key: licenseKey,
      plan,
      status: ['active', 'suspended', 'expired'].includes(body.status) ? body.status : 'active',
      expires_at: plan === 'lifetime' ? '2099-12-31' : String(body.expires_at || '2027-12-31').trim(),
      modules: body.modules ? normalizeModules(body.modules) : defaultMods,
      max_screens: Math.max(0, parseInt(body.max_screens ?? 0, 10) || 0),
      contact_name: String(body.contact_name || '').trim(),
      contact_email: String(body.contact_email || '').trim(),
      notes: String(body.notes || '').trim(),
      wp_url: wpCheck.url,
      wc_key: String(body.wc_key || '').trim(),
      wc_secret: String(body.wc_secret || '').trim(),
      allowed_origins: originsRaw
    }, false);

    list.push(created);
    writeTenants(list);
    getTenantState(created);
    res.status(201).json(maskTenantForAdmin(created));
  });

  app.post('/admin/tenants/:id/extend', requireAdminSecret, (req, res) => {
    const tid = String(req.params.id || '').trim();
    const list = readTenants();
    const idx = list.findIndex((t) => t.tenant_id === tid);
    if (idx < 0) return res.status(404).json({ error: 'Tenant introuvable.' });

    const updated = extendTenantExpiry({ ...list[idx] }, req.body?.duration || '+30d');
    list[idx] = updated;
    writeTenants(list);

    if (checkTenantLicense(updated).ok) {
      emitToTenant(updated.tenant_id, 'license_restored', { tenant_id: updated.tenant_id });
    }
    res.json(maskTenantForAdmin(updated));
  });

  app.post('/admin/tenants/:id/regenerate-key', requireAdminSecret, (req, res) => {
    const tid = String(req.params.id || '').trim();
    const list = readTenants();
    const idx = list.findIndex((t) => t.tenant_id === tid);
    if (idx < 0) return res.status(404).json({ error: 'Tenant introuvable.' });

    let newKey = generateLicenseKey();
    while (list.some((t) => t.license_key === newKey)) {
      newKey = generateLicenseKey();
    }
    list[idx].license_key = newKey;
    writeTenants(list);

    if (io) {
      for (const r of [`tenant:${tid}`, `tenant:${tid}:public`, `tenant:${tid}:ops`]) {
        io.in(r).emit('license_blocked', {
          reason: 'key_regenerated',
          message: 'Clé de licence régénérée par l\'administrateur. Reconnectez le terminal.'
        });
        io.in(r).disconnectSockets(true);
      }
    }

    res.json({
      success: true,
      license_key: newKey,
      tenant: maskTenantForAdmin(list[idx])
    });
  });

  app.patch('/admin/tenants/:id', requireAdminSecret, (req, res) => {
    const tid = String(req.params.id || '').trim();
    const list = readTenants();
    const idx = list.findIndex((t) => t.tenant_id === tid);
    if (idx < 0) {
      return res.status(404).json({ error: 'Tenant introuvable.' });
    }

    const body = req.body || {};
    const current = { ...list[idx] };

    if (body.name !== undefined && String(body.name).trim()) current.name = String(body.name).trim();
    if (ALLOWED_PLANS.includes(body.plan)) {
      current.plan = body.plan;
      if (body.plan === 'lifetime') current.expires_at = '2099-12-31';
    }
    if (['active', 'suspended', 'expired'].includes(body.status)) current.status = body.status;
    if (body.expires_at !== undefined) current.expires_at = String(body.expires_at).trim();
    if (body.modules && typeof body.modules === 'object') {
      current.modules = normalizeModules({ ...current.modules, ...body.modules });
    }
    if (body.max_screens !== undefined) {
      current.max_screens = Math.max(0, parseInt(body.max_screens, 10) || 0);
    }
    if (body.contact_name !== undefined) current.contact_name = String(body.contact_name).trim();
    if (body.contact_email !== undefined) current.contact_email = String(body.contact_email).trim();
    if (body.notes !== undefined) current.notes = String(body.notes).trim();
    if (body.wp_url !== undefined) {
      const wpCheck = validatePublicHttpUrl(body.wp_url, { allowPrivate: true });
      if (!wpCheck.ok) return res.status(400).json({ error: wpCheck.error });
      current.wp_url = wpCheck.url;
    }
    if (body.wc_key !== undefined && String(body.wc_key).trim()) current.wc_key = String(body.wc_key).trim();
    if (body.wc_secret !== undefined && String(body.wc_secret).trim()) current.wc_secret = String(body.wc_secret).trim();
    if (body.regenerate_key === true) current.license_key = generateLicenseKey();
    if (body.allowed_origins !== undefined) {
      current.allowed_origins = Array.isArray(body.allowed_origins)
        ? body.allowed_origins
        : String(body.allowed_origins || '').split(',').map((s) => s.trim()).filter(Boolean);
    }

    list[idx] = current;
    writeTenants(list);
    getTenantState(current);

    const check = checkTenantLicense(current);
    if (!check.ok) {
      emitToTenant(current.tenant_id, 'license_blocked', {
        reason: check.reason,
        message: check.message,
        tenant_id: current.tenant_id
      });
    } else {
      emitToTenant(current.tenant_id, 'license_restored', { tenant_id: current.tenant_id });
      const roomSockets = io?.sockets?.adapter?.rooms?.get(`tenant:${current.tenant_id}`);
      if (roomSockets) {
        for (const sid of roomSockets) {
          const s = io.sockets.sockets.get(sid);
          if (s && s.data?.appModule) {
            const mCheck = checkTenantModule(current, s.data.appModule);
            if (!mCheck.ok) {
              s.emit('module_disabled', { code: 'MODULE_DISABLED', module: mCheck.module, message: mCheck.message });
            }
          }
        }
      }
    }

    res.json(maskTenantForAdmin(current));
  });

  app.delete('/admin/tenants/:id', requireAdminSecret, (req, res) => {
    const tid = String(req.params.id || '').trim();
    if (tid === 'default') {
      return res.status(400).json({ error: 'Impossible de supprimer le tenant principal default.' });
    }
    const list = readTenants();
    const next = list.filter((t) => t.tenant_id !== tid);
    if (next.length === list.length) {
      return res.status(404).json({ error: 'Tenant introuvable.' });
    }
    writeTenants(next);
    delete tenantStates[tid];
    emitToTenant(tid, 'license_blocked', { reason: 'deleted', message: 'Instance supprimée par l\'administrateur.' });
    res.json({ success: true, deleted: tid });
  });
}

module.exports = { registerSuperAdminTenantsRoutes };
