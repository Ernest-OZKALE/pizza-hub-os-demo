'use strict';

const crypto = require('crypto');
const store = require('../db/sqlite-store');

const ALLOWED_PROVIDERS = ['simulator', 'stripe_terminal', 'sumup'];
const activePayments = new Map(); // paymentId -> payment record

function getTenantTpeConfig(tenantId) {
  const tid = String(tenantId || 'default');
  const saved = store.dbGetKV('tpe_config', tid, null) || {};
  return {
    enabled: Boolean(saved.enabled),
    provider: ALLOWED_PROVIDERS.includes(saved.provider) ? saved.provider : 'simulator',
    reader_id: String(saved.reader_id || '').trim(),
    merchant_code: String(saved.merchant_code || '').trim(),
    api_key: String(saved.api_key || '').trim(),
    currency: String(saved.currency || 'EUR').toUpperCase()
  };
}

function getPublicTpeConfig(tenantId) {
  const cfg = getTenantTpeConfig(tenantId);
  return {
    enabled: cfg.enabled,
    provider: cfg.provider,
    reader_id: cfg.reader_id,
    merchant_code: cfg.merchant_code,
    has_api_key: Boolean(cfg.api_key),
    currency: cfg.currency
  };
}

function saveTenantTpeConfig(tenantId, input = {}) {
  const tid = String(tenantId || 'default');
  const cur = getTenantTpeConfig(tid);
  const next = {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : cur.enabled,
    provider: ALLOWED_PROVIDERS.includes(input.provider) ? input.provider : cur.provider,
    reader_id: input.reader_id !== undefined ? String(input.reader_id || '').trim().slice(0, 120) : cur.reader_id,
    merchant_code: input.merchant_code !== undefined ? String(input.merchant_code || '').trim().slice(0, 80) : cur.merchant_code,
    api_key: (input.api_key !== undefined && String(input.api_key).trim() !== '')
      ? String(input.api_key).trim().slice(0, 240)
      : cur.api_key,
    currency: 'EUR',
    updated_at: new Date().toISOString()
  };
  store.dbSetKV('tpe_config', tid, next);
  return getPublicTpeConfig(tid);
}

async function createStripeConnectionToken(tenantId, StripeLib) {
  const cfg = getTenantTpeConfig(tenantId);
  if (cfg.provider !== 'stripe_terminal') {
    throw new Error('Le pilote actif n\'est pas Stripe Terminal.');
  }
  const secret = cfg.api_key || String(process.env.STRIPE_SECRET_KEY || '').trim();
  if (!StripeLib || !secret) {
    throw new Error('Clé secrète Stripe manquante pour Stripe Terminal.');
  }
  const stripe = new StripeLib(secret);
  const token = await stripe.terminal.connectionTokens.create();
  return { secret: token.secret };
}

