'use strict';

function registerHealthBackupRoutes(app, deps) {
  const {
    sqliteStore,
    backupManager,
    watchdog,
    requireAdminSecret,
    readTenants,
    tenantStates,
    getSmtpConfig,
    createSmtpTransporter
  } = deps;

  app.get('/admin/health/overview', requireAdminSecret, (req, res) => {
    res.json(watchdog.collectSystemHealth({ tenants: readTenants(), tenantStates }));
  });

  app.post('/admin/alerts/test', requireAdminSecret, async (req, res) => {
    const result = await watchdog.sendAlert({
      tenantId: 'system',
      level: 'info',
      code: 'MANUAL_TEST',
      title: 'Test Monitoring Pizza Hub OS v11',
      message: 'Vérification manuelle de la chaîne d\'alertes depuis le Cockpit Super-Admin.',
      force: true,
      createSmtpTransporter,
      smtpFrom: getSmtpConfig().from
    });
    res.json(result);
  });

  app.get('/admin/db/status', requireAdminSecret, (req, res) => {
    res.json({
      sqlite: sqliteStore.dbQuickCheck(),
      backups: backupManager.listBackups().slice(0, 15)
    });
  });

  app.get('/admin/backups', requireAdminSecret, (req, res) => {
    res.json({ backups: backupManager.listBackups() });
  });

  app.post('/admin/backups/run', requireAdminSecret, (req, res) => {
    try {
      const result = backupManager.runEncryptedBackup();
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = { registerHealthBackupRoutes };
