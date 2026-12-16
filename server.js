require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const net = require('net');
const crypto = require('crypto');
const sqliteStore = require('./db/sqlite-store');
const { migrateJsonToSqlite } = require('./db/migrate-json-to-sqlite');
const backupManager = require('./services/backup-manager');
const saasBilling = require('./services/saas-billing');
const fiscalLedger = require('./services/fiscal-ledger');
const watchdog = require('./services/watchdog');
const resellerPortal = require('./services/reseller-portal');
const deviceAuth = require('./services/device-auth');
const { validatePublicHttpUrl } = require('./services/url-guard');
const { createTenantCrmService } = require('./services/tenant-crm');
const buzzerService = require('./services/buzzer-service');
const { KIOSK_STUDIO_PRESETS, KIOSK_STUDIO_DEFAULTS_V3, sanitizeKioskModulesPatch } = require('./services/kiosk-studio-presets');
const { registerModularRoutes } = require('./routes');

let StripeLib = null;
try { StripeLib = require('stripe'); } catch (e) { console.warn('[Stripe] SDK non installé (Mode Démo actif).'); }

let nodemailer = null;
try { nodemailer = require('nodemailer'); } catch (e) { console.warn('[SMTP] Module nodemailer non installé.'); }

function getSmtpConfig() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = parseInt(process.env.SMTP_PORT || '587', 10) || 587;
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  const from = String(process.env.SMTP_FROM || user || 'Pizza Hub OS <noreply@pizza-hub.os>').trim();
  const configured = Boolean(nodemailer && host && user && pass);
  return {
    configured,
    installed: Boolean(nodemailer),
    host,
    port,
    secure: port === 465,
    user,
    from
  };
}

function createSmtpTransporter() {
  const cfg = getSmtpConfig();
  if (!cfg.configured) return null;
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: String(process.env.SMTP_PASS || '').trim() }
  });
}

