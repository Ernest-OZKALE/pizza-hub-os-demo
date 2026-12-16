'use strict';

const crypto = require('crypto');
const store = require('../db/sqlite-store');

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function getDeliveryZones(tenantId) {
  const tid = String(tenantId || 'default');
  const saved = store.dbGetKV('delivery_zones', tid, null);
  return Array.isArray(saved) ? saved : [];
}

function saveDeliveryZones(tenantId, zones = []) {
  const tid = String(tenantId || 'default');
  const clean = (Array.isArray(zones) ? zones : []).slice(0, 40).map((z, idx) => ({
    id: String(z.id || `zone_${idx + 1}`).replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || `zone_${idx + 1}`,
    label: String(z.label || `Zone ${idx + 1}`).trim().slice(0, 80),
    postcodes: (Array.isArray(z.postcodes) ? z.postcodes : String(z.postcodes || '').split(/[,;\s]+/))
      .map((p) => String(p || '').trim())
      .filter(Boolean)
      .slice(0, 50),
    fee_eur: Math.max(0, round2(z.fee_eur ?? 2.5)),
    free_above_eur: Math.max(0, round2(z.free_above_eur ?? 0)),
    min_order_eur: Math.max(0, round2(z.min_order_eur ?? 0)),
    eta_min: Math.max(10, Math.min(180, parseInt(z.eta_min ?? 30, 10) || 30))
  }));
  store.dbSetKV('delivery_zones', tid, clean);
  return clean;
}

function quoteDeliveryFee(tenantId, postcode, subtotalEur = 0) {
  const pc = String(postcode || '').trim();
  const sub = Math.max(0, round2(subtotalEur));
  const zones = getDeliveryZones(tenantId);
  const matched = zones.find((z) => z.postcodes.some((p) => p === pc || (p.endsWith('*') && pc.startsWith(p.slice(0, -1)))));
  if (!matched) {
    return { deliverable: false, postcode: pc, error: 'Code postal hors zone de livraison.' };
  }
  const meetsMin = matched.min_order_eur <= 0 || sub >= matched.min_order_eur;
  const freeWaived = matched.free_above_eur > 0 && sub >= matched.free_above_eur;
  return {
    deliverable: true,
    postcode: pc,
    zone_id: matched.id,
    zone_label: matched.label,
    fee_eur: freeWaived ? 0 : matched.fee_eur,
    base_fee_eur: matched.fee_eur,
    free_waived: freeWaived,
    free_above_eur: matched.free_above_eur,
    min_order_eur: matched.min_order_eur,
    meets_min: meetsMin,
    eta_min: matched.eta_min
  };
}

function getHubriseConfig(tenantId, includeSecret = false) {
  const tid = String(tenantId || 'default');
  const saved = store.dbGetKV('hubrise_config', tid, null) || {};
  const out = {
    enabled: Boolean(saved.enabled),
    location_id: String(saved.location_id || '').trim(),
    has_secret: Boolean(saved.webhook_secret),
    auto_accept: saved.auto_accept !== false
  };
  if (includeSecret) out.webhook_secret = String(saved.webhook_secret || '').trim();
  return out;
}

function saveHubriseConfig(tenantId, input = {}) {
  const tid = String(tenantId || 'default');
  const cur = getHubriseConfig(tid, true);
  const next = {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : cur.enabled,
    location_id: input.location_id !== undefined ? String(input.location_id || '').trim().slice(0, 80) : cur.location_id,
    webhook_secret: (input.webhook_secret !== undefined && String(input.webhook_secret).trim() !== '')
      ? String(input.webhook_secret).trim().slice(0, 160)
      : cur.webhook_secret,
    auto_accept: input.auto_accept !== undefined ? Boolean(input.auto_accept) : cur.auto_accept,
    updated_at: new Date().toISOString()
  };
  store.dbSetKV('hubrise_config', tid, next);
  return getHubriseConfig(tid, false);
}

