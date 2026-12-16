'use strict';

const crypto = require('crypto');

function registerSaasBillingRoutes(app, deps) {
  const {
    saasBilling,
    sqliteStore,
    watchdog,
    StripeLib,
    createRateLimiter,
    requireAdminSecret,
    requireTenantOperator,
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

  const publicSaasLimiter = typeof createRateLimiter === 'function'
    ? createRateLimiter({ windowMs: 15 * 60 * 1000, max: 6, message: 'Trop de demandes envoyées. Réessayez dans 15 minutes.' })
    : (req, res, next) => next();

  app.get('/api/saas/catalog', (req, res) => {
    const cat = saasBilling.getSaasCatalog();
    const publicCat = {
      ...cat,
      subscription: {
        name: cat.subscription.name,
        description: cat.subscription.description,
        monthly_no_commit_ht: cat.subscription.monthly_no_commit_ht,
        monthly_12m_ht: cat.subscription.monthly_12m_ht,
        monthly_24m_ht: cat.subscription.monthly_24m_ht,
        monthly_36m_ht: cat.subscription.monthly_36m_ht
      },
      hardware: cat.hardware.map(({ supplier_cost_ht, ...pub }) => pub)
    };
    res.json(publicCat);
  });

  app.post('/api/saas/quote', (req, res) => {
    const quote = saasBilling.calculateSaasBundleQuote(req.body || {});
    const { profitability, ...clientQuote } = quote;
    res.json(clientQuote);
  });

  const checkoutIdempotencyCache = new Map();
  const hasDangerousInput = (v) => /<\s*\/?\s*script|javascript:|on[a-z]+\s*=/i.test(String(v || ''));

  app.post('/api/saas/checkout', publicSaasLimiter, async (req, res) => {
    try {
      const b = req.body || {};
      if (hasDangerousInput(b.restaurant_name) || hasDangerousInput(b.contact_name) || hasDangerousInput(b.email)) {
        return res.status(400).json({ error: 'Caractères non autorisés détectés dans le formulaire.' });
      }
      const idemKey = String(req.headers?.['idempotency-key'] || b.idempotency_key || '').trim().slice(0, 80);
      const now = Date.now();
      if (idemKey) {
        const cached = checkoutIdempotencyCache.get(idemKey);
        if (cached && cached.expiresAt > now) {
          return res.json({ ...cached.payload, idempotent_replay: true });
        }
      }
      const result = await saasBilling.createSaasCheckoutSession(StripeLib, b, getPublicBaseUrl(req));
      const { profitability, ...clientQuote } = result.quote || {};
      const responsePayload = { ...result, quote: clientQuote };
      if (idemKey) {
        checkoutIdempotencyCache.set(idemKey, { payload: responsePayload, expiresAt: now + 5 * 60 * 1000 });
        if (checkoutIdempotencyCache.size > 500) {
          for (const [k, v] of checkoutIdempotencyCache.entries()) {
            if (v.expiresAt <= now) checkoutIdempotencyCache.delete(k);
          }
        }
      }
      res.json(responsePayload);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/saas/partners/apply', publicSaasLimiter, async (req, res) => {
    try {
      const b = req.body || {};
      if (hasDangerousInput(b.company) || hasDangerousInput(b.contact_name) || hasDangerousInput(b.message)) {
        return res.status(400).json({ error: 'Caractères non autorisés détectés dans le formulaire.' });
      }
      const company = String(b.company || b.restaurant_name || '').trim().slice(0, 120);
      const contact_name = String(b.contact_name || '').trim().slice(0, 120);
      const email = String(b.email || '').trim().toLowerCase().slice(0, 160);
      const phone = String(b.phone || '').trim().slice(0, 40);
      const profile = String(b.profile || 'Revendeur / Installateur CHR').trim().slice(0, 80);
      const volume = String(b.estimated_clients || '5 à 15 restaurants / an').trim().slice(0, 60);
      const notes = String(b.message || '').trim().slice(0, 500);

      if (!company || !contact_name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Merci de renseigner votre société, votre nom et une adresse email valide.' });
      }

      const leads = readSaasLeads();
      const rec = {
        id: 'partner_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex'),
        type: 'reseller',
        restaurant_name: `[REVENDEUR] ${company}`,
        company,
        contact_name,
        email,
        phone,
        plan: `Partenaire (${profile} • ${volume})`,
        notes,
        status: 'new',
        created_at: new Date().toISOString()
      };
      leads.unshift(rec);
      writeSaasLeads(leads.slice(0, 500));

      try {
        const smtp = getSmtpConfig();
        const transporter = createSmtpTransporter();
        if (smtp.configured && transporter) {
          await transporter.sendMail({
            from: smtp.from,
            to: process.env.ALERT_EMAIL_TO || smtp.user,
            subject: `[Pizza Hub OS] Nouvelle candidature Revendeur : ${company}`,
            text: `Société: ${company}\nContact: ${contact_name}\nEmail: ${email}\nTéléphone: ${phone}\nProfil: ${profile}\nObjectif volume: ${volume}\nMessage: ${notes || '—'}`
          });
        }
      } catch (mailErr) {}

      res.status(201).json({
        success: true,
        id: rec.id,
        message: 'Votre demande de partenariat revendeur a bien été enregistrée. Notre équipe vous recontacte sous 24 heures ouvrées.'
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/saas/stripe/webhook', (req, res) => {
    try {
      const sig = req.headers['stripe-signature'];
      const whSecret = String(process.env.STRIPE_SAAS_WEBHOOK_SECRET || '').trim();
      const stripe = saasBilling.getSaasStripeClient(StripeLib);
      if (!stripe || !whSecret) {
        return res.status(403).json({ error: 'Webhook Stripe SaaS non configuré (STRIPE_SAAS_WEBHOOK_SECRET manquant).' });
      }
      if (!sig || !req.rawBody) {
        return res.status(400).json({ error: 'Signature Stripe manquante.' });
      }
      const event = stripe.webhooks.constructEvent(req.rawBody, sig, whSecret);
      const outcome = saasBilling.handleSaasStripeEvent(event, {
        readTenants,
        writeTenants,
        normalizeTenantRecord,
        generateAutoTenantId,
        generateLicenseKey
      });
      res.json({ received: true, outcome });
    } catch (err) {
      console.error('[Stripe SaaS Webhook]', err.message);
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/tenant/billing-status', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const t = req.tenant || {};
    const daysLeft = saasBilling.diffCalendarDays(t.expires_at, new Date());
    res.json({
      tenant_id: t.tenant_id,
      name: t.name,
      plan: t.plan || 'pro',
      status: t.status || 'active',
      expires_at: t.expires_at || '',
      days_remaining: daysLeft,
      commitment_months: Number(t.commitment_months || 0),
      commitment_end_at: t.commitment_end_at || '',
      mrr_eur: Number(t.mrr_eur || 0),
      has_stripe_portal: Boolean(t.stripe_customer_id && process.env.STRIPE_SAAS_SECRET_KEY),
      stripe_configured: Boolean(process.env.STRIPE_SAAS_SECRET_KEY)
    });
  });

  app.post(['/api/saas/portal', '/api/tenant/billing-portal'], requireTenantOperator({ roles: ['manager', 'pos'] }), async (req, res) => {
    try {
      const stripe = saasBilling.getSaasStripeClient(StripeLib);
      if (!stripe) return res.status(400).json({ error: 'Le portail de facturation Stripe n\'est pas encore activé sur ce serveur.' });
      const customerId = String(req.tenant?.stripe_customer_id || '').trim();
      if (!customerId) return res.status(400).json({ error: 'Aucun abonnement Stripe direct n\'est rattaché à cet établissement (essai ou licence gérée par un partenaire).' });
      const returnUrl = req.tenant?.wp_url
        ? `${req.tenant.wp_url}/wp-admin/admin.php?page=pizza-hub-os&tab=settings`
        : `${getPublicBaseUrl(req)}/pos.html?tenant=${encodeURIComponent(req.tenant.tenant_id)}`;
      const portal = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl
      });
      res.json({ url: portal.url });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/admin/billing/run-lifecycle', requireAdminSecret, async (req, res) => {
    try {
      const outcome = await saasBilling.evaluateLicenseLifecycle({
        readTenants,
        writeTenants,
        sendEmail: async ({ to, subject, text }) => {
          const smtp = getSmtpConfig();
          const tr = createSmtpTransporter();
          if (!smtp.configured || !tr || !to) return;
          await tr.sendMail({ from: smtp.from, to, subject, text });
        },
        sendAdminAlert: (opts) => watchdog.sendAlert({ ...opts, createSmtpTransporter, smtpFrom: getSmtpConfig().from })
      });
      res.json({ success: true, ...outcome });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/admin/saas/catalog', requireAdminSecret, (req, res) => {
    res.json({
      catalog: saasBilling.getSaasCatalog(),
      stripe_configured: Boolean(process.env.STRIPE_SAAS_SECRET_KEY)
    });
  });

  app.post('/admin/saas/catalog', requireAdminSecret, (req, res) => {
    const saved = saasBilling.saveSaasCatalog(req.body || {});
    res.json({ success: true, catalog: saved });
  });

  app.post('/admin/saas/simulate-profit', requireAdminSecret, (req, res) => {
    res.json(saasBilling.calculateSaasBundleQuote(req.body || {}));
  });

  app.get('/admin/saas/orders', requireAdminSecret, (req, res) => {
    res.json({ orders: sqliteStore.dbListSaasOrders(100) });
  });
}

module.exports = { registerSaasBillingRoutes };
