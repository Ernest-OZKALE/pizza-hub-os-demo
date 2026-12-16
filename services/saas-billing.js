'use strict';

const crypto = require('crypto');
const store = require('../db/sqlite-store');

const DEFAULT_SAAS_CATALOG = {
  currency: 'EUR',
  vat_rate: 20,
  trial_days: 14,
  subscription: {
    name: 'Pizza Hub OS — Licence Tout-Inclus',
    description: 'Site Web + Caisse POS Pro + Cuisine KDS + App Table QR + TV Menu Board 4K + Mises à jour & Support',
    infra_cost_monthly_ht: 8,
    monthly_no_commit_ht: 119,
    monthly_12m_ht: 99,
    monthly_24m_ht: 89,
    monthly_36m_ht: 79,
    stripe_price_no_commit: '',
    stripe_price_12m: '',
    stripe_price_24m: '',
    stripe_price_36m: ''
  },
  setup: {
    label: 'Installation, paramétrage carte & formation équipe',
    fee_ht: 290,
    free_if_min_kiosks: 2,
    free_if_min_months: 24
  },
  hardware: [
    {
      id: 'kiosk_27',
      name: 'Borne Tactile 27"/32" + Pied + Imprimante + Support TPE',
      category: 'caisse_salle',
      supplier_cost_ht: 1250,
      buy_price_ht: 1890,
      lease_12m_ht: 139,
      lease_24m_ht: 89,
      lease_36m_ht: 69,
      max_qty: 10
    },
    {
      id: 'pos_pack',
      name: 'Pack Caisse POS Pro (Écran tactile 15" + Tiroir-caisse + Imprimante 80mm)',
      category: 'caisse_salle',
      supplier_cost_ht: 480,
      buy_price_ht: 790,
      lease_12m_ht: 59,
      lease_24m_ht: 39,
      lease_36m_ht: 29,
      max_qty: 6
    },
    {
      id: 'kds_screen',
      name: 'Écran Cuisine KDS 22" + Support mural renforcé',
      category: 'caisse_salle',
      supplier_cost_ht: 240,
      buy_price_ht: 390,
      lease_12m_ht: 29,
      lease_24m_ht: 19,
      lease_36m_ht: 15,
      max_qty: 6
    },
    {
      id: 'tv_board',
      name: 'TV Menu Board 4K 43" + Box HDMI pré-configurée',
      category: 'caisse_salle',
      supplier_cost_ht: 380,
      buy_price_ht: 590,
      lease_12m_ht: 45,
      lease_24m_ht: 29,
      lease_36m_ht: 22,
      max_qty: 6
    },
    {
      id: 'tpe_stand',
      name: 'Terminal CB TPE connecté + Support comptoir/borne',
      category: 'caisse_salle',
      supplier_cost_ht: 140,
      buy_price_ht: 240,
      lease_12m_ht: 19,
      lease_24m_ht: 12,
      lease_36m_ht: 9,
      max_qty: 10
    },
    {
      id: 'buzzer_pack',
      name: 'Pack Bipeurs Clients Sans Fil (Base + 16 palets vibrants/lumineux couplés Caisse/KDS)',
      category: 'caisse_salle',
      supplier_cost_ht: 110,
      buy_price_ht: 249,
      lease_12m_ht: 22,
      lease_24m_ht: 15,
      lease_36m_ht: 12,
      max_qty: 4
    },
    {
      id: 'label_printer',
      name: 'Imprimante Étiquettes Thermiques (Scellés sacs livraison Uber/Deliveroo & DLC cuisine)',
      category: 'caisse_salle',
      supplier_cost_ht: 120,
      buy_price_ht: 229,
      lease_12m_ht: 19,
      lease_24m_ht: 14,
      lease_36m_ht: 10,
      max_qty: 4
    },
    {
      id: 'cctv_pack',
      name: 'Pack Vidéoprotection IP Pro (4 caméras IR Caisse/Salle/Cuisine + NVR + Kit légal préfecture)',
      category: 'securite_reseau',
      supplier_cost_ht: 490,
      buy_price_ht: 1190,
      lease_12m_ht: 89,
      lease_24m_ht: 59,
      lease_36m_ht: 45,
      max_qty: 4
    },
    {
      id: 'network_4g',
      name: 'Pack Réseau Pro Anti-Coupure (Routeur + Bascule 4G auto TPE/Caisse + Wi-Fi Invité isolé)',
      category: 'securite_reseau',
      supplier_cost_ht: 220,
      buy_price_ht: 449,
      lease_12m_ht: 35,
      lease_24m_ht: 24,
      lease_36m_ht: 19,
      max_qty: 3
    },
    {
      id: 'alarm_sound',
      name: 'Pack Alarme Intrusion Sans Fil & Sonorisation d\'Ambiance Salle',
      category: 'securite_reseau',
      supplier_cost_ht: 310,
      buy_price_ht: 690,
      lease_12m_ht: 52,
      lease_24m_ht: 35,
      lease_36m_ht: 27,
      max_qty: 3
    },
    {
      id: 'brand_print_pack',
      name: 'Pack Identité Visuelle & Menus Papier (Création Logo + Charte + 500 Menus/Flyers QR)',
      category: 'image_marketing',
      supplier_cost_ht: 140,
      buy_price_ht: 490,
      lease_12m_ht: 39,
      lease_24m_ht: 25,
      lease_36m_ht: 19,
      max_qty: 4
    },
    {
      id: 'local_visibility',
      name: 'Pack Visibilité Locale & Avis 5★ (Fiche Google Business optimisée + Plaques QR Tables)',
      category: 'image_marketing',
      supplier_cost_ht: 60,
      buy_price_ht: 290,
      lease_12m_ht: 24,
      lease_24m_ht: 16,
      lease_36m_ht: 12,
      max_qty: 4
    },
    {
      id: 'social_media_pack',
      name: 'Pack Lancement Réseaux Sociaux (Création Instagram/TikTok/FB + Kit 15 publications)',
      category: 'image_marketing',
      supplier_cost_ht: 90,
      buy_price_ht: 390,
      lease_12m_ht: 32,
      lease_24m_ht: 21,
      lease_36m_ht: 16,
      max_qty: 3
    },
    {
      id: 'pc_maintenance',
      name: 'Pack Poste Back-Office / Caisse Secours & Maintenance PC Préventive',
      category: 'info_maintenance',
      supplier_cost_ht: 260,
      buy_price_ht: 540,
      lease_12m_ht: 42,
      lease_24m_ht: 29,
      lease_36m_ht: 22,
      max_qty: 6
    }
  ]
};

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function mergeHardwareWithDefaults(savedList) {
  if (!Array.isArray(savedList) || savedList.length === 0) {
    return JSON.parse(JSON.stringify(DEFAULT_SAAS_CATALOG.hardware));
  }
  const defById = new Map(DEFAULT_SAAS_CATALOG.hardware.map((h) => [h.id, h]));
  const seen = new Set();
  const merged = savedList.map((item) => {
    const def = defById.get(item.id);
    seen.add(item.id);
    return {
      ...(def || {}),
      ...item,
      // Normalise les anciennes catégories unitaires vers les 4 pôles si non personnalisées
      category: ['caisse_salle', 'securite_reseau', 'image_marketing', 'info_maintenance'].includes(item.category)
        ? item.category
        : (def ? def.category : (item.category || 'caisse_salle'))
    };
  });
  for (const def of DEFAULT_SAAS_CATALOG.hardware) {
    if (!seen.has(def.id)) {
      merged.push(JSON.parse(JSON.stringify(def)));
    }
  }
  return merged;
}

