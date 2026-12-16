'use strict';

const { execSync } = require('child_process');
const store = require('../db/sqlite-store');
const backupManager = require('./backup-manager');

const COOLDOWN_MS = 30 * 60 * 1000;
const lastAlertSent = new Map();
let _watchdogTimer = null;

async function sendAlert(opts = {}) {
  const tenantId = String(opts.tenantId || 'system');
  const level = String(opts.level || 'warn');
  const code = String(opts.code || 'ALERT');
  const title = String(opts.title || code);
  const message = String(opts.message || '');
  const force = Boolean(opts.force);

  const key = `${tenantId}:${code}`;
  const now = Date.now();
  if (!force && lastAlertSent.has(key) && (now - lastAlertSent.get(key)) < COOLDOWN_MS) {
    return { sent: false, throttled: true };
  }
  lastAlertSent.set(key, now);

  try {
    store.dbAppendHealthEvent(tenantId, level, code, `${title} — ${message}`, opts.meta || {});
  } catch (e) {}

  const channels = [];
  const discordUrl = String(process.env.ALERT_DISCORD_WEBHOOK_URL || '').trim();
  const tgToken = String(process.env.ALERT_TELEGRAM_BOT_TOKEN || '').trim();
  const tgChat = String(process.env.ALERT_TELEGRAM_CHAT_ID || '').trim();
  const emailTo = String(process.env.ALERT_EMAIL_TO || process.env.SMTP_USER || '').trim();

  if (discordUrl) {
    try {
      await fetch(discordUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: `**[Pizza Hub OS • ${level.toUpperCase()}]** \`${tenantId}\` — **${title}**\n${message}`
        }),
        signal: AbortSignal.timeout(4000)
      });
      channels.push('discord');
    } catch (e) {}
  }

  if (tgToken && tgChat) {
    try {
      await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChat,
          text: `[Pizza Hub OS • ${level.toUpperCase()}] (${tenantId}) ${title}\n${message}`
        }),
        signal: AbortSignal.timeout(4000)
      });
      channels.push('telegram');
    } catch (e) {}
  }

  if (emailTo && opts.createSmtpTransporter) {
    try {
      const transporter = opts.createSmtpTransporter();
      if (transporter) {
        await transporter.sendMail({
          from: opts.smtpFrom || emailTo,
          to: emailTo,
          subject: `[Pizza Hub OS ${level.toUpperCase()}] ${title} (${tenantId})`,
          text: `Tenant: ${tenantId}\nCode: ${code}\nMessage: ${message}\nDate: ${new Date().toISOString()}`
        });
        channels.push('email');
      }
    } catch (e) {}
  }

  return { sent: true, channels };
}

function readDiskUsagePct() {
  try {
    if (process.platform === 'win32') return null;
    const out = execSync('df -P / | tail -1', { encoding: 'utf8', timeout: 2000 }).trim();
    const parts = out.split(/\s+/);
    const pct = parseInt(String(parts[4] || '').replace('%', ''), 10);
    return Number.isFinite(pct) ? pct : null;
  } catch (e) {
    return null;
  }
}

function collectSystemHealth({ tenants = [], tenantStates = {} } = {}) {
  const sqlite = store.dbQuickCheck();
  const backups = backupManager.listBackups();
  const latestBackup = backups[0] || null;
  const diskPct = readDiskUsagePct();

  const wcIssues = [];
  for (const t of tenants) {
    const st = tenantStates[t.tenant_id];
    if (st && st.lastWcSyncError) {
      wcIssues.push({
        tenant_id: t.tenant_id,
        name: t.name,
        ...st.lastWcSyncError
      });
    }
  }

  const backupStale = !latestBackup || latestBackup.age_hours > 26;
  const diskCritical = diskPct !== null && diskPct >= 85;
  const overallOk = Boolean(sqlite.ok && !diskCritical && wcIssues.length === 0);

  return {
    ok: overallOk,
    checked_at: new Date().toISOString(),
    uptime_sec: Math.round(process.uptime()),
    memory_mb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    disk_usage_pct: diskPct,
    disk_critical: diskCritical,
    sqlite,
    latest_backup: latestBackup,
    backup_stale: backupStale,
    backups_count: backups.length,
    wc_issues: wcIssues,
    recent_events: store.dbListHealthEvents(30),
    alert_channels_configured: {
      discord: Boolean(process.env.ALERT_DISCORD_WEBHOOK_URL),
      telegram: Boolean(process.env.ALERT_TELEGRAM_BOT_TOKEN && process.env.ALERT_TELEGRAM_CHAT_ID),
      email: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
    }
  };
}

function startWatchdog({ getTenants, writeTenants, getTenantStates, createSmtpTransporter, smtpFrom, evaluateLicenseLifecycle }) {
  if (_watchdogTimer) return;
  let lastLifecycleRunMs = 0;
  const runTick = async () => {
    try {
      const tenants = getTenants ? getTenants() : [];
      const tenantStates = getTenantStates ? getTenantStates() : {};
      const health = collectSystemHealth({ tenants, tenantStates });

      if (!health.sqlite.ok) {
        await sendAlert({
          tenantId: 'system', level: 'critical', code: 'SQLITE_CHECK_FAIL',
          title: 'Intégrité SQLite en échec',
          message: 'PRAGMA quick_check a détecté une anomalie sur pizzahub.db.',
          createSmtpTransporter, smtpFrom
        });
      }
      if (health.disk_critical) {
        await sendAlert({
          tenantId: 'system', level: 'critical', code: 'DISK_FULL',
          title: `Espace disque VPS critique (${health.disk_usage_pct} %)`,
          message: 'Libérez de l\'espace sur le serveur avant saturation SQLite/backups.',
          createSmtpTransporter, smtpFrom
        });
      }
      for (const issue of health.wc_issues) {
        await sendAlert({
          tenantId: issue.tenant_id, level: 'error', code: `WC_SYNC_${issue.code || 500}`,
          title: `Erreur sync WooCommerce (${issue.code || 'API'}) sur ${issue.name}`,
          message: `${issue.message} (Commande #${issue.order_id || '?'}) — Vérifiez que les clés REST WooCommerce ont bien les droits Lecture/Écriture.`,
          createSmtpTransporter, smtpFrom
        });
      }

      // Cycle de vie licences & relances J-3 / J0 (1 fois par heure)
      if (typeof evaluateLicenseLifecycle === 'function' && (Date.now() - lastLifecycleRunMs) >= 60 * 60 * 1000) {
        lastLifecycleRunMs = Date.now();
        await evaluateLicenseLifecycle({
          readTenants: getTenants,
          writeTenants,
          sendEmail: async ({ to, subject, text }) => {
            if (!createSmtpTransporter || !to) return;
            const tr = createSmtpTransporter();
            if (!tr) return;
            await tr.sendMail({ from: smtpFrom || to, to, subject, text });
          },
          sendAdminAlert: (opts) => sendAlert({ ...opts, createSmtpTransporter, smtpFrom })
        });
      }
    } catch (e) {}
  };

  _watchdogTimer = setInterval(runTick, 5 * 60 * 1000);
  if (_watchdogTimer.unref) _watchdogTimer.unref();
}

module.exports = {
  sendAlert,
  collectSystemHealth,
  startWatchdog
};
