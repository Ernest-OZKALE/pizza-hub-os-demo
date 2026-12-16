'use strict';

const crypto = require('crypto');

/**
 * Pizza Hub OS — Routes Équipe POS (Module 4), Promos (Module 5), Fidélité (Module 6) & Web Push (Module 8).
 * Conserve SEC-040 (RBAC ['manager', 'pos'] sur /api/loyalty/earn & /api/loyalty/redeem).
 */

function registerMarketingLoyaltyRoutes(app, deps = {}) {
  const pass = (_req, _res, next) => next();
  const requireTenantOperator = typeof deps.requireTenantOperator === 'function' ? deps.requireTenantOperator : () => pass;
  const {
    requireValidLicense = pass,
    pinAuthLimiter = pass,
    promoValidateLimiter = pass,
    loyaltyLookupLimiter = pass,
    pushSubscribeLimiter = pass,
    tenantCrm = {},
    deviceAuth = { buildDeviceSessionClaims: () => ({}), isSessionValidForTenant: () => false },
    signSessionToken = () => '',
    verifySessionToken = () => null,
    parseCookies = () => ({}),
    setHttpOnlySessionCookie = () => {},
    safeEqual = (a, b) => a === b,
    asSafeStr = (v) => String(v || ''),
    isRequestVerifiedPosOperator = () => false,
    emitToTenant = () => {},
    webpush = null,
    VAPID_PUBLIC_KEY = ''
  } = deps;

  const {
    readTenantStaff = () => [],
    writeTenantStaff = () => [],
    verifyStaffPin = () => false,
    readTenantPromos = () => ({ codes: [], auto_rules: [] }),
    writeTenantPromos = () => ({ codes: [], auto_rules: [] }),
    evaluatePromosForTenant = () => ({ valid: true, total_discount: 0 }),
    normalizePhone = (s) => String(s || ''),
    readTenantLoyalty = () => ({ config: {}, accounts: {} }),
    writeTenantLoyalty = () => ({ config: {}, accounts: {} }),
    readTenantPushSubs = () => [],
    writeTenantPushSubs = () => {}
  } = tenantCrm;

  app.get('/api/staff', requireTenantOperator({ roles: ['manager', 'pos', 'kds'] }), (req, res) => {
    const list = readTenantStaff(req.tenant.tenant_id);
    res.json({
      tenant_id: req.tenant.tenant_id,
      staff: list.filter((s) => s.active !== false).map(({ id, name, role, active }) => ({ id, name, role, active }))
    });
  });

  app.post('/api/staff', requireValidLicense, (req, res) => {
    const saved = writeTenantStaff(req.tenant.tenant_id, req.body?.staff || []);
    const pub = saved.map(({ id, name, role, active }) => ({ id, name, role, active }));
    emitToTenant(req.tenant.tenant_id, 'staff_updated', { staff: pub });
    res.json({ success: true, tenant_id: req.tenant.tenant_id, staff: pub });
  });

  app.post('/api/staff/verify', pinAuthLimiter, (req, res) => {
    const tid = req.tenant.tenant_id;
    const pin = String(req.body?.pin || '').trim();
    const requiredRole = String(req.body?.required_role || '').trim();
    if (!/^\d{4,6}$/.test(pin)) {
      return res.status(401).json({ valid: false, error: 'Code PIN à 4 chiffres requis.' });
    }
    const list = readTenantStaff(tid);
    const match = list.find((s) => s.active !== false && verifyStaffPin(tid, pin, s.pin_hash));
    if (!match) {
      return res.status(401).json({ valid: false, error: 'Code PIN incorrect.' });
    }
    if (requiredRole === 'manager' && match.role !== 'manager') {
      return res.status(403).json({ valid: false, error: 'Droits Manager requis pour cette action.' });
    }
    const claims = deviceAuth.buildDeviceSessionClaims(tid, { role: match.role || 'pos', staffId: match.id, name: match.name });
    const token = signSessionToken(claims, 12 * 3600);
    setHttpOnlySessionCookie(res, 'ph_staff_session', token, 12 * 3600, req);
    return res.json({ valid: true, staff: { id: match.id, name: match.name, role: match.role } });
  });

  app.get('/api/promos', requireTenantOperator({ roles: ['manager', 'pos', 'kds'] }), (req, res) => {
    const data = readTenantPromos(req.tenant.tenant_id);
    res.json({ tenant_id: req.tenant.tenant_id, ...data });
  });

  app.post('/api/promos', requireValidLicense, (req, res) => {
    const saved = writeTenantPromos(req.tenant.tenant_id, req.body || {});
    emitToTenant(req.tenant.tenant_id, 'promos_updated', saved);
    res.json({ success: true, tenant_id: req.tenant.tenant_id, ...saved });
  });

  app.post('/api/promos/validate', promoValidateLimiter, (req, res) => {
    const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
    const trustedHour = isRequestVerifiedPosOperator(req, req.tenant) ? body.now_hour : null;
    const result = evaluatePromosForTenant(req.tenant.tenant_id, asSafeStr(body.code), Number(body.subtotal) || 0, trustedHour);
    if (!result.valid) {
      return res.status(400).json(result);
    }
    return res.json(result);
  });

  app.get('/api/vouchers', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const data = readTenantPromos(req.tenant.tenant_id);
    const vouchers = (data.codes || []).filter((c) => c.is_voucher).slice(0, 100);
    res.json({ tenant_id: req.tenant.tenant_id, vouchers });
  });

  app.post('/api/vouchers', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
    const amount = Math.round((parseFloat(body.amount_eur) || 0) * 100) / 100;
    const reason = asSafeStr(body.reason).trim().slice(0, 160);
    const orderId = asSafeStr(body.order_id).trim().slice(0, 40);
    const validDays = Math.max(1, Math.min(365, parseInt(body.valid_days, 10) || 30));

    if (!Number.isFinite(amount) || amount < 0.5 || amount > 200) {
      return res.status(400).json({ error: 'Montant invalide (entre 0,50 € et 200 €).' });
    }
    if (!reason) {
      return res.status(400).json({ error: 'Un motif de geste commercial est obligatoire.' });
    }

    const cur = readTenantPromos(tid);
    const existingCodes = new Set((cur.codes || []).map((c) => c.code));
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      let suffix = '';
      for (let i = 0; i < 4; i++) suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
      const candidate = `AVOIR-${suffix}`;
      if (!existingCodes.has(candidate)) {
        code = candidate;
        break;
      }
    }
    if (!code) code = `AVOIR-${Date.now().toString(36).slice(-4).toUpperCase()}`;

    const expiresAt = new Date(Date.now() + validDays * 86400000).toISOString().slice(0, 10);
    const voucher = {
      code,
      type: 'fixed',
      value: amount,
      min_cart: 0,
      expires_at: expiresAt,
      max_uses: 1,
      uses: 0,
      active: true,
      label: `Geste commercial (-${amount.toFixed(2).replace('.', ',')} €)`,
      is_voucher: true,
      reason,
      order_id: orderId,
      created_by: req.operatorSession?.name || req.operatorSession?.role || 'manager',
      created_at: new Date().toISOString()
    };

    const nextCodes = [voucher, ...(cur.codes || [])];
    const saved = writeTenantPromos(tid, { codes: nextCodes, auto_rules: cur.auto_rules });
    emitToTenant(tid, 'promos_updated', saved);
    return res.status(201).json({ success: true, voucher });
  });

  app.get('/api/loyalty/config', (req, res) => {
    const data = readTenantLoyalty(req.tenant.tenant_id);
    res.json({ tenant_id: req.tenant.tenant_id, ...data.config });
  });

  app.post('/api/loyalty/config', requireValidLicense, (req, res) => {
    const tid = req.tenant.tenant_id;
    const data = readTenantLoyalty(tid);
    const b = req.body || {};
    data.config = {
      enabled: b.enabled !== undefined ? Boolean(b.enabled) : data.config.enabled,
      points_per_euro: Math.max(1, parseInt(b.points_per_euro ?? data.config.points_per_euro, 10) || 10),
      reward_threshold: Math.max(10, parseInt(b.reward_threshold ?? data.config.reward_threshold, 10) || 100),
      reward_value_eur: Math.max(0.5, parseFloat(b.reward_value_eur ?? data.config.reward_value_eur) || 5),
      reward_label: String(b.reward_label ?? data.config.reward_label).trim() || 'Récompense Fidélité'
    };
    const saved = writeTenantLoyalty(tid, data);
    res.json({ success: true, tenant_id: tid, config: saved.config });
  });

  app.get('/api/loyalty/top', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const data = readTenantLoyalty(req.tenant.tenant_id);
    const top = Object.values(data.accounts || {})
      .sort((a, b) => (b.lifetime_points || 0) - (a.lifetime_points || 0))
      .slice(0, 30);
    res.json({ tenant_id: req.tenant.tenant_id, config: data.config, total_members: Object.keys(data.accounts || {}).length, members: top });
  });

  function deriveMemberCode(tid, key) {
    const h = crypto.createHash('sha256').update(String(tid) + '|' + String(key)).digest();
    const num = ((h[0] << 8) | h[1]) % 9000 + 1000;
    return String(num);
  }

  app.get('/api/loyalty/:phone', loyaltyLookupLimiter, (req, res) => {
    const tid = req.tenant.tenant_id;
    const rawId = String(req.params.phone || '').trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(rawId);
    const digitsOnly = normalizePhone(rawId);
    const isShortCode = !isEmail && digitsOnly.length < 8 && /^[A-Z0-9\-]{4,10}$/i.test(rawId);

    let accountKey = '';
    if (isEmail) {
      accountKey = 'email:' + rawId.toLowerCase();
    } else if (digitsOnly.length >= 8) {
      accountKey = digitsOnly;
    } else if (isShortCode) {
      accountKey = 'code:' + rawId.toUpperCase();
    } else {
      return res.status(400).json({ error: 'Identifiant invalide (téléphone, email ou code fidélité 4-6 chiffres).' });
    }

    const cookies = parseCookies(req);
    const sess = verifySessionToken(cookies.ph_staff_session);
    const isOp = Boolean((sess && deviceAuth.isSessionValidForTenant(sess, tid) && ['manager', 'pos'].includes(sess.role))
      || (req.headers['x-license-key'] && req.tenant?.license_key && safeEqual(String(req.headers['x-license-key']), req.tenant.license_key)));
    const data = readTenantLoyalty(tid);
    let acc = data.accounts[accountKey];
    if (!acc && isShortCode && /^\d{4,6}$/.test(rawId)) {
      const matched = Object.entries(data.accounts || {}).find(([k, a]) => {
        if (!a) return false;
        const mc = a.member_code || deriveMemberCode(tid, k);
        return String(mc) === rawId || (typeof a.phone === 'string' && a.phone.endsWith(rawId));
      });
      if (matched) {
        accountKey = matched[0];
        acc = matched[1];
      }
    }
    if (!acc) {
      acc = { phone: accountKey, name: '', points: 0, lifetime_points: 0, orders_count: 0, total_spent: 0 };
    }
    const memberCode = acc.member_code || deriveMemberCode(tid, accountKey);
    const threshold = Number(data.config.reward_threshold || 100);
    return res.json({
      tenant_id: tid,
      enabled: data.config.enabled,
      phone: acc.phone || accountKey,
      member_code: memberCode,
      name: isOp ? (acc.name || '') : '',
      points: acc.points || 0,
      lifetime_points: isOp ? (acc.lifetime_points || 0) : 0,
      orders_count: isOp ? (acc.orders_count || 0) : 0,
      points_per_euro: data.config.points_per_euro,
      reward_threshold: threshold,
      reward_value_eur: data.config.reward_value_eur,
      reward_label: data.config.reward_label,
      can_redeem: Boolean(data.config.enabled && (acc.points || 0) >= threshold),
      points_missing: Math.max(0, threshold - (acc.points || 0))
    });
  });

  app.post('/api/loyalty/earn', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    const phone = normalizePhone(req.body?.phone);
    const amount = Math.max(0, parseFloat(req.body?.amount_eur ?? req.body?.amount ?? 0) || 0);
    const name = String(req.body?.name || '').trim();
    if (phone.length < 8) return res.status(400).json({ error: 'Téléphone invalide.' });

    const data = readTenantLoyalty(tid);
    const earned = Math.floor(amount * (data.config.points_per_euro || 10));
    const cur = data.accounts[phone] || { phone, name, points: 0, lifetime_points: 0, orders_count: 0, total_spent: 0 };
    cur.points += earned;
    cur.lifetime_points += earned;
    cur.orders_count += 1;
    cur.total_spent = Math.round(((cur.total_spent || 0) + amount) * 100) / 100;
    if (name) cur.name = name;
    cur.updated_at = new Date().toISOString();
    data.accounts[phone] = cur;
    writeTenantLoyalty(tid, data);

    return res.json({ success: true, phone, earned_points: earned, points: cur.points, can_redeem: cur.points >= data.config.reward_threshold });
  });

  app.post('/api/loyalty/redeem', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    const phone = normalizePhone(req.body?.phone);
    if (phone.length < 8) return res.status(400).json({ error: 'Téléphone invalide.' });

    const data = readTenantLoyalty(tid);
    const cur = data.accounts[phone];
    const threshold = Number(data.config.reward_threshold || 100);
    if (!cur || cur.points < threshold) {
      return res.status(400).json({ error: `Points insuffisants (${cur?.points || 0}/${threshold} pts).` });
    }
    cur.points -= threshold;
    cur.updated_at = new Date().toISOString();
    data.accounts[phone] = cur;
    writeTenantLoyalty(tid, data);

    return res.json({
      success: true,
      redeemed: true,
      phone,
      discount_eur: data.config.reward_value_eur,
      remaining_points: cur.points
    });
  });

  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({
      enabled: Boolean(webpush && VAPID_PUBLIC_KEY),
      publicKey: VAPID_PUBLIC_KEY || ''
    });
  });

  app.post('/api/push/subscribe', pushSubscribeLimiter, (req, res) => {
    const tid = req.tenant.tenant_id;
    const sub = req.body?.subscription;
    const orderId = parseInt(req.body?.order_id || 0, 10) || 0;
    if (!sub || !sub.endpoint) {
      return res.status(400).json({ error: 'Souscription Push invalide.' });
    }
    const subs = readTenantPushSubs(tid).filter((s) => !(s.subscription?.endpoint === sub.endpoint && Number(s.order_id || 0) === orderId));
    subs.push({ order_id: orderId, subscription: sub, created_at: new Date().toISOString() });
    writeTenantPushSubs(tid, subs);
    res.json({ success: true, order_id: orderId });
  });
}

module.exports = { registerMarketingLoyaltyRoutes };