function getSaasCatalog() {
  const saved = store.dbGetSaasCatalog();
  if (!saved || typeof saved !== 'object') {
    store.dbSaveSaasCatalog(DEFAULT_SAAS_CATALOG);
    return JSON.parse(JSON.stringify(DEFAULT_SAAS_CATALOG));
  }
  return {
    ...DEFAULT_SAAS_CATALOG,
    ...saved,
    subscription: { ...DEFAULT_SAAS_CATALOG.subscription, ...(saved.subscription || {}) },
    setup: { ...DEFAULT_SAAS_CATALOG.setup, ...(saved.setup || {}) },
    hardware: mergeHardwareWithDefaults(saved.hardware)
  };
}

function saveSaasCatalog(input) {
  const cur = getSaasCatalog();
  const b = (input && typeof input === 'object') ? input : {};
  const nextSub = { ...cur.subscription };
  if (b.subscription && typeof b.subscription === 'object') {
    ['monthly_no_commit_ht', 'monthly_12m_ht', 'monthly_24m_ht', 'monthly_36m_ht', 'infra_cost_monthly_ht'].forEach((k) => {
      if (b.subscription[k] !== undefined) nextSub[k] = Math.max(0, round2(b.subscription[k]));
    });
    ['name', 'description', 'stripe_price_no_commit', 'stripe_price_12m', 'stripe_price_24m', 'stripe_price_36m'].forEach((k) => {
      if (b.subscription[k] !== undefined) nextSub[k] = String(b.subscription[k] || '').trim().slice(0, 240);
    });
  }
  const nextSetup = { ...cur.setup };
  if (b.setup && typeof b.setup === 'object') {
    if (b.setup.label !== undefined) nextSetup.label = String(b.setup.label || '').trim().slice(0, 160);
    if (b.setup.fee_ht !== undefined) nextSetup.fee_ht = Math.max(0, round2(b.setup.fee_ht));
    if (b.setup.free_if_min_kiosks !== undefined) nextSetup.free_if_min_kiosks = Math.max(0, parseInt(b.setup.free_if_min_kiosks, 10) || 0);
    if (b.setup.free_if_min_months !== undefined) nextSetup.free_if_min_months = Math.max(0, parseInt(b.setup.free_if_min_months, 10) || 0);
  }
  let nextHardware = cur.hardware;
  if (Array.isArray(b.hardware) && b.hardware.length > 0) {
    nextHardware = b.hardware.slice(0, 40).map((item, idx) => ({
      id: String(item.id || `hw_${idx + 1}`).replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || `hw_${idx + 1}`,
      name: String(item.name || 'Équipement').trim().slice(0, 140),
      category: String(item.category || 'materiel').trim().slice(0, 40),
      supplier_cost_ht: Math.max(0, round2(item.supplier_cost_ht)),
      buy_price_ht: Math.max(0, round2(item.buy_price_ht)),
      lease_12m_ht: Math.max(0, round2(item.lease_12m_ht)),
      lease_24m_ht: Math.max(0, round2(item.lease_24m_ht)),
      lease_36m_ht: Math.max(0, round2(item.lease_36m_ht)),
      max_qty: Math.max(1, Math.min(50, parseInt(item.max_qty ?? 10, 10) || 10))
    }));
  }
  const merged = {
    currency: 'EUR',
    vat_rate: b.vat_rate !== undefined ? Math.max(0, Math.min(30, round2(b.vat_rate))) : cur.vat_rate,
    trial_days: b.trial_days !== undefined ? Math.max(0, Math.min(90, parseInt(b.trial_days, 10) || 14)) : cur.trial_days,
    subscription: nextSub,
    setup: nextSetup,
    hardware: nextHardware,
    updated_at: new Date().toISOString()
  };
  return store.dbSaveSaasCatalog(merged);
}

