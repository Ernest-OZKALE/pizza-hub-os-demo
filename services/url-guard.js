'use strict';

/**
 * Pizza Hub OS — Garde-fou URL SSRF & anti-javascript:
 * Valide qu'une URL saisie est HTTP/HTTPS valide sans identifiants intégrés,
 * et bloque par défaut les réseaux privés, loopback et métadonnées cloud.
 */

const net = require('net');

const ALLOWED_PRIVATE_WP_PORTS = new Set(['', '80', '443', '8080', '8085', '8086', '8888']);

function normalizeIpv4Host(hostname) {
  let cleanHost = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (cleanHost.startsWith('::ffff:')) {
    const rest = cleanHost.slice(7);
    const hexMatch = rest.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      cleanHost = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    } else {
      cleanHost = rest;
    }
  }
  return cleanHost;
}

function isForbiddenMetadataOrUnspecifiedHost(hostname) {
  const cleanHost = normalizeIpv4Host(hostname);
  if (!cleanHost) return true;
  if (cleanHost === '0.0.0.0' || cleanHost === '::' || cleanHost === 'metadata.google.internal') {
    return true;
  }
  if (cleanHost === '100.100.100.200') return true; // Alibaba Cloud metadata
  const ipVer = net.isIP(cleanHost);
  if (ipVer === 4) {
    const [a, b] = cleanHost.split('.').map((n) => parseInt(n, 10));
    if (a === 0 || (a === 169 && b === 254)) return true;
  }
  if (ipVer === 6) {
    if (cleanHost === '::' || /^fe[89ab][0-9a-f]:/i.test(cleanHost)) return true;
  }
  return false;
}

function isPrivateIpOrHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost'
    || host === '0.0.0.0'
    || host === '::1'
    || host === '::'
    || host.endsWith('.local')
    || host.endsWith('.internal')
    || host.endsWith('.localhost')
  ) {
    return true;
  }

  const cleanHost = normalizeIpv4Host(host);
  const ipVer = net.isIP(cleanHost);
  if (ipVer === 4) {
    const parts = cleanHost.split('.').map((n) => parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }
  if (ipVer === 6) {
    if (cleanHost === '::1' || cleanHost === '::') return true;
    if (/^f[cd][0-9a-f]{2}:/i.test(cleanHost)) return true; // fc00::/7 (ULA)
    if (/^fe[89ab][0-9a-f]:/i.test(cleanHost)) return true; // fe80::/10 (link-local)
    return false;
  }
  return false;
}

function validatePublicHttpUrl(raw, { allowPrivate = false } = {}) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { ok: true, url: '', error: null };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (e) {
    return { ok: false, url: '', error: 'URL invalide (format http:// ou https:// requis).' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, url: '', error: 'Protocole interdit : seules les URLs http:// ou https:// sont autorisées.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, url: '', error: 'Les identifiants intégrés dans l\'URL sont interdits.' };
  }
  if (isForbiddenMetadataOrUnspecifiedHost(parsed.hostname)) {
    return { ok: false, url: '', error: 'Adresse de métadonnées ou non spécifiée interdite.' };
  }
  if (isPrivateIpOrHost(parsed.hostname)) {
    if (!allowPrivate) {
      return { ok: false, url: '', error: 'Adresse réseau privée ou locale interdite pour une URL publique.' };
    }
    const portStr = String(parsed.port || '');
    if (!ALLOWED_PRIVATE_WP_PORTS.has(portStr)) {
      return { ok: false, url: '', error: 'Port interne non autorisé pour une cible privée (seuls les ports WordPress/HTTP autorisés sont permis).' };
    }
  }
  const normalized = trimmed.replace(/\/+$/, '');
  return { ok: true, url: normalized, error: null };
}

module.exports = {
  validatePublicHttpUrl,
  isPrivateIpOrHost
};