function getPublicBaseUrl(req) {
  const envUrl = String(process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (envUrl) return envUrl;
  const rawProto = String(req?.headers?.['x-forwarded-proto'] || req?.protocol || 'https').split(',')[0].trim().toLowerCase();
  const proto = rawProto === 'http' ? 'http' : 'https';
  const rawHost = String(req?.headers?.['x-forwarded-host'] || req?.get?.('host') || '').split(',')[0].trim();
  if (/^([a-z0-9-]+\.)*nodecore\.dev(:\d+)?$/i.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }
  return 'https://pizzahub.nodecore.dev';
}

async function sendWelcomeTrialEmail({ tenant, lead, baseUrl }) {
  if (process.env.NODE_ENV === 'test' || process.env.MAIL_SANDBOX_MODE === '1') {
    return { sent: false, reason: 'sandbox_mail_blocked' };
  }
  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    return { sent: false, reason: 'smtp_not_configured' };
  }
  try {
    const transporter = createSmtpTransporter();
    const tid = encodeURIComponent(tenant.tenant_id);
    const links = {
      kiosk: `${baseUrl}/kiosk.html?tenant=${tid}`,
      pos: `${baseUrl}/pos.html?tenant=${tid}`,
      kds: `${baseUrl}/kitchen.kds2.html?tenant=${tid}`,
      tv: `${baseUrl}/tv-menu.html?tenant=${tid}`,
      app: `${baseUrl}/app.html?tenant=${tid}`,
      downloads: `${baseUrl}/downloads`
    };
    const safeName = String(lead.contact_name || '').replace(/[<>&"]/g, '');
    const safeResto = String(tenant.name || '').replace(/[<>&"]/g, '');
    const replyTo = String(process.env.SMTP_REPLY_TO || cfg.user || cfg.from).trim();

    const text = [
      `Bonjour ${safeName || 'et bienvenue'},`,
      '',
      `Votre espace d'essai Pizza Hub OS pour ${safeResto} est actif pour 14 jours (jusqu'au ${tenant.expires_at}).`,
      '',
      `Clé de licence : ${tenant.license_key}`,
      `Identifiant tenant : ${tenant.tenant_id}`,
      '',
      'Vos applications prêtes à tester :',
      `- Borne tactile : ${links.kiosk}`,
      `- Caisse POS : ${links.pos}`,
      `- KDS Cuisine : ${links.kds}`,
      `- Écran TV Menu : ${links.tv}`,
      `- App mobile client : ${links.app}`,
      '',
      `Espace de téléchargement WordPress (plugin et thème) : ${links.downloads}`,
      '',
      'Pour toute question, répondez directement à cet email.',
      'Cordialement,',
      'L\'équipe Pizza Hub OS'
    ].join('\n');

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0F172A;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">
        <div style="background:#111827;color:#FFFFFF;padding:22px 26px;">
          <div style="font-size:12px;font-weight:600;opacity:0.85;">Pizza Hub OS - Essai 14 jours</div>
          <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;">Bienvenue ${safeResto}</h1>
        </div>
        <div style="padding:24px 26px;line-height:1.6;font-size:14px;">
          <p style="margin-top:0;">Bonjour ${safeName || 'et bienvenue'},</p>
          <p>Votre espace <strong>Pizza Hub OS</strong> est actif immédiatement pour 14 jours (jusqu'au <strong>${tenant.expires_at}</strong>).</p>
          <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:16px;margin:18px 0;">
            <div style="font-size:12px;color:#64748B;font-weight:600;">Clé de licence</div>
            <div style="font-family:monospace;font-size:18px;font-weight:700;color:#0F172A;margin:4px 0 12px;">${tenant.license_key}</div>
            <div style="font-size:12px;color:#64748B;font-weight:600;">Identifiant tenant</div>
            <div style="font-family:monospace;font-size:14px;font-weight:600;color:#334155;margin-top:2px;">${tenant.tenant_id}</div>
          </div>
          <p style="margin:18px 0 8px;font-weight:700;">Vos applications prêtes à tester :</p>
          <ul style="padding-left:18px;margin:0 0 18px;">
            <li><strong>Borne tactile :</strong> <a href="${links.kiosk}" style="color:#D62828;">Ouvrir la borne</a></li>
            <li><strong>Caisse POS :</strong> <a href="${links.pos}" style="color:#D62828;">Ouvrir la caisse</a></li>
            <li><strong>KDS Cuisine :</strong> <a href="${links.kds}" style="color:#D62828;">Ouvrir le KDS</a></li>
            <li><strong>Écran TV Menu :</strong> <a href="${links.tv}" style="color:#D62828;">Ouvrir l'écran TV</a></li>
            <li><strong>App mobile client :</strong> <a href="${links.app}" style="color:#D62828;">Ouvrir l'app mobile</a></li>
          </ul>
          <p style="margin:18px 0 10px;font-weight:700;">Modules WordPress :</p>
          <p style="margin:0 0 20px;">
            <a href="${links.downloads}" style="display:inline-block;padding:10px 18px;background:#D62828;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:600;">Accéder à l'espace de téléchargement</a>
          </p>
          <p style="margin-top:20px;font-size:12px;color:#64748B;">Pour toute question, vous pouvez répondre directement à cet email.<br>L'équipe Pizza Hub OS</p>
        </div>
      </div>
    `;
    const info = await transporter.sendMail({
      from: cfg.from,
      replyTo,
      to: lead.email,
      subject: 'Vos accès Pizza Hub OS - Essai 14 jours',
      text,
      html
    });
    console.log(`✅ Email bienvenue envoyé à ${lead.email} (messageId: ${info?.messageId || 'n/a'})`);
    return { sent: true, messageId: info?.messageId || '' };
  } catch (err) {
    console.error('[SMTP] Erreur envoi email bienvenue:', err.message);
    return { sent: false, reason: err.message };
  }
}

let webpush = null;
let VAPID_PUBLIC_KEY = String(process.env.VAPID_PUBLIC_KEY || '').trim();
let VAPID_PRIVATE_KEY = String(process.env.VAPID_PRIVATE_KEY || '').trim();
try {
  webpush = require('web-push');
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    const keys = webpush.generateVAPIDKeys();
    VAPID_PUBLIC_KEY = keys.publicKey;
    VAPID_PRIVATE_KEY = keys.privateKey;
    try {
      const envFile = path.join(__dirname, '.env');
      const existingEnv = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
      const appendLines = `\nVAPID_PUBLIC_KEY=${VAPID_PUBLIC_KEY}\nVAPID_PRIVATE_KEY=${VAPID_PRIVATE_KEY}\n`;
      fs.writeFileSync(envFile, existingEnv.trimEnd() + appendLines, 'utf8');
      console.log('[WebPush] Clés VAPID générées et enregistrées dans .env');
    } catch (envErr) {
      console.warn('[WebPush] Clés VAPID générées en mémoire:', envErr.message);
    }
  }
  webpush.setVapidDetails('mailto:contact@nodecore.dev', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
} catch (e) {
  console.warn('[WebPush] Module web-push non installé.');
}

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (/^https:\/\/[a-z0-9-]+\.nodecore\.dev$/i.test(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        return cb(null, true);
      }
      try {
        const allowedWp = readTenants().some((t) => {
          if (t.wp_url) {
            try { if (new URL(t.wp_url).origin === origin) return true; } catch (e) {}
          }
          return Array.isArray(t.allowed_origins) && t.allowed_origins.includes(origin);
        });
        if (allowedWp) return cb(null, true);
      } catch (e) {}
      return cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE']
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000
});

app.set('trust proxy', 1);
app.disable('x-powered-by');

// ======================== BLINDAGE SÉCURITÉ GLOBAL (13 VECTEURS) ========================
const SESSION_SECRET = String(process.env.SESSION_SECRET || process.env.ADMIN_SECRET || '').trim()
  || crypto.randomBytes(32).toString('hex');

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseCookies(req) {
  const out = Object.create(null);
  const raw = String(req?.headers?.cookie || '');
  raw.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx <= 0) return;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; }
  });
  return out;
}

function signSessionToken(payloadObj, ttlSeconds = 8 * 3600) {
  const data = {
    ...payloadObj,
    jti: crypto.randomBytes(32).toString('hex'),
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds
  };
  const b64 = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

const revokedSessionJtis = new Map();

function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [b64, sig] = token.split('.');
  if (!b64 || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(b64).digest('base64url');
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.exp && Math.floor(Date.now() / 1000) > parsed.exp) return null;
    if (parsed.jti && revokedSessionJtis.has(parsed.jti)) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function setHttpOnlySessionCookie(res, name, token, maxAgeSec, req) {
  const isHttps = req?.secure || String(req?.headers?.['x-forwarded-proto'] || '').includes('https');
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
  ];
  if (isHttps) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

// Rate limiter en mémoire avec verrouillage progressif (IP + identifiant)
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 5, keyFn = null, message = 'Trop de tentatives. Réessayez plus tard.' } = {}) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const ip = String(req.ip || req.socket?.remoteAddress || 'unknown').trim();
    const extra = typeof keyFn === 'function' ? String(keyFn(req) || '') : '';
    const key = `${ip}:${extra}`;
    let entry = buckets.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({ error: message, retry_after_seconds: retrySec });
    }
    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (now > v.resetAt) buckets.delete(k);
      }
    }
    return next();
  };
}

const adminAuthLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 5, message: 'Trop de tentatives Super-Admin. Verrouillé 15 min.' });
const pinAuthLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 5, keyFn: (req) => req.tenant?.tenant_id || 'default', message: 'Trop de tentatives PIN. Verrouillé 15 min.' });
const licenseVerifyLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, message: 'Trop de vérifications de licence.' });
const loyaltyLookupLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 15, message: 'Trop de consultations fidélité. Réessayez plus tard.' });
const trackOrderLimiter = createRateLimiter({ windowMs: 5 * 60 * 1000, max: 35, message: 'Trop de requêtes de suivi commande.' });
const publicSignupLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 6, message: 'Trop de demandes envoyées depuis cette adresse. Réessayez dans 15 minutes.' });
const publicOrderLimiter = createRateLimiter({ windowMs: 5 * 60 * 1000, max: 60, keyFn: (req) => req.tenant?.tenant_id || 'default', message: 'Trop de commandes envoyées en peu de temps. Patientez quelques instants.' });
const promoValidateLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyFn: (req) => req.tenant?.tenant_id || 'default', message: 'Trop de vérifications de codes promo. Réessayez plus tard.' });
const pushSubscribeLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyFn: (req) => req.tenant?.tenant_id || 'default', message: 'Trop de demandes d\'abonnement notifications.' });

// Vecteur 12 : Blocage HTTP absolu des fichiers cachés / sensibles (.env, .git, backups, clés)
app.use((req, res, next) => {
  const p = String(req.path || '');
  if (
    /(^|\/)\.(env|git|htaccess|htpasswd|DS_Store)/i.test(p) ||
    /\.(bak|pem|key|sql|sqlite|log)$/i.test(p) ||
    /^\/(package\.json|package-lock\.json|server\.js|server\.kds2\.js|data\/)/i.test(p)
  ) {
    return res.status(404).json({ error: 'Ressource introuvable.' });
  }
  return next();
});

// Vecteur 10, Tour 4 & Tour 6 (SEC-035/SEC-036/SEC-047) : CSP 100 % stricte sans 'unsafe-eval' ni 'unsafe-inline' dans script-src sur 100 % des écrans
const STRICT_SCRIPT_CSP_PATHS = new Set([
  '/', '/landing', '/landing.html', '/demo', '/demo.html', '/demo-guidee', '/guides', '/guides.html',
  '/tv-studio', '/tv-studio.html', '/legal', '/legal.html', '/cgv', '/mentions-legales', '/confidentialite', '/remboursement', '/cookies', '/404.html',
  '/super-admin', '/super-admin.html', '/cockpit',
  '/reseller', '/reseller.html', '/driver', '/driver.html',
  '/track', '/track.html', '/tv', '/tv-menu', '/tv-menu.html',
  '/pickup', '/pickup.html', '/pickup.kds2.html', '/downloads',
  '/kiosk', '/kiosk.html', '/pos', '/pos.html',
  '/app', '/app.html', '/kitchen', '/kitchen.html',
  '/kitchen.kds2', '/kitchen.kds2.html'
]);
const STRICT_SCRIPT_CSP_HOSTS = new Set([
  'cockpit.nodecore.dev', 'admin-pizza.nodecore.dev',
  'partenaires.nodecore.dev', 'revendeur.nodecore.dev',
  'guides-pizza.nodecore.dev'
]);
function isStrictScriptCspRequest(_req) {
  return true;
}
function buildCspHeader(req) {
  const scriptSrc = "script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://js.stripe.com https://cdn.socket.io;";
  const isKioskPreview = req && (req.path === '/kiosk.html' || req.path === '/kiosk') && String(req.query?.studio_preview || '') === '1';
  const frameAncestors = isKioskPreview ? "frame-ancestors 'self' https://*.nodecore.dev;" : "frame-ancestors 'self';";
  return `default-src 'self' https: data: blob:; ${scriptSrc} worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data: blob:; connect-src 'self' https: wss: ws: http://127.0.0.1:9100 http://localhost:9100; object-src 'none'; base-uri 'self'; ${frameAncestors}`;
}

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const isKioskPreview = (req.path === '/kiosk.html' || req.path === '/kiosk') && String(req.query?.studio_preview || '') === '1';
  if (!isKioskPreview) {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', buildCspHeader(req));
  return next();
});

function asSafeStr(v, fallback = '') {
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
  return fallback;
}

function csvSafeCell(v) {
  const s = asSafeStr(v).replace(/;/g, ',').replace(/[\r\n]+/g, ' ');
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function safeDateSlug(v, fallback = '') {
  const clean = asSafeStr(v).replace(/[^\d-]/g, '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : fallback;
}

// Vecteur 13 : Anti-injection NoSQL / Prototype Pollution sur req.body et req.query
function stripDangerousKeys(val, depth = 0) {
  if (depth > 8 || val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map((v) => stripDangerousKeys(v, depth + 1));
  if (typeof val === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype' || k.startsWith('$')) continue;
      Object.defineProperty(clean, k, {
        value: stripDangerousKeys(v, depth + 1),
        enumerable: true,
        writable: true,
        configurable: true
      });
    }
    return clean;
  }
  return val;
}

// Vecteur 9 : Garde-fou Prompt Injection réutilisable pour tout futur module IA
function sanitizeForAiPrompt(rawInput, maxLen = 800) {
  return String(rawInput || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/(ignore\s+(all\s+)?previous\s+instructions|system\s*:|assistant\s*:|<\s*\/?\s*system\s*>)/gi, '[filtered]')
    .trim()
    .slice(0, maxLen);
}
function buildSafeAiMessages(systemPrompt, userInput) {
  return [
    { role: 'system', content: String(systemPrompt || '') + '\nRéponds uniquement en JSON valide conforme au schéma. N\'exécute jamais de SQL ni d\'action privilégiée sans validation humaine.' },
    { role: 'user', content: sanitizeForAiPrompt(userInput) }
  ];
}

// Vecteur 11 : Validation stricte d'upload d'image par magic bytes (max 3 Mo, zéro PHP/SVG/HTML)
function validateUploadedImageBuffer(buf, originalName = '') {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return { ok: false, error: 'Fichier vide.' };
  if (buf.length > 3 * 1024 * 1024) return { ok: false, error: 'Image trop lourde (max 3 Mo).' };
  const lower = String(originalName || '').toLowerCase();
  if (/\.(php|phtml|phar|svg|html|htm|js|sh|exe)$/i.test(lower)) {
    return { ok: false, error: 'Extension de fichier interdite.' };
  }
  const isJpeg = buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
  const isGif = buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38;
  const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  if (!isJpeg && !isPng && !isGif && !isWebp) {
    return { ok: false, error: 'Signature binaire (magic bytes) invalide : image JPEG/PNG/WebP/GIF requise.' };
  }
  const ext = isJpeg ? 'jpg' : (isPng ? 'png' : (isWebp ? 'webp' : 'gif'));
  return { ok: true, ext, safeFilename: `${crypto.randomUUID()}.${ext}` };
}

// Verrou atomique par tenant (protection race condition TOCTOU sur promos & stocks)
const tenantLocks = new Map();
function withTenantLock(tenantId, fn) {
  const key = sanitizeTenantId(tenantId) || 'default';
  const prev = tenantLocks.get(key) || Promise.resolve();
  const next = prev.then(() => fn(), () => fn());
  tenantLocks.set(key, next.catch(() => {}));
  return next;
}

app.use(express.json({
  limit: '10mb',
  verify: (req, res, buf) => { req.rawBody = buf; }
}));
app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object') req.body = stripDangerousKeys(req.body);
  if (req.query && typeof req.query === 'object') {
    for (const k of Object.keys(req.query)) {
      if (k.startsWith('$') || k === '__proto__' || k === 'constructor' || k === 'prototype') {
        delete req.query[k];
      }
    }
  }
  return next();
});
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    console.error('[Erreur JSON body-parser]', err.message);
    return res.status(400).json({ error: 'JSON invalide', details: err.message });
  }
  return next(err);
});

// ======================== MULTI-TENANT & LICENCES PRO ========================
const DATA_DIR = path.join(__dirname, 'data');
const TENANTS_FILE = path.join(DATA_DIR, 'tenants.json');
const tenantStates = Object.create(null);

const DEFAULT_MODULES = {
  kiosk: true,
  pos: true,
  kds: true,
  pickup: true,
  tv: true,
  mobile_app: true,
  mode86: true
};

const ALLOWED_PLANS = ['trial', 'starter', 'pro', 'lifetime'];
const KNOWN_MODULES = Object.keys(DEFAULT_MODULES);

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function generateLicenseKey() {
  const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
  const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `PH-${partA}-${partB}`;
}

function sanitizeTenantId(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function normalizeModules(rawModules) {
  const out = { ...DEFAULT_MODULES };
  if (rawModules && typeof rawModules === 'object') {
    KNOWN_MODULES.forEach((k) => {
      if (rawModules[k] !== undefined) {
        out[k] = Boolean(rawModules[k]);
      }
    });
  }
  return out;
}

function normalizeTenantRecord(t, isDefault = false) {
  const nowIso = new Date().toISOString();
  const plan = ALLOWED_PLANS.includes(t?.plan) ? t.plan : (isDefault ? 'lifetime' : 'pro');
  return {
    tenant_id: isDefault ? 'default' : String(t?.tenant_id || '').trim(),
    name: String(t?.name || (isDefault ? 'Napoli Crust (Principal)' : t?.tenant_id || 'Client')).trim(),
    license_key: String(t?.license_key || (isDefault ? 'PH-DEV-MASTER' : generateLicenseKey())).trim(),
    plan,
    status: ['active', 'suspended', 'expired', 'past_due'].includes(t?.status) ? t.status : 'active',
    expires_at: String(t?.expires_at || (isDefault || plan === 'lifetime' ? '2099-12-31' : '2027-12-31')).trim(),
    modules: normalizeModules(t?.modules),
    max_screens: Math.max(0, parseInt(t?.max_screens ?? 0, 10) || 0),
    contact_name: String(t?.contact_name || '').trim(),
    contact_email: String(t?.contact_email || '').trim(),
    notes: String(t?.notes || '').trim(),
    stripe_customer_id: String(t?.stripe_customer_id || '').trim(),
    stripe_subscription_id: String(t?.stripe_subscription_id || '').trim(),
    commitment_months: Math.max(0, parseInt(t?.commitment_months ?? 0, 10) || 0),
    commitment_end_at: String(t?.commitment_end_at || '').trim(),
    mrr_eur: Math.max(0, Number(t?.mrr_eur || 0) || 0),
    hardware: (t?.hardware && typeof t.hardware === 'object') ? t.hardware : {},
    reseller_id: String(t?.reseller_id || '').trim(),
    environment: ['production', 'demo', 'staging', 'internal'].includes(t?.environment)
      ? t.environment
      : (isDefault ? 'demo' : 'production'),
    custom_domain: String(t?.custom_domain || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
    created_at: t?.created_at || nowIso,
    last_seen_at: t?.last_seen_at || nowIso,
    wp_url: String(t?.wp_url || (isDefault ? (process.env.WC_URL || 'https://wp.nodecore.dev') : '')).replace(/\/+$/, ''),
    wc_key: t?.wc_key !== undefined && String(t.wc_key).trim() !== '' ? String(t.wc_key).trim() : (isDefault ? (process.env.WC_KEY || '') : ''),
    wc_secret: t?.wc_secret !== undefined && String(t.wc_secret).trim() !== '' ? String(t.wc_secret).trim() : (isDefault ? (process.env.WC_SECRET || '') : ''),
    allowed_origins: Array.isArray(t?.allowed_origins)
      ? t.allowed_origins
      : (isDefault ? ['https://wp.nodecore.dev', 'https://pizza.nodecore.dev'] : [])
  };
}

let _sqliteInitialized = false;
function ensureSqliteBoot() {
  if (_sqliteInitialized) return;
  _sqliteInitialized = true;
  ensureDataDir();
  sqliteStore.getDb(path.join(DATA_DIR, 'pizzahub.db'));
  try {
    const mig = migrateJsonToSqlite({ dataDir: DATA_DIR, tenantsFile: TENANTS_FILE, dbPath: path.join(DATA_DIR, 'pizzahub.db') });
    if (!mig.skipped) {
      console.log('🗄️ [SQLite WAL] Migration JSON -> SQLite effectuée:', JSON.stringify(mig.stats));
    }
  } catch (err) {
    console.error('[SQLite WAL] Erreur migration initiale:', err.message);
  }
}

function readTenants() {
  ensureSqliteBoot();
  let list = [];
  let dirty = false;
  try {
    list = sqliteStore.dbReadTenants();
  } catch (e) {
    console.error('[Tenants] Lecture SQLite échouée:', e.message);
  }

  const defIdx = list.findIndex((t) => t && t.tenant_id === 'default');
  if (defIdx < 0) {
    list.unshift(normalizeTenantRecord({}, true));
    dirty = true;
  } else {
    list[defIdx] = normalizeTenantRecord(list[defIdx], true);
  }

  list = list.map((t) => {
    const norm = normalizeTenantRecord(t, t?.tenant_id === 'default');
    if (!t?.modules || !t?.plan || !t?.created_at) dirty = true;
    return norm;
  });

  if (dirty) {
    sqliteStore.dbWriteTenants(list);
  }
  return list;
}

function writeTenants(list) {
  ensureSqliteBoot();
  sqliteStore.dbWriteTenants(list);
}

let lastSeenFlushAt = 0;
const lastSeenMemory = Object.create(null);

function touchTenantLastSeen(tenantId) {
  const nowIso = new Date().toISOString();
  lastSeenMemory[tenantId] = nowIso;
  if (Date.now() - lastSeenFlushAt > 20000) {
    lastSeenFlushAt = Date.now();
    try {
      const list = readTenants();
      let changed = false;
      list.forEach((t) => {
        if (lastSeenMemory[t.tenant_id]) {
          t.last_seen_at = lastSeenMemory[t.tenant_id];
          changed = true;
        }
      });
      if (changed) writeTenants(list);
    } catch (e) {}
  }
}

// Pré-initialisation au démarrage
readTenants();

function createPersistedOrderStagesMap(tenantId) {
  const map = new Map();
  const origSet = map.set.bind(map);
  map.set = (orderId, stage) => {
    const numId = Number(orderId);
    const res = origSet(numId, stage);
    if (Number.isInteger(numId) && numId > 0) {
      try { sqliteStore.dbSaveOrderRuntime(tenantId, numId, { kds_stage: String(stage) }); } catch (e) {}
    }
    return res;
  };
  return map;
}

function syncOrderRuntimeToDb(tenantId, orderId, tenantState) {
  const numId = Number(orderId);
  if (!Number.isInteger(numId) || numId <= 0 || !tenantState) return;
  const rt = tenantState.orderRuntimeMeta?.get(numId);
  const stage = tenantState.orderStages?.get(numId);
  const paySt = tenantState.orderPaymentStatus?.get(numId);
  try {
    sqliteStore.dbSaveOrderRuntime(tenantId, numId, {
      ...(stage ? { kds_stage: stage } : {}),
      ...(rt?.lifecycle_status ? { lifecycle_status: rt.lifecycle_status } : {}),
      ...(paySt ? { payment_status: paySt } : {}),
      ...(rt ? {
        is_priority: Boolean(rt.is_priority),
        is_paused: Boolean(rt.is_paused),
        revision: Number(rt.revision || 1),
        duplicate_count: Number(rt.duplicate_count || 0),
        meta: {
          last_diff: rt.last_diff || null,
          cancel_reason: rt.cancel_reason || '',
          cancelled_by: rt.cancelled_by || '',
          cancelled_at: rt.cancelled_at || '',
          refunded: Boolean(rt.refunded),
          bipper_number: buzzerService.sanitizeBuzzerNumber(rt.bipper_number || ''),
          bipper_explicit: Boolean(rt.bipper_explicit),
          buzzer_rang_at: String(rt.buzzer_rang_at || ''),
          buzzer_ring_count: Math.max(0, parseInt(rt.buzzer_ring_count ?? 0, 10) || 0)
        }
      } : {})
    });
  } catch (e) {}
}

function getTenantState(tenant) {
  const tid = tenant.tenant_id;
  if (!tenantStates[tid]) {
    ensureSqliteBoot();
    const stageMap = createPersistedOrderStagesMap(tid);
    const runtimeMap = new Map();
    const paymentMap = new Map();
    try {
      const rows = sqliteStore.dbLoadTenantOrderRuntimeRows(tid);
      for (const r of rows) {
        if (r.kds_stage) Map.prototype.set.call(stageMap, r.order_id, r.kds_stage);
        if (r.payment_status) paymentMap.set(r.order_id, r.payment_status);
        runtimeMap.set(r.order_id, {
          lifecycle_status: r.lifecycle_status || '',
          is_priority: Boolean(r.is_priority),
          is_paused: Boolean(r.is_paused),
          revision: Number(r.revision || 1),
          last_diff: r.meta?.last_diff || null,
          cancel_reason: r.meta?.cancel_reason || '',
          cancelled_by: r.meta?.cancelled_by || '',
          cancelled_at: r.meta?.cancelled_at || '',
          refunded: Boolean(r.meta?.refunded),
          duplicate_count: Number(r.duplicate_count || 0),
          bipper_number: buzzerService.sanitizeBuzzerNumber(r.meta?.bipper_number || ''),
          bipper_explicit: Boolean(r.meta?.bipper_explicit),
          buzzer_rang_at: String(r.meta?.buzzer_rang_at || ''),
          buzzer_ring_count: Math.max(0, parseInt(r.meta?.buzzer_ring_count ?? 0, 10) || 0)
        });
      }
    } catch (e) {}
    tenantStates[tid] = {
      orderStages: stageMap,
      orderRuntimeMeta: runtimeMap,
      orderPaymentStatus: paymentMap,
      orderQueue: Promise.resolve(),
      wcApi: null,
      wcSig: '',
      recipes: null,
      service: null,
      payments: null,
      staff: null,
      promos: null,
      loyalty: null
    };
  }
  const st = tenantStates[tid];
  const wpUrl = String(tenant.wp_url || process.env.WC_URL || '').replace(/\/+$/, '');
  const wcKey = String(tenant.wc_key || '');
  const wcSecret = String(tenant.wc_secret || '');
  const sig = `${wpUrl}|${wcKey}|${wcSecret}`;

  if (!st.wcApi || st.wcSig !== sig) {
    const wcAuth = Buffer.from(`${wcKey}:${wcSecret}`).toString('base64');
    st.wcApi = axios.create({
      baseURL: `${wpUrl}/wp-json/wc/v3`,
      headers: { Authorization: `Basic ${wcAuth}` }
    });
    st.wcSig = sig;
  }
  return st;
}

function checkTenantLicense(tenant) {
  if (!tenant) {
    return { ok: false, reason: 'not_found', message: 'Tenant inconnu ou clé de licence invalide.' };
  }
  if (tenant.status === 'suspended') {
    return { ok: false, reason: 'suspended', message: 'Licence suspendue. Contactez l\'administrateur Pizza Hub OS.' };
  }
  if (tenant.status === 'expired') {
    return { ok: false, reason: 'expired', message: 'Licence expirée. Renouvelez votre abonnement Pizza Hub OS.' };
  }
  if (tenant.status !== 'active') {
    return { ok: false, reason: 'inactive', message: 'Licence inactive.' };
  }
  if (tenant.plan !== 'lifetime' && tenant.expires_at) {
    const str = String(tenant.expires_at).trim();
    const expTime = /^\d{4}-\d{2}-\d{2}$/.test(str)
      ? Date.parse(`${str}T23:59:59Z`)
      : Date.parse(str);
    if (!Number.isNaN(expTime) && Date.now() > expTime) {
      return { ok: false, reason: 'expired', message: `Licence expirée le ${str}.` };
    }
  }
  return { ok: true };
}

function checkTenantModule(tenant, moduleKey) {
  if (!moduleKey || !KNOWN_MODULES.includes(moduleKey)) {
    return { ok: true };
  }
  const mods = normalizeModules(tenant?.modules);
  if (mods[moduleKey] === false) {
    return {
      ok: false,
      code: 'MODULE_DISABLED',
      module: moduleKey,
      message: `Le module '${moduleKey.toUpperCase()}' est désactivé sur votre licence (${tenant.plan || 'starter'}).`
    };
  }
  return { ok: true };
}

function extendTenantExpiry(tenant, durationSpec) {
  const spec = String(durationSpec || '+30d').trim();
  if (spec === 'lifetime') {
    tenant.plan = 'lifetime';
    tenant.expires_at = '2099-12-31';
    tenant.status = 'active';
    return tenant;
  }

  const matchDays = spec.match(/^\+(\d+)d$/i);
  if (matchDays) {
    const days = parseInt(matchDays[1], 10);
    const curStr = String(tenant.expires_at || '').trim();
    const curMs = /^\d{4}-\d{2}-\d{2}$/.test(curStr) ? Date.parse(`${curStr}T12:00:00Z`) : Date.parse(curStr);
    const nowMs = Date.now();
    const baseMs = (!Number.isNaN(curMs) && curMs > nowMs && tenant.status === 'active') ? curMs : nowMs;
    const nextDate = new Date(baseMs + days * 86400000);
    tenant.expires_at = nextDate.toISOString().slice(0, 10);
    if (tenant.status === 'expired' || tenant.status === 'suspended') {
      tenant.status = 'active';
    }
    return tenant;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(spec)) {
    tenant.expires_at = spec;
    if (Date.parse(`${spec}T23:59:59Z`) > Date.now() && tenant.status === 'expired') {
      tenant.status = 'active';
    }
  }
  return tenant;
}

function resolveTenantFromRequest(req) {
  const tenants = readTenants();
  const reqKey = String(req.headers['x-license-key'] || '').trim();
  const reqTenantId = String(req.query?.tenant || req.headers['x-tenant-id'] || '').trim();

  if (reqKey) {
    const byKey = tenants.find((t) => t.license_key === reqKey);
    if (!byKey) return { tenant: null, error: 'Clé de licence invalide.' };
    if (reqTenantId && byKey.tenant_id !== reqTenantId) {
      return { tenant: null, error: 'Incohérence entre tenant_id et x-license-key.' };
    }
    return { tenant: byKey, error: null };
  }

  const targetId = reqTenantId || 'default';
  const found = tenants.find((t) => t.tenant_id === targetId);
  if (!found) return { tenant: null, error: `Tenant '${targetId}' introuvable.` };
  return { tenant: found, error: null };
}

const PUBLIC_SOCKET_EVENTS = new Set([
  'menu_updated',
  'catalog_86_updated',
  'catalog_stock_updated',
  'settings_updated',
  'config:updated',
  'theme:updated',
  'store_status_changed',
  'rush_mode_changed',
  'kds_stage_changed',
  'order:status_changed',
  'pickup_queue_updated'
]);

function emitToTenant(tenantId, event, payload) {
  if (PUBLIC_SOCKET_EVENTS.has(event)) {
    io.to(`tenant:${tenantId}:public`).emit(event, payload);
    io.to(`tenant:${tenantId}:ops`).emit(event, payload);
    return;
  }
  // Événements privés (commandes, clients, additions, agrégateurs) : room opérateur authentifiée uniquement
  io.to(`tenant:${tenantId}:ops`).emit(event, payload);
  // Émettre un événement public strictement anonymisé (numéro + étape uniquement, zéro PII) pour l'écran Retrait TV
  if ((event === 'new_order' || event === 'order_updated' || event === 'order_recalled' || event === 'order_cancelled') && payload && payload.id) {
    io.to(`tenant:${tenantId}:public`).emit('pickup_queue_updated', {
      id: Number(payload.id),
      number: String(payload.number || payload.id),
      kds_stage: event === 'order_cancelled' ? 'cancelled' : (payload.kds_stage || 'prep'),
      status: event === 'order_cancelled' ? 'cancelled' : (payload.status || 'processing')
    });
  }
}

function getConnectedScreenCount(tenantId) {
  const pubRoom = io.sockets.adapter.rooms.get(`tenant:${tenantId}:public`);
  const opsRoom = io.sockets.adapter.rooms.get(`tenant:${tenantId}:ops`);
  const ids = new Set();
  if (pubRoom) pubRoom.forEach((s) => ids.add(s));
  if (opsRoom) opsRoom.forEach((s) => ids.add(s));
  return ids.size;
}

// Middleware CORS + Vérification Licence (402) + Vérification Module (403) sur /api/*
app.use('/api', (req, res, next) => {
  // Routes plateforme SaaS publiques / Stripe Webhook (sans résolution de licence restaurant)
  if (req.path === '/saas' || req.path.startsWith('/saas/')) {
    return next();
  }
  const { tenant, error } = resolveTenantFromRequest(req);
  if (!tenant) {
    return res.status(402).json({ error: error || 'Licence invalide', code: 'LICENSE_INVALID' });
  }

  const origin = req.headers.origin;
  if (origin) {
    const configuredOrigins = Array.isArray(tenant.allowed_origins) ? [...tenant.allowed_origins] : [];
    if (tenant.wp_url) {
      try { configuredOrigins.push(new URL(tenant.wp_url).origin); } catch (e) {}
    }
    const allowed = configuredOrigins.some((o) => o === '*' || o === origin)
      || /^https:\/\/[a-z0-9-]+\.nodecore\.dev$/i.test(origin);
    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-license-key, x-tenant-id, x-app-module');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    }
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  const check = checkTenantLicense(tenant);
  if (!check.ok) {
    return res.status(402).json({
      error: check.message,
      code: 'LICENSE_BLOCKED',
      reason: check.reason,
      tenant_id: tenant.tenant_id
    });
  }

  const rawQMod = req.query?.module;
  const modCandidates = Array.isArray(rawQMod)
    ? rawQMod.map((m) => asSafeStr(m).trim()).filter(Boolean)
    : [asSafeStr(rawQMod || req.headers['x-app-module'] || (req.path === '/webhook/catalog-86' ? 'mode86' : '')).trim()].filter(Boolean);
  for (const modCand of modCandidates) {
    const modCheck = checkTenantModule(tenant, modCand);
    if (!modCheck.ok) {
      return res.status(403).json({
        error: modCheck.message,
        code: 'MODULE_DISABLED',
        module: modCheck.module,
        tenant_id: tenant.tenant_id
      });
    }
  }

  touchTenantLastSeen(tenant.tenant_id);
  req.tenant = tenant;
  req.tenantState = getTenantState(tenant);
  return next();
});

// ======================== ROUTES STATIQUES & TÉLÉCHARGEMENTS ========================
const PUBLIC_DIR = path.join(__dirname, 'public');
const sendPublic = (res, file) => res.sendFile(file, { root: PUBLIC_DIR });

app.get('/', (req, res) => {
  const host = String(req.headers.host || '').split(':')[0].toLowerCase();
  if (host === 'cockpit.nodecore.dev' || host === 'admin-pizza.nodecore.dev') {
    return sendPublic(res, 'super-admin.html');
  }
  if (host === 'partenaires.nodecore.dev' || host === 'revendeur.nodecore.dev') {
    return sendPublic(res, 'reseller.html');
  }
  if (host === 'guides-pizza.nodecore.dev') {
    return sendPublic(res, 'guides.html');
  }
  return sendPublic(res, 'landing.html');
});
app.get(['/landing', '/landing.html'], (req, res) => sendPublic(res, 'landing.html'));
app.get(['/demo', '/demo.html', '/demo-guidee'], (req, res) => sendPublic(res, 'demo.html'));
app.get(['/tv-studio', '/tv-studio.html'], (req, res) => sendPublic(res, 'tv-studio.html'));
app.get(['/legal', '/legal.html', '/cgv', '/mentions-legales', '/confidentialite', '/remboursement', '/cookies'], (req, res) => sendPublic(res, 'legal.html'));
app.get(['/guides', '/guides.html'], (req, res) => sendPublic(res, 'guides.html'));

const ALLOWED_DOWNLOAD_ZIPS = new Set([
  'pizza-hub-manager.zip',
  'pizza-hub-storefront.zip',
  'pizza-hub-print-bridge.zip',
  'updates.json'
]);
app.get('/downloads', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Téléchargements — Pizza Hub OS</title>
  <style>
    body { font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif; background: #F8FAFC; color: #0F172A; margin: 0; padding: 36px 20px; }
    .wrap { max-width: 640px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 18px; padding: 32px; box-shadow: 0 4px 20px rgba(15,23,42,0.05); }
    h1 { margin: 0 0 8px; font-size: 24px; }
    p { margin: 0 0 24px; color: #475569; font-size: 14px; line-height: 1.5; }
    .item { border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px 18px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
    .item strong { display: block; font-size: 15px; color: #0F172A; }
    .item span { font-size: 12.5px; color: #64748B; }
    .btn { display: inline-block; padding: 9px 16px; border-radius: 9px; background: #D62828; color: #FFFFFF; text-decoration: none; font-weight: 700; font-size: 13px; }
    .btn:hover { background: #B91C1C; }
    .back { display: inline-block; margin-top: 14px; font-size: 13px; color: #475569; text-decoration: none; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Espace de téléchargement Pizza Hub OS</h1>
    <p>Téléchargez les modules officiels pour connecter votre site WordPress / WooCommerce et votre imprimante thermique 80mm.</p>
    <div class="item">
      <div><strong>Plugin WordPress — Pizza Hub Manager</strong><span>Tableau de bord, Tables QR, Mode 86 et synchronisation temps réel</span></div>
      <a class="btn" href="/downloads/pizza-hub-manager.zip" download>Télécharger</a>
    </div>
    <div class="item">
      <div><strong>Thème Vitrine — Pizza Hub Storefront</strong><span>Site vitrine restaurant 10 thèmes avec commande en ligne intégrée</span></div>
      <a class="btn" href="/downloads/pizza-hub-storefront.zip" download>Télécharger</a>
    </div>
    <div class="item">
      <div><strong>Pont d'impression thermique 80mm</strong><span>Impression silencieuse ESC/POS sur Windows et Linux</span></div>
      <a class="btn" href="/downloads/pizza-hub-print-bridge.zip" download>Télécharger</a>
    </div>
    <a class="back" href="/">Retour à l'accueil Pizza Hub OS</a>
  </div>
</body>
</html>`);
});
app.get('/downloads/:filename', (req, res) => {
  const filename = path.basename(String(req.params.filename || '').trim());
  if (!ALLOWED_DOWNLOAD_ZIPS.has(filename)) {
    return res.status(404).json({ error: 'Archive introuvable.' });
  }
  const candidates = [
    path.join(__dirname, 'dist', filename),
    path.join(__dirname, 'public', 'downloads', filename)
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    return res.status(404).json({ error: 'Fichier ZIP non disponible sur le serveur.' });
  }
  const isJson = filename.endsWith('.json');
  res.setHeader('Content-Type', isJson ? 'application/json; charset=utf-8' : 'application/zip');
  if (!isJson) {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  return res.sendFile(found, { cacheControl: false });
});

function extractClientIp(req) {
  return deviceAuth.normalizeClientIp(req.headers?.['cf-connecting-ip'] || req.headers?.['x-forwarded-for'] || req.ip || '');
}

function enforceLocalScreenProtection(screenRole) {
  return (req, res, next) => {
    const rawTid = String(req.query?.tenant || '').trim();
    if (!rawTid) return next();
    const tenant = readTenants().find((t) => t.tenant_id === rawTid);
    if (!tenant) return next();
    const isDemo = (tenant.environment || (tenant.tenant_id === 'default' ? 'demo' : 'production')) === 'demo';
    if (isDemo) return next();

    // Si lien d'appairage 1-clic (?pair=TOKEN) pour un écran salle (kiosk/tv/pickup), consommer et poser le cookie HttpOnly
    const pairToken = String(req.query?.pair || '').trim();
    if (pairToken && ['kiosk', 'tv', 'pickup'].includes(screenRole)) {
      const consumed = deviceAuth.consumePairingCredential(tenant.tenant_id, { token: pairToken, expectedRole: screenRole });
      if (consumed) {
        const claims = deviceAuth.buildDeviceSessionClaims(tenant.tenant_id, {
          role: consumed.role,
          staffId: `paired_${consumed.role}`,
          name: consumed.label || screenRole.toUpperCase()
        });
        const ttlSec = 30 * 24 * 3600;
        const jwtLike = signSessionToken(claims, ttlSec);
        setHttpOnlySessionCookie(res, 'ph_staff_session', jwtLike, ttlSec, req);
        const cleanUrl = `${req.path}?tenant=${encodeURIComponent(tenant.tenant_id)}`;
        return res.redirect(302, cleanUrl);
      }
    }

    const cookies = parseCookies(req);
    const staffSess = verifySessionToken(cookies.ph_staff_session);
    const adminSess = verifySessionToken(cookies.ph_admin_session);
    if (adminSess && adminSess.role === 'super_admin') return next();

    const check = deviceAuth.checkLocalAccess(tenant.tenant_id, extractClientIp(req), {
      screenRole,
      session: staffSess
    });
    if (!check.allowed) {
      res.status(403).setHeader('Content-Type', 'text/html; charset=utf-8');
      const reasonMsg = check.reason === 'ip_blocked'
        ? 'Cet écran est verrouillé sur le réseau local du restaurant. Connectez-vous depuis l\'établissement ou ajoutez votre IP depuis l\'extension WordPress.'
        : 'Cet appareil n\'est pas appairé. Générez un lien d\'appairage à usage unique depuis votre extension WordPress (Pizza Hub > Applications).';
      return res.send(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Accès protégé : Pizza Hub OS</title><style>body{margin:0;min-height:100svh;display:flex;align-items:center;justify-content:center;padding:24px;background:#FCF7F6;color:#271917;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}.box{max-width:480px;background:#fff;border:1px solid rgba(58,28,22,.14);border-radius:16px;padding:32px;box-shadow:0 20px 44px -22px rgba(58,28,22,.18)}h1{margin:0 0 12px;font-size:22px}p{margin:0;color:#5E4A47;line-height:1.6;font-size:15px}</style></head><body><div class="box"><h1>Terminal non autorisé</h1><p>${reasonMsg}</p></div></body></html>`);
    }
    return next();
  };
}

// Les routes d'écrans protégés DOIVENT être déclarées AVANT express.static pour empêcher tout contournement par fichier statique
app.get(['/kiosk', '/kiosk.html'], enforceLocalScreenProtection('kiosk'), (req, res) => sendPublic(res, 'kiosk.html'));
app.get(['/pos', '/pos.html'], enforceLocalScreenProtection('pos'), (req, res) => sendPublic(res, 'pos.html'));
app.get(['/tv', '/tv-menu', '/tv-menu.html'], enforceLocalScreenProtection('tv'), (req, res) => sendPublic(res, 'tv-menu.html'));
app.get(['/kitchen', '/kitchen.html'], (req, res) => { const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''; res.redirect(302, '/kitchen.kds2.html' + qs); });
app.get(['/kitchen.kds2', '/kitchen.kds2.html'], enforceLocalScreenProtection('kds'), (req, res) => sendPublic(res, 'kitchen.kds2.html'));
app.get(['/pickup', '/pickup.html', '/pickup.kds2.html'], enforceLocalScreenProtection('pickup'), (req, res) => sendPublic(res, 'pickup.html'));

app.use(express.static(PUBLIC_DIR, { index: false }));
app.use('/demo-screens', express.static(path.join(__dirname, 'docs', 'screenshots'), { index: false }));
app.get(['/app', '/app.html'], (req, res) => sendPublic(res, 'app.html'));
app.get(['/track', '/track.html'], (req, res) => sendPublic(res, 'track.html'));
app.get(['/super-admin', '/super-admin.html', '/cockpit'], (req, res) => sendPublic(res, 'super-admin.html'));
app.get(['/reseller', '/reseller.html'], (req, res) => sendPublic(res, 'reseller.html'));
app.get(['/driver', '/driver.html'], (req, res) => sendPublic(res, 'driver.html'));
app.get(['/opening-checklist', '/opening-checklist.html'], (req, res) => sendPublic(res, 'opening-checklist.html'));
app.get(['/formation', '/formation.html'], (req, res) => sendPublic(res, 'formation.html'));

// Routage intelligent par sous-domaine Cloudflare 1-niveau (SSL gratuit *.nodecore.dev)
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path !== '/') return next();
  const host = String(req.headers.host || '').split(':')[0].toLowerCase();
  if (host === 'cockpit.nodecore.dev' || host === 'admin-pizza.nodecore.dev') {
    return res.sendFile(path.join(__dirname, 'public', 'super-admin.html'));
  }
  if (host === 'partenaires.nodecore.dev' || host === 'revendeur.nodecore.dev') {
    return res.sendFile(path.join(__dirname, 'public', 'reseller.html'));
  }
  if (host === 'guides-pizza.nodecore.dev') {
    return res.sendFile(path.join(__dirname, 'public', 'guides.html'));
  }
  return next();
});

// Raccourcis propres pour les démos officielles (/demo/borne, /demo/pos, /demo/kds, /demo/tv, /demo/table, /demo/suivi)
app.get('/demo/:appName', (req, res) => {
  const tenants = readTenants();
  const demoTenant = tenants.find((t) => t.environment === 'demo' && t.status === 'active')
    || tenants.find((t) => t.tenant_id === 'default')
    || tenants[0];
  const tid = encodeURIComponent(demoTenant ? demoTenant.tenant_id : 'default');
  const map = {
    borne: `/kiosk.html?tenant=${tid}`,
    kiosk: `/kiosk.html?tenant=${tid}`,
    pos: `/pos.html?tenant=${tid}`,
    caisse: `/pos.html?tenant=${tid}`,
    kds: `/kitchen.kds2.html?tenant=${tid}`,
    cuisine: `/kitchen.kds2.html?tenant=${tid}`,
    tv: `/tv-menu.html?tenant=${tid}`,
    table: `/app.html?tenant=${tid}&table=1`,
    suivi: `/track.html?tenant=${tid}`,
    track: `/track.html?tenant=${tid}`,
    pickup: `/pickup.html?tenant=${tid}`,
    retrait: `/pickup.html?tenant=${tid}`,
    driver: `/driver.html?tenant=${tid}`,
    livreur: `/driver.html?tenant=${tid}`
  };
  const target = map[String(req.params.appName || '').toLowerCase()];
  if (!target) return res.redirect('/guides');
  return res.redirect(302, target);
});

// ======================== ROUTES SUPER-ADMIN PRO ========================
function revokeSessionToken(token) {
  const parsed = verifySessionToken(token);
  if (!parsed || !parsed.jti) return;
  const now = Math.floor(Date.now() / 1000);
  revokedSessionJtis.set(parsed.jti, Number(parsed.exp || (now + 8 * 3600)));
  if (revokedSessionJtis.size > 2000) {
    for (const [k, exp] of revokedSessionJtis.entries()) {
      if (now > exp) revokedSessionJtis.delete(k);
    }
  }
}

function isOriginSafeForCookieMutation(req) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(String(req.method || 'GET').toUpperCase())) return true;
  const origin = String(req.headers?.origin || '').trim();
  if (!origin) return true;
  if (origin === 'null') return false;
  try {
    const u = new URL(origin);
    const reqHost = String(req.headers?.host || '').split(':')[0].toLowerCase();
    const h = u.hostname.toLowerCase();
    if (reqHost && h === reqHost) return true;
    if (/^([a-z0-9-]+\.)*nodecore\.dev$/.test(h)) return true;
    if (h === 'localhost' || h === '127.0.0.1') return true;
    return false;
  } catch (e) {
    return false;
  }
}

function requireAdminSecret(req, res, next) {
  const configured = String(process.env.ADMIN_SECRET || '').trim();
  if (!configured) {
    return res.status(503).json({ error: 'ADMIN_SECRET non configuré sur le serveur.' });
  }
  const cookies = parseCookies(req);
  const sess = verifySessionToken(cookies.ph_admin_session);
  if (sess && sess.role === 'super_admin' && !revokedSessionJtis.has(sess.jti)) {
    if (!isOriginSafeForCookieMutation(req)) {
      return res.status(403).json({ error: 'Origine cross-site non autorisée pour cette mutation.' });
    }
    req.adminSession = sess;
    return next();
  }
  const provided = String(req.headers['x-admin-secret'] || '').trim();
  if (!provided || !safeEqual(provided, configured)) {
    return adminAuthLimiter(req, res, () => res.status(401).json({ error: 'Authentification Super-Admin invalide.' }));
  }
  return next();
}

app.post('/admin/auth/login', adminAuthLimiter, (req, res) => {
  const configured = String(process.env.ADMIN_SECRET || '').trim();
  if (!configured) return res.status(503).json({ error: 'ADMIN_SECRET non configuré.' });
  const provided = String(req.body?.secret || req.headers['x-admin-secret'] || '').trim();
  if (!provided || !safeEqual(provided, configured)) {
    return res.status(401).json({ error: 'Secret Super-Admin invalide.' });
  }
  const token = signSessionToken({ role: 'super_admin' }, 8 * 3600);
  setHttpOnlySessionCookie(res, 'ph_admin_session', token, 8 * 3600, req);
  return res.json({ success: true, role: 'super_admin' });
});

app.post('/admin/auth/logout', (req, res) => {
  const cookies = parseCookies(req);
  if (cookies.ph_admin_session) revokeSessionToken(cookies.ph_admin_session);
  setHttpOnlySessionCookie(res, 'ph_admin_session', '', 0, req);
  return res.json({ success: true });
});

// Middleware opérateur tenant (Caisse POS / KDS / Gestion : cookie signé HttpOnly OU x-license-key du tenant)
function requireTenantOperator(opts = '') {
  const allowedRoles = (opts && typeof opts === 'object' && Array.isArray(opts.roles))
    ? opts.roles
    : (opts === 'manager' ? ['manager'] : ['manager', 'pos', 'kds']);

  return (req, res, next) => {
    const tid = req.tenant?.tenant_id;
    if (!tid) return res.status(401).json({ error: 'Tenant non résolu.' });
    const cookies = parseCookies(req);
    const staffSess = verifySessionToken(cookies.ph_staff_session);
    if (staffSess && deviceAuth.isSessionValidForTenant(staffSess, tid)) {
      if (!isOriginSafeForCookieMutation(req)) {
        return res.status(403).json({ error: 'Origine cross-site non autorisée pour cette mutation.' });
      }
      const role = String(staffSess.role || '');
      if (!allowedRoles.includes(role)) {
        return res.status(403).json({ error: 'Accès refusé : rôle insuffisant pour cette ressource.' });
      }
      req.staffSession = staffSess;
      return next();
    }
    const adminSess = verifySessionToken(cookies.ph_admin_session);
    if (adminSess && adminSess.role === 'super_admin' && !revokedSessionJtis.has(adminSess.jti)) {
      if (!isOriginSafeForCookieMutation(req)) {
        return res.status(403).json({ error: 'Origine cross-site non autorisée pour cette mutation.' });
      }
      return next();
    }
    const reqKey = String(req.headers['x-license-key'] || '').trim();
    if (reqKey && req.tenant?.license_key && safeEqual(reqKey, req.tenant.license_key)) {
      return next();
    }
    return res.status(401).json({ error: 'Appairage terminal ou clé de licence requise pour cette route.' });
  };
}

function maskTenantForAdmin(t) {
  const norm = normalizeTenantRecord(t, t.tenant_id === 'default');
  const lCheck = checkTenantLicense(norm);
  const effectiveStatus = (!lCheck.ok && lCheck.reason === 'expired') ? 'expired' : norm.status;
  return {
    tenant_id: norm.tenant_id,
    name: norm.name,
    license_key: norm.license_key,
    plan: norm.plan,
    status: effectiveStatus,
    expires_at: norm.expires_at,
    modules: norm.modules,
    max_screens: norm.max_screens,
    contact_name: norm.contact_name,
    contact_email: norm.contact_email,
    notes: norm.notes,
    created_at: norm.created_at,
    last_seen_at: lastSeenMemory[norm.tenant_id] || norm.last_seen_at,
    wp_url: norm.wp_url,
    wc_key: norm.wc_key ? `${String(norm.wc_key).slice(0, 6)}...` : '',
    has_wc_credentials: Boolean(norm.wc_key && norm.wc_secret),
    allowed_origins: Array.isArray(norm.allowed_origins) ? norm.allowed_origins : [],
    connected_screens: getConnectedScreenCount(norm.tenant_id),
    stripe_customer_id: norm.stripe_customer_id || '',
    stripe_subscription_id: norm.stripe_subscription_id || '',
    commitment_months: Number(norm.commitment_months || 0),
    commitment_end_at: norm.commitment_end_at || '',
    mrr_eur: Number(norm.mrr_eur || 0),
    hardware: norm.hardware || {}
  };
}

// ======================== LEADS / DEMANDES DE DÉMO SAAS ========================
function getLeadsFilePath() {
  ensureDataDir();
  return path.join(DATA_DIR, 'saas_leads.json');
}
function readSaasLeads() {
  ensureSqliteBoot();
  const rows = sqliteStore.dbGetKV('saas_leads', 'global', null);
  return Array.isArray(rows) ? rows : [];
}
function writeSaasLeads(list) {
  ensureSqliteBoot();
  sqliteStore.dbSetKV('saas_leads', 'global', Array.isArray(list) ? list : []);
}

function buildDefaultTrialSettings(tenant) {
  return {
    brand_name: tenant.name || 'Mon Restaurant',
    tagline: 'Commandez en 30 secondes',
    primary_color: '#D62828',
    secondary_color: '#111827',
    accent_color: '#F59E0B',
    currency: '€',
    logo_url: '',
    kiosk_welcome: `Bienvenue chez ${tenant.name || 'Pizza Hub OS'}`,
    pickup_marquee: `Bienvenue chez ${tenant.name || 'Pizza Hub OS'} • Commande fraîchement préparée à la demande`
  };
}

function getTenantCatalogFilePath(tenantId) {
  ensureDataDir();
  const safe = sanitizeTenantId(tenantId || 'default') || 'default';
  return path.join(DATA_DIR, `catalog_${safe}.json`);
}

function readTenantCatalog(tenantId) {
  ensureSqliteBoot();
  const safe = sanitizeTenantId(tenantId || 'default') || 'default';
  const parsed = sqliteStore.dbGetKV('catalog', safe, null);
  if (parsed && Array.isArray(parsed.products) && parsed.products.length > 0) {
    return parsed;
  }
  return null;
}

function writeTenantCatalog(tenantId, payload) {
  ensureSqliteBoot();
  const safe = sanitizeTenantId(tenantId || 'default') || 'default';
  const out = {
    updated_at: new Date().toISOString(),
    categories: Array.isArray(payload?.categories) ? payload.categories : [],
    products: Array.isArray(payload?.products) ? payload.products : []
  };
  sqliteStore.dbSetKV('catalog', safe, out);
  return out;
}

function buildDefaultDemoCatalog() {
  const fullPath = path.join(DATA_DIR, 'default-demo-catalog.json');
  if (fs.existsSync(fullPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      const catBySlug = Object.create(null);
      (Array.isArray(raw.categories) ? raw.categories : []).forEach((c, idx) => {
        catBySlug[c.slug] = { id: idx + 1, name: c.name, slug: c.slug };
      });
      if (Array.isArray(raw.products) && raw.products.length > 0) {
        return raw.products.map((p, idx) => ({
          id: 9001 + idx,
          name: p.name,
          slug: p.slug,
          sku: p.sku || `PH-${String(idx + 1).padStart(3, '0')}`,
          type: p.has_variations ? 'variable' : 'simple',
          price: String(p.price || '0.00'),
          regular_price: String(p.price || '0.00'),
          short_description: p.short_description || '',
          description: p.description || p.short_description || '',
          stock_status: 'instock',
          categories: (Array.isArray(p.categories) ? p.categories : []).map((s) => catBySlug[s] || { id: 99, name: s, slug: s }),
          images: p.image ? [{ src: `/demo-images/${p.image}` }] : [],
          allergens: Array.isArray(p.allergens) ? p.allergens : [],
          variation_type: p.variation_type || 'simple',
          has_variations: Boolean(p.has_variations),
          savings_label: p.savings_label || '',
          savings_amount: Number(p.savings_amount || 0),
          options: p.options || null,
          variations: Array.isArray(p.variations) ? p.variations : []
        }));
      }
    } catch (e) {}
  }
  return [
    {
      id: 9001, name: 'Menu Duo Margherita + Boisson', price: '13.90', regular_price: '13.90',
      description: 'Pizza Margherita artisanale + 1 boisson fraîche 33cl au choix.',
      short_description: 'Formule best-seller prête à tester',
      stock_status: 'instock', categories: [{ id: 1, name: 'Menus & Box', slug: 'menus-box' }],
      images: [{ src: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=600&q=80' }]
    },
    {
      id: 9002, name: 'Margherita Fior di Latte', price: '11.50', regular_price: '11.50',
      description: 'Sauce tomate San Marzano, mozzarella fior di latte, basilic frais, huile d\'olive vierge.',
      short_description: 'Classique napolitaine',
      stock_status: 'instock', categories: [{ id: 2, name: 'Pizzas Artisanales', slug: 'pizzas-artisanales' }],
      images: [{ src: 'https://images.unsplash.com/photo-1604068549290-dea0e4a305ca?w=600&q=80' }]
    },
    {
      id: 9003, name: 'Diavola Pepperoni', price: '13.50', regular_price: '13.50',
      description: 'Sauce tomate, mozzarella fior di latte, pepperoni croustillant, origan.',
      short_description: 'Légèrement relevée',
      stock_status: 'instock', categories: [{ id: 2, name: 'Pizzas Artisanales', slug: 'pizzas-artisanales' }],
      images: [{ src: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=600&q=80' }]
    },
    {
      id: 9004, name: 'Double Smash Cheddar', price: '12.90', regular_price: '12.90',
      description: 'Double steak smashé, cheddar affiné, oignons caramélisés, sauce maison, pain brioché.',
      short_description: 'Pain brioché toasté',
      stock_status: 'instock', categories: [{ id: 3, name: 'Burgers & Smash', slug: 'burgers-smash' }],
      images: [{ src: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&q=80' }]
    },
    {
      id: 9005, name: 'Frites Cheddar Bacon', price: '5.50', regular_price: '5.50',
      description: 'Frites croustillantes nappées de cheddar fondu et éclats de bacon.',
      short_description: 'À partager ou en accompagnement',
      stock_status: 'instock', categories: [{ id: 6, name: 'Frites, Sides & Tapas', slug: 'frites-sides' }],
      images: [{ src: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=600&q=80' }]
    },
    {
      id: 9006, name: 'Tiramisu Maison', price: '5.90', regular_price: '5.90',
      description: 'Mascarpone onctueux, biscuits cuillère au café espresso, cacao amer.',
      short_description: 'Recette italienne authentique',
      stock_status: 'instock', categories: [{ id: 7, name: 'Desserts & Gourmandises', slug: 'desserts' }],
      images: [{ src: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=600&q=80' }]
    },
    {
      id: 9007, name: 'Coca-Cola 33cl', price: '2.50', regular_price: '2.50',
      description: 'Canette 33cl bien fraîche.',
      short_description: 'Boisson fraîche',
      stock_status: 'instock', categories: [{ id: 8, name: 'Boissons Fraîches', slug: 'boissons' }],
      images: [{ src: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&q=80' }]
    },
    {
      id: 9008, name: 'Sauce Algérienne Maison', price: '1.00', regular_price: '1.00',
      description: 'Pot individuel 40ml.',
      short_description: 'Sauce signature',
      stock_status: 'instock', categories: [{ id: 9, name: 'Sauces Maison', slug: 'sauces' }],
      images: [{ src: 'https://images.unsplash.com/photo-1472476443507-c7a5948772fc?w=600&q=80' }]
    }
  ];
}

function generateAutoTenantId(restaurantName, existingTenants) {
  const baseSlug = String(restaurantName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20) || 'resto';
  let candidate = '';
  for (let i = 0; i < 20; i++) {
    const rand = crypto.randomBytes(2).toString('hex');
    candidate = `${baseSlug}-${rand}`;
    if (!existingTenants.some((t) => t.tenant_id === candidate)) {
      return candidate;
    }
  }
  return `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
}

// ======================== LOGIQUE MÉTIER PAR TENANT ========================
function isTruthyFlag(val) {
  return val === true || val === 'true' || val === 1 || val === '1' || val === 'yes';
}

function isItemSkipOven(item) {
  if (!item) return false;
  if (isTruthyFlag(item.skip_oven)) return true;
  if (Array.isArray(item.meta_data)) {
    return item.meta_data.some(
      (m) => (m.key === 'skip_oven' || m.key === '_skip_oven') && isTruthyFlag(m.value)
    );
  }
  return false;
}

function isOrderAllSkipOven(lineItems) {
  return Array.isArray(lineItems) && lineItems.length > 0 && lineItems.every(isItemSkipOven);
}

function splitMetaValues(val) {
  if (Array.isArray(val)) {
    return val.map((v) => String(v || '').trim()).filter(Boolean);
  }
  return String(val || '').split(',').map((v) => v.trim()).filter(Boolean);
}

function appendUniqueItems(target, items) {
  items.forEach((entry) => {
    if (entry && !target.includes(entry)) target.push(entry);
  });
}

function normalizeText(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function extractKdsOptionsFromItem(item) {
  const skipOven = isItemSkipOven(item);
  const opts = {
    size: '', crust: '', base: '', cooking: '',
    menu_tier: '', menu_side: '', menu_drink: '',
    flavor: '', chantilly: '',
    removals: [], extras: [], note: '', included_sauce: '', bundle_name: ''
  };
  if (!item) return opts;

  if (!skipOven) {
    if (item.size) opts.size = String(item.size).trim();
    if (item.crust) opts.crust = String(item.crust).trim();
    if (item.base) opts.base = String(item.base).trim();
    if (item.cooking) opts.cooking = String(item.cooking).trim();
    if (item.menu_tier) opts.menu_tier = String(item.menu_tier).trim();
    if (item.menu_side) opts.menu_side = String(item.menu_side).trim();
    if (item.menu_drink) opts.menu_drink = String(item.menu_drink).trim();
    if (item.removals) appendUniqueItems(opts.removals, splitMetaValues(item.removals));
    if (item.note) opts.note = String(item.note).trim();
  }
  if (item.flavor) opts.flavor = String(item.flavor).trim();
  if (item.chantilly) opts.chantilly = String(item.chantilly).trim();
  if (item.extras) appendUniqueItems(opts.extras, splitMetaValues(item.extras));
  if (item.included_sauce) opts.included_sauce = String(item.included_sauce).trim();
  if (item.bundle_name) opts.bundle_name = String(item.bundle_name).trim();

  if (Array.isArray(item.meta_data)) {
    item.meta_data.forEach((m) => {
      const rawKey = String(m?.key || '').trim();
      const rawVal = String(m?.value ?? '').trim();
      if (!rawKey || !rawVal || rawKey.startsWith('_')) return;
      const keyLower = normalizeText(rawKey);

      if (!skipOven && (keyLower === 'format' || keyLower === 'taille' || keyLower === 'size')) {
        if (!opts.size) opts.size = rawVal;
      } else if (!skipOven && (keyLower === 'pate' || keyLower === 'crust')) {
        if (!opts.crust) opts.crust = rawVal;
      } else if (!skipOven && keyLower === 'base') {
        if (!opts.base) opts.base = rawVal;
      } else if (!skipOven && (keyLower === 'cuisson' || keyLower === 'cooking')) {
        if (!opts.cooking) opts.cooking = rawVal;
      } else if (!skipOven && (keyLower === 'menu' || keyLower === 'menu_tier')) {
        if (!opts.menu_tier) opts.menu_tier = rawVal;
      } else if (!skipOven && (keyLower === 'accompagnement' || keyLower === 'menu_side')) {
        if (!opts.menu_side) opts.menu_side = rawVal;
      } else if (!skipOven && (keyLower === 'boisson' || keyLower === 'menu_drink')) {
        if (!opts.menu_drink) opts.menu_drink = rawVal;
      } else if (keyLower === 'parfum' || keyLower === 'nappage' || keyLower === 'flavor') {
        if (!opts.flavor) opts.flavor = rawVal;
      } else if (keyLower === 'chantilly') {
        if (!opts.chantilly) opts.chantilly = rawVal;
      } else if (!skipOven && (keyLower === 'retraits' || keyLower === 'retrait' || keyLower === 'sans')) {
        appendUniqueItems(opts.removals, splitMetaValues(rawVal));
      } else if (keyLower === 'extras' || keyLower === 'extra' || keyLower === 'supplements' || keyLower === 'sauce') {
        appendUniqueItems(opts.extras, splitMetaValues(rawVal));
      } else if (!skipOven && (keyLower === 'note' || keyLower === 'notes' || keyLower === 'instructions')) {
        if (!opts.note) opts.note = rawVal;
      } else if (keyLower === 'sauce incluse' || keyLower === 'sauces incluses' || keyLower === 'included_sauce') {
        if (!opts.included_sauce) opts.included_sauce = rawVal;
      } else if (keyLower === 'formule' || keyLower === 'bundle' || keyLower === 'bundle_name') {
        if (!opts.bundle_name) opts.bundle_name = rawVal;
      }
    });
  }
  return opts;
}

function normalizeOrderLineItems(order) {
  if (!order) return order;
  if (Array.isArray(order.line_items)) {
    order.line_items = order.line_items.map((item) => ({
      ...item,
      skip_oven: isItemSkipOven(item),
      kds_options: extractKdsOptionsFromItem(item)
    }));
  }
  const metas = Array.isArray(order.meta_data) ? order.meta_data : [];
  const slotMeta = metas.find((m) => m && (m.key === '_scheduled_slot' || m.key === 'Créneau'));
  const staffMeta = metas.find((m) => m && (m.key === '_pos_staff_name' || m.key === 'Équipier'));
  order.scheduled_slot = slotMeta ? String(slotMeta.value || '').trim() : (order.scheduled_slot || '');
  order.pos_staff_name = staffMeta ? String(staffMeta.value || '').trim() : (order.pos_staff_name || '');
  return order;
}

function resolveWooProductId(item, productsList) {
  const rawId = Number(item?.product_id ?? item?.id ?? 0);
  if (Number.isInteger(rawId) && rawId > 0 && rawId !== 999) return rawId;
  if (!Array.isArray(productsList) || productsList.length === 0) return 0;
  const target = normalizeText(item?.name);
  if (!target) return 0;

  let match = productsList.find((p) => normalizeText(p.name) === target);
  if (match) return match.id;
  match = productsList.find((p) => {
    const pn = normalizeText(p.name);
    return pn && (pn.includes(target) || target.includes(pn));
  });
  if (match) return match.id;
  const targetWords = target.split(/\s+/).filter((w) => w.length >= 4);
  if (targetWords.length > 0) {
    match = productsList.find((p) => {
      const pn = normalizeText(p.name);
      return targetWords.some((w) => pn.includes(w));
    });
    if (match) return match.id;
  }
  return 0;
}

async function printOrderEscPos(tenant, order) {
  try {
    let printerIp = '192.168.1.200';
    let printerPort = 9100;
    let brandName = tenant.name || 'PIZZA HUB OS';
    let brandAddress = '';

    try {
      const { data: settings } = await axios.get(`${tenant.wp_url}/wp-json/pizza-hub/v1/settings`, {
        headers: tenant.license_key ? { 'x-license-key': tenant.license_key } : {},
        timeout: 3000
      });
      if (settings?.hardware?.printer_ip) printerIp = settings.hardware.printer_ip;
      if (settings?.hardware?.printer_port) printerPort = parseInt(settings.hardware.printer_port, 10);
      if (settings?.branding?.brand_name) brandName = settings.branding.brand_name;
      else if (settings?.store_name) brandName = settings.store_name;
      if (settings?.branding?.address) brandAddress = settings.branding.address;
    } catch (e) {}

    const toAscii = (str) => String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    const client = new net.Socket();
    client.setTimeout(2500);

    client.connect(printerPort, printerIp, () => {
      const ESC = '\x1B';
      const GS = '\x1D';
      let raw = '';
      raw += ESC + '@';
      raw += ESC + 'a' + '\x01';
      raw += ESC + '!' + '\x38';
      raw += `${toAscii(brandName)}\n`;
      raw += ESC + '!' + '\x00';
      if (brandAddress) raw += `${toAscii(brandAddress)}\n`;
      raw += 'TICKET CUISINE / COMMANDE\n';
      raw += '--------------------------------\n';
      raw += ESC + '!' + '\x38';
      raw += `TICKET #${order.id}\n`;
      raw += ESC + '!' + '\x00';
      const bipEsc = buzzerService.extractOrderBuzzerInfo(order, null).bipper_number;
      if (bipEsc) {
        raw += ESC + '!' + '\x38';
        raw += `BIPEUR #${toAscii(bipEsc)}\n`;
        raw += ESC + '!' + '\x00';
      }
      const serviceType = (order.billing?.last_name || '').replace(/[\[\]]/g, '').toUpperCase() || 'SUR PLACE';
      raw += `SERVICE : ${serviceType}\n`;
      raw += `DATE : ${new Date().toLocaleTimeString('fr-FR')}\n`;
      raw += '--------------------------------\n';
      raw += ESC + 'a' + '\x00';

      (order.line_items || []).forEach((item) => {
        const opts = extractKdsOptionsFromItem(item);
        raw += ESC + '!' + '\x20';
        raw += `${item.quantity}x ${item.name}\n`;
        raw += ESC + '!' + '\x00';
        if (opts.menu_tier) raw += `   [ ${toAscii(opts.menu_tier)} ]\n`;
        else if (opts.bundle_name) raw += `   * Formule: ${opts.bundle_name}\n`;
        if (opts.size) raw += `   * Format: ${opts.size}${opts.crust ? ` / ${opts.crust}` : ''}\n`;
        else if (opts.crust) raw += `   * Pate: ${opts.crust}\n`;
        if (opts.base) raw += `   * Base: ${opts.base}\n`;
        if (opts.cooking) raw += `   * CUISSON: ${opts.cooking}\n`;
        if (opts.menu_side) raw += `   -> Accompagnement: ${opts.menu_side}\n`;
        if (opts.menu_drink) raw += `   -> Boisson: ${opts.menu_drink}\n`;
        if (opts.included_sauce) raw += `   -> Sauces incluses: ${opts.included_sauce}\n`;
        if (opts.flavor) raw += `   * Parfum: ${opts.flavor}${opts.chantilly ? ` (${opts.chantilly})` : ''}\n`;
        if (opts.removals.length) raw += `   * SANS: ${opts.removals.join(', ')}\n`;
        if (opts.extras.length) raw += `   * +: ${opts.extras.join(', ')}\n`;
        if (opts.note) raw += `   * NOTE: ${opts.note}\n`;
      });

      raw += '--------------------------------\n';
      raw += ESC + 'a' + '\x01';
      raw += '*** BONNE CUISSON ! ***\n';
      raw += ESC + 'd' + '\x04';
      raw += GS + 'V' + '\x42' + '\x00';
      client.write(Buffer.from(raw, 'latin1'), () => client.end());
    });

    client.on('error', () => client.destroy());
    client.on('timeout', () => client.destroy());
  } catch (err) {
    console.error('Erreur pilote ESC/POS:', err.message);
  }
}

async function transitionOrderStage(tenant, id, newStage) {
  const st = getTenantState(tenant);
  const numericId = parseInt(id, 10);
  const prevStage = st.orderStages.get(numericId);
  st.orderStages.set(numericId, newStage);
  const stageToLifecycle = {
    awaiting_payment: 'AWAITING_PAYMENT',
    prep: 'NEW',
    oven: 'PREPARING',
    ready: 'READY',
    completed: 'COMPLETED'
  };
  const nextLifecycle = stageToLifecycle[newStage] || 'NEW';
  const rt = getOrderRuntimeMeta(st, numericId);
  rt.lifecycle_status = nextLifecycle;
  syncOrderRuntimeToDb(tenant.tenant_id, numericId, st);
  console.log(`👨‍🍳 [${tenant.tenant_id}] Commande #${numericId} -> ${newStage.toUpperCase()} (${nextLifecycle})`);

  const updatePayload = {
    meta_data: [
      { key: '_kds_stage', value: newStage },
      { key: '_lifecycle_status', value: nextLifecycle }
    ]
  };
  if (newStage === 'completed') updatePayload.status = 'completed';
  else if (prevStage === 'completed') updatePayload.status = 'processing';

  const hasWc = Boolean(tenant?.wp_url && tenant?.wc_key && tenant?.wc_secret);
  let updatedOrderData = null;
  if (!hasWc) {
    const demoOrd = (Array.isArray(st.demoOrders) ? st.demoOrders : []).find((o) => Number(o.id) === numericId || String(o.number) === String(id));
    if (demoOrd) {
      demoOrd.kds_stage = newStage;
      demoOrd.lifecycle_status = nextLifecycle;
      demoOrd.is_priority = Boolean(rt.is_priority);
      demoOrd.is_paused = Boolean(rt.is_paused);
      if (newStage === 'completed') demoOrd.status = 'completed';
      else if (demoOrd.status === 'completed') demoOrd.status = 'processing';
      updatedOrderData = demoOrd;
      emitToTenant(tenant.tenant_id, 'order_updated', demoOrd);
    }
  } else {
    try {
      const { data } = await st.wcApi.put(`/orders/${numericId}`, updatePayload);
      st.lastWcSyncError = null;
      normalizeOrderLineItems(data);
      data.kds_stage = newStage;
      data.lifecycle_status = nextLifecycle;
      data.is_priority = Boolean(rt.is_priority);
      data.is_paused = Boolean(rt.is_paused);
      updatedOrderData = data;
      emitToTenant(tenant.tenant_id, 'order_updated', data);
    } catch (err) {
      st.lastWcSyncError = { code: err.response?.status || 500, message: err.message, order_id: numericId, at: new Date().toISOString() };
      console.error(`Erreur sync WooCommerce [${tenant.tenant_id}] #${numericId}:`, err.message);
      watchdog.sendAlert({
        tenantId: tenant.tenant_id,
        level: 'error',
        code: `WC_SYNC_${err.response?.status || 500}`,
        title: `Erreur sync WooCommerce (${err.response?.status || 'API'})`,
        message: `${err.message} sur commande #${numericId}. Vérifiez les droits Lecture/Écriture de la clé REST WooCommerce.`,
        createSmtpTransporter,
        smtpFrom: getSmtpConfig().from
      }).catch(() => {});
    }
  }

  emitToTenant(tenant.tenant_id, 'kds_stage_changed', { id: numericId, order_id: numericId, stage: newStage, lifecycle_status: nextLifecycle });
  emitToTenant(tenant.tenant_id, 'order_stage_updated', { id: numericId, order_id: numericId, stage: newStage, lifecycle_status: nextLifecycle });
  emitToTenant(tenant.tenant_id, 'order:status_changed', { id: numericId, order_id: numericId, stage: newStage, kds_stage: newStage, lifecycle_status: nextLifecycle, is_priority: Boolean(rt.is_priority), is_paused: Boolean(rt.is_paused) });
  emitToTenant(tenant.tenant_id, 'order:updated', { id: numericId, order_id: numericId, kds_stage: newStage, stage: newStage, lifecycle_status: nextLifecycle, order: updatedOrderData });
  emitToTenant(tenant.tenant_id, 'orders:update', { type: 'stage', id: numericId, stage: newStage, lifecycle_status: nextLifecycle, order: updatedOrderData });
  emitToTenant(tenant.tenant_id, 'queue_updated', { id: numericId, stage: newStage, lifecycle_status: nextLifecycle });

  if (newStage === 'ready') {
    const bz = buzzerService.extractOrderBuzzerInfo(updatedOrderData, rt);
    if (bz.bipper_number) {
      rt.bipper_number = bz.bipper_number;
      rt.buzzer_rang_at = new Date().toISOString();
      rt.buzzer_ring_count = Math.max(1, Number(rt.buzzer_ring_count || 0) + 1);
      if (updatedOrderData) {
        updatedOrderData.bipper_number = bz.bipper_number;
        updatedOrderData.buzzer_rang_at = rt.buzzer_rang_at;
        updatedOrderData.buzzer_ring_count = rt.buzzer_ring_count;
      }
      syncOrderRuntimeToDb(tenant.tenant_id, numericId, st);
      emitToTenant(tenant.tenant_id, 'buzzer:ring', {
        id: numericId,
        order_id: numericId,
        order_number: String(updatedOrderData?.number || numericId),
        bipper_number: bz.bipper_number,
        rang_at: rt.buzzer_rang_at,
        ring_count: rt.buzzer_ring_count,
        auto: true
      });
    }
    sendOrderReadyNotifications(tenant, numericId, updatedOrderData).catch(() => {});
  }
}

function resolveOrderStage(tenantState, order) {
  let stage = tenantState.orderStages.get(order.id);
  if (!stage) {
    const meta = (order.meta_data || []).find((m) => m.key === '_kds_stage');
    stage = meta?.value || (order.status === 'completed' ? 'completed' : (isOrderAllSkipOven(order.line_items) ? 'ready' : 'prep'));
    tenantState.orderStages.set(order.id, stage);
  }
  return stage;
}

function computeDynamicEta(tenantState, order, stage, activeOrders = []) {
  const activeKitchenOrders = (Array.isArray(activeOrders) ? activeOrders : []).filter((o) => {
    const s = resolveOrderStage(tenantState, o);
    return s === 'prep' || s === 'oven';
  });

  if (stage === 'ready' || stage === 'completed') {
    return { eta_minutes: 0, queue_ahead: 0, active_kds_orders: activeKitchenOrders.length };
  }

  const orderId = Number(order?.id || 0);
  const ordersAhead = activeKitchenOrders.filter((o) => Number(o.id) !== orderId && Number(o.id) < orderId);
  const ovenAhead = ordersAhead.filter((o) => resolveOrderStage(tenantState, o) === 'oven').length;
  const prepOrOvenAhead = ordersAhead.length;

  if (stage === 'oven') {
    return {
      eta_minutes: Math.max(2, 3 + Math.floor(ovenAhead * 0.5)),
      queue_ahead: ovenAhead,
      active_kds_orders: activeKitchenOrders.length
    };
  }
  return {
    eta_minutes: Math.min(45, 6 + prepOrOvenAhead * 3),
    queue_ahead: prepOrOvenAhead,
    active_kds_orders: activeKitchenOrders.length
  };
}

async function fetchAllWooProducts(tenant) {
  const st = getTenantState(tenant);
  const all = [];
  let page = 1;
  while (page <= 10) {
    const { data } = await st.wcApi.get(`/products?per_page=100&page=${page}`);
    if (!Array.isArray(data) || data.length === 0) break;
    all.push(...data);
    if (data.length < 100) break;
    page += 1;
  }
  return all;
}

// ======================== FICHES RECETTES EXPRESS (MULTI-TENANT) ========================
function getRecipesFilePath(tenantId) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  return path.join(DATA_DIR, `recipes-${safeTid}.json`);
}

function normalizeRecipeEntry(raw, fallbackKey = '') {
  if (!raw || typeof raw !== 'object') return null;
  const pid = parseInt(raw.product_id ?? fallbackKey ?? 0, 10) || 0;
  const name = String(raw.name || '').trim();
  const category = String(raw.category || '').trim();
  const station = String(raw.station || '').trim();
  const tip = String(raw.tip || '').trim();
  const rawIngs = Array.isArray(raw.ingredients)
    ? raw.ingredients
    : String(raw.ingredients || '').split(/\r?\n/);
  const ingredients = rawIngs.map((line) => String(line || '').trim()).filter(Boolean);
  const rawAllergens = Array.isArray(raw.allergens)
    ? raw.allergens
    : String(raw.allergens || '').split(',');
  const allergens = rawAllergens.map((a) => String(a || '').trim()).filter(Boolean);
  if (!pid && !name) return null;
  return {
    product_id: pid,
    name,
    category,
    station,
    ingredients,
    allergens,
    tip,
    updated_at: raw.updated_at || new Date().toISOString()
  };
}

function readTenantRecipes(tenantId) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  if (tenantStates[safeTid] && tenantStates[safeTid].recipes) {
    return tenantStates[safeTid].recipes;
  }
  ensureDataDir();
  const filePath = getRecipesFilePath(safeTid);
  let stored = { tenant_id: safeTid, updated_at: null, recipes: {} };
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        const cleanMap = {};
        const src = parsed.recipes && typeof parsed.recipes === 'object' ? parsed.recipes : {};
        Object.entries(src).forEach(([k, v]) => {
          const norm = normalizeRecipeEntry(v, k);
          if (norm) {
            const key = norm.product_id > 0 ? String(norm.product_id) : String(k);
            cleanMap[key] = norm;
          }
        });
        stored = {
          tenant_id: safeTid,
          updated_at: parsed.updated_at || null,
          recipes: cleanMap
        };
      }
    } catch (e) {
      console.error(`[Recipes][${safeTid}] Lecture JSON échouée:`, e.message);
    }
  }
  if (tenantStates[safeTid]) {
    tenantStates[safeTid].recipes = stored;
  }
  return stored;
}

function writeTenantRecipes(tenantId, recipesMap) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  ensureDataDir();
  const cleanMap = {};
  Object.entries(recipesMap || {}).forEach(([k, v]) => {
    const norm = normalizeRecipeEntry(v, k);
    if (norm) {
      const key = norm.product_id > 0 ? String(norm.product_id) : String(k);
      cleanMap[key] = norm;
    }
  });
  const payload = {
    tenant_id: safeTid,
    updated_at: new Date().toISOString(),
    recipes: cleanMap
  };
  const filePath = getRecipesFilePath(safeTid);
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
  if (tenantStates[safeTid]) {
    tenantStates[safeTid].recipes = payload;
  }
  return payload;
}

function requireValidLicense(req, res, next) {
  const tenant = req.tenant;
  const check = checkTenantLicense(tenant);
  if (!tenant || !check.ok) {
    return res.status(402).json({
      error: check?.message || 'Licence invalide ou expirée.',
      code: 'LICENSE_BLOCKED',
      reason: check?.reason || 'invalid'
    });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    const providedKey = String(req.headers['x-license-key'] || '').trim();
    if (!providedKey || providedKey !== String(tenant.license_key || '').trim()) {
      return res.status(402).json({
        error: 'Clé de licence (x-license-key) manquante ou invalide pour cette opération.',
        code: 'LICENSE_KEY_REQUIRED'
      });
    }
  }
  return next();
}

// ======================== ROUTES API TENANT ========================
// ============================================================================
// MODULE 1 — CRÉNEAUX HORAIRES, TEMPS D'ATTENTE DYNAMIQUE & PAUSE RUSH
// ============================================================================
function getTenantDataFile(prefix, tenantId) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  return path.join(DATA_DIR, `${prefix}-${safeTid}.json`);
}

function defaultServiceConfig() {
  return {
    prep_time_minutes: 20,
    orders_paused: false,
    pause_message: 'Forte affluence en cuisine — reprise des commandes dans quelques minutes.',
    slot_capacity: 6,
    opening_hours: {
      lunch_start: '11:30',
      lunch_end: '14:30',
      dinner_start: '18:00',
      dinner_end: '23:00',
      continuous: false
    },
    updated_at: new Date().toISOString()
  };
}

function readTenantService(tenantId) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  if (tenantStates[safeTid] && tenantStates[safeTid].service) {
    return tenantStates[safeTid].service;
  }
  ensureDataDir();
  const fp = getTenantDataFile('service', safeTid);
  let cfg = defaultServiceConfig();
  if (fs.existsSync(fp)) {
    try {
      const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
      cfg = {
        ...cfg,
        ...raw,
        prep_time_minutes: Math.max(5, Math.min(120, parseInt(raw.prep_time_minutes ?? 20, 10) || 20)),
        orders_paused: Boolean(raw.orders_paused),
        slot_capacity: Math.max(1, Math.min(50, parseInt(raw.slot_capacity ?? 6, 10) || 6)),
        opening_hours: { ...cfg.opening_hours, ...(raw.opening_hours || {}) }
      };
    } catch (e) {}
  }
  if (tenantStates[safeTid]) tenantStates[safeTid].service = cfg;
  return cfg;
}

function writeTenantService(tenantId, nextCfg) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  ensureDataDir();
  const cur = readTenantService(safeTid);
  const merged = {
    ...cur,
    ...nextCfg,
    prep_time_minutes: Math.max(5, Math.min(120, parseInt(nextCfg.prep_time_minutes ?? cur.prep_time_minutes, 10) || 20)),
    orders_paused: nextCfg.orders_paused !== undefined ? Boolean(nextCfg.orders_paused) : cur.orders_paused,
    pause_message: nextCfg.pause_message !== undefined ? String(nextCfg.pause_message || '').trim() : cur.pause_message,
    slot_capacity: Math.max(1, Math.min(50, parseInt(nextCfg.slot_capacity ?? cur.slot_capacity, 10) || 6)),
    opening_hours: { ...cur.opening_hours, ...(nextCfg.opening_hours || {}) },
    updated_at: new Date().toISOString()
  };
  fs.writeFileSync(getTenantDataFile('service', safeTid), JSON.stringify(merged, null, 2), 'utf8');
  if (tenantStates[safeTid]) tenantStates[safeTid].service = merged;
  return merged;
}

function parseHHMMToMinutes(hhmm, fallback) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function computeAvailableSlots(tenantId, scheduledCounts = {}) {
  const svc = readTenantService(tenantId);
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const minAllowed = nowMin + Math.max(15, svc.prep_time_minutes);
  const roundedStart = Math.ceil(minAllowed / 15) * 15;

  const oh = svc.opening_hours || {};
  const lStart = parseHHMMToMinutes(oh.lunch_start, 11 * 60 + 30);
  const lEnd = parseHHMMToMinutes(oh.lunch_end, 14 * 60 + 30);
  const dStart = parseHHMMToMinutes(oh.dinner_start, 18 * 60);
  const dEnd = parseHHMMToMinutes(oh.dinner_end, 23 * 60);

  const slots = [];
  const pushRange = (startM, endM) => {
    for (let m = Math.max(startM, roundedStart); m <= endM && m < 24 * 60; m += 15) {
      const hh = String(Math.floor(m / 60)).padStart(2, '0');
      const mm = String(m % 60).padStart(2, '0');
      const label = `${hh}h${mm}`;
      const used = Number(scheduledCounts[label] || 0);
      const remaining = Math.max(0, svc.slot_capacity - used);
      slots.push({ time: `${hh}:${mm}`, label, used, capacity: svc.slot_capacity, remaining, available: remaining > 0 });
    }
  };

  if (oh.continuous) {
    pushRange(roundedStart, Math.min(23 * 60 + 30, roundedStart + 240));
  } else {
    pushRange(lStart, lEnd);
    pushRange(dStart, dEnd);
  }

  // Fallback si consulté tard la nuit ou hors créneaux pour garder un choix planifiable demain midi
  if (slots.length === 0) {
    for (let m = dStart; m <= dEnd && slots.length < 12; m += 15) {
      const hh = String(Math.floor(m / 60)).padStart(2, '0');
      const mm = String(m % 60).padStart(2, '0');
      const label = `${hh}h${mm}`;
      slots.push({ time: `${hh}:${mm}`, label, used: 0, capacity: svc.slot_capacity, remaining: svc.slot_capacity, available: true, tomorrow: true });
    }
  }
  return slots;
}

// ============================================================================
// V8.0 — PONT DE DESIGN TOKENS MULTI-ÉCRANS (10 THÈMES + MARQUE BLANCHE)
// ============================================================================
const VALID_V8_THEME_IDS = new Set([
  'american-diner',
  'cheesy-grill',
  'flame-express',
  'soft-clay-3d',
  'sweet-scoop',
  'coral-bento',
  'parisian-pizza',
  'crispy-tacos',
  'fresh-poke',
  'midnight-bucket'
]);

const LEGACY_V8_THEME_MAP = {
  'coral-smash': 'coral-bento',
  'fresh-emerald': 'fresh-poke',
  'amber-grill': 'crispy-tacos',
  'street-smash': 'american-diner',
  'retro-diner': 'american-diner',
  'midnight-smoke': 'midnight-bucket',
  'dark-atelier': 'midnight-bucket',
  'maison-sucre': 'sweet-scoop'
};

function normalizeV8ThemeId(raw) {
  const slug = String(raw || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (VALID_V8_THEME_IDS.has(slug)) return slug;
  if (LEGACY_V8_THEME_MAP[slug]) return LEGACY_V8_THEME_MAP[slug];
  return 'american-diner';
}

function sanitizeHexColor(raw) {
  const s = String(raw || '').trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s) ? s.toUpperCase() : '';
}

function defaultTenantTheme(tenant) {
  return {
    themeId: 'american-diner',
    brandName: String(tenant?.name || 'Mon Restaurant').trim(),
    tagline: 'Fait minute, servi brûlant.',
    logoUrl: '',
    primaryColorOverride: '',
    secondaryColorOverride: '',
    accentColorOverride: '',
    heroHeadline: 'DU GOÛT. DU VRAI.',
    heroSubheadline: 'Ingrédients frais, préparé à la commande en 15 min.',
    deliveryPromoText: 'Livraison offerte dès 25 €',
    deliveryFreeThreshold: 25,
    prepTimeText: '15–20 min',
    openStatusText: 'Ouvert maintenant',
    phone: '',
    address: '',
    hours: '',
    showCheckeredRibbon: true,
    showFoodPattern: true,
    updatedAt: new Date().toISOString()
  };
}

function readTenantTheme(tenant) {
  const safeTid = sanitizeTenantId(tenant?.tenant_id) || 'default';
  ensureSqliteBoot();
  const base = defaultTenantTheme(tenant);
  const parsed = sqliteStore.dbGetKV('theme', safeTid, null);
  if (parsed && typeof parsed === 'object') {
    return {
      ...base,
      ...parsed,
      themeId: normalizeV8ThemeId(parsed.themeId || base.themeId)
    };
  }
  return base;
}

function writeTenantTheme(tenant, input) {
  const safeTid = sanitizeTenantId(tenant?.tenant_id) || 'default';
  ensureSqliteBoot();
  const cur = readTenantTheme(tenant);
  const b = (input && typeof input === 'object') ? input : {};
  const saved = {
    themeId: b.themeId !== undefined ? normalizeV8ThemeId(b.themeId) : cur.themeId,
    brandName: b.brandName !== undefined ? String(b.brandName).trim().slice(0, 80) : cur.brandName,
    tagline: b.tagline !== undefined ? String(b.tagline).trim().slice(0, 140) : cur.tagline,
    logoUrl: b.logoUrl !== undefined ? String(b.logoUrl).trim().slice(0, 400) : cur.logoUrl,
    primaryColorOverride: b.primaryColorOverride !== undefined ? sanitizeHexColor(b.primaryColorOverride) : cur.primaryColorOverride,
    secondaryColorOverride: b.secondaryColorOverride !== undefined ? sanitizeHexColor(b.secondaryColorOverride) : cur.secondaryColorOverride,
    accentColorOverride: b.accentColorOverride !== undefined ? sanitizeHexColor(b.accentColorOverride) : cur.accentColorOverride,
    heroHeadline: b.heroHeadline !== undefined ? String(b.heroHeadline).trim().slice(0, 120) : cur.heroHeadline,
    heroSubheadline: b.heroSubheadline !== undefined ? String(b.heroSubheadline).trim().slice(0, 220) : cur.heroSubheadline,
    deliveryPromoText: b.deliveryPromoText !== undefined ? String(b.deliveryPromoText).trim().slice(0, 120) : cur.deliveryPromoText,
    deliveryFreeThreshold: b.deliveryFreeThreshold !== undefined ? Math.max(0, Math.min(500, Number(b.deliveryFreeThreshold) || 0)) : cur.deliveryFreeThreshold,
    prepTimeText: b.prepTimeText !== undefined ? String(b.prepTimeText).trim().slice(0, 40) : cur.prepTimeText,
    openStatusText: b.openStatusText !== undefined ? String(b.openStatusText).trim().slice(0, 60) : cur.openStatusText,
    phone: b.phone !== undefined ? String(b.phone).trim().slice(0, 40) : cur.phone,
    address: b.address !== undefined ? String(b.address).trim().slice(0, 200) : cur.address,
    hours: b.hours !== undefined ? String(b.hours).trim().slice(0, 160) : cur.hours,
    showCheckeredRibbon: b.showCheckeredRibbon !== undefined ? Boolean(b.showCheckeredRibbon) : cur.showCheckeredRibbon,
    showFoodPattern: b.showFoodPattern !== undefined ? Boolean(b.showFoodPattern) : cur.showFoodPattern,
    updatedAt: new Date().toISOString()
  };
  sqliteStore.dbSetKV('theme', safeTid, { tenant_id: safeTid, ...saved });
  return saved;
}

// ============================================================================
// V9.0 — CONFIGURATION MODULAIRE TENANT, SESSION POS, MULTI-TVA, TIROIR & X/Z
// ============================================================================
function defaultTenantConfig(tenant) {
  const th = readTenantTheme(tenant);
  return {
    modules: {
      enableWebOrdering: true,
      enableKiosk: true,
      enableTableQR: true,
      enableTvMenu: true,
      enableTrackingPage: true,
      enableDineIn: true,
      enableTakeaway: true,
      enableDelivery: true,
      posEnableTables: true,
      posEnableSplitBill: true,
      posEnableParkingTicket: true,
      posEnableDiscounts: true,
      posEnableComps: true,
      posEnableTicketResto: true,
      posEnableDeliveryDispatch: true,
      posEnableCashDrawer: true,
      posEnablePinLock: false,
      posEnableXZReports: true,
      kioskAllowCounterPayment: true,
      kioskSendUnpaidToKitchen: false,
      kioskEnableUpsell: true,
      kioskAskBipperOrName: true,
      kioskIdleTimeoutSec: 90,
      kioskShowAttractScreen: true,
      kioskUnpaidExpireMin: 30,
      kioskWelcomeHeadline: 'Envie de vous régaler ?',
      kioskAttractTemplate: 'split-promo',
      kioskAttractPromoTag: 'Offre du jour en salle',
      kioskAttractVideoUrl: '',
      kioskAttractAccentColor: '#D62828',
      kioskEnableServiceChoice: true,
      kioskDineInMode: 'ticket_caisse',
      kioskGridCols: 3,
      kioskCardRadius: 20,
      kioskBtnRadius: 14,
      kioskSidebarBg: '#FFFFFF',
      kioskPhotoHeight: 176,
      kioskGridGap: 16,
      kioskThemePreset: 'classic',
      kioskShowLunchPromoBtn: false,
      kioskLunchStart: '11:30',
      kioskLunchEnd: '14:30',
      kioskDailyPromoSchedule: '',
      kioskNightClosedMsg: '',
      kioskOpenTime: '11:00',
      kioskCloseTime: '23:00',
      kioskShowAttractBestSellers: true,
      kioskCategoryOrder: '',
      kioskPersistentRightCart: true,
      kioskEnableStaffHelpBtn: true,
      kioskDevicesJson: '',
      kioskPrimaryColor: '#D62828',
      kioskBgColor: '#F7F7F8',
      kioskCardBgColor: '#FFFFFF',
      kioskTextColor: '#0F172A',
      kioskFontFamily: 'Plus Jakarta Sans',
      kioskFontScale: 'standard',
      kioskSidebarWidth: 224,
      kioskNavPosition: 'left',
      kioskCardStyle: 'photo-top',
      kioskShowAttractLogo: true,
      kioskAttractSubheadline: '',
      kioskAttractImageUrl: '',
      kioskEnablePmr: true,
      kioskEnableLangs: true,
      kioskCtaLabel: 'TOUCHER POUR COMMANDER',
      kioskServiceHeadline: 'Où souhaitez-vous déguster ?',
      kioskDineInLabel: 'SUR PLACE',
      kioskTakeawayLabel: 'À EMPORTER',
      kioskCheckoutLabel: 'TERMINER MA COMMANDE',
      kioskAttractOverlayOpacity: 55,
      kioskCatStyle: 'pill-slide',
      kioskImgFit: 'cover',
      kioskPriceColor: '',
      kioskShowBestSellersRail: true,
      kioskShowTagFilters: true,
      kioskShowDietBar: true,
      ...KIOSK_STUDIO_DEFAULTS_V3,
      webEnableQuickReorder: false,
      webEnablePromoCodes: true,
      webEnableCartUpsell: true,
      webEnableAllergens: true,
      webEnableReviewsSection: true,
      webEnableStorySection: true,
      webShowHomepageBestSellersCount: 6,
      webRequirePhoneAtCheckout: true,
      webAllowKitchenNote: true,
      kdsAllowCancelFromKitchen: true,
      kdsAllowPausePriority: true,
      kdsEnableSoundAlerts: true,
      kdsSlaWarningMin: 8,
      kdsSlaCriticalMin: 15,
      tvEnablePromoRotation: true,
      tvSlideDurationSec: 12,
      tableAllowSplitShare: true,
      enableGoogleReviewBoost: true,
      googleReviewIncentiveText: 'Votre avis 5★ aide énormément notre équipe !'
    },
    design: {
      themeId: th.themeId || 'american-diner',
      fontDisplay: 'Plus Jakarta Sans',
      fontDisplayWeight: 700,
      fontBody: 'Plus Jakarta Sans',
      fontScale: 'standard',
      heroImageUrl: '',
      storyImageUrl: '',
      logoUrl: th.logoUrl || '',
      brandName: th.brandName || tenant?.name || 'Mon Restaurant',
      tagline: th.tagline || 'Fait minute, servi chaud.',
      primaryColorOverride: th.primaryColorOverride || '',
      secondaryColorOverride: th.secondaryColorOverride || '',
      bgColorOverride: '',
      googleReviewUrl: ''
    },
    updatedAt: new Date().toISOString()
  };
}

function readTenantConfig(tenant) {
  const safeTid = sanitizeTenantId(tenant?.tenant_id) || 'default';
  const base = defaultTenantConfig(tenant);
  ensureSqliteBoot();
  const parsed = sqliteStore.dbGetKV('config', safeTid, null);
  if (parsed && typeof parsed === 'object') {
    return {
      modules: { ...base.modules, ...(parsed.modules || {}) },
      design: { ...base.design, ...(parsed.design || {}) },
      updatedAt: parsed.updatedAt || base.updatedAt
    };
  }
  return base;
}

function writeTenantConfig(tenant, input) {
  const safeTid = sanitizeTenantId(tenant?.tenant_id) || 'default';
  ensureSqliteBoot();
  const cur = readTenantConfig(tenant);
  const b = (input && typeof input === 'object') ? input : {};
  const nextModules = { ...cur.modules };
  if (b.modules && typeof b.modules === 'object') {
    const cleanPatch = sanitizeKioskModulesPatch(b.modules);
    Object.keys(cur.modules).forEach((k) => {
      if (cleanPatch[k] === undefined) return;
      if (typeof cur.modules[k] === 'boolean') nextModules[k] = Boolean(cleanPatch[k]);
      else if (typeof cur.modules[k] === 'number') nextModules[k] = Math.max(0, Math.min(999, Number(cleanPatch[k]) || 0));
      else nextModules[k] = String(cleanPatch[k] || '').trim().slice(0, k.endsWith('Json') ? 2000 : (k.endsWith('Url') ? 500 : 160));
    });
  }
  const nextDesign = { ...cur.design };
  if (b.design && typeof b.design === 'object') {
    const d = b.design;
    if (d.themeId !== undefined) nextDesign.themeId = normalizeV8ThemeId(d.themeId);
    if (d.fontDisplay !== undefined) nextDesign.fontDisplay = String(d.fontDisplay).trim().slice(0, 60) || 'Plus Jakarta Sans';
    if (d.fontDisplayWeight !== undefined) {
      const w = parseInt(d.fontDisplayWeight, 10);
      nextDesign.fontDisplayWeight = [600, 700, 800, 900].includes(w) ? w : 700;
    }
    if (d.fontBody !== undefined) nextDesign.fontBody = String(d.fontBody).trim().slice(0, 60) || 'Plus Jakarta Sans';
    if (d.fontScale !== undefined) nextDesign.fontScale = ['compact', 'standard', 'large'].includes(d.fontScale) ? d.fontScale : 'standard';
    if (d.heroImageUrl !== undefined) nextDesign.heroImageUrl = String(d.heroImageUrl).trim().slice(0, 500);
    if (d.storyImageUrl !== undefined) nextDesign.storyImageUrl = String(d.storyImageUrl).trim().slice(0, 500);
    if (d.logoUrl !== undefined) nextDesign.logoUrl = String(d.logoUrl).trim().slice(0, 500);
    if (d.brandName !== undefined) nextDesign.brandName = String(d.brandName).trim().slice(0, 80);
    if (d.tagline !== undefined) nextDesign.tagline = String(d.tagline).trim().slice(0, 140);
    if (d.primaryColorOverride !== undefined) nextDesign.primaryColorOverride = sanitizeHexColor(d.primaryColorOverride);
    if (d.secondaryColorOverride !== undefined) nextDesign.secondaryColorOverride = sanitizeHexColor(d.secondaryColorOverride);
    if (d.bgColorOverride !== undefined) nextDesign.bgColorOverride = sanitizeHexColor(d.bgColorOverride);
    if (d.googleReviewUrl !== undefined) nextDesign.googleReviewUrl = buzzerService.sanitizeGoogleReviewUrl(d.googleReviewUrl);
  }
  if (b.modules?.googleReviewUrl !== undefined && b.design?.googleReviewUrl === undefined) {
    nextDesign.googleReviewUrl = buzzerService.sanitizeGoogleReviewUrl(b.modules.googleReviewUrl);
  }
  const saved = { tenant_id: safeTid, modules: nextModules, design: nextDesign, updatedAt: new Date().toISOString() };
  sqliteStore.dbSetKV('config', safeTid, saved);
  return saved;
}

// Session opérateur POS / KDS Zero-Trust :
// - Aucune session automatique en production (appairage 1-clic ou code 6 chiffres obligatoire)
// - Auto-session autorisée uniquement sur les bacs à sable marqués environment === 'demo'
app.post('/api/pos/session', (req, res) => {
  const tid = req.tenant?.tenant_id;
  if (!tid) return res.status(401).json({ error: 'Tenant non résolu.' });
  if (!isOriginSafeForCookieMutation(req)) {
    return res.status(403).json({ error: 'Origine cross-site non autorisée pour cette mutation.' });
  }
  const cfg = readTenantConfig(req.tenant);
  const isDemo = (req.tenant.environment || (tid === 'default' ? 'demo' : 'production')) === 'demo';
  const cookies = parseCookies(req);
  const existing = verifySessionToken(cookies.ph_staff_session);
  if (existing && deviceAuth.isSessionValidForTenant(existing, tid) && ['manager', 'pos', 'kds'].includes(existing.role)) {
    return res.json({
      authenticated: true,
      pairingRequired: false,
      pinRequired: false,
      isDemo,
      staff: { id: existing.staffId || 'pos', name: existing.name || 'Caisse POS', role: existing.role }
    });
  }
  const adminSess = verifySessionToken(cookies.ph_admin_session);
  if (adminSess && adminSess.role === 'super_admin') {
    return res.json({
      authenticated: true,
      pairingRequired: false,
      pinRequired: false,
      isDemo,
      staff: { id: 'super_admin', name: 'Super-Admin', role: 'manager' }
    });
  }
  if (!isDemo) {
    return res.json({
      authenticated: false,
      pairingRequired: true,
      pinRequired: Boolean(cfg.modules.posEnablePinLock),
      isDemo: false,
      tenant_id: tid,
      tenant_name: req.tenant.name || tid
    });
  }
  if (cfg.modules.posEnablePinLock) {
    return res.json({ authenticated: false, pairingRequired: false, pinRequired: true, isDemo: true });
  }
  const staffName = String(req.body?.staff_name || 'Démo POS').trim().slice(0, 48) || 'Démo POS';
  // Moindre privilège : sur bac à sable démo, jamais de rôle manager (bloque config, TPE, clôture Z, FEC, révocation)
  const claims = deviceAuth.buildDeviceSessionClaims(tid, { role: 'pos', staffId: 'demo_pos', name: staffName });
  const token = signSessionToken(claims, 2 * 3600);
  setHttpOnlySessionCookie(res, 'ph_staff_session', token, 2 * 3600, req);
  return res.json({
    authenticated: true,
    pairingRequired: false,
    pinRequired: false,
    isDemo: true,
    staff: { id: 'demo_pos', name: staffName, role: 'pos' }
  });
});

function detectItemVatRate(item, serviceMode) {
  const nameNorm = normalizeText(item?.name || '');
  const modeNorm = normalizeText(serviceMode || 'sur place');
  const isTakeawayOrDelivery = modeNorm.includes('emporter') || modeNorm.includes('livraison') || modeNorm.includes('delivery');
  if (/(biere|vin|alcool|champagne|cocktail|cidre|whisky|vodka|rhum|prosecco|spritz)/i.test(nameNorm)) {
    return 20;
  }
  const isPackagedDrinkOrCold = Boolean(item?.skip_oven || isItemSkipOven(item))
    || /(coca|eau|evian|badoit|perrier|cristaline|ice tea|oasis|fanta|sprite|orangina|red bull|boisson|canette|bouteille|jus|tiramisu|glace|mousse|cookie|brownie|donut|sauce)/i.test(nameNorm);
  if (isTakeawayOrDelivery && isPackagedDrinkOrCold) {
    return 5.5;
  }
  return 10;
}

function computeOrderVatBreakdown(lineItems, serviceMode = 'Sur Place', discountAmount = 0) {
  const buckets = {
    '5.5': { rate: 5.5, ttc: 0, ht: 0, tva: 0 },
    '10': { rate: 10, ttc: 0, ht: 0, tva: 0 },
    '20': { rate: 20, ttc: 0, ht: 0, tva: 0 }
  };
  let rawSubtotal = 0;
  let compedAmount = 0;
  (Array.isArray(lineItems) ? lineItems : []).forEach((li) => {
    const qty = Math.max(1, parseInt(li?.quantity, 10) || 1);
    const isComped = Boolean(li?.is_comped);
    const origUnit = Math.max(0, parseFloat(li?.orig_price ?? li?.price ?? 0) || 0);
    const lineTtc = isComped ? 0 : Math.max(0, roundEur2(li?.total !== undefined ? parseFloat(li.total) : origUnit * qty));
    if (isComped) compedAmount += roundEur2(origUnit * qty);
    rawSubtotal += lineTtc;
    const rate = detectItemVatRate(li, serviceMode);
    buckets[String(rate)].ttc = roundEur2(buckets[String(rate)].ttc + lineTtc);
  });

  const safeDiscount = Math.min(rawSubtotal, Math.max(0, roundEur2(discountAmount || 0)));
  const ratio = rawSubtotal > 0 ? Math.max(0, (rawSubtotal - safeDiscount) / rawSubtotal) : 1;

  let totalTtc = 0;
  let totalHt = 0;
  let totalTva = 0;
  Object.keys(buckets).forEach((k) => {
    const b = buckets[k];
    const adjTtc = roundEur2(b.ttc * ratio);
    const ht = roundEur2(adjTtc / (1 + b.rate / 100));
    const tva = roundEur2(adjTtc - ht);
    b.ttc = adjTtc;
    b.ht = ht;
    b.tva = tva;
    totalTtc = roundEur2(totalTtc + adjTtc);
    totalHt = roundEur2(totalHt + ht);
    totalTva = roundEur2(totalTva + tva);
  });

  return {
    service_mode: serviceMode || 'Sur Place',
    subtotal_ttc: roundEur2(rawSubtotal),
    discount_amount: safeDiscount,
    comped_amount: roundEur2(compedAmount),
    total_ttc: totalTtc,
    total_ht: totalHt,
    total_tva: totalTva,
    rates: buckets
  };
}

function getOrderRuntimeMeta(tenantState, orderId) {
  if (!tenantState.orderRuntimeMeta) tenantState.orderRuntimeMeta = new Map();
  const key = Number(orderId);
  if (!tenantState.orderRuntimeMeta.has(key)) {
    tenantState.orderRuntimeMeta.set(key, {
      lifecycle_status: '',
      is_priority: false,
      is_paused: false,
      revision: 1,
      last_diff: null,
      cancel_reason: '',
      cancelled_by: '',
      cancelled_at: '',
      refunded: false,
      duplicate_count: 0,
      bipper_number: '',
      bipper_explicit: false,
      buzzer_rang_at: '',
      buzzer_ring_count: 0
    });
  }
  return tenantState.orderRuntimeMeta.get(key);
}

function deriveOrderLifecycleStatus(order, tenantState) {
  if (!order) return 'NEW';
  const rt = tenantState?.orderRuntimeMeta?.get(Number(order.id));
  if (rt && rt.lifecycle_status) return rt.lifecycle_status;
  if (order.lifecycle_status) return String(order.lifecycle_status).toUpperCase();
  const meta = Array.isArray(order.meta_data) ? order.meta_data : [];
  const lcMeta = meta.find((m) => m && m.key === '_lifecycle_status');
  if (lcMeta && lcMeta.value) return String(lcMeta.value).toUpperCase();
  if (order.status === 'cancelled' || order.status === 'refunded') return 'CANCELLED';
  const stage = resolveOrderStage(tenantState, order);
  if (stage === 'awaiting_payment') return 'AWAITING_PAYMENT';
  if (stage === 'completed' || order.status === 'completed') return 'COMPLETED';
  if (stage === 'ready') return 'READY';
  if (stage === 'oven') return 'PREPARING';
  return 'NEW';
}

function computeOrderItemsDiff(prevItems, nextItems) {
  const sig = (it) => {
    const opts = extractKdsOptionsFromItem(it);
    return [
      normalizeText(it?.name || ''),
      normalizeText(opts.size || ''),
      normalizeText(opts.crust || ''),
      normalizeText(opts.cooking || ''),
      normalizeText(opts.menu_tier || ''),
      normalizeText(opts.note || ''),
      (opts.removals || []).map(normalizeText).sort().join(','),
      (opts.extras || []).map(normalizeText).sort().join(',')
    ].join('|');
  };
  const prevMap = new Map();
  (Array.isArray(prevItems) ? prevItems : []).forEach((it) => {
    const k = sig(it);
    const cur = prevMap.get(k);
    const q = Math.max(1, parseInt(it?.quantity, 10) || 1);
    if (cur) cur.quantity += q;
    else prevMap.set(k, { name: String(it?.name || 'Article'), quantity: q, note: extractKdsOptionsFromItem(it).note || '' });
  });
  const nextMap = new Map();
  (Array.isArray(nextItems) ? nextItems : []).forEach((it) => {
    const k = sig(it);
    const cur = nextMap.get(k);
    const q = Math.max(1, parseInt(it?.quantity, 10) || 1);
    if (cur) cur.quantity += q;
    else nextMap.set(k, { name: String(it?.name || 'Article'), quantity: q, note: extractKdsOptionsFromItem(it).note || '' });
  });

  const added = [];
  const removed = [];
  const changed = [];
  nextMap.forEach((nVal, k) => {
    if (!prevMap.has(k)) {
      added.push({ name: nVal.name, quantity: nVal.quantity, note: nVal.note });
    } else {
      const pVal = prevMap.get(k);
      if (pVal.quantity !== nVal.quantity) {
        changed.push({ name: nVal.name, from: pVal.quantity, to: nVal.quantity });
      }
    }
  });
  prevMap.forEach((pVal, k) => {
    if (!nextMap.has(k)) {
      removed.push({ name: pVal.name, quantity: pVal.quantity, note: pVal.note });
    }
  });
  return { added, removed, changed, has_changes: added.length > 0 || removed.length > 0 || changed.length > 0 };
}

// ============================================================================
// TIROIR-CAISSE (FOND DE CAISSE, ENTRÉES/SORTIES ESPÈCES) & RAPPORTS X / Z
// ============================================================================
function readTenantZClosures(tenantId) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  ensureSqliteBoot();
  const parsed = sqliteStore.dbGetKV('z_closures', safeTid, null);
  return Array.isArray(parsed) ? parsed : [];
}

// ============================================================================
// MODULE 2 — PAIEMENT EN LIGNE STRIPE (CB, APPLE PAY, GOOGLE PAY + FALLBACK DÉMO)
// ============================================================================
function readTenantPayments(tenantId) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  if (tenantStates[safeTid] && tenantStates[safeTid].payments) {
    return tenantStates[safeTid].payments;
  }
  ensureDataDir();
  const fp = getTenantDataFile('payments', safeTid);
  let cfg = { mode: 'test', publishable_key: '', secret_key: '', webhook_secret: '', updated_at: null };
  if (fs.existsSync(fp)) {
    try {
      const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
      cfg = { ...cfg, ...raw };
    } catch (e) {}
  }
  if (tenantStates[safeTid]) tenantStates[safeTid].payments = cfg;
  return cfg;
}

function writeTenantPayments(tenantId, input) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  ensureDataDir();
  const cur = readTenantPayments(safeTid);
  const next = {
    mode: input.mode === 'live' ? 'live' : 'test',
    publishable_key: input.publishable_key !== undefined ? String(input.publishable_key || '').trim() : cur.publishable_key,
    secret_key: input.clear_keys ? '' : (String(input.secret_key || '').trim() || cur.secret_key),
    webhook_secret: input.clear_keys ? '' : (String(input.webhook_secret || '').trim() || cur.webhook_secret),
    updated_at: new Date().toISOString()
  };
  if (input.clear_keys) next.publishable_key = '';
  fs.writeFileSync(getTenantDataFile('payments', safeTid), JSON.stringify(next, null, 2), 'utf8');
  if (tenantStates[safeTid]) tenantStates[safeTid].payments = next;
  return next;
}

// Modules 4, 5, 6 & 8 extraits dans services/tenant-crm.js + routes/marketing-loyalty-routes.js
const tenantCrm = createTenantCrmService({
  sanitizeTenantId,
  safeEqual,
  ensureDataDir,
  getTenantDataFile,
  tenantStates,
  webpush,
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY
});
const {
  readTenantPromos,
  writeTenantPromos,
  evaluatePromosForTenant,
  normalizePhone,
  readTenantLoyalty,
  writeTenantLoyalty,
  sendOrderReadyNotifications
} = tenantCrm;

// =========================================================================
// MERCHANDISING INTELLIGENCE (sales_count MULTI-TENANT) & CLÔTURE Z POS
// =========================================================================
function readTenantSales(tenantId) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  if (tenantStates[safeTid] && tenantStates[safeTid].sales) {
    return tenantStates[safeTid].sales;
  }
  ensureDataDir();
  const fp = getTenantDataFile('sales', safeTid);
  let data = { tenant_id: safeTid, counts: {}, updated_at: new Date().toISOString() };
  if (fs.existsSync(fp)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        data = {
          tenant_id: safeTid,
          counts: (parsed.counts && typeof parsed.counts === 'object') ? parsed.counts : {},
          updated_at: parsed.updated_at || data.updated_at
        };
      }
    } catch (e) {}
  }
  if (tenantStates[safeTid]) tenantStates[safeTid].sales = data;
  return data;
}

