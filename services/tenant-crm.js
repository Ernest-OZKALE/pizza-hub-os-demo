'use strict';

/**
 * Pizza Hub OS — Service Métier CRM & Équipe par Tenant :
 * - Module 4 : Codes PIN employés (scrypt) & rôles POS
 * - Module 5 : Codes promo & règles automatiques (Happy Hour / Article offert)
 * - Module 6 : Fidélité client par numéro de téléphone
 * - Module 8 : Notifications Web Push PWA & connecteur SMS / Email
 */

const crypto = require('crypto');
const fs = require('fs');
let axiosPkg = null;
try { axiosPkg = require('axios'); } catch (e) {}

function parseHHMM(hhmm, fallback) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return fallback;
  return h * 60 + min;
}

function normalizePhone(raw) {
  let s = String(raw || '').replace(/[^\d+]/g, '');
  if (s.startsWith('+33')) s = '0' + s.slice(3);
  if (s.startsWith('0033')) s = '0' + s.slice(4);
  return s.replace(/\D/g, '').slice(0, 15);
}

function defaultPromosData() {
  return {
    codes: [
      { code: 'BIENVENUE10', type: 'percent', value: 10, min_cart: 0, expires_at: '2028-12-31', max_uses: 0, uses: 0, active: true, label: 'Bienvenue -10%' },
      { code: 'PIZZA5', type: 'fixed', value: 5, min_cart: 25, expires_at: '2028-12-31', max_uses: 0, uses: 0, active: true, label: '-5 € dès 25 €' }
    ],
    auto_rules: [
      { id: 'hh-1', name: 'Happy Hour (14h-17h)', type: 'happy_hour', start_hour: '14:00', end_hour: '17:00', discount_percent: 15, active: true },
      { id: 'free-drink-30', name: 'Boisson 33cl offerte dès 30 €', type: 'free_item', min_cart: 30, reward_label: '1 Boisson 33cl offerte', active: true }
    ],
    updated_at: new Date().toISOString()
  };
}

function defaultLoyaltyData() {
  return {
    config: {
      enabled: true,
      points_per_euro: 10,
      reward_threshold: 100,
      reward_value_eur: 5.00,
      reward_label: 'Récompense Fidélité (-5,00 €)'
    },
    accounts: {},
    updated_at: new Date().toISOString()
  };
}