function getSoftwareMonthlyRate(sub, commitmentMonths) {
  if (commitmentMonths >= 36) return round2(sub.monthly_36m_ht);
  if (commitmentMonths >= 24) return round2(sub.monthly_24m_ht);
  if (commitmentMonths >= 12) return round2(sub.monthly_12m_ht);
  return round2(sub.monthly_no_commit_ht);
}

function getHardwareLeaseRate(hwItem, commitmentMonths) {
  if (commitmentMonths >= 36) return round2(hwItem.lease_36m_ht);
  if (commitmentMonths >= 24) return round2(hwItem.lease_24m_ht);
  return round2(hwItem.lease_12m_ht);
}

function calculateSaasBundleQuote(input = {}, catalogOverride = null) {
  const catalog = catalogOverride || getSaasCatalog();
  const allowedCommits = [0, 12, 24, 36];
  const rawCommit = parseInt(input.commitment_months ?? 24, 10);
  const commitmentMonths = allowedCommits.includes(rawCommit) ? rawCommit : 24;
  // Leasing requires at least 12 months commitment to guarantee hardware ROI
  const requestedMode = String(input.hardware_mode || 'lease').toLowerCase() === 'buy' ? 'buy' : 'lease';
  const hardwareMode = (requestedMode === 'lease' && commitmentMonths < 12) ? 'buy' : requestedMode;

  const qtyMap = (input.hardware_quantities && typeof input.hardware_quantities === 'object')
    ? input.hardware_quantities
    : {};

  const softwareMonthlyHt = getSoftwareMonthlyRate(catalog.subscription, commitmentMonths);
  let hardwareMonthlyLeaseHt = 0;
  let hardwareUpfrontHt = 0;
  let totalSupplierCostHt = 0;
  let kioskCount = 0;
  const selectedHardware = [];

  for (const hw of catalog.hardware) {
    const qty = Math.max(0, Math.min(hw.max_qty || 10, parseInt(qtyMap[hw.id] ?? 0, 10) || 0));
    if (qty <= 0) continue;
    if (hw.category === 'borne' || hw.id.includes('kiosk')) kioskCount += qty;
    const supplierSub = round2(hw.supplier_cost_ht * qty);
    totalSupplierCostHt = round2(totalSupplierCostHt + supplierSub);

    if (hardwareMode === 'lease') {
      const unitLease = getHardwareLeaseRate(hw, commitmentMonths);
      const lineMonthly = round2(unitLease * qty);
      hardwareMonthlyLeaseHt = round2(hardwareMonthlyLeaseHt + lineMonthly);
      selectedHardware.push({
        id: hw.id,
        name: hw.name,
        qty,
        mode: 'lease',
        unit_monthly_ht: unitLease,
        line_monthly_ht: lineMonthly,
        unit_buy_ht: hw.buy_price_ht,
        line_upfront_ht: 0,
        supplier_cost_ht: supplierSub
      });
    } else {
      const lineUpfront = round2(hw.buy_price_ht * qty);
      hardwareUpfrontHt = round2(hardwareUpfrontHt + lineUpfront);
      selectedHardware.push({
        id: hw.id,
        name: hw.name,
        qty,
        mode: 'buy',
        unit_monthly_ht: 0,
        line_monthly_ht: 0,
        unit_buy_ht: hw.buy_price_ht,
        line_upfront_ht: lineUpfront,
        supplier_cost_ht: supplierSub
      });
    }
  }

  const freeSetup = Boolean(
    catalog.setup.free_if_min_kiosks > 0
    && kioskCount >= catalog.setup.free_if_min_kiosks
    && commitmentMonths >= (catalog.setup.free_if_min_months || 24)
  );
  const setupFeeHt = freeSetup ? 0 : round2(catalog.setup.fee_ht);
  const vatMult = 1 + (Number(catalog.vat_rate || 20) / 100);

  const monthlyHt = round2(softwareMonthlyHt + hardwareMonthlyLeaseHt);
  const monthlyTtc = round2(monthlyHt * vatMult);
  const upfrontHt = round2(hardwareUpfrontHt + setupFeeHt);
  const upfrontTtc = round2(upfrontHt * vatMult);

  const horizonMonths = commitmentMonths > 0 ? commitmentMonths : 12;
  const infraCostHorizon = round2((catalog.subscription.infra_cost_monthly_ht || 8) * horizonMonths);
  const ltvContractHt = round2(upfrontHt + (monthlyHt * horizonMonths));
  const totalCostHorizonHt = round2(totalSupplierCostHt + infraCostHorizon);
  const grossMarginEur = round2(ltvContractHt - totalCostHorizonHt);
  const grossMarginPct = ltvContractHt > 0 ? round2((grossMarginEur / ltvContractHt) * 100) : 0;

  // Months until upfront + net monthly cashflow recovers hardware purchase cost
  const netMonthlyContribution = Math.max(0, monthlyHt - (catalog.subscription.infra_cost_monthly_ht || 8));
  const remainingHardwareToRecover = Math.max(0, totalSupplierCostHt - upfrontHt);
  const paybackMonths = remainingHardwareToRecover <= 0
    ? 0
    : (netMonthlyContribution > 0 ? Math.ceil((remainingHardwareToRecover / netMonthlyContribution) * 10) / 10 : 99);

  return {
    currency: catalog.currency || 'EUR',
    vat_rate: catalog.vat_rate || 20,
    commitment_months: commitmentMonths,
    hardware_mode: hardwareMode,
    lease_forced_to_buy: requestedMode === 'lease' && commitmentMonths < 12,
    software_monthly_ht: softwareMonthlyHt,
    hardware_monthly_lease_ht: hardwareMonthlyLeaseHt,
    monthly_ht: monthlyHt,
    monthly_ttc: monthlyTtc,
    hardware_upfront_ht: hardwareUpfrontHt,
    setup_fee_ht: setupFeeHt,
    setup_fee_waived: freeSetup,
    upfront_ht: upfrontHt,
    upfront_ttc: upfrontTtc,
    first_payment_ttc: round2(monthlyTtc + upfrontTtc),
    selected_hardware: selectedHardware,
    profitability: {
      horizon_months: horizonMonths,
      hardware_supplier_cost_ht: totalSupplierCostHt,
      infra_cost_horizon_ht: infraCostHorizon,
      ltv_contract_ht: ltvContractHt,
      gross_margin_eur: grossMarginEur,
      gross_margin_pct: grossMarginPct,
      payback_months: paybackMonths
    }
  };
}