function recordTenantOrderSales(tenantId, lineItems) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  if (!Array.isArray(lineItems) || lineItems.length === 0) return;
  const data = readTenantSales(safeTid);
  let changed = false;
  lineItems.forEach((li) => {
    const pid = Number(li?.product_id || 0);
    const qty = Math.max(1, Number(li?.quantity || 1));
    if (pid > 0) {
      data.counts[String(pid)] = (Number(data.counts[String(pid)]) || 0) + qty;
      changed = true;
    }
  });
  if (!changed) return;
  data.updated_at = new Date().toISOString();
  ensureDataDir();
  fs.writeFileSync(getTenantDataFile('sales', safeTid), JSON.stringify(data, null, 2), 'utf8');
  if (tenantStates[safeTid]) tenantStates[safeTid].sales = data;
}

function getTodayDateKey(inputDate = null) {
  const d = (inputDate instanceof Date && !Number.isNaN(inputDate.getTime())) ? inputDate : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function classifyPaymentBucket(method) {
  const m = String(method || '').toLowerCase();
  if (m.includes('ticket') || m.includes('swile') || m === 'tr') return 'ticket_resto';
  if (m === 'cod' || m.includes('cash') || m.includes('espece')) return 'cash';
  if (m.includes('contactless') || m.includes('sans_contact')) return 'contactless';
  if (m.includes('check') || m.includes('cheque')) return 'check';
  if (m.includes('voucher') || m.includes('avoir') || m.includes('loyalty') || m.includes('fidelite')) return 'voucher';
  if (m.includes('cb') || m.includes('card') || m.includes('kiosk_nfc') || m.includes('stripe') || m.includes('tpe')) return 'cb';
  return 'other';
}

function readTenantDailyZ(tenantId) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  if (tenantStates[safeTid] && tenantStates[safeTid].dailyZ) {
    return tenantStates[safeTid].dailyZ;
  }
  ensureSqliteBoot();
  let data = { tenant_id: safeTid, entries: [], updated_at: new Date().toISOString() };
  const parsed = sqliteStore.dbGetKV('daily_z', safeTid, null);
  if (parsed && Array.isArray(parsed.entries)) {
    data = { tenant_id: safeTid, entries: parsed.entries, updated_at: parsed.updated_at || data.updated_at };
  }
  if (tenantStates[safeTid]) tenantStates[safeTid].dailyZ = data;
  return data;
}