async function startTpePayment(tenantId, input = {}, StripeLib = null) {
  const tid = String(tenantId || 'default');
  const cfg = getTenantTpeConfig(tid);
  const amountEur = Math.round((Number(input.amount_eur || 0)) * 100) / 100;
  if (!Number.isFinite(amountEur) || amountEur <= 0) {
    const err = new Error('Montant TPE invalide (> 0 € requis).');
    err.statusCode = 400;
    throw err;
  }

  const amountCents = Math.round(amountEur * 100);
  const paymentId = 'tpe_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex');
  const orderId = input.order_id ? Number(input.order_id) : 0;
  const reference = String(input.reference || (orderId ? `CMD-${orderId}` : paymentId)).slice(0, 60);

  // Driver 1 : Simulateur intégré (sandbox / validation borne & POS avant réception TPE)
  if (cfg.provider === 'simulator' || !cfg.enabled) {
    const outcome = String(input.simulate_outcome || 'succeeded').toLowerCase();
    const initialStatus = ['pending', 'succeeded', 'declined', 'cancelled'].includes(outcome) ? outcome : 'succeeded';
    const rec = {
      payment_id: paymentId,
      tenant_id: tid,
      provider: 'simulator',
      reader_id: cfg.reader_id || 'SIM-READER-01',
      order_id: orderId,
      reference,
      amount_eur: amountEur,
      currency: 'EUR',
      status: initialStatus,
      external_id: 'sim_' + paymentId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    activePayments.set(paymentId, rec);
    return rec;
  }

  // Driver 2 : Stripe Terminal Cloud Reader (WisePOS E / S700)
  if (cfg.provider === 'stripe_terminal') {
    const secret = cfg.api_key || String(process.env.STRIPE_SECRET_KEY || '').trim();
    if (!StripeLib || !secret || !cfg.reader_id) {
      const err = new Error('Configuration Stripe Terminal incomplète (clé API + Reader ID requis).');
      err.statusCode = 400;
      throw err;
    }
    const stripe = new StripeLib(secret);
    const pi = await stripe.paymentIntents.create({
      amount: amountCents,
      currency: 'eur',
      payment_method_types: ['card_present'],
      capture_method: 'automatic',
      metadata: { tenant_id: tid, order_id: String(orderId), reference }
    });
    await stripe.terminal.readers.processPaymentIntent(cfg.reader_id, { payment_intent: pi.id });
    const rec = {
      payment_id: paymentId,
      tenant_id: tid,
      provider: 'stripe_terminal',
      reader_id: cfg.reader_id,
      order_id: orderId,
      reference,
      amount_eur: amountEur,
      currency: 'EUR',
      status: 'pending',
      external_id: pi.id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    activePayments.set(paymentId, rec);
    return rec;
  }

  // Driver 3 : SumUp Cloud API (SumUp Solo)
  if (cfg.provider === 'sumup') {
    if (!cfg.api_key || !cfg.merchant_code || !cfg.reader_id) {
      const err = new Error('Configuration SumUp incomplète (API Key + Merchant Code + Reader ID requis).');
      err.statusCode = 400;
      throw err;
    }
    const resp = await fetch(`https://api.sumup.com/v0.1/merchants/${encodeURIComponent(cfg.merchant_code)}/readers/${encodeURIComponent(cfg.reader_id)}/checkout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.api_key}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        total_amount: { currency: 'EUR', minor_unit: 2, value: amountCents },
        description: `Commande ${reference}`
      }),
      signal: AbortSignal.timeout(8000)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const err = new Error(data.message || data.detail || `Erreur SumUp Cloud (${resp.status})`);
      err.statusCode = 502;
      throw err;
    }
    const rec = {
      payment_id: paymentId,
      tenant_id: tid,
      provider: 'sumup',
      reader_id: cfg.reader_id,
      order_id: orderId,
      reference,
      amount_eur: amountEur,
      currency: 'EUR',
      status: 'pending',
      external_id: String(data?.data?.client_transaction_id || data?.id || paymentId),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    activePayments.set(paymentId, rec);
    return rec;
  }

  throw new Error('Fournisseur TPE non pris en charge.');
}

async function getTpePaymentStatus(tenantId, paymentId, StripeLib = null) {
  const rec = activePayments.get(String(paymentId || ''));
  if (!rec) {
    const err = new Error('Transaction TPE introuvable.');
    err.statusCode = 404;
    throw err;
  }
  if (rec.tenant_id !== String(tenantId || 'default')) {
    const err = new Error('Accès refusé à cette transaction TPE.');
    err.statusCode = 403;
    throw err;
  }

  if (rec.provider === 'stripe_terminal' && rec.status === 'pending' && StripeLib) {
    const cfg = getTenantTpeConfig(rec.tenant_id);
    const secret = cfg.api_key || String(process.env.STRIPE_SECRET_KEY || '').trim();
    if (secret) {
      const stripe = new StripeLib(secret);
      const pi = await stripe.paymentIntents.retrieve(rec.external_id);
      if (pi.status === 'succeeded') rec.status = 'succeeded';
      else if (pi.status === 'canceled') rec.status = 'cancelled';
      else if (pi.last_payment_error) rec.status = 'declined';
      rec.updated_at = new Date().toISOString();
    }
  }
  return rec;
}

async function cancelTpePayment(tenantId, paymentId, StripeLib = null) {
  const rec = activePayments.get(String(paymentId || ''));
  if (!rec) {
    const err = new Error('Transaction TPE introuvable.');
    err.statusCode = 404;
    throw err;
  }
  if (rec.tenant_id !== String(tenantId || 'default')) {
    const err = new Error('Accès refusé à cette transaction TPE.');
    err.statusCode = 403;
    throw err;
  }
  if (rec.status === 'succeeded') {
    const err = new Error('Impossible d\'annuler un paiement TPE déjà encaissé.');
    err.statusCode = 409;
    throw err;
  }

  if (rec.provider === 'stripe_terminal' && StripeLib) {
    const cfg = getTenantTpeConfig(rec.tenant_id);
    const secret = cfg.api_key || String(process.env.STRIPE_SECRET_KEY || '').trim();
    if (secret && cfg.reader_id) {
      const stripe = new StripeLib(secret);
      try { await stripe.terminal.readers.cancelAction(cfg.reader_id); } catch (e) {}
      try { await stripe.paymentIntents.cancel(rec.external_id); } catch (e) {}
    }
  } else if (rec.provider === 'sumup') {
    const cfg = getTenantTpeConfig(rec.tenant_id);
    if (cfg.api_key && cfg.merchant_code && cfg.reader_id) {
      try {
        await fetch(`https://api.sumup.com/v0.1/merchants/${encodeURIComponent(cfg.merchant_code)}/readers/${encodeURIComponent(cfg.reader_id)}/terminate`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${cfg.api_key}` },
          signal: AbortSignal.timeout(5000)
        });
      } catch (e) {}
    }
  }

  rec.status = 'cancelled';
  rec.updated_at = new Date().toISOString();
  return rec;
}

module.exports = {
  ALLOWED_PROVIDERS,
  getTenantTpeConfig,
  getPublicTpeConfig,
  saveTenantTpeConfig,
  createStripeConnectionToken,
  startTpePayment,
  getTpePaymentStatus,
  cancelTpePayment
};