function verifyHubriseSignature(rawBody, signatureHeader, secret) {
  const sec = String(secret || '').trim();
  const sig = String(signatureHeader || '').trim().replace(/^sha256=/i, '');
  if (!sec || !sig) return false;
  const expected = crypto.createHmac('sha256', sec).update(String(rawBody || ''), 'utf8').digest('hex');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isHubriseWebhookAuthorized(cfg, rawBody, signatureHeader) {
  if (!cfg || !cfg.enabled) return false;
  if (!String(cfg.webhook_secret || '').trim()) return false;
  return verifyHubriseSignature(rawBody, signatureHeader, cfg.webhook_secret);
}

function parseAmountEur(val) {
  if (typeof val === 'number') return round2(val);
  const m = String(val || '0').replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? round2(parseFloat(m[0])) : 0;
}

function detectSourceChannel(payload = {}) {
  const raw = String(
    payload.service_type_ref
    || payload.source
    || payload.channel
    || payload.custom_fields?.channel
    || payload.new_state?.collection_code
    || ''
  ).toLowerCase();
  if (raw.includes('uber')) return 'ubereats';
  if (raw.includes('deliveroo')) return 'deliveroo';
  if (raw.includes('just')) return 'justeat';
  return 'hubrise';
}

function normalizeHubriseOrder(payload = {}) {
  const ord = payload.new_state || payload.order || payload;
  const cust = ord.customer || {};
  const addrParts = [cust.address_1, cust.address_2, cust.postal_code, cust.city].filter(Boolean);
  const items = (Array.isArray(ord.items) ? ord.items : []).map((it) => ({
    name: String(it.product_name || it.name || 'Article').trim(),
    quantity: Math.max(1, parseInt(it.quantity ?? 1, 10) || 1),
    price: parseAmountEur(it.price),
    options: (Array.isArray(it.options) ? it.options : []).map((o) => String(o.name || '')).filter(Boolean)
  }));
  const deliveryFee = parseAmountEur(ord.delivery_charge || ord.charges?.[0]?.price || 0);
  const itemsSum = round2(items.reduce((a, i) => a + (i.price * i.quantity), 0));
  const totalTtc = parseAmountEur(ord.total || ord.payments?.[0]?.amount || (itemsSum + deliveryFee));
  const serviceType = String(ord.service_type || 'delivery').toLowerCase();

  return {
    external_id: String(ord.order_id || ord.id || ('hr_' + crypto.randomBytes(4).toString('hex'))),
    source_channel: detectSourceChannel(ord),
    service_type: serviceType,
    customer_name: [cust.first_name, cust.last_name].filter(Boolean).join(' ').trim() || String(cust.name || 'Client plateforme'),
    customer_phone: String(cust.phone || '').trim(),
    address: addrParts.join(', '),
    postcode: String(cust.postal_code || '').trim(),
    customer_note: String(ord.customer_notes || cust.delivery_notes || '').trim(),
    items,
    delivery_fee: deliveryFee,
    total_ttc: totalTtc,
    created_at: new Date().toISOString()
  };
}

function listDriverMissions(tenantId, statusFilter = '') {
  const tid = String(tenantId || 'default');
  const list = store.dbGetKV('driver_missions', tid, null);
  const missions = Array.isArray(list) ? list : [];
  if (!statusFilter || statusFilter === 'all') return missions;
  return missions.filter((m) => m.status === statusFilter);
}

function saveDriverMissions(tenantId, list) {
  const tid = String(tenantId || 'default');
  const clean = (Array.isArray(list) ? list : []).slice(0, 200);
  store.dbSetKV('driver_missions', tid, clean);
  return clean;
}

function createDriverMission(tenantId, input = {}) {
  const missions = listDriverMissions(tenantId);
  const address = String(input.address || '').trim().slice(0, 240);
  const rec = {
    id: 'drv_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex'),
    order_id: String(input.order_id || input.external_id || ''),
    source_channel: String(input.source_channel || 'direct'),
    driver_name: String(input.driver_name || '').trim().slice(0, 80),
    customer_name: String(input.customer_name || 'Client').trim().slice(0, 120),
    customer_phone: String(input.customer_phone || '').trim().slice(0, 40),
    address,
    postcode: String(input.postcode || '').trim().slice(0, 20),
    note: String(input.note || input.customer_note || '').trim().slice(0, 240),
    total_ttc: round2(input.total_ttc || 0),
    payment_status: String(input.payment_status || 'paid'),
    maps_url: address ? ('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address)) : '',
    status: 'assigned',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  missions.unshift(rec);
  saveDriverMissions(tenantId, missions);
  return rec;
}

function updateDriverMissionStatus(tenantId, missionId, patch = {}) {
  const missions = listDriverMissions(tenantId);
  const idx = missions.findIndex((m) => m.id === String(missionId || ''));
  if (idx === -1) {
    const err = new Error('Course livreur introuvable.');
    err.statusCode = 404;
    throw err;
  }
  const allowed = ['assigned', 'picked_up', 'delivered', 'failed'];
  const next = { ...missions[idx] };
  if (patch.status && allowed.includes(patch.status)) {
    next.status = patch.status;
    if (patch.status === 'picked_up') next.picked_up_at = new Date().toISOString();
    if (patch.status === 'delivered') next.delivered_at = new Date().toISOString();
  }
  if (patch.driver_name !== undefined) next.driver_name = String(patch.driver_name || '').trim().slice(0, 80);
  next.updated_at = new Date().toISOString();
  missions[idx] = next;
  saveDriverMissions(tenantId, missions);
  return next;
}

module.exports = {
  getDeliveryZones,
  saveDeliveryZones,
  quoteDeliveryFee,
  getHubriseConfig,
  saveHubriseConfig,
  verifyHubriseSignature,
  isHubriseWebhookAuthorized,
  normalizeHubriseOrder,
  listDriverMissions,
  createDriverMission,
  updateDriverMissionStatus
};