function createTenantCrmService(deps = {}) {
  const {
    sanitizeTenantId = (s) => String(s || 'default'),
    safeEqual = (a, b) => a === b,
    ensureDataDir = () => {},
    getTenantDataFile = () => '',
    tenantStates = {},
    webpush = null,
    VAPID_PUBLIC_KEY = '',
    VAPID_PRIVATE_KEY = '',
    axios = axiosPkg
  } = deps;

  function hashStaffPin(tenantId, pin) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(`${safeTid}:${String(pin || '').trim()}`, salt, 32).toString('hex');
    return `scrypt$${salt}$${derived}`;
  }

  function verifyStaffPin(tenantId, pin, storedHash) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    const cleanPin = String(pin || '').trim();
    const hashStr = String(storedHash || '');
    if (hashStr.startsWith('scrypt$')) {
      const [, salt, expected] = hashStr.split('$');
      if (!salt || !expected) return false;
      const derived = crypto.scryptSync(`${safeTid}:${cleanPin}`, salt, 32).toString('hex');
      return safeEqual(derived, expected);
    }
    const legacy = crypto.createHash('sha256').update(`${safeTid}:ph-pin:${cleanPin}`).digest('hex');
    return safeEqual(legacy, hashStr);
  }

  function readTenantStaff(tenantId) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    if (tenantStates[safeTid] && tenantStates[safeTid].staff) {
      return tenantStates[safeTid].staff;
    }
    ensureDataDir();
    const fp = getTenantDataFile('staff', safeTid);
    let list = [];
    if (fp && fs.existsSync(fp)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
        if (Array.isArray(parsed?.staff)) list = parsed.staff;
      } catch (e) {}
    }
    if (list.length === 0) {
      list = [
        { id: 'mgr-default', name: 'Manager', role: 'manager', pin_hash: hashStaffPin(safeTid, '1234'), active: true },
        { id: 'cash-default', name: 'Équipier Caisse', role: 'cashier', pin_hash: hashStaffPin(safeTid, '0000'), active: true }
      ];
      if (fp) {
        fs.writeFileSync(fp, JSON.stringify({ tenant_id: safeTid, updated_at: new Date().toISOString(), staff: list }, null, 2), 'utf8');
      }
    }
    if (tenantStates[safeTid]) tenantStates[safeTid].staff = list;
    return list;
  }

  function writeTenantStaff(tenantId, rawList) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    ensureDataDir();
    const existing = readTenantStaff(safeTid);
    const existingById = new Map(existing.map((s) => [s.id, s]));
    const cleaned = [];

    (Array.isArray(rawList) ? rawList : []).forEach((item, idx) => {
      const name = String(item?.name || '').trim();
      if (!name) return;
      const id = String(item?.id || `staff-${idx + 1}`).trim();
      const role = item?.role === 'manager' ? 'manager' : 'cashier';
      const rawPin = String(item?.pin || '').trim();
      let pinHash = item?.pin_hash || existingById.get(id)?.pin_hash || '';
      if (/^\d{4,6}$/.test(rawPin)) {
        pinHash = hashStaffPin(safeTid, rawPin);
      }
      if (!pinHash) pinHash = hashStaffPin(safeTid, '1234');
      cleaned.push({ id, name, role, pin_hash: pinHash, active: item?.active !== false });
    });

    if (cleaned.length === 0 || !cleaned.some((s) => s.role === 'manager' && s.active)) {
      cleaned.unshift({ id: 'mgr-default', name: 'Manager', role: 'manager', pin_hash: hashStaffPin(safeTid, '1234'), active: true });
    }

    const fp = getTenantDataFile('staff', safeTid);
    if (fp) {
      fs.writeFileSync(fp, JSON.stringify({ tenant_id: safeTid, updated_at: new Date().toISOString(), staff: cleaned }, null, 2), 'utf8');
    }
    if (tenantStates[safeTid]) tenantStates[safeTid].staff = cleaned;
    return cleaned;
  }

  function readTenantPromos(tenantId) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    if (tenantStates[safeTid] && tenantStates[safeTid].promos) {
      return tenantStates[safeTid].promos;
    }
    ensureDataDir();
    const fp = getTenantDataFile('promos', safeTid);
    let data = defaultPromosData();
    if (fp && fs.existsSync(fp)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          data = {
            codes: Array.isArray(parsed.codes) ? parsed.codes : data.codes,
            auto_rules: Array.isArray(parsed.auto_rules) ? parsed.auto_rules : data.auto_rules,
            updated_at: parsed.updated_at || data.updated_at
          };
        }
      } catch (e) {}
    } else if (fp) {
      fs.writeFileSync(fp, JSON.stringify({ tenant_id: safeTid, ...data }, null, 2), 'utf8');
    }
    if (tenantStates[safeTid]) tenantStates[safeTid].promos = data;
    return data;
  }

  function writeTenantPromos(tenantId, nextData) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    ensureDataDir();
    const cur = readTenantPromos(safeTid);
    const codes = Array.isArray(nextData.codes)
      ? nextData.codes.map((c) => ({
          code: String(c.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
          type: c.type === 'fixed' ? 'fixed' : 'percent',
          value: Math.max(0, parseFloat(c.value) || 0),
          min_cart: Math.max(0, parseFloat(c.min_cart) || 0),
          expires_at: String(c.expires_at || '').trim(),
          max_uses: Math.max(0, parseInt(c.max_uses, 10) || 0),
          uses: Math.max(0, parseInt(c.uses, 10) || 0),
          active: c.active !== false,
          label: String(c.label || '').trim(),
          is_voucher: Boolean(c.is_voucher),
          reason: String(c.reason || '').trim().slice(0, 160),
          order_id: c.order_id ? String(c.order_id).trim().slice(0, 40) : '',
          created_by: String(c.created_by || '').trim().slice(0, 80),
          created_at: String(c.created_at || '').trim()
        })).filter((c) => c.code && c.value > 0)
      : cur.codes;

    const auto_rules = Array.isArray(nextData.auto_rules)
      ? nextData.auto_rules.map((r, i) => ({
          id: String(r.id || `rule-${i + 1}`),
          name: String(r.name || 'Règle auto').trim(),
          type: r.type === 'free_item' ? 'free_item' : 'happy_hour',
          start_hour: String(r.start_hour || '14:00').trim(),
          end_hour: String(r.end_hour || '17:00').trim(),
          discount_percent: Math.max(0, Math.min(80, parseFloat(r.discount_percent) || 0)),
          min_cart: Math.max(0, parseFloat(r.min_cart) || 0),
          reward_label: String(r.reward_label || '1 Boisson 33cl offerte').trim(),
          active: r.active !== false
        }))
      : cur.auto_rules;

    const saved = { codes, auto_rules, updated_at: new Date().toISOString() };
    const fp = getTenantDataFile('promos', safeTid);
    if (fp) {
      fs.writeFileSync(fp, JSON.stringify({ tenant_id: safeTid, ...saved }, null, 2), 'utf8');
    }
    if (tenantStates[safeTid]) tenantStates[safeTid].promos = saved;
    return saved;
  }

  function evaluatePromosForTenant(tenantId, rawCode, subtotalRaw, forceHour = null) {
    const data = readTenantPromos(tenantId);
    const subtotal = Math.max(0, parseFloat(subtotalRaw) || 0);
    const codeUpper = String(rawCode || '').trim().toUpperCase();
    const labels = [];
    let codeDiscount = 0;
    let codeValid = false;
    let codeError = '';
    let appliedCode = '';

    if (codeUpper) {
      const found = (data.codes || []).find((c) => c.code === codeUpper);
      if (!found || !found.active) {
        codeError = `Code promo « ${codeUpper} » inconnu ou désactivé.`;
      } else if (found.expires_at && /^\d{4}-\d{2}-\d{2}$/.test(found.expires_at) && Date.now() > Date.parse(`${found.expires_at}T23:59:59Z`)) {
        codeError = `Le code « ${codeUpper} » a expiré le ${found.expires_at}.`;
      } else if (found.max_uses > 0 && found.uses >= found.max_uses) {
        codeError = `Le code « ${codeUpper} » a atteint sa limite d'utilisations.`;
      } else if (subtotal < found.min_cart) {
        codeError = `Minimum de ${found.min_cart.toFixed(2).replace('.', ',')} € requis pour « ${codeUpper} ».`;
      } else {
        codeValid = true;
        appliedCode = found.code;
        codeDiscount = found.type === 'percent'
          ? Math.round((subtotal * found.value / 100) * 100) / 100
          : Math.min(subtotal, Math.round(found.value * 100) / 100);
        labels.push(`Code ${found.code} (-${codeDiscount.toFixed(2).replace('.', ',')} €)`);
      }
    }

    let autoDiscount = 0;
    const freeItems = [];
    const now = new Date();
    const curMin = forceHour !== null ? parseHHMM(forceHour, now.getHours() * 60 + now.getMinutes()) : (now.getHours() * 60 + now.getMinutes());

    (data.auto_rules || []).forEach((rule) => {
      if (!rule.active) return;
      if (rule.type === 'happy_hour' && rule.discount_percent > 0) {
        const s = parseHHMM(rule.start_hour, 14 * 60);
        const e = parseHHMM(rule.end_hour, 17 * 60);
        if (curMin >= s && curMin <= e && subtotal > 0) {
          const d = Math.round(((subtotal - codeDiscount) * rule.discount_percent / 100) * 100) / 100;
          if (d > 0) {
            autoDiscount += d;
            labels.push(`${rule.name} (-${rule.discount_percent}%)`);
          }
        }
      } else if (rule.type === 'free_item' && subtotal >= (rule.min_cart || 0) && subtotal > 0) {
        freeItems.push(rule.reward_label || rule.name);
        labels.push(`🎁 ${rule.reward_label || rule.name}`);
      }
    });

    const totalDiscount = Math.min(subtotal, Math.round((codeDiscount + autoDiscount) * 100) / 100);
    return {
      valid: codeUpper ? codeValid : true,
      error: codeError,
      code: appliedCode,
      code_discount: codeDiscount,
      auto_discount: Math.round(autoDiscount * 100) / 100,
      total_discount: totalDiscount,
      free_item_reward: freeItems.join(', '),
      labels,
      final_total: Math.max(0, Math.round((subtotal - totalDiscount) * 100) / 100)
    };
  }

  function readTenantLoyalty(tenantId) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    if (tenantStates[safeTid] && tenantStates[safeTid].loyalty) {
      return tenantStates[safeTid].loyalty;
    }
    ensureDataDir();
    const fp = getTenantDataFile('loyalty', safeTid);
    let data = defaultLoyaltyData();
    if (fp && fs.existsSync(fp)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          data = {
            config: { ...data.config, ...(parsed.config || {}) },
            accounts: parsed.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
            updated_at: parsed.updated_at || data.updated_at
          };
        }
      } catch (e) {}
    } else if (fp) {
      fs.writeFileSync(fp, JSON.stringify({ tenant_id: safeTid, ...data }, null, 2), 'utf8');
    }
    if (tenantStates[safeTid]) tenantStates[safeTid].loyalty = data;
    return data;
  }

  function writeTenantLoyalty(tenantId, data) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    ensureDataDir();
    const payload = {
      tenant_id: safeTid,
      config: data.config,
      accounts: data.accounts || {},
      updated_at: new Date().toISOString()
    };
    const fp = getTenantDataFile('loyalty', safeTid);
    if (fp) {
      fs.writeFileSync(fp, JSON.stringify(payload, null, 2), 'utf8');
    }
    if (tenantStates[safeTid]) tenantStates[safeTid].loyalty = payload;
    return payload;
  }

  function readTenantPushSubs(tenantId) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    ensureDataDir();
    const fp = getTenantDataFile('push', safeTid);
    if (!fp || !fs.existsSync(fp)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      return Array.isArray(parsed?.subscriptions) ? parsed.subscriptions : [];
    } catch (e) {
      return [];
    }
  }

  function writeTenantPushSubs(tenantId, subs) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    ensureDataDir();
    const fp = getTenantDataFile('push', safeTid);
    if (fp) {
      fs.writeFileSync(fp, JSON.stringify({ tenant_id: safeTid, subscriptions: subs.slice(-300) }, null, 2), 'utf8');
    }
  }

  async function sendOrderReadyNotifications(tenant, orderId, orderData = null) {
    const tid = tenant.tenant_id;
    if (webpush && VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
      const subs = readTenantPushSubs(tid);
      const matching = subs.filter((s) => !s.order_id || Number(s.order_id) === Number(orderId));
      if (matching.length > 0) {
        const payloadStr = JSON.stringify({
          title: `${tenant.name || 'Pizza Hub OS'} — Commande prête !`,
          body: `Votre commande #${orderId} est prête au comptoir !`,
          url: `/track.html?order=${orderId}&tenant=${encodeURIComponent(tid)}`,
          order_id: orderId
        });
        const deadEndpoints = new Set();
        await Promise.all(matching.map(async (entry) => {
          try {
            await webpush.sendNotification(entry.subscription, payloadStr);
          } catch (err) {
            if (err && (err.statusCode === 404 || err.statusCode === 410)) {
              deadEndpoints.add(entry.subscription?.endpoint);
            }
          }
        }));
        if (deadEndpoints.size > 0) {
          writeTenantPushSubs(tid, subs.filter((s) => !deadEndpoints.has(s.subscription?.endpoint)));
        }
      }
    }

    if (tenant.wp_url) {
      try {
        const { data: settings } = await axios.get(`${tenant.wp_url}/wp-json/pizza-hub/v1/settings`, {
          headers: tenant.license_key ? { 'x-license-key': tenant.license_key } : {},
          timeout: 3000
        });
        const notif = settings?.notifications || {};
        const phone = orderData?.billing?.phone || '';
        const email = orderData?.billing?.email || '';
        const clientName = orderData?.billing?.first_name || 'Client';

        if (notif.sms_webhook_url && phone) {
          axios.post(notif.sms_webhook_url, {
            tenant_id: tid,
            order_id: orderId,
            phone,
            client_name: clientName,
            message: `Votre commande #${orderId} chez ${settings?.branding?.brand_name || tenant.name} est prête au comptoir !`
          }, { timeout: 4000 }).catch(() => {});
        }
        if (notif.enable_ready_email && email) {
          axios.post(`${tenant.wp_url}/wp-json/pizza-hub/v1/notify-ready`, {
            order_id: orderId,
            email,
            client_name: clientName
          }, {
            headers: { 'x-license-key': tenant.license_key || '' },
            timeout: 4000
          }).catch(() => {});
        }
      } catch (e) {}
    }
  }

  return {
    hashStaffPin,
    verifyStaffPin,
    readTenantStaff,
    writeTenantStaff,
    readTenantPromos,
    writeTenantPromos,
    evaluatePromosForTenant,
    normalizePhone,
    readTenantLoyalty,
    writeTenantLoyalty,
    readTenantPushSubs,
    writeTenantPushSubs,
    sendOrderReadyNotifications
  };
}

module.exports = {
  createTenantCrmService,
  normalizePhone,
  defaultPromosData,
  defaultLoyaltyData
};
