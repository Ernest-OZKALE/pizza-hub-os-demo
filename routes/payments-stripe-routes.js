'use strict';

/**
 * Pizza Hub OS — Module 2 : Routes Paiement en ligne Stripe (CB, Apple Pay, Google Pay + Fallback Démo).
 * Conserve SEC-041 (publicOrderLimiter + resolveTenantProductsList + 0 fallback clientUnit).
 */

function registerPaymentsStripeRoutes(app, deps = {}) {
  const pass = (_req, _res, next) => next();
  const {
    StripeLib = null,
    requireValidLicense = pass,
    publicOrderLimiter = pass,
    readTenantPayments = () => ({ mode: 'test', publishable_key: '', secret_key: '', webhook_secret: '' }),
    writeTenantPayments = () => ({ mode: 'test', publishable_key: '', secret_key: '', webhook_secret: '' }),
    resolveTenantProductsList = async () => ({ products: [] }),
    resolveWooProductId = () => 0,
    evaluatePromosForTenant = () => ({ total_discount: 0 }),
    readTenantLoyalty = () => ({ config: { enabled: false }, accounts: {} }),
    normalizePhone = (s) => String(s || ''),
    emitToTenant = () => {}
  } = deps;

  app.get('/api/payments/config', (req, res) => {
    const cfg = readTenantPayments(req.tenant.tenant_id);
    const configured = Boolean(StripeLib && cfg.publishable_key && cfg.secret_key);
    res.json({
      tenant_id: req.tenant.tenant_id,
      enabled: configured,
      demo_mode: !configured,
      mode: cfg.mode,
      publishable_key: configured ? cfg.publishable_key : '',
      has_secret_key: Boolean(cfg.secret_key),
      has_webhook_secret: Boolean(cfg.webhook_secret)
    });
  });

  app.post('/api/payments/config', requireValidLicense, (req, res) => {
    const saved = writeTenantPayments(req.tenant.tenant_id, req.body || {});
    const configured = Boolean(StripeLib && saved.publishable_key && saved.secret_key);
    res.json({
      success: true,
      tenant_id: req.tenant.tenant_id,
      enabled: configured,
      demo_mode: !configured,
      mode: saved.mode,
      publishable_key: configured ? saved.publishable_key : ''
    });
  });

  app.post('/api/payments/create-intent', publicOrderLimiter, async (req, res) => {
    try {
      const tid = req.tenant.tenant_id;
      const body = req.body || {};
      const items = Array.isArray(body.line_items) ? body.line_items : [];
      if (items.length === 0 || items.length > 100) {
        return res.status(400).json({ error: 'Panier vide ou invalide.' });
      }

      // Recalcul sécurisé du montant côté serveur basé sur le catalogue officiel du tenant (sync / WooCommerce / démo)
      let serverSubtotal = 0;
      const resolvedCat = await resolveTenantProductsList(req);
      const productsList = Array.isArray(resolvedCat?.products) ? resolvedCat.products : [];
      const prodById = new Map(productsList.map((p) => [Number(p.id), p]));

      for (const it of items) {
        const qty = Math.max(1, Math.min(50, parseInt(it?.quantity ?? it?.qty ?? 1, 10) || 1));
        const pid = parseInt(resolveWooProductId(it || {}, productsList), 10) || 0;
        const officialProd = prodById.get(pid);
        if (!officialProd) {
          return res.status(400).json({ error: `Produit introuvable dans le catalogue officiel (id=${pid}).` });
        }
        if (officialProd.stock_status === 'outofstock' || (officialProd.status && officialProd.status !== 'publish')) {
          return res.status(409).json({ error: `Le produit « ${officialProd.name} » est actuellement indisponible (Mode 86).` });
        }
        let authoritativeUnitPrice = Math.max(0, parseFloat(officialProd.price ?? officialProd.regular_price ?? 0) || 0);
        if (it?.variation_id && parseInt(it.variation_id, 10) > 0) {
          const reqVarId = parseInt(it.variation_id, 10);
          const prodVars = Array.isArray(officialProd.variations) ? officialProd.variations : [];
          if (prodVars.length > 0) {
            const matchedVar = prodVars.find((v) => Number(typeof v === 'object' ? v.id : v) === reqVarId);
            if (!matchedVar) {
              return res.status(400).json({ error: `Variation ${reqVarId} invalide pour « ${officialProd.name} ».` });
            }
            if (typeof matchedVar === 'object' && matchedVar.price !== undefined) {
              authoritativeUnitPrice = Math.max(0, parseFloat(matchedVar.price) || authoritativeUnitPrice);
            }
          }
        }
        serverSubtotal += authoritativeUnitPrice * qty;
      }
      serverSubtotal = Math.round(serverSubtotal * 100) / 100;

      // Appliquer remises validées côté serveur (promo + auto_rules + fidélité)
      let discountTotal = 0;
      const promoEval = evaluatePromosForTenant(tid, body.promo_code || '', serverSubtotal);
      discountTotal += promoEval.total_discount;

      if (body.loyalty_phone && body.loyalty_redeem) {
        const loy = readTenantLoyalty(tid);
        const phone = normalizePhone(body.loyalty_phone);
        const acc = loy.accounts[phone];
        if (loy.config.enabled && acc && acc.points >= loy.config.reward_threshold) {
          discountTotal += Number(loy.config.reward_value_eur || 5);
        }
      }

      const finalAmount = Math.max(0.50, Math.round((serverSubtotal - discountTotal) * 100) / 100);
      const payCfg = readTenantPayments(tid);

      if (!StripeLib || !payCfg.publishable_key || !payCfg.secret_key) {
        return res.json({
          mode: 'demo',
          demo_mode: true,
          amount_eur: finalAmount,
          subtotal_eur: serverSubtotal,
          discount_eur: Math.round(discountTotal * 100) / 100,
          client_secret: null
        });
      }

      const stripe = new StripeLib(payCfg.secret_key);
      const intent = await stripe.paymentIntents.create({
        amount: Math.round(finalAmount * 100),
        currency: 'eur',
        automatic_payment_methods: { enabled: true },
        metadata: {
          tenant_id: tid,
          promo_code: String(body.promo_code || ''),
          loyalty_phone: normalizePhone(body.loyalty_phone || '')
        }
      });

      return res.json({
        mode: 'stripe',
        demo_mode: false,
        publishable_key: payCfg.publishable_key,
        client_secret: intent.client_secret,
        payment_intent_id: intent.id,
        amount_eur: finalAmount,
        subtotal_eur: serverSubtotal,
        discount_eur: Math.round(discountTotal * 100) / 100
      });
    } catch (err) {
      console.error('[Stripe create-intent] Erreur:', err.message);
      return res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/payments/webhook', (req, res) => {
    try {
      const tid = req.tenant.tenant_id;
      const payCfg = readTenantPayments(tid);
      const sig = String(req.headers['stripe-signature'] || '').trim();
      if (!StripeLib || !payCfg.secret_key || !payCfg.webhook_secret) {
        return res.status(403).json({ error: 'Webhook Stripe non configuré pour cet établissement (secret requis).' });
      }
      if (!sig || !req.rawBody) {
        return res.status(400).json({ error: 'En-tête stripe-signature manquant.' });
      }
      const stripe = new StripeLib(payCfg.secret_key);
      const event = stripe.webhooks.constructEvent(req.rawBody, sig, payCfg.webhook_secret);

      if (event && event.type === 'payment_intent.succeeded') {
        const pi = event.data?.object || {};
        console.log(`💳 [${tid}] Paiement Stripe confirmé : ${pi.id} (${(pi.amount || 0) / 100} EUR)`);
        emitToTenant(tid, 'payment_confirmed', { payment_intent_id: pi.id, amount_eur: (pi.amount || 0) / 100 });
      }
      return res.json({ received: true });
    } catch (err) {
      console.error('[Stripe webhook] Signature invalide:', err.message);
      return res.status(400).json({ error: `Webhook Error: ${err.message}` });
    }
  });
}

module.exports = { registerPaymentsStripeRoutes };