function getSaasStripeClient(StripeLib) {
  const secretKey = String(process.env.STRIPE_SAAS_SECRET_KEY || '').trim();
  if (!StripeLib || !secretKey) return null;
  return new StripeLib(secretKey);
}

async function createSaasCheckoutSession(StripeLib, input, baseUrl) {
  const catalog = getSaasCatalog();
  const quote = calculateSaasBundleQuote(input, catalog);
  const restaurantName = String(input.restaurant_name || '').trim().slice(0, 120);
  const contactName = String(input.contact_name || '').trim().slice(0, 120);
  const contactEmail = String(input.email || input.contact_email || '').trim().toLowerCase().slice(0, 160);
  const phone = String(input.phone || '').trim().slice(0, 40);
  const existingTenantId = String(input.tenant_id || '').trim();

  if (!restaurantName || !contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    throw new Error('Nom du restaurant et email valide obligatoires.');
  }

  const orderId = 'saas_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
  const vatMult = 1 + (Number(catalog.vat_rate || 20) / 100);
  const stripe = getSaasStripeClient(StripeLib);

  const meta = {
    saas_order_id: orderId,
    tenant_id: existingTenantId,
    restaurant_name: restaurantName,
    contact_name: contactName,
    contact_email: contactEmail,
    phone,
    commitment_months: String(quote.commitment_months),
    hardware_mode: quote.hardware_mode,
    monthly_ht: String(quote.monthly_ht),
    upfront_ht: String(quote.upfront_ht)
  };

  if (!stripe) {
    // Simulation mode when STRIPE_SAAS_SECRET_KEY is not yet configured in .env
    const rec = {
      id: orderId,
      tenant_id: existingTenantId,
      stripe_session_id: 'sim_cs_' + crypto.randomBytes(6).toString('hex'),
      restaurant_name: restaurantName,
      contact_name: contactName,
      contact_email: contactEmail,
      commitment_months: quote.commitment_months,
      monthly_ht: quote.monthly_ht,
      upfront_ht: quote.upfront_ht,
      hardware_cost_ht: quote.profitability.hardware_supplier_cost_ht,
      status: 'simulated_pending',
      quote
    };
    store.dbSaveSaasOrder(rec);
    return {
      mode: 'simulation',
      order_id: orderId,
      session_id: rec.stripe_session_id,
      checkout_url: null,
      message: 'STRIPE_SAAS_SECRET_KEY non configurée : devis sauvegardé en mode simulation (prêt à activer dès ajout de la clé Stripe).',
      quote
    };
  }

  const lineItems = [
    {
      price_data: {
        currency: 'eur',
        unit_amount: Math.round(quote.software_monthly_ht * vatMult * 100),
        recurring: { interval: 'month' },
        product_data: {
          name: `${catalog.subscription.name}${quote.commitment_months > 0 ? ` (Engagement ${quote.commitment_months} mois)` : ' (Sans engagement)'}`,
          description: catalog.subscription.description
        }
      },
      quantity: 1
    }
  ];

  for (const hw of quote.selected_hardware) {
    if (hw.mode === 'lease' && hw.unit_monthly_ht > 0) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          unit_amount: Math.round(hw.unit_monthly_ht * vatMult * 100),
          recurring: { interval: 'month' },
          product_data: {
            name: `Location ${hw.name} (${quote.commitment_months} mois)`
          }
        },
        quantity: hw.qty
      });
    } else if (hw.mode === 'buy' && hw.unit_buy_ht > 0) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          unit_amount: Math.round(hw.unit_buy_ht * vatMult * 100),
          product_data: {
            name: `Achat ${hw.name}`
          }
        },
        quantity: hw.qty
      });
    }
  }

  if (quote.setup_fee_ht > 0) {
    lineItems.push({
      price_data: {
        currency: 'eur',
        unit_amount: Math.round(quote.setup_fee_ht * vatMult * 100),
        product_data: {
          name: catalog.setup.label
        }
      },
      quantity: 1
    });
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer_email: contactEmail,
    line_items: lineItems,
    metadata: meta,
    subscription_data: { metadata: meta },
    allow_promotion_codes: true,
    billing_address_collection: 'required',
    success_url: `${baseUrl}/landing.html?checkout=success&order=${encodeURIComponent(orderId)}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/landing.html?checkout=cancelled&order=${encodeURIComponent(orderId)}`
  });

  store.dbSaveSaasOrder({
    id: orderId,
    tenant_id: existingTenantId,
    stripe_session_id: session.id,
    restaurant_name: restaurantName,
    contact_name: contactName,
    contact_email: contactEmail,
    commitment_months: quote.commitment_months,
    monthly_ht: quote.monthly_ht,
    upfront_ht: quote.upfront_ht,
    hardware_cost_ht: quote.profitability.hardware_supplier_cost_ht,
    status: 'checkout_open',
    quote
  });

  return {
    mode: 'stripe',
    order_id: orderId,
    session_id: session.id,
    checkout_url: session.url,
    quote
  };
}