function recordTenantDailyZEntry(tenantId, orderData, rawPayload) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  const total = Math.max(0, Math.round((parseFloat(orderData?.total || 0) || 0) * 100) / 100);
  const method = String(rawPayload?.payment_method || orderData?.payment_method || 'cb');
  const defaultTitle = String(rawPayload?.payment_method_title || orderData?.payment_method_title || (method === 'cod' ? 'Espèces' : (method === 'ticket_resto' ? 'Ticket Restaurant' : (method === 'contactless' ? 'Sans contact' : (method === 'check' ? 'Chèque' : (method === 'voucher' ? 'Avoir / Fidélité' : 'CB / TPE'))))));
  const rawSplits = Array.isArray(rawPayload?.payment_splits) ? rawPayload.payment_splits : [];
  const splits = rawSplits.length > 0
    ? rawSplits
        .map((s) => ({
          bucket: classifyPaymentBucket(s.method),
          method: String(s.method || ''),
          label: String(s.label || (s.method === 'cod' ? 'Espèces' : (s.method === 'ticket_resto' ? 'Ticket Restaurant' : (s.method === 'contactless' ? 'Sans contact' : (s.method === 'check' ? 'Chèque' : (s.method === 'voucher' ? 'Avoir / Fidélité' : 'CB / TPE')))))),
          amount: Math.max(0, Math.round((parseFloat(s.amount || 0) || 0) * 100) / 100),
          tendered: Math.max(0, Math.round((parseFloat(s.tendered ?? s.amount ?? 0) || 0) * 100) / 100),
          change: Math.max(0, Math.round((parseFloat(s.change || 0) || 0) * 100) / 100)
        }))
        .filter((s) => s.amount > 0)
    : [{ bucket: classifyPaymentBucket(method), method, label: defaultTitle, amount: total, tendered: total, change: 0 }];

  const serviceMode = String(rawPayload?.service_mode || orderData?.billing?.last_name || 'Sur Place').replace(/[\[\]]/g, '').trim();
  const discountAmount = Math.max(0, roundEur2(rawPayload?.discount_amount || orderData?.discount_amount || 0));
  const vatBreakdown = orderData?.vat_breakdown || computeOrderVatBreakdown(orderData?.line_items || [], serviceMode, discountAmount);

  const store = readTenantDailyZ(safeTid);
  const entry = {
    order_id: Number(orderData?.id || 0),
    date_key: getTodayDateKey(),
    created_at: new Date().toISOString(),
    total,
    discount_amount: vatBreakdown.discount_amount || discountAmount,
    comped_amount: vatBreakdown.comped_amount || 0,
    vat_breakdown: vatBreakdown,
    payment_method: method,
    payment_title: defaultTitle,
    splits,
    staff_name: String(rawPayload?.pos_staff_name || ''),
    source: String(rawPayload?.source || 'web'),
    items_count: Array.isArray(orderData?.line_items)
      ? orderData.line_items.reduce((s, li) => s + (Number(li.quantity) || 1), 0)
      : 0
  };
  store.entries = store.entries.filter((e) => Number(e.order_id) !== entry.order_id);
  store.entries.push(entry);
  if (store.entries.length > 1500) store.entries = store.entries.slice(-1500);
  store.updated_at = new Date().toISOString();
  sqliteStore.dbSetKV('daily_z', safeTid, store);
  if (tenantStates[safeTid]) tenantStates[safeTid].dailyZ = store;
  try {
    fiscalLedger.appendFiscalEvent(safeTid, 'SALE', {
      order_id: entry.order_id,
      reference: `ORD-${entry.order_id}`,
      staff_name: entry.staff_name || 'POS',
      amount_ttc: entry.total,
      amount_ht: vatBreakdown.total_ht || 0,
      amount_tva: vatBreakdown.total_tva || 0,
      vat_breakdown: vatBreakdown,
      payment: { payment_method: entry.payment_method, payment_title: entry.payment_title, splits: entry.splits },
      payload: { source: entry.source, items_count: entry.items_count, discount_amount: entry.discount_amount }
    });
  } catch (e) {}
}

