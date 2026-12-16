'use strict';

/**
 * Pizza Hub OS v11.1 — Routes Zero-Trust d'Appairage Terminaux & Authentification Livreur.
 */

const deviceAuth = require('../services/device-auth');

function registerDeviceAuthRoutes(app, deps) {
  const {
    requireTenantOperator,
    createRateLimiter,
    signSessionToken,
    verifySessionToken,
    parseCookies,
    setHttpOnlySessionCookie,
    clearHttpOnlySessionCookie,
    safeEqual,
    getPublicBaseUrl
  } = deps;

  const pairLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 12,
    keyFn: (req) => req.tenant?.tenant_id || 'default',
    message: 'Trop de tentatives d\'appairage. Réessayez dans 15 minutes.'
  });

  // 1. État sécurité & codes actifs (WP Admin / Manager / POS uniquement)
  app.get('/api/devices/security', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    res.json({
      success: true,
      tenant_id: tid,
      environment: req.tenant.environment || (tid === 'default' ? 'demo' : 'production'),
      ...deviceAuth.getSecuritySummary(tid)
    });
  });

  // 2. Générer un code 6 chiffres + lien d'appairage 1-clic (10 min, usage unique)
  app.post('/api/devices/pairing-code', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    const role = String(req.body?.role || 'pos').toLowerCase();
    if (!deviceAuth.ALLOWED_DEVICE_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Rôle invalide (pos, kds, driver, kiosk, tv ou pickup).' });
    }
    const created = deviceAuth.createPairingCode(tid, {
      role,
      label: req.body?.label || role.toUpperCase()
    });
    const baseUrl = getPublicBaseUrl(req);
    const pageMap = {
      pos: '/pos.html',
      kds: '/kitchen.kds2.html',
      driver: '/driver.html',
      kiosk: '/kiosk.html',
      tv: '/tv-menu.html',
      pickup: '/pickup.html'
    };
    const pairUrl = `${baseUrl}${pageMap[role]}?tenant=${encodeURIComponent(tid)}&pair=${encodeURIComponent(created.token)}`;
    res.status(201).json({
      success: true,
      ...created,
      pair_url: pairUrl
    });
  });

  // 3. Configurer le Code PIN Livreur dédié (4 à 6 chiffres, JAMAIS la clé licence maître)
  app.post('/api/devices/driver-pin', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    try {
      const tid = req.tenant.tenant_id;
      const result = deviceAuth.setDriverPin(tid, req.body?.pin ?? '');
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // 4. Révoquer immédiatement les sessions d'appareils ('all' ou 'driver')
  app.post('/api/devices/revoke', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    const scope = String(req.body?.scope || 'all').toLowerCase() === 'driver' ? 'driver' : 'all';
    const result = deviceAuth.revokeDeviceSessions(tid, scope);
    res.json({
      success: true,
      ...result,
      message: scope === 'driver'
        ? 'Tous les smartphones livreurs ont été déconnectés.'
        : 'Tous les écrans (POS, KDS, Livreurs) ont été déconnectés.'
    });
  });

  // 4b. Protection Locale (verrouillage IP box restaurant + appairage obligatoire Borne/TV/Retrait)
  app.post('/api/devices/local-lock', requireTenantOperator({ roles: ['manager'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    const b = req.body || {};
    const rawReqIp = req.headers?.['cf-connecting-ip'] || req.headers?.['x-forwarded-for'] || req.ip || '';
    const currentIp = deviceAuth.normalizeClientIp(rawReqIp);
    const existing = deviceAuth.getDeviceAuthState(tid);
    let nextIps = b.allowed_ips !== undefined ? deviceAuth.sanitizeAllowedIps(b.allowed_ips) : existing.allowed_ips;
    if (b.add_current_ip && currentIp && !nextIps.includes(currentIp)) {
      nextIps = [...nextIps, currentIp];
    }
    const updated = deviceAuth.updateLocalLockConfig(tid, {
      local_lock_enabled: typeof b.local_lock_enabled === 'boolean' ? b.local_lock_enabled : undefined,
      require_screen_pairing: typeof b.require_screen_pairing === 'boolean' ? b.require_screen_pairing : undefined,
      allowed_ips: nextIps
    });
    res.json({ success: true, detected_ip: currentIp, ...updated });
  });

  // 5. Appairer un terminal (POS / KDS / Livreur / Borne / TV / Retrait) via pair_token (1-clic), code 6 chiffres, ou clé établissement (POS/KDS uniquement)
  app.post('/api/devices/pair', pairLimiter, (req, res) => {
    const tenant = req.tenant;
    if (!tenant) return res.status(401).json({ error: 'Tenant introuvable.' });
    const tid = tenant.tenant_id;
    const b = req.body || {};
    const expectedRole = String(b.role || '').toLowerCase();
    const pairToken = String(b.pair_token || b.token || '').trim();
    const pairingCode = String(b.pairing_code || b.code || '').replace(/\s+/g, '').trim();
    const licenseKey = String(b.license_key || '').trim();
    const staffName = String(b.staff_name || '').trim().slice(0, 48);

    let grantedRole = '';
    let grantedName = staffName;

    if (pairToken || pairingCode) {
      const consumed = deviceAuth.consumePairingCredential(tid, {
        token: pairToken,
        code: pairingCode,
        expectedRole: deviceAuth.ALLOWED_DEVICE_ROLES.includes(expectedRole) ? expectedRole : ''
      });
      if (!consumed) {
        return res.status(401).json({ error: 'Code ou lien d\'appairage invalide ou expiré. Générez-en un nouveau depuis WordPress.' });
      }
      grantedRole = consumed.role;
      grantedName = grantedName || (grantedRole === 'kds' ? 'Cuisine KDS' : (grantedRole === 'driver' ? 'Livreur' : 'Caisse POS'));
    } else if (licenseKey && expectedRole !== 'driver') {
      if (!tenant.license_key || !safeEqual(licenseKey, tenant.license_key)) {
        return res.status(401).json({ error: 'Clé de licence établissement incorrecte.' });
      }
      grantedRole = expectedRole === 'kds' ? 'kds' : 'manager';
      grantedName = grantedName || (grantedRole === 'kds' ? 'Cuisine KDS' : 'Caisse POS');
    } else {
      return res.status(400).json({ error: 'Code d\'appairage à 6 chiffres ou lien d\'appairage requis.' });
    }

    const ttlSec = grantedRole === 'driver' ? (7 * 24 * 3600) : (30 * 24 * 3600);
    const claims = deviceAuth.buildDeviceSessionClaims(tid, {
      role: grantedRole,
      staffId: `paired_${grantedRole}`,
      name: grantedName
    });
    const jwtLike = signSessionToken(claims, ttlSec);
    setHttpOnlySessionCookie(res, 'ph_staff_session', jwtLike, ttlSec, req);

    res.json({
      success: true,
      authenticated: true,
      tenant_id: tid,
      role: grantedRole,
      staff: { id: claims.staffId, name: claims.name, role: grantedRole }
    });
  });

  // 6. Vérifier la session courante du livreur + savoir si l'établissement est en mode démo
  app.get('/api/driver/session', (req, res) => {
    const tenant = req.tenant;
    if (!tenant) return res.status(401).json({ authenticated: false });
    const tid = tenant.tenant_id;
    const isDemo = (tenant.environment || (tid === 'default' ? 'demo' : 'production')) === 'demo';
    const sec = deviceAuth.getSecuritySummary(tid);
    const cookies = parseCookies(req);
    const staffSess = verifySessionToken(cookies.ph_staff_session);
    const adminSess = verifySessionToken(cookies.ph_admin_session);
    const validStaff = staffSess && deviceAuth.isSessionValidForTenant(staffSess, tid)
      && ['manager', 'pos', 'kds', 'driver'].includes(staffSess.role);
    if (validStaff || (adminSess && adminSess.role === 'super_admin')) {
      return res.json({
        authenticated: true,
        tenant_id: tid,
        tenant_name: tenant.name || tid,
        is_demo: isDemo,
        has_driver_pin: sec.has_driver_pin,
        driver_name: staffSess?.name || 'Livreur',
        role: staffSess?.role || 'super_admin'
      });
    }
    return res.json({
      authenticated: false,
      tenant_id: tid,
      tenant_name: tenant.name || tid,
      is_demo: isDemo,
      has_driver_pin: sec.has_driver_pin
    });
  });

  // 7. Connexion dédiée Livreur (Code PIN Livreur 4-6 chiffres OU Code d'appairage 6 chiffres OU mode démo explicite)
  // Ne demande JAMAIS la clé de licence maître PH-XXXX-XXXX !
  app.post('/api/driver/login', pairLimiter, (req, res) => {
    const tenant = req.tenant;
    if (!tenant) return res.status(401).json({ error: 'Établissement introuvable.' });
    const tid = tenant.tenant_id;
    const isDemo = (tenant.environment || (tid === 'default' ? 'demo' : 'production')) === 'demo';
    const b = req.body || {};
    const driverName = String(b.driver_name || '').trim().slice(0, 48) || 'Livreur';
    const code = String(b.code || '').replace(/\s+/g, '').trim();
    const pairToken = String(b.pair_token || '').trim();
    const demoMode = Boolean(b.demo_mode);

    let ok = false;
    if (demoMode && isDemo) {
      ok = true;
    } else if (pairToken) {
      ok = Boolean(deviceAuth.consumePairingCredential(tid, { token: pairToken, expectedRole: 'driver' }));
    } else if (code) {
      // 1. Tester d'abord le Code PIN Livreur dédié (4-6 chiffres)
      if (deviceAuth.verifyDriverPin(tid, code)) {
        ok = true;
      } else if (deviceAuth.consumePairingCredential(tid, { code, expectedRole: 'driver' })) {
        // 2. Sinon tester un code d'appairage temporaire 6 chiffres généré pour le rôle driver
        ok = true;
      }
    }

    if (!ok) {
      return res.status(401).json({
        error: 'Code PIN livreur ou code d\'appairage invalide. Demandez votre code au responsable (WordPress → Livraison & Agrégateurs).'
      });
    }

    const ttlSec = 7 * 24 * 3600;
    const claims = deviceAuth.buildDeviceSessionClaims(tid, {
      role: 'driver',
      staffId: 'driver_mobile',
      name: driverName
    });
    const token = signSessionToken(claims, ttlSec);
    setHttpOnlySessionCookie(res, 'ph_staff_session', token, ttlSec, req);

    res.json({
      success: true,
      authenticated: true,
      tenant_id: tid,
      driver_name: driverName,
      role: 'driver'
    });
  });

  // 8. Déconnexion propre (supprime le cookie HttpOnly)
  app.post('/api/driver/logout', (req, res) => {
    if (typeof clearHttpOnlySessionCookie === 'function') {
      clearHttpOnlySessionCookie(res, 'ph_staff_session', req);
    } else {
      setHttpOnlySessionCookie(res, 'ph_staff_session', '', 0, req);
    }
    res.json({ success: true });
  });
}

module.exports = { registerDeviceAuthRoutes };