function addMonthsIsoDate(months) {
  const d = new Date();
  d.setMonth(d.getMonth() + Number(months || 0));
  return d.toISOString().slice(0, 10);
}

function addDaysIsoDate(days) {
  return new Date(Date.now() + Number(days || 30) * 86400000).toISOString().slice(0, 10);
}

function handleSaasStripeEvent(event, helpers) {
  const type = String(event?.type || '');
  const obj = event?.data?.object || {};
  const meta = obj.metadata || obj.subscription_details?.metadata || {};
  const tenants = helpers.readTenants();

  if (type === 'checkout.session.completed') {
    const email = String(meta.contact_email || obj.customer_details?.email || obj.customer_email || '').trim().toLowerCase();
    const restName = String(meta.restaurant_name || 'Restaurant Client').trim();
    const contactName = String(meta.contact_name || obj.customer_details?.name || restName).trim();
    const commitMonths = Math.max(0, parseInt(meta.commitment_months || '0', 10) || 0);
    const monthlyHt = Math.max(0, round2(meta.monthly_ht || 0));
    const customerId = String(obj.customer || '');
    const subId = String(obj.subscription || '');
    const saasOrderId = String(meta.saas_order_id || '');

    let target = (meta.tenant_id ? tenants.find((t) => t.tenant_id === meta.tenant_id) : null)
      || (email ? tenants.find((t) => t.tenant_id !== 'default' && String(t.contact_email || '').toLowerCase() === email) : null);

    const existingOrders = store.dbListSaasOrders(100);
    const linkedOrder = existingOrders.find((o) => o.id === saasOrderId || (obj.id && o.stripe_session_id === obj.id));
    const hwSummary = linkedOrder?.quote?.selected_hardware || [];

    if (target) {
      target.plan = 'pro';
      target.status = 'active';
      target.expires_at = addDaysIsoDate(35);
      target.stripe_customer_id = customerId || target.stripe_customer_id;
      target.stripe_subscription_id = subId || target.stripe_subscription_id;
      target.commitment_months = commitMonths || target.commitment_months;
      if (commitMonths > 0) target.commitment_end_at = addMonthsIsoDate(commitMonths);
      if (monthlyHt > 0) target.mrr_eur = monthlyHt;
      if (hwSummary.length > 0) target.hardware = { mode: meta.hardware_mode || 'lease', items: hwSummary };
    } else {
      const tid = helpers.generateAutoTenantId(restName, tenants);
      let key = helpers.generateLicenseKey();
      while (tenants.some((t) => t.license_key === key)) key = helpers.generateLicenseKey();
      target = helpers.normalizeTenantRecord({
        tenant_id: tid,
        name: restName,
        contact_name: contactName,
        contact_email: email,
        plan: 'pro',
        status: 'active',
        license_key: key,
        expires_at: addDaysIsoDate(35),
        stripe_customer_id: customerId,
        stripe_subscription_id: subId,
        commitment_months: commitMonths,
        commitment_end_at: commitMonths > 0 ? addMonthsIsoDate(commitMonths) : '',
        mrr_eur: monthlyHt,
        hardware: { mode: meta.hardware_mode || 'lease', items: hwSummary },
        notes: `Abonnement Stripe SaaS (${commitMonths > 0 ? `Engagement ${commitMonths}m` : 'Sans engagement'})`
      });
      tenants.push(target);
    }
    helpers.writeTenants(tenants);

    if (linkedOrder) {
      store.dbSaveSaasOrder({
        ...linkedOrder,
        tenant_id: target.tenant_id,
        stripe_customer_id: customerId,
        stripe_subscription_id: subId,
        status: 'active'
      });
    }
    return { action: 'activated', tenant_id: target.tenant_id, license_key: target.license_key, status: target.status };
  }

  if (type === 'invoice.paid') {
    const subId = String(obj.subscription || '');
    const custId = String(obj.customer || '');
    const target = tenants.find((t) => (subId && t.stripe_subscription_id === subId) || (custId && t.stripe_customer_id === custId));
    if (target) {
      target.status = 'active';
      target.plan = target.plan === 'trial' ? 'pro' : target.plan;
      target.expires_at = addDaysIsoDate(35);
      helpers.writeTenants(tenants);
      return { action: 'renewed', tenant_id: target.tenant_id, expires_at: target.expires_at };
    }
    return { action: 'ignored_unknown_customer' };
  }

  if (type === 'invoice.payment_failed') {
    const subId = String(obj.subscription || '');
    const custId = String(obj.customer || '');
    const target = tenants.find((t) => (subId && t.stripe_subscription_id === subId) || (custId && t.stripe_customer_id === custId));
    if (target) {
      target.status = 'past_due';
      // 7-day grace window before license cutoff
      target.expires_at = addDaysIsoDate(7);
      helpers.writeTenants(tenants);
      return { action: 'marked_past_due', tenant_id: target.tenant_id, grace_until: target.expires_at };
    }
    return { action: 'ignored_unknown_customer' };
  }

  if (type === 'customer.subscription.updated') {
    const subId = String(obj.id || '');
    const custId = String(obj.customer || '');
    const target = tenants.find((t) => (subId && t.stripe_subscription_id === subId) || (custId && t.stripe_customer_id === custId));
    if (target) {
      const sStatus = String(obj.status || '').toLowerCase();
      if (sStatus === 'active' || sStatus === 'trialing') {
        target.status = 'active';
        if (obj.current_period_end) {
          target.expires_at = new Date(Number(obj.current_period_end) * 1000 + 5 * 86400000).toISOString().slice(0, 10);
        }
      } else if (sStatus === 'past_due') {
        target.status = 'past_due';
        target.expires_at = addDaysIsoDate(7);
      } else if (sStatus === 'canceled' || sStatus === 'unpaid') {
        target.status = 'suspended';
      }
      helpers.writeTenants(tenants);
      return { action: 'subscription_synced', tenant_id: target.tenant_id, status: target.status, expires_at: target.expires_at };
    }
    return { action: 'ignored_unknown_customer' };
  }

  if (type === 'customer.subscription.deleted') {
    const subId = String(obj.id || '');
    const custId = String(obj.customer || '');
    const target = tenants.find((t) => (subId && t.stripe_subscription_id === subId) || (custId && t.stripe_customer_id === custId));
    if (target) {
      target.status = 'suspended';
      helpers.writeTenants(tenants);
      return { action: 'suspended', tenant_id: target.tenant_id };
    }
    return { action: 'ignored_unknown_customer' };
  }

  return { action: 'unhandled', type };
}