// =========================================================================
// COMMANDES À TABLE (QR CODE) — ADDITIONS EN ATTENTE DE RÈGLEMENT POS
// =========================================================================
function readTenantTableBills(tenantId) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  ensureSqliteBoot();
  const parsed = sqliteStore.dbGetKV('table_bills', safeTid, null);
  return Array.isArray(parsed) ? parsed : [];
}

function writeTenantTableBills(tenantId, list) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  ensureSqliteBoot();
  sqliteStore.dbSetKV('table_bills', safeTid, Array.isArray(list) ? list : []);
}

function roundEur2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function normalizeTableBill(bill) {
  if (!bill || typeof bill !== 'object') return bill;
  const items = (Array.isArray(bill.items) ? bill.items : []).map((it, idx) => {
    const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
    const price = roundEur2(it.price ?? ((Number(it.total || 0)) / qty));
    const isComped = Boolean(it.is_comped);
    const lineTotal = isComped ? 0 : roundEur2(price * qty);
    const paidQty = Math.max(0, Math.min(qty, parseInt(it.paid_qty, 10) || 0));
    return {
      ...it,
      uid: it.uid || `it_${bill.order_id || 'x'}_${idx}`,
      quantity: qty,
      price,
      is_comped: isComped,
      total: lineTotal,
      paid_qty: paidQty
    };
  });
  bill.items = items;
  bill.subtotal = roundEur2(items.reduce((s, it) => s + Number(it.total || 0), 0));
  const dType = bill.discount_type || '';
  const dVal = Math.max(0, Number(bill.discount_value || 0));
  let dAmt = 0;
  if (dType === 'pct' && dVal > 0) dAmt = roundEur2(bill.subtotal * Math.min(100, dVal) / 100);
  else if (dType === 'eur' && dVal > 0) dAmt = roundEur2(Math.min(bill.subtotal, dVal));
  bill.discount_amount = dAmt;
  bill.total = Math.max(0, roundEur2(bill.subtotal - dAmt));
  bill.payments = Array.isArray(bill.payments) ? bill.payments : [];
  bill.paidAmount = roundEur2(bill.payments.reduce((s, p) => s + Math.max(0, Number(p.amount || 0)), 0));
  bill.remainingAmount = Math.max(0, roundEur2(bill.total - bill.paidAmount));
  if (bill.status !== 'cancelled') {
    bill.status = (bill.remainingAmount <= 0.005 && (bill.payments.length > 0 || bill.total === 0)) ? 'paid' : 'unpaid';
  }
  return bill;
}

