'use strict';

/**
 * Pizza Hub OS v11.1 — Zero-Trust Multi-Tenant Device Auth & Pairing Service.
 * - Appairage temporaire 1-clic (?pair=TOKEN) ou code 6 chiffres (10 min, usage unique).
 * - Rôles strictement cloisonnés : 'manager' | 'pos' | 'kds' | 'driver'.
 * - Révocation instantanée par tenant (revocation_epoch) et dédiée livreurs (driver_revocation_epoch).
 * - Code PIN Livreur dédié (4 à 6 chiffres, haché scrypt) pour ne JAMAIS exposer la clé licence maître PH-XXXX-XXXX.
 */

const crypto = require('crypto');
const store = require('../db/sqlite-store');

const ALLOWED_DEVICE_ROLES = ['pos', 'kds', 'driver', 'kiosk', 'tv', 'pickup'];
const PAIRING_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ACTIVE_CODES = 25;

function normalizeClientIp(raw) {
  let s = String(raw || '').split(',')[0].trim();
  if (s.startsWith('::ffff:')) s = s.slice(7);
  return s.slice(0, 64);
}

function sanitizeAllowedIps(list) {
  const arr = Array.isArray(list) ? list : String(list || '').split(/[\s,;]+/);
  const out = [];
  for (const item of arr) {
    const ip = normalizeClientIp(item);
    if (!ip) continue;
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(ip) || /^[0-9a-f:]{2,45}$/i.test(ip)) {
      if (!out.includes(ip)) out.push(ip);
    }
    if (out.length >= 10) break;
  }
  return out;
}

function getDeviceAuthState(tenantId) {
  const tid = String(tenantId || 'default').trim() || 'default';
  const raw = store.dbGetKV('device_auth_state', tid, null) || {};
  const now = Date.now();
  const codes = (Array.isArray(raw.pairing_codes) ? raw.pairing_codes : [])
    .filter((c) => c && !c.used && Number(c.expires_at || 0) > now)
    .slice(0, MAX_ACTIVE_CODES);
  return {
    revocation_epoch: Math.max(1, parseInt(raw.revocation_epoch || 1, 10) || 1),
    driver_revocation_epoch: Math.max(1, parseInt(raw.driver_revocation_epoch || 1, 10) || 1),
    driver_pin_hash: String(raw.driver_pin_hash || ''),
    driver_pin_updated_at: raw.driver_pin_updated_at || null,
    local_lock_enabled: Boolean(raw.local_lock_enabled),
    require_screen_pairing: Boolean(raw.require_screen_pairing),
    allowed_ips: sanitizeAllowedIps(raw.allowed_ips),
    pairing_codes: codes,
    updated_at: raw.updated_at || null
  };
}

function saveDeviceAuthState(tenantId, state) {
  const tid = String(tenantId || 'default').trim() || 'default';
  const clean = {
    revocation_epoch: Math.max(1, parseInt(state.revocation_epoch || 1, 10) || 1),
    driver_revocation_epoch: Math.max(1, parseInt(state.driver_revocation_epoch || 1, 10) || 1),
    driver_pin_hash: String(state.driver_pin_hash || ''),
    driver_pin_updated_at: state.driver_pin_updated_at || null,
    local_lock_enabled: Boolean(state.local_lock_enabled),
    require_screen_pairing: Boolean(state.require_screen_pairing),
    allowed_ips: sanitizeAllowedIps(state.allowed_ips),
    pairing_codes: (Array.isArray(state.pairing_codes) ? state.pairing_codes : []).slice(0, MAX_ACTIVE_CODES),
    updated_at: new Date().toISOString()
  };
  store.dbSetKV('device_auth_state', tid, clean);
  return clean;
}

function hashSecretPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifySecretPin(pin, storedHash) {
  const raw = String(storedHash || '');
  if (!raw.startsWith('scrypt:')) return false;
  const parts = raw.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hex] = parts;
  const derived = crypto.scryptSync(String(pin || ''), salt, 32);
  const target = Buffer.from(hex, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

function createPairingCode(tenantId, { role = 'pos', label = '', ttlMs = PAIRING_TTL_MS } = {}) {
  const cleanRole = ALLOWED_DEVICE_ROLES.includes(String(role).toLowerCase()) ? String(role).toLowerCase() : 'pos';
  const state = getDeviceAuthState(tenantId);
  const code = String(crypto.randomInt(100000, 999999));
  const token = crypto.randomBytes(20).toString('hex');
  const expiresAt = Date.now() + Math.max(60 * 1000, Math.min(24 * 3600 * 1000, Number(ttlMs) || PAIRING_TTL_MS));
  const entry = {
    code,
    token,
    role: cleanRole,
    label: String(label || cleanRole.toUpperCase()).trim().slice(0, 60),
    created_at: new Date().toISOString(),
    expires_at: expiresAt,
    used: false
  };
  state.pairing_codes.unshift(entry);
  state.pairing_codes = state.pairing_codes.slice(0, MAX_ACTIVE_CODES);
  saveDeviceAuthState(tenantId, state);
  return {
    code: entry.code,
    token: entry.token,
    role: entry.role,
    label: entry.label,
    expires_at: new Date(entry.expires_at).toISOString(),
    ttl_seconds: Math.round((entry.expires_at - Date.now()) / 1000)
  };
}

function consumePairingCredential(tenantId, { code = '', token = '', expectedRole = '' } = {}) {
  const cleanCode = String(code || '').replace(/\s+/g, '').trim();
  const cleanToken = String(token || '').trim();
  if (!cleanCode && !cleanToken) return null;

  const state = getDeviceAuthState(tenantId);
  const now = Date.now();
  const idx = state.pairing_codes.findIndex((c) => {
    if (!c || c.used || Number(c.expires_at || 0) <= now) return false;
    if (cleanToken && c.token === cleanToken) return true;
    if (cleanCode && c.code === cleanCode) return true;
    return false;
  });
  if (idx === -1) return null;

  const match = state.pairing_codes[idx];
  if (expectedRole && match.role !== expectedRole) {
    // Un code 'driver' ne peut jamais appairer un POS ou un KDS (anti-escalade de privilèges)
    if (!(match.role === 'pos' && expectedRole === 'kds')) {
      return null;
    }
  }
  state.pairing_codes[idx].used = true;
  state.pairing_codes = state.pairing_codes.filter((c) => !c.used && Number(c.expires_at || 0) > now);
  saveDeviceAuthState(tenantId, state);
  return {
    role: match.role,
    label: match.label,
    epoch: state.revocation_epoch,
    driverEpoch: state.driver_revocation_epoch
  };
}

function setDriverPin(tenantId, pin) {
  const clean = String(pin || '').trim();
  const state = getDeviceAuthState(tenantId);
  if (!clean) {
    state.driver_pin_hash = '';
    state.driver_pin_updated_at = new Date().toISOString();
    saveDeviceAuthState(tenantId, state);
    return { configured: false };
  }
  if (!/^\d{4,6}$/.test(clean)) {
    const err = new Error('Le code PIN livreur doit contenir entre 4 et 6 chiffres.');
    err.statusCode = 400;
    throw err;
  }
  state.driver_pin_hash = hashSecretPin(clean);
  state.driver_pin_updated_at = new Date().toISOString();
  saveDeviceAuthState(tenantId, state);
  return { configured: true, updated_at: state.driver_pin_updated_at };
}

function verifyDriverPin(tenantId, pin) {
  const clean = String(pin || '').trim();
  if (!/^\d{4,6}$/.test(clean)) return null;
  const state = getDeviceAuthState(tenantId);
  if (!state.driver_pin_hash) return null;
  if (!verifySecretPin(clean, state.driver_pin_hash)) return null;
  return {
    role: 'driver',
    epoch: state.revocation_epoch,
    driverEpoch: state.driver_revocation_epoch
  };
}

function revokeDeviceSessions(tenantId, scope = 'all') {
  const state = getDeviceAuthState(tenantId);
  if (scope === 'driver') {
    state.driver_revocation_epoch += 1;
    state.pairing_codes = state.pairing_codes.filter((c) => c.role !== 'driver');
  } else {
    state.revocation_epoch += 1;
    state.driver_revocation_epoch += 1;
    state.pairing_codes = [];
  }
  const saved = saveDeviceAuthState(tenantId, state);
  return {
    scope: scope === 'driver' ? 'driver' : 'all',
    revocation_epoch: saved.revocation_epoch,
    driver_revocation_epoch: saved.driver_revocation_epoch
  };
}

function isSessionValidForTenant(session, tenantId) {
  if (!session || session.tenantId !== tenantId) return false;
  const state = getDeviceAuthState(tenantId);
  const sessEpoch = Number(session.epoch || 0);
  if (sessEpoch !== state.revocation_epoch) return false;
  if (session.role === 'driver') {
    const sessDrvEpoch = Number(session.driverEpoch || 0);
    if (sessDrvEpoch !== state.driver_revocation_epoch) return false;
  }
  return true;
}

function updateLocalLockConfig(tenantId, { local_lock_enabled, allowed_ips, require_screen_pairing } = {}) {
  const state = getDeviceAuthState(tenantId);
  if (typeof local_lock_enabled === 'boolean') state.local_lock_enabled = local_lock_enabled;
  if (typeof require_screen_pairing === 'boolean') state.require_screen_pairing = require_screen_pairing;
  if (allowed_ips !== undefined) state.allowed_ips = sanitizeAllowedIps(allowed_ips);
  const saved = saveDeviceAuthState(tenantId, state);
  return {
    local_lock_enabled: saved.local_lock_enabled,
    require_screen_pairing: saved.require_screen_pairing,
    allowed_ips: saved.allowed_ips,
    updated_at: saved.updated_at
  };
}

function checkLocalAccess(tenantId, rawClientIp, { screenRole = '', session = null } = {}) {
  const state = getDeviceAuthState(tenantId);
  const clientIp = normalizeClientIp(rawClientIp);
  if (state.local_lock_enabled && state.allowed_ips.length > 0) {
    if (!clientIp || !state.allowed_ips.includes(clientIp)) {
      return { allowed: false, reason: 'ip_blocked', client_ip: clientIp };
    }
  }
  if (state.require_screen_pairing && ['kiosk', 'tv', 'pickup'].includes(screenRole)) {
    const valid = Boolean(session && isSessionValidForTenant(session, tenantId));
    if (!valid) {
      return { allowed: false, reason: 'pairing_required', client_ip: clientIp };
    }
  }
  return { allowed: true, client_ip: clientIp };
}

function getSecuritySummary(tenantId) {
  const state = getDeviceAuthState(tenantId);
  return {
    revocation_epoch: state.revocation_epoch,
    driver_revocation_epoch: state.driver_revocation_epoch,
    has_driver_pin: Boolean(state.driver_pin_hash),
    driver_pin_updated_at: state.driver_pin_updated_at,
    local_lock_enabled: state.local_lock_enabled,
    require_screen_pairing: state.require_screen_pairing,
    allowed_ips: state.allowed_ips,
    active_pairing_codes: state.pairing_codes.map((c) => ({
      code: c.code,
      role: c.role,
      label: c.label,
      expires_at: new Date(c.expires_at).toISOString()
    }))
  };
}

function buildDeviceSessionClaims(tenantId, { role = 'pos', staffId = 'device', name = 'Terminal' } = {}) {
  const state = getDeviceAuthState(tenantId);
  return {
    tenantId,
    staffId,
    name: String(name || 'Terminal').trim().slice(0, 60),
    role,
    deviceId: 'dev_' + crypto.randomBytes(6).toString('hex'),
    epoch: state.revocation_epoch,
    driverEpoch: state.driver_revocation_epoch
  };
}

module.exports = {
  ALLOWED_DEVICE_ROLES,
  normalizeClientIp,
  sanitizeAllowedIps,
  getDeviceAuthState,
  updateLocalLockConfig,
  checkLocalAccess,
  createPairingCode,
  consumePairingCredential,
  setDriverPin,
  verifyDriverPin,
  revokeDeviceSessions,
  isSessionValidForTenant,
  getSecuritySummary,
  buildDeviceSessionClaims
};
