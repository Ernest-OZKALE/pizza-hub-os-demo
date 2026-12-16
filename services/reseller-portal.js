'use strict';

const crypto = require('crypto');
const store = require('../db/sqlite-store');
const { validatePublicHttpUrl } = require('./url-guard');

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours
let _ephemeralSigningSecret = '';

function getSigningSecret() {
  const envSecret = String(
    process.env.RESELLER_TOKEN_SECRET
    || process.env.SESSION_SECRET
    || process.env.ADMIN_SECRET
    || ''
  ).trim();
  if (envSecret) return envSecret;
  if (!_ephemeralSigningSecret) {
    _ephemeralSigningSecret = crypto.randomBytes(32).toString('hex');
    console.warn('[ResellerPortal] RESELLER_TOKEN_SECRET/SESSION_SECRET/ADMIN_SECRET absent : secret aléatoire généré en mémoire pour cette session.');
  }
  return _ephemeralSigningSecret;
}

function hashPassword(plainPassword) {
  const pw = String(plainPassword || '');
  if (pw.length < 6) {
    throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(plainPassword, storedHash) {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(String(plainPassword || ''), salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch (e) {
    return false;
  }
}

function generateTempPassword() {
  return 'PH-' + crypto.randomBytes(6).toString('base64url');
}

function generateResellerId(company) {
  const slug = String(company || 'partenaire')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20) || 'partenaire';
  return `res_${slug}_${crypto.randomBytes(3).toString('hex')}`;
}

function passwordFingerprint(passwordHash) {
  return crypto.createHash('sha256').update(String(passwordHash || ''), 'utf8').digest('hex').slice(0, 16);
}

function clampResellerExpiry(rawDate, currentExpiry = '') {
  const clean = String(rawDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return '';
  const ts = Date.parse(`${clean}T23:59:59Z`);
  if (Number.isNaN(ts)) return '';
  const baseMs = Math.max(Date.now(), Date.parse(`${String(currentExpiry || '').trim()}T23:59:59Z`) || Date.now());
  const maxAllowed = baseMs + 366 * 86400000;
  return new Date(Math.min(ts, maxAllowed)).toISOString().slice(0, 10);
}

function signResellerToken(reseller) {
  const payload = {
    sub: String(reseller.id),
    email: String(reseller.email),
    pv: passwordFingerprint(reseller.password_hash),
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyResellerToken(token) {
  const raw = String(token || '').trim();
  const dot = raw.indexOf('.');
  if (dot <= 0) return null;
  const payloadB64 = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!payloadB64 || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || !payload.sub || !payload.exp || Date.now() > Number(payload.exp)) {
      return null;
    }
    const reseller = store.dbGetResellerById(payload.sub);
    if (!reseller || reseller.status !== 'active') return null;
    if (!payload.pv || String(payload.pv) !== passwordFingerprint(reseller.password_hash)) {
      return null;
    }
    return reseller;
  } catch (e) {
    return null;
  }
}

function sanitizeResellerPublic(rec) {
  if (!rec) return null;
  const { password_hash, ...pub } = rec;
  return {
    ...pub,
    commission_rate: Number(pub.commission_rate ?? 20),
    max_licenses: Number(pub.max_licenses ?? 25)
  };
}

function computeResellerStats(reseller, allTenants) {
  const owned = (Array.isArray(allTenants) ? allTenants : []).filter(
    (t) => String(t.reseller_id || '') === String(reseller.id)
  );
  const activeCount = owned.filter((t) => t.status === 'active' && t.plan !== 'trial').length;
  const trialCount = owned.filter((t) => t.status === 'active' && t.plan === 'trial').length;
  const suspendedCount = owned.filter((t) => t.status !== 'active').length;
  const totalMrrHt = Math.round(
    owned
      .filter((t) => t.status === 'active')
      .reduce((acc, t) => acc + (Number(t.mrr_eur || 0) || 0), 0) * 100
  ) / 100;
  const commissionRate = Number(reseller.commission_rate ?? 20);
  const estimatedCommissionHt = Math.round(totalMrrHt * (commissionRate / 100) * 100) / 100;
  const maxLicenses = Math.max(1, Number(reseller.max_licenses ?? 25));
  return {
    total_tenants: owned.length,
    active_licenses: activeCount,
    trial_licenses: trialCount,
    suspended_licenses: suspendedCount,
    max_licenses: maxLicenses,
    remaining_quota: Math.max(0, maxLicenses - owned.length),
    total_mrr_ht: totalMrrHt,
    commission_rate: commissionRate,
    estimated_commission_ht: estimatedCommissionHt
  };
}

function createResellerAccount(input = {}) {
  const company = String(input.company || '').trim().slice(0, 120);
  const contactName = String(input.contact_name || '').trim().slice(0, 120);
  const email = String(input.email || '').trim().toLowerCase().slice(0, 160);
  const phone = String(input.phone || '').trim().slice(0, 40);
  const whiteLabelName = String(input.white_label_name || company).trim().slice(0, 120);
  const notes = String(input.notes || '').trim().slice(0, 600);
  const commissionRate = Math.max(0, Math.min(70, Number(input.commission_rate ?? 20) || 20));
  const maxLicenses = Math.max(1, Math.min(1000, parseInt(input.max_licenses ?? 25, 10) || 25));

  if (!company || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Société et adresse email professionnelle valide obligatoires.');
  }
  if (store.dbGetResellerByEmail(email)) {
    throw new Error('Un compte revendeur existe déjà avec cette adresse email.');
  }

  const plainPassword = String(input.password || '').trim() || generateTempPassword();
  const passwordHash = hashPassword(plainPassword);
  const rec = store.dbUpsertReseller({
    id: generateResellerId(company),
    company,
    contact_name: contactName,
    email,
    phone,
    password_hash: passwordHash,
    commission_rate: commissionRate,
    max_licenses: maxLicenses,
    white_label_name: whiteLabelName,
    status: 'active',
    notes,
    created_at: new Date().toISOString()
  });

  return {
    reseller: sanitizeResellerPublic(rec),
    generated_password: input.password ? null : plainPassword
  };
}

function updateResellerAccount(id, patch = {}) {
  const current = store.dbGetResellerById(id);
  if (!current) {
    const err = new Error('Compte revendeur introuvable.');
    err.statusCode = 404;
    throw err;
  }
  let nextPasswordHash = current.password_hash;
  let generatedPassword = null;
  if (patch.reset_password === true) {
    generatedPassword = generateTempPassword();
    nextPasswordHash = hashPassword(generatedPassword);
  } else if (patch.password && String(patch.password).trim().length >= 6) {
    nextPasswordHash = hashPassword(String(patch.password).trim());
  }

  const nextEmail = patch.email !== undefined
    ? String(patch.email || '').trim().toLowerCase().slice(0, 160)
    : current.email;
  if (nextEmail !== current.email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      throw new Error('Adresse email invalide.');
    }
    const existing = store.dbGetResellerByEmail(nextEmail);
    if (existing && existing.id !== current.id) {
      throw new Error('Cette adresse email est déjà utilisée par un autre revendeur.');
    }
  }

  const updated = store.dbUpsertReseller({
    ...current,
    company: patch.company !== undefined ? String(patch.company || '').trim().slice(0, 120) || current.company : current.company,
    contact_name: patch.contact_name !== undefined ? String(patch.contact_name || '').trim().slice(0, 120) : current.contact_name,
    email: nextEmail,
    phone: patch.phone !== undefined ? String(patch.phone || '').trim().slice(0, 40) : current.phone,
    password_hash: nextPasswordHash,
    commission_rate: patch.commission_rate !== undefined ? Math.max(0, Math.min(70, Number(patch.commission_rate) || 0)) : current.commission_rate,
    max_licenses: patch.max_licenses !== undefined ? Math.max(1, Math.min(1000, parseInt(patch.max_licenses, 10) || current.max_licenses)) : current.max_licenses,
    white_label_name: patch.white_label_name !== undefined ? String(patch.white_label_name || '').trim().slice(0, 120) : current.white_label_name,
    status: patch.status !== undefined && ['active', 'suspended'].includes(patch.status) ? patch.status : current.status,
    notes: patch.notes !== undefined ? String(patch.notes || '').trim().slice(0, 600) : current.notes
  });

  return {
    reseller: sanitizeResellerPublic(updated),
    generated_password: generatedPassword
  };
}

function authenticateReseller(email, password) {
  const rec = store.dbGetResellerByEmail(email);
  if (!rec) return null;
  if (rec.status !== 'active') {
    const err = new Error('Votre compte revendeur est actuellement suspendu. Contactez votre gestionnaire.');
    err.statusCode = 403;
    throw err;
  }
  if (!verifyPassword(password, rec.password_hash)) return null;
  return {
    token: signResellerToken(rec),
    reseller: sanitizeResellerPublic(rec)
  };
}

function listOwnedTenants(reseller, allTenants) {
  return (Array.isArray(allTenants) ? allTenants : [])
    .filter((t) => String(t.reseller_id || '') === String(reseller.id))
    .map((t) => ({
      tenant_id: t.tenant_id,
      name: t.name,
      license_key: t.license_key,
      plan: t.plan,
      status: t.status,
      expires_at: t.expires_at,
      contact_name: t.contact_name || '',
      contact_email: t.contact_email || '',
      wp_url: t.wp_url || '',
      mrr_eur: Number(t.mrr_eur || 0),
      notes: t.notes || '',
      created_at: t.created_at,
      last_seen_at: t.last_seen_at
    }));
}

function createTenantForReseller(reseller, input, helpers) {
  const tenants = helpers.readTenants();
  const ownedCount = tenants.filter((t) => String(t.reseller_id || '') === String(reseller.id)).length;
  const maxLicenses = Math.max(1, Number(reseller.max_licenses ?? 25));
  if (ownedCount >= maxLicenses) {
    const err = new Error(`Quota atteint (${ownedCount}/${maxLicenses} licences). Contactez l'administration pour augmenter votre quota revendeur.`);
    err.statusCode = 403;
    throw err;
  }

  const name = String(input.name || input.restaurant_name || '').trim().slice(0, 120);
  if (!name) {
    const err = new Error('Le nom du restaurant est obligatoire.');
    err.statusCode = 400;
    throw err;
  }

  const contactName = String(input.contact_name || '').trim().slice(0, 120);
  const contactEmail = String(input.contact_email || input.email || '').trim().toLowerCase().slice(0, 160);
  const wpCheck = validatePublicHttpUrl(input.wp_url || '', { allowPrivate: false });
  if (!wpCheck.ok) {
    const err = new Error(wpCheck.error);
    err.statusCode = 400;
    throw err;
  }
  const wpUrl = wpCheck.url.slice(0, 240);
  const notes = String(input.notes || '').trim().slice(0, 500);
  const mode = String(input.mode || input.plan || 'trial').toLowerCase() === 'pro' ? 'pro' : 'trial';

  const existingIds = new Set(tenants.map((t) => t.tenant_id));
  const tenantId = helpers.generateAutoTenantId(name, existingIds);
  let licenseKey = helpers.generateLicenseKey();
  while (tenants.some((t) => t.license_key === licenseKey)) {
    licenseKey = helpers.generateLicenseKey();
  }

  const defaultExpiry = mode === 'trial'
    ? new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
    : new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
  const boundedInputExp = clampResellerExpiry(input.expires_at);
  const expiresAt = boundedInputExp || defaultExpiry;
  const rawMrr = Number(input.mrr_eur ?? 89);
  const mrrEur = mode === 'trial' ? 0 : (Number.isFinite(rawMrr) ? Math.max(0, Math.min(2000, rawMrr)) : 89);

  const created = helpers.normalizeTenantRecord({
    tenant_id: tenantId,
    name,
    license_key: licenseKey,
    plan: mode,
    status: 'active',
    expires_at: expiresAt,
    contact_name: contactName,
    contact_email: contactEmail,
    wp_url: wpUrl,
    mrr_eur: mrrEur,
    reseller_id: String(reseller.id),
    notes: notes || `Créé par revendeur ${reseller.company}`,
    created_at: new Date().toISOString()
  });

  if (input.blueprint_id) {
    const bps = listBlueprintsForReseller(reseller.id);
    const bp = bps.find((b) => b.id === String(input.blueprint_id));
    if (bp && bp.modules && typeof bp.modules === 'object') {
      created.modules = { ...(created.modules || {}), ...bp.modules };
    }
  }

  tenants.push(created);
  helpers.writeTenants(tenants);
  return created;
}

function updateTenantForReseller(reseller, tenantId, patch, helpers) {
  const tenants = helpers.readTenants();
  const idx = tenants.findIndex((t) => t.tenant_id === String(tenantId || ''));
  if (idx === -1) {
    const err = new Error('Établissement introuvable.');
    err.statusCode = 404;
    throw err;
  }
  const current = tenants[idx];
  if (String(current.reseller_id || '') !== String(reseller.id)) {
    const err = new Error('Accès refusé : cet établissement n\'appartient pas à votre portefeuille revendeur.');
    err.statusCode = 403;
    throw err;
  }

  const next = { ...current };
  if (patch.name !== undefined && String(patch.name).trim()) next.name = String(patch.name).trim().slice(0, 120);
  if (patch.status !== undefined && ['active', 'suspended'].includes(patch.status)) next.status = patch.status;
  if (patch.plan !== undefined && ['trial', 'pro'].includes(patch.plan)) next.plan = patch.plan;
  if (patch.expires_at !== undefined) {
    const bounded = clampResellerExpiry(patch.expires_at, next.expires_at);
    if (bounded) next.expires_at = bounded;
  }
  if (patch.extend_days !== undefined) {
    const days = Math.max(1, Math.min(365, parseInt(patch.extend_days, 10) || 0));
    if (days > 0) {
      const baseMs = Math.max(Date.now(), Date.parse(next.expires_at || '') || Date.now());
      next.expires_at = new Date(baseMs + days * 86400000).toISOString().slice(0, 10);
    }
  }
  if (patch.contact_name !== undefined) next.contact_name = String(patch.contact_name || '').trim().slice(0, 120);
  if (patch.contact_email !== undefined) next.contact_email = String(patch.contact_email || '').trim().toLowerCase().slice(0, 160);
  if (patch.wp_url !== undefined) {
    const wpCheck = validatePublicHttpUrl(patch.wp_url, { allowPrivate: false });
    if (!wpCheck.ok) {
      const err = new Error(wpCheck.error);
      err.statusCode = 400;
      throw err;
    }
    next.wp_url = wpCheck.url.slice(0, 240);
  }
  if (patch.notes !== undefined) next.notes = String(patch.notes || '').trim().slice(0, 500);
  if (patch.mrr_eur !== undefined) {
    const rawMrr = Number(patch.mrr_eur);
    next.mrr_eur = Number.isFinite(rawMrr) ? Math.max(0, Math.min(2000, rawMrr)) : next.mrr_eur;
  }
  if (patch.regenerate_key === true) {
    let newKey = helpers.generateLicenseKey();
    while (tenants.some((t) => t.license_key === newKey)) {
      newKey = helpers.generateLicenseKey();
    }
    next.license_key = newKey;
  }

  // Enforce ownership immutability
  next.reseller_id = String(reseller.id);
  tenants[idx] = helpers.normalizeTenantRecord(next);
  helpers.writeTenants(tenants);
  return tenants[idx];
}

function computeTenantHealth(tenant) {
  const expMs = Date.parse(String(tenant?.expires_at || ''));
  const daysLeft = Number.isFinite(expMs) ? Math.ceil((expMs - Date.now()) / 86400000) : 0;
  const isSuspended = tenant?.status !== 'active';
  let alertLevel = 'ok';
  if (isSuspended) alertLevel = 'suspended';
  else if (daysLeft <= 0) alertLevel = 'expired';
  else if (daysLeft <= 14) alertLevel = 'expiring';
  return {
    days_left: daysLeft,
    alert_level: alertLevel,
    has_wp: Boolean(String(tenant?.wp_url || '').trim()),
    kiosk_preset: String(tenant?.modules?.kioskPreset || 'poke')
  };
}

function listBlueprintsForReseller(resellerId) {
  const raw = store.dbGetKV('reseller_blueprints', String(resellerId || ''), []);
  return Array.isArray(raw) ? raw : [];
}

function saveBlueprintFromTenant(reseller, input, helpers) {
  const name = String(input?.name || '').trim().slice(0, 80);
  const sourceTenantId = String(input?.source_tenant_id || '').trim();
  if (!name) {
    const err = new Error('Nom du modèle requis.');
    err.statusCode = 400;
    throw err;
  }
  const tenants = helpers.readTenants();
  const src = tenants.find((t) => t.tenant_id === sourceTenantId);
  if (!src || String(src.reseller_id || '') !== String(reseller.id)) {
    const err = new Error('Établissement source introuvable dans votre portefeuille.');
    err.statusCode = 403;
    throw err;
  }
  const current = listBlueprintsForReseller(reseller.id);
  if (current.length >= 20) {
    const err = new Error('Limite de 20 modèles atteinte. Supprimez un ancien modèle avant d\'en créer un nouveau.');
    err.statusCode = 400;
    throw err;
  }
  const mods = (src.modules && typeof src.modules === 'object') ? JSON.parse(JSON.stringify(src.modules)) : {};
  const bp = {
    id: 'bp_' + crypto.randomBytes(6).toString('hex'),
    name,
    source_tenant_id: src.tenant_id,
    source_name: src.name,
    preset: String(mods.kioskPreset || 'poke'),
    modules: mods,
    created_at: new Date().toISOString()
  };
  current.unshift(bp);
  store.dbSetKV('reseller_blueprints', String(reseller.id), current);
  return bp;
}

function deleteBlueprintForReseller(resellerId, blueprintId) {
  const current = listBlueprintsForReseller(resellerId);
  const next = current.filter((b) => b.id !== String(blueprintId || ''));
  if (next.length === current.length) {
    const err = new Error('Modèle introuvable.');
    err.statusCode = 404;
    throw err;
  }
  store.dbSetKV('reseller_blueprints', String(resellerId), next);
  return { deleted: true };
}

function applyBlueprintToTenant(reseller, blueprintId, targetTenantId, helpers) {
  const current = listBlueprintsForReseller(reseller.id);
  const bp = current.find((b) => b.id === String(blueprintId || ''));
  if (!bp) {
    const err = new Error('Modèle introuvable.');
    err.statusCode = 404;
    throw err;
  }
  const tenants = helpers.readTenants();
  const idx = tenants.findIndex((t) => t.tenant_id === String(targetTenantId || ''));
  if (idx === -1 || String(tenants[idx].reseller_id || '') !== String(reseller.id)) {
    const err = new Error('Établissement cible introuvable dans votre portefeuille.');
    err.statusCode = 403;
    throw err;
  }
  const next = {
    ...tenants[idx],
    modules: { ...(tenants[idx].modules || {}), ...(bp.modules || {}) }
  };
  tenants[idx] = helpers.normalizeTenantRecord(next);
  helpers.writeTenants(tenants);
  return tenants[idx];
}

module.exports = {
  hashPassword,
  verifyPassword,
  generateTempPassword,
  signResellerToken,
  verifyResellerToken,
  sanitizeResellerPublic,
  computeResellerStats,
  computeTenantHealth,
  createResellerAccount,
  updateResellerAccount,
  authenticateReseller,
  listOwnedTenants,
  createTenantForReseller,
  updateTenantForReseller,
  listBlueprintsForReseller,
  saveBlueprintFromTenant,
  deleteBlueprintForReseller,
  applyBlueprintToTenant
};