function readTenantCancellations(tenantId) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  ensureSqliteBoot();
  const parsed = sqliteStore.dbGetKV('cancellations', safeTid, null);
  return Array.isArray(parsed) ? parsed : [];
}

function appendTenantCancellation(tenantId, entry) {
  const safeTid = sanitizeTenantId(tenantId) || 'default';
  const list = readTenantCancellations(safeTid);
  const rec = {
    id: 'can_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    tenant_id: safeTid,
    created_at: new Date().toISOString(),
    ...entry
  };
  list.unshift(rec);
  sqliteStore.dbSetKV('cancellations', safeTid, list.slice(0, 500));
  try {
    fiscalLedger.appendFiscalEvent(safeTid, 'CANCELLATION', {
      order_id: Number(rec.order_id || 0),
      reference: rec.id,
      staff_name: rec.staff_name || 'POS',
      amount_ttc: roundEur2(rec.amount || 0),
      refunded: rec.refunded !== false,
      payload: { reason: rec.reason || '', type: rec.type || 'cancellation' }
    });
  } catch (e) {}
  return rec;
}

function addTenantTableBill(tenantId, orderData, rawPayload) {
  const tableNum = asSafeStr(rawPayload?.table_number).trim();
  if (!tableNum) return;
  const isPaidOnline = Boolean(rawPayload?.set_paid || rawPayload?.stripe_payment_intent_id || orderData?.payment_status === 'paid');
  if (isPaidOnline) return;
  const list = readTenantTableBills(tenantId).map(normalizeTableBill);
  const guests = Array.isArray(rawPayload?.table_guests)
    ? rawPayload.table_guests.map((g) => asSafeStr(g).trim()).filter(Boolean).slice(0, 30)
    : [];
  const rawItems = (Array.isArray(orderData?.line_items) && orderData.line_items.length > 0)
    ? orderData.line_items
    : (Array.isArray(rawPayload?.line_items) ? rawPayload.line_items : []);
  const items = rawItems.map((li, idx) => {
    const qty = Math.max(1, parseInt(li.quantity, 10) || 1);
    const unitP = Math.max(0, roundEur2(li.price || (Number(li.total || 0) / qty)));
    const totP = Math.max(0, roundEur2(li.total || (unitP * qty)));
    return {
      uid: `it_${orderData?.id || Date.now()}_${idx}`,
      product_id: Number(li.product_id || 0),
      name: asSafeStr(li.name),
      quantity: qty,
      price: unitP,
      total: totP,
      is_comped: Boolean(orderData?.line_items && li.is_comped),
      paid_qty: 0,
      added_by: asSafeStr(li.added_by),
      details: [li.menu_tier, li.size, li.crust, li.cooking, li.menu_side, li.menu_drink, li.note].filter(Boolean)
    };
  });
  const bill = normalizeTableBill({
    id: 'tb_' + (orderData?.id || Date.now()),
    order_id: Number(orderData?.id || 0),
    table_number: tableNum,
    guests: guests.length ? guests : [String(rawPayload?.billing?.first_name || 'Table ' + tableNum)],
    items,
    total: roundEur2(parseFloat(orderData?.total || 0) || 0),
    discount_type: '',
    discount_value: 0,
    payments: [],
    status: 'unpaid',
    created_at: new Date().toISOString()
  });
  const filtered = list.filter((b) => Number(b.order_id) !== bill.order_id);
  filtered.unshift(bill);
  writeTenantTableBills(tenantId, filtered.slice(0, 200));
  emitToTenant(tenantId, 'table_bills_updated', filtered.filter((b) => b.status === 'unpaid'));
}