function diffCalendarDays(targetIso, nowDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(targetIso || ''))) return null;
  const todayStr = (nowDate || new Date()).toISOString().slice(0, 10);
  const a = Date.parse(todayStr + 'T00:00:00Z');
  const b = Date.parse(String(targetIso) + 'T00:00:00Z');
  return Math.round((b - a) / 86400000);
}

/**
 * Évalue le cycle de vie de toutes les licences :
 * - J-3 et J0 avant expiration : relance email idempotente au gérant + journal
 * - Trial expiré (J < 0) : passage automatique en status = 'expired'
 * - Abonnement actif expiré (J < 0) : passage en 'past_due' avec grâce 7 jours
 * - Past_due après la grâce (J < 0) : passage en 'suspended'
 */
async function evaluateLicenseLifecycle({ readTenants, writeTenants, sendEmail, sendAdminAlert, now = new Date() } = {}) {
  const tenants = typeof readTenants === 'function' ? readTenants() : [];
  const todayDate = now instanceof Date ? now : new Date(now);
  let dirty = false;
  const actions = [];

  for (const t of tenants) {
    if (!t || t.tenant_id === 'default' || t.plan === 'lifetime') continue;
    if (t.status === 'suspended' || t.status === 'expired') continue;

    const daysLeft = diffCalendarDays(t.expires_at, todayDate);
    if (daysLeft === null) continue;

    const kvKey = `lc_${t.tenant_id}`;
    const state = store.dbGetKV('license_lifecycle', kvKey, {}) || {};

    // 1. Relance J-3 (1 à 3 jours restants)
    if (daysLeft >= 1 && daysLeft <= 3 && state.reminded_j3_for !== t.expires_at) {
      state.reminded_j3_for = t.expires_at;
      state.reminded_j3_at = todayDate.toISOString();
      store.dbSetKV('license_lifecycle', kvKey, state);
      store.dbAppendHealthEvent(t.tenant_id, 'info', 'LIC_REMINDER_J3', `Échéance dans ${daysLeft} jour(s) (${t.expires_at})`, { plan: t.plan });
      if (t.contact_email && typeof sendEmail === 'function') {
        try {
          await sendEmail({
            to: t.contact_email,
            subject: `Votre accès ${t.name} arrive à échéance dans ${daysLeft} jour(s)`,
            text: `Bonjour ${t.contact_name || t.name},\n\nVotre ${t.plan === 'trial' ? 'période d\'essai' : 'licence'} arrive à échéance le ${t.expires_at} (dans ${daysLeft} jour(s)).\n\nPensez à activer ou vérifier votre moyen de paiement pour éviter toute interruption de service sur vos écrans (caisse, borne, cuisine).\n\nBien cordialement.`
          });
        } catch (e) {}
      }
      actions.push({ tenant_id: t.tenant_id, action: 'reminder_j3', days_left: daysLeft });
      continue;
    }

    // 2. Relance J0 (expire aujourd'hui)
    if (daysLeft === 0 && state.reminded_j0_for !== t.expires_at) {
      state.reminded_j0_for = t.expires_at;
      state.reminded_j0_at = todayDate.toISOString();
      store.dbSetKV('license_lifecycle', kvKey, state);
      store.dbAppendHealthEvent(t.tenant_id, 'warn', 'LIC_EXPIRING_TODAY', `Échéance aujourd'hui (${t.expires_at})`, { plan: t.plan });
      if (t.contact_email && typeof sendEmail === 'function') {
        try {
          await sendEmail({
            to: t.contact_email,
            subject: `Dernier jour avant échéance — ${t.name}`,
            text: `Bonjour ${t.contact_name || t.name},\n\nVotre ${t.plan === 'trial' ? 'essai gratuit' : 'abonnement'} arrive à échéance aujourd'hui (${t.expires_at}).\n\nActivez votre abonnement ou mettez à jour votre carte pour conserver l'accès continu à votre établissement.`
          });
        } catch (e) {}
      }
      if (typeof sendAdminAlert === 'function') {
        try {
          await sendAdminAlert({
            tenantId: t.tenant_id,
            level: 'warn',
            code: 'LIC_EXPIRING_TODAY',
            title: `Échéance aujourd'hui : ${t.name}`,
            message: `Plan ${t.plan} · Contact ${t.contact_email || '—'}`
          });
        } catch (e) {}
      }
      actions.push({ tenant_id: t.tenant_id, action: 'reminder_j0', days_left: 0 });
      continue;
    }

    // 3. Date dépassée (daysLeft < 0)
    if (daysLeft < 0) {
      if (t.plan === 'trial') {
        t.status = 'expired';
        dirty = true;
        store.dbAppendHealthEvent(t.tenant_id, 'warn', 'TRIAL_EXPIRED', `Essai 14j expiré (${t.expires_at})`, {});
        actions.push({ tenant_id: t.tenant_id, action: 'trial_expired' });
      } else if (t.status === 'past_due') {
        t.status = 'suspended';
        dirty = true;
        store.dbAppendHealthEvent(t.tenant_id, 'error', 'PAST_DUE_SUSPENDED', `Suspension automatique après période de grâce (${t.expires_at})`, {});
        if (typeof sendAdminAlert === 'function') {
          try {
            await sendAdminAlert({
              tenantId: t.tenant_id,
              level: 'error',
              code: 'PAST_DUE_SUSPENDED',
              title: `Licence suspendue (impayé) : ${t.name}`,
              message: `Fin de grâce 7 jours dépassée (${t.expires_at}).`
            });
          } catch (e) {}
        }
        actions.push({ tenant_id: t.tenant_id, action: 'past_due_suspended' });
      } else if (t.status === 'active') {
        t.status = 'past_due';
        t.expires_at = new Date(todayDate.getTime() + 7 * 86400000).toISOString().slice(0, 10);
        dirty = true;
        store.dbAppendHealthEvent(t.tenant_id, 'warn', 'SUB_GRACE_7D', `Passage en grâce 7 jours jusqu'au ${t.expires_at}`, {});
        actions.push({ tenant_id: t.tenant_id, action: 'entered_grace_7d', grace_until: t.expires_at });
      }
    }
  }

  if (dirty && typeof writeTenants === 'function') {
    writeTenants(tenants);
  }
  return { checked: tenants.length, actions };
}

module.exports = {
  DEFAULT_SAAS_CATALOG,
  getSaasCatalog,
  saveSaasCatalog,
  calculateSaasBundleQuote,
  createSaasCheckoutSession,
  handleSaasStripeEvent,
  getSaasStripeClient,
  evaluateLicenseLifecycle,
  diffCalendarDays
};