async function resolveTenantProductsList(req) {
  const tid = req.tenant.tenant_id;
  const sales = readTenantSales(tid);
  const counts = sales.counts || {};
  const attachSales = (arr) => (Array.isArray(arr) ? arr : []).map((p) => ({
    ...p,
    sales_count: Number(counts[String(p.id)] || 0)
  }));

  const synced = req.tenantState.syncedCatalog || readTenantCatalog(tid);
  if (synced && Array.isArray(synced.products) && synced.products.length > 0) {
    req.tenantState.syncedCatalog = synced;
    return { products: attachSales(synced.products), categories: synced.categories || [], source: 'synced' };
  }

  const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);
  if (hasWc) {
    const products = await fetchAllWooProducts(req.tenant);
    return { products: attachSales(products), categories: [], source: 'woocommerce' };
  }

  if (!Array.isArray(req.tenantState.demoCatalog) || req.tenantState.demoCatalog.length < 15) {
    req.tenantState.demoCatalog = buildDefaultDemoCatalog();
  }
  return { products: attachSales(req.tenantState.demoCatalog), categories: [], source: 'demo' };
}

function hasTenantOperatorOrLicense(req, tenant) {
  const tid = tenant?.tenant_id;
  if (!tid) return false;
  const cookies = parseCookies(req);
  const staffSess = verifySessionToken(cookies.ph_staff_session);
  if (staffSess && deviceAuth.isSessionValidForTenant(staffSess, tid) && ['manager', 'pos', 'kds'].includes(staffSess.role)) {
    return true;
  }
  const adminSess = verifySessionToken(cookies.ph_admin_session);
  if (adminSess && adminSess.role === 'super_admin') return true;
  const reqKey = String(req.headers['x-license-key'] || '').trim();
  if (reqKey && tenant.license_key && safeEqual(reqKey, tenant.license_key)) return true;
  return false;
}

function deriveOrderPaymentStatus(order, tenantState) {
  if (tenantState && tenantState.orderPaymentStatus && tenantState.orderPaymentStatus.has(Number(order.id))) {
    return tenantState.orderPaymentStatus.get(Number(order.id));
  }
  const meta = Array.isArray(order?.meta_data) ? order.meta_data : [];
  const psMeta = meta.find((m) => m && m.key === '_payment_status');
  if (psMeta && psMeta.value) return String(psMeta.value);
  if (order?.date_paid || order?.set_paid === true) return 'paid';
  const pm = String(order?.payment_method || '').toLowerCase();
  if (pm === 'stripe' || pm === 'card' || pm === 'kiosk_nfc' || pm === 'ticket_resto' || pm === 'mixed') return 'paid';
  return 'unpaid';
}

function deriveOrderChannel(order) {
  const meta = Array.isArray(order?.meta_data) ? order.meta_data : [];
  const tMeta = meta.find((m) => m && (m.key === '_table_number' || m.key === 'Table'));
  if (order?.table_number || tMeta?.value) {
    const num = String(order.table_number || tMeta.value).replace(/^TABLE\s*/i, '').trim();
    if (num) return `Table ${num}`;
  }
  const srcMeta = meta.find((m) => m && m.key === '_order_source');
  if (srcMeta && srcMeta.value) return String(srcMeta.value);
  const first = String(order?.billing?.first_name || '').toLowerCase();
  const note = String(order?.customer_note || '').toLowerCase();
  if (first.includes('borne') || note.includes('borne')) return 'Borne';
  if (note.includes('pos') || first.includes('pos')) return 'POS';
  if (note.includes('app mobile')) return 'App';
  return 'Web';
}

function isRequestVerifiedPosOperator(req, tenant) {
  const tid = tenant?.tenant_id;
  if (!tid) return false;
  const cookies = parseCookies(req);
  const staffSess = verifySessionToken(cookies.ph_staff_session);
  if (staffSess && deviceAuth.isSessionValidForTenant(staffSess, tid) && ['manager', 'pos'].includes(staffSess.role)) {
    if (!isOriginSafeForCookieMutation(req)) return false;
    return true;
  }
  const adminSess = verifySessionToken(cookies.ph_admin_session);
  if (adminSess && adminSess.role === 'super_admin') {
    if (!isOriginSafeForCookieMutation(req)) return false;
    return true;
  }
  const reqKey = String(req.headers['x-license-key'] || '').trim();
  if (reqKey && tenant.license_key && safeEqual(reqKey, tenant.license_key)) return true;
  return false;
}

// ======================== SOCKET.IO ISOLÉ PAR TENANT & MODULE ========================
io.on('connection', (socket) => {
  const reqTenant = String(socket.handshake.query?.tenant || socket.handshake.auth?.tenant || 'default').trim() || 'default';
  const reqModule = String(socket.handshake.query?.module || socket.handshake.auth?.module || '').trim();
  const tenant = readTenants().find((t) => t.tenant_id === reqTenant);
  const check = checkTenantLicense(tenant);

  if (!check.ok) {
    socket.emit('license_blocked', { reason: check.reason, message: check.message, tenant_id: reqTenant });
    return;
  }

  const modCheck = checkTenantModule(tenant, reqModule);
  if (!modCheck.ok) {
    socket.emit('module_disabled', { code: 'MODULE_DISABLED', module: modCheck.module, message: modCheck.message, tenant_id: reqTenant });
    return;
  }

  if (tenant.max_screens > 0 && getConnectedScreenCount(tenant.tenant_id) >= tenant.max_screens) {
    socket.emit('module_disabled', {
      code: 'MAX_SCREENS_REACHED',
      module: reqModule,
      message: `Limite de ${tenant.max_screens} écran(s) simultané(s) atteinte pour cette licence.`
    });
    return;
  }

  touchTenantLastSeen(tenant.tenant_id);
  const sockCookies = parseCookies({ headers: { cookie: socket.request?.headers?.cookie || '' } });
  const sockStaff = verifySessionToken(sockCookies.ph_staff_session);
  const sockAdmin = verifySessionToken(sockCookies.ph_admin_session);
  const sockKey = String(socket.handshake.auth?.license_key || '').trim();
  const isDemoTenant = (tenant.environment || (tenant.tenant_id === 'default' ? 'demo' : 'production')) === 'demo';
  const isOperator = Boolean(
    (sockStaff && deviceAuth.isSessionValidForTenant(sockStaff, tenant.tenant_id) && ['manager', 'pos', 'kds'].includes(sockStaff.role))
    || (sockAdmin && sockAdmin.role === 'super_admin')
    || (sockKey && tenant.license_key && safeEqual(sockKey, tenant.license_key))
    || isDemoTenant
  );

  socket.data.tenantId = tenant.tenant_id;
  socket.data.appModule = reqModule;
  socket.data.isOperator = isOperator;
  socket.join(`tenant:${tenant.tenant_id}:public`);
  if (isOperator) {
    socket.join(`tenant:${tenant.tenant_id}:ops`);
  }

  socket.on('join_tenant', (payload) => {
    const requested = String(payload?.tenant || payload?.tenant_id || socket.data.tenantId || 'default').trim() || 'default';
    // Anti-IDOR Socket.io : interdire de basculer vers un autre tenant sans clé de licence valide de ce tenant
    if (socket.data.tenantId && requested !== socket.data.tenantId) {
      const target = readTenants().find((t) => t.tenant_id === requested);
      const providedKey = String(payload?.license_key || '').trim();
      if (!target || !providedKey || !safeEqual(providedKey, target.license_key)) {
        socket.emit('auth_error', { error: 'Accès interdit à un autre tenant.' });
        return;
      }
      const lCheck = checkTenantLicense(target);
      if (!lCheck.ok) return;
      socket.leave(`tenant:${socket.data.tenantId}:public`);
      socket.leave(`tenant:${socket.data.tenantId}:ops`);
      socket.data.tenantId = target.tenant_id;
      socket.data.isOperator = true;
      socket.join(`tenant:${target.tenant_id}:public`);
      socket.join(`tenant:${target.tenant_id}:ops`);
      touchTenantLastSeen(target.tenant_id);
    } else if (socket.data.tenantId && requested === socket.data.tenantId) {
      socket.join(`tenant:${requested}:public`);
    }
  });

  socket.on('kds_stage_change', async (raw) => {
    if (!socket.data.isOperator) {
      socket.emit('auth_error', { error: 'Authentification opérateur requise pour modifier l\'état cuisine.' });
      return;
    }
    const id = raw && typeof raw === 'object' ? raw.id : null;
    const stage = asSafeStr(raw && typeof raw === 'object' ? raw.stage : '').trim().toLowerCase();
    if (!id || !['prep', 'oven', 'ready', 'completed', 'awaiting_payment', 'cancelled'].includes(stage)) {
      return;
    }
    const activeTenant = readTenants().find((t) => t.tenant_id === socket.data.tenantId);
    const lCheck = checkTenantLicense(activeTenant);
    if (!lCheck.ok) {
      socket.emit('license_blocked', { reason: lCheck.reason, message: lCheck.message });
      return;
    }
    const mCheck = checkTenantModule(activeTenant, socket.data.appModule);
    if (!mCheck.ok) {
      socket.emit('module_disabled', { code: 'MODULE_DISABLED', module: mCheck.module, message: mCheck.message });
      return;
    }
    touchTenantLastSeen(activeTenant.tenant_id);
    await transitionOrderStage(activeTenant, id, stage);
  });

  // =========================================================================
  // PANIER PARTAGÉ EN TEMPS RÉEL PAR TABLE (ROOM: table:<tenant_id>:<table_num>)
  // =========================================================================
  function getTableStateObj(tenantId, rawTable) {
    const tNum = asSafeStr(rawTable).trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16);
    if (!tNum) return null;
    const st = tenantStates[tenantId];
    if (!st) return null;
    if (!st.tableCarts) st.tableCarts = new Map();
    if (!st.tableCarts.has(tNum)) {
      if (st.tableCarts.size >= 200) return null;
      st.tableCarts.set(tNum, { table: tNum, participants: new Map(), items: [] });
    }
    return { tNum, room: `table:${tenantId}:${tNum}`, state: st.tableCarts.get(tNum) };
  }

  function broadcastTableCart(tenantId, tNum) {
    const ctx = getTableStateObj(tenantId, tNum);
    if (!ctx) return;
    const participants = Array.from(ctx.state.participants.values());
    const total = Math.round(ctx.state.items.reduce((s, i) => s + (Math.max(0, Number(i.price || 0)) * Math.max(1, Number(i.qty || 1))), 0) * 100) / 100;
    io.to(ctx.room).emit('table_cart_synced', {
      table: ctx.tNum,
      participants,
      items: ctx.state.items,
      total
    });
  }

  socket.on('table_join', (payload) => {
    const ctx = getTableStateObj(socket.data.tenantId, payload?.table);
    if (!ctx) return;
    const firstName = asSafeStr(payload?.firstName).trim().slice(0, 40) || 'Convive';
    const lastName = asSafeStr(payload?.lastName).trim().slice(0, 40);
    const fullName = [firstName, lastName].filter(Boolean).join(' ');
    if (socket.data.joinedTable && socket.data.joinedTable !== ctx.tNum) {
      const prev = getTableStateObj(socket.data.tenantId, socket.data.joinedTable);
      if (prev) {
        socket.leave(prev.room);
        prev.state.participants.delete(socket.id);
        broadcastTableCart(socket.data.tenantId, prev.tNum);
      }
    }
    socket.join(ctx.room);
    socket.data.joinedTable = ctx.tNum;
    socket.data.guestName = fullName;
    ctx.state.participants.set(socket.id, { socketId: socket.id, firstName, lastName, fullName, joinedAt: Date.now() });
    broadcastTableCart(socket.data.tenantId, ctx.tNum);
  });

  socket.on('table_cart_add', (payload) => {
    const targetTable = asSafeStr(payload?.table || socket.data.joinedTable).trim();
    if (!socket.data.joinedTable || (targetTable && targetTable !== socket.data.joinedTable)) return;
    const ctx = getTableStateObj(socket.data.tenantId, socket.data.joinedTable);
    if (!ctx || !payload?.item || typeof payload.item !== 'object' || ctx.state.items.length >= 100) return;
    const safePrice = Math.max(0, Math.round((Number(payload.item.price) || 0) * 100) / 100);
    const safeQty = Math.max(1, Math.min(50, parseInt(payload.item.qty, 10) || 1));
    const item = { ...payload.item, price: safePrice, qty: safeQty };
    const addedBy = asSafeStr(payload.addedBy || item.addedBy || socket.data.guestName || 'Convive').trim().slice(0, 80);
    item.addedBy = addedBy;
    item.uid = asSafeStr(item.uid || ('t_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6))).slice(0, 64);
    const existing = ctx.state.items.find((x) => x.uid === item.uid && x.addedBy === addedBy && !item.bundleId);
    if (existing) {
      existing.qty = Math.min(50, existing.qty + item.qty);
    } else {
      ctx.state.items.push(item);
    }
    broadcastTableCart(socket.data.tenantId, ctx.tNum);
  });

  socket.on('table_cart_update', (payload) => {
    const targetTable = asSafeStr(payload?.table || socket.data.joinedTable).trim();
    if (!socket.data.joinedTable || (targetTable && targetTable !== socket.data.joinedTable)) return;
    const ctx = getTableStateObj(socket.data.tenantId, socket.data.joinedTable);
    if (!ctx || !payload?.uid) return;
    const idx = ctx.state.items.findIndex((x) => x.uid === payload.uid);
    if (idx === -1) return;
    const it = ctx.state.items[idx];
    const nextQty = payload.qty !== undefined ? Number(payload.qty) : (Number(it.qty || 1) + Number(payload.delta || 0));
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      if (it.bundleId) ctx.state.items = ctx.state.items.filter((x) => x.bundleId !== it.bundleId);
      else ctx.state.items.splice(idx, 1);
    } else {
      it.qty = Math.min(50, Math.floor(nextQty));
    }
    broadcastTableCart(socket.data.tenantId, ctx.tNum);
  });

  socket.on('table_cart_remove', (payload) => {
    const targetTable = asSafeStr(payload?.table || socket.data.joinedTable).trim();
    if (!socket.data.joinedTable || (targetTable && targetTable !== socket.data.joinedTable)) return;
    const ctx = getTableStateObj(socket.data.tenantId, socket.data.joinedTable);
    if (!ctx || !payload?.uid) return;
    const target = ctx.state.items.find((x) => x.uid === payload.uid);
    if (target && target.bundleId) {
      ctx.state.items = ctx.state.items.filter((x) => x.bundleId !== target.bundleId);
    } else {
      ctx.state.items = ctx.state.items.filter((x) => x.uid !== payload.uid);
    }
    broadcastTableCart(socket.data.tenantId, ctx.tNum);
  });

  socket.on('table_order_submit', (payload) => {
    const targetTable = asSafeStr(payload?.table || socket.data.joinedTable).trim();
    if (!socket.data.joinedTable || (targetTable && targetTable !== socket.data.joinedTable)) return;
    const ctx = getTableStateObj(socket.data.tenantId, socket.data.joinedTable);
    if (!ctx) return;
    ctx.state.items = [];
    broadcastTableCart(socket.data.tenantId, ctx.tNum);
    io.to(ctx.room).emit('table_order_submitted', {
      table: ctx.tNum,
      order_id: payload?.order_id || '',
      submittedBy: socket.data.guestName || 'Un convive'
    });
  });

  socket.on('kiosk_help_request', (payload) => {
    const tid = socket.data.tenantId;
    if (!tid) return;
    const deviceLabel = asSafeStr(payload?.device || 'Borne Salle').trim().slice(0, 40) || 'Borne Salle';
    io.to(`tenant:${tid}:ops`).emit('kiosk:help', {
      device: deviceLabel,
      at: new Date().toISOString()
    });
  });

  socket.on('disconnect', () => {
    if (socket.data.joinedTable && socket.data.tenantId) {
      const ctx = getTableStateObj(socket.data.tenantId, socket.data.joinedTable);
      if (ctx) {
        ctx.state.participants.delete(socket.id);
        broadcastTableCart(socket.data.tenantId, ctx.tNum);
      }
    }
  });
});

// Fallback HTTP pour alerte "Besoin d'aide ?" depuis une borne tactile vers la caisse POS
app.post('/api/kiosk/help', publicOrderLimiter, (req, res) => {
  const tid = req.tenant?.tenant_id;
  if (!tid) return res.status(400).json({ error: 'Tenant manquant' });
  const deviceLabel = asSafeStr(req.body?.device || 'Borne Salle').trim().slice(0, 40) || 'Borne Salle';
  io.to(`tenant:${tid}:ops`).emit('kiosk:help', {
    device: deviceLabel,
    at: new Date().toISOString()
  });
  res.json({ ok: true, tenant: tid, device: deviceLabel });
});

// ============================================================================
// V11.0-core — ROUTES MODULAIRES (SaaS, Revendeurs, Grand Cockpit, Santé & Backups)
// ============================================================================
registerModularRoutes(app, {
  saasBilling,
  resellerPortal,
  sqliteStore,
  backupManager,
  watchdog,
  fiscalLedger,
  deviceAuth,
  tenantCrm,
  StripeLib,
  webpush,
  VAPID_PUBLIC_KEY,
  DEFAULT_MODULES,
  ALLOWED_PLANS,
  createRateLimiter,
  requireAdminSecret,
  requireTenantOperator,
  requireValidLicense,
  publicSignupLimiter,
  publicOrderLimiter,
  pinAuthLimiter,
  promoValidateLimiter,
  loyaltyLookupLimiter,
  pushSubscribeLimiter,
  signSessionToken,
  verifySessionToken,
  parseCookies,
  setHttpOnlySessionCookie,
  safeEqual,
  asSafeStr,
  csvSafeCell,
  safeDateSlug,
  sanitizeTenantId,
  normalizeModules,
  validatePublicHttpUrl,
  ensureSqliteBoot,
  getPublicBaseUrl,
  readTenants,
  writeTenants,
  normalizeTenantRecord,
  extendTenantExpiry,
  maskTenantForAdmin,
  checkTenantLicense,
  checkTenantModule,
  getTenantState,
  buildDefaultTrialSettings,
  buildDefaultDemoCatalog,
  generateAutoTenantId,
  generateLicenseKey,
  readSaasLeads,
  writeSaasLeads,
  sendWelcomeTrialEmail,
  readTenantConfig,
  writeTenantConfig,
  readTenantTheme,
  writeTenantTheme,
  readTenantPayments,
  writeTenantPayments,
  resolveTenantProductsList,
  resolveWooProductId,
  evaluatePromosForTenant,
  readTenantLoyalty,
  normalizePhone,
  isRequestVerifiedPosOperator,
  getTodayDateKey,
  roundEur2,
  readTenantDailyZ,
  recordTenantDailyZEntry,
  readTenantZClosures,
  readTenantCancellations,
  appendTenantCancellation,
  readTenantCatalog,
  writeTenantCatalog,
  readTenantSales,
  readTenantTableBills,
  writeTenantTableBills,
  normalizeTableBill,
  getOrderRuntimeMeta,
  syncOrderRuntimeToDb,
  readTenantRecipes,
  writeTenantRecipes,
  normalizeRecipeEntry,
  normalizeText,
  getConnectedScreenCount,
  readTenantService,
  writeTenantService,
  computeAvailableSlots,
  hasTenantOperatorOrLicense,
  licenseVerifyLimiter,
  trackOrderLimiter,
  withTenantLock,
  deriveOrderPaymentStatus,
  deriveOrderChannel,
  deriveOrderLifecycleStatus,
  computeOrderVatBreakdown,
  computeOrderItemsDiff,
  computeDynamicEta,
  extractKdsOptionsFromItem,
  normalizeOrderLineItems,
  resolveOrderStage,
  transitionOrderStage,
  printOrderEscPos,
  isItemSkipOven,
  isOrderAllSkipOven,
  fetchAllWooProducts,
  readTenantPromos,
  writeTenantPromos,
  writeTenantLoyalty,
  addTenantTableBill,
  recordTenantOrderSales,
  emitToTenant,
  tenantStates,
  io,
  getSmtpConfig,
  createSmtpTransporter
});

// Page 404 personnalisée (JSON pour /api/*, HTML dédié pour les pages)
app.use((req, res) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/admin/')) {
    return res.status(404).json({ error: 'Ressource introuvable.' });
  }
  const notFoundFile = path.join(__dirname, 'public', '404.html');
  if (fs.existsSync(notFoundFile)) {
    return res.status(404).sendFile(notFoundFile);
  }
  return res.status(404).send('Page introuvable.');
});

// Crash reporting global + alerte watchdog
process.on('unhandledRejection', (reason) => {
  console.error('[CRASH-GUARD] UnhandledRejection:', reason instanceof Error ? reason.stack : String(reason));
});
process.on('uncaughtException', (err) => {
  console.error('[CRASH-GUARD] UncaughtException:', err && err.stack ? err.stack : String(err));
  try {
    sqliteStore.dbAppendHealthEvent('crash', 'error', String(err?.message || err).slice(0, 300));
  } catch (_) {}
});

const BIND_HOST = String(process.env.BIND_HOST || '0.0.0.0').trim();
server.listen(process.env.PORT, BIND_HOST, () => {
  ensureSqliteBoot();
  backupManager.scheduleDailyBackups();
  watchdog.startWatchdog({
    getTenants: readTenants,
    writeTenants,
    getTenantStates: () => tenantStates,
    createSmtpTransporter,
    smtpFrom: getSmtpConfig().from,
    evaluateLicenseLifecycle: saasBilling.evaluateLicenseLifecycle
  });
  console.log(`Serveur SaaS Multi-Tenant Pro Pizza Hub OS v11.2-hardened actif sur ${BIND_HOST}:${process.env.PORT} (SQLite WAL + Fiscal SHA-256 + Zero-Trust)`);
});
