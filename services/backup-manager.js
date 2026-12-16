'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('../db/sqlite-store');

const DEFAULT_BACKUP_DIR = path.join(__dirname, '..', 'backups');
const RETENTION_DAYS = 30;
let _dailyTimer = null;

function resolveEncryptionKey(secretOverride = '') {
  const raw = String(secretOverride || process.env.BACKUP_ENCRYPTION_KEY || process.env.ADMIN_SECRET || 'pizza-hub-v10-default-backup-secret');
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

function ensureBackupDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function encryptBufferAes256Gcm(plainBuf, keyBuf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv, { authTagLength: 16 });
  const enc = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Format: Magic(4B "PHB1") + IV(12B) + Tag(16B) + Ciphertext
  return Buffer.concat([Buffer.from('PHB1', 'ascii'), iv, tag, enc]);
}

function decryptBufferAes256Gcm(encBuf, keyBuf) {
  if (!Buffer.isBuffer(encBuf) || encBuf.length < 33) {
    throw new Error('Archive backup invalide ou corrompue.');
  }
  const magic = encBuf.subarray(0, 4).toString('ascii');
  if (magic !== 'PHB1') {
    throw new Error('Signature de backup inconnue.');
  }
  const iv = encBuf.subarray(4, 16);
  const tag = encBuf.subarray(16, 32);
  const data = encBuf.subarray(32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

function runEncryptedBackup(options = {}) {
  const backupDir = options.backupDir || DEFAULT_BACKUP_DIR;
  ensureBackupDir(backupDir);
  const db = store.getDb(options.dbPath || null);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const tmpSqlite = path.join(backupDir, `tmp-${stamp}-${crypto.randomBytes(3).toString('hex')}.db`);
  const encFile = path.join(backupDir, `pizzahub-${stamp}.db.enc`);

  try {
    // Consistent hot online backup via SQLite VACUUM INTO (WAL-safe)
    const escapedTmp = tmpSqlite.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedTmp}'`);
    const rawBuf = fs.readFileSync(tmpSqlite);
    const keyBuf = resolveEncryptionKey(options.secret);
    const encrypted = encryptBufferAes256Gcm(rawBuf, keyBuf);
    fs.writeFileSync(encFile, encrypted);
    const sha256 = crypto.createHash('sha256').update(encrypted).digest('hex');

    // Prune backups older than RETENTION_DAYS
    const cutoff = Date.now() - RETENTION_DAYS * 86400000;
    let pruned = 0;
    for (const f of fs.readdirSync(backupDir)) {
      if (!f.endsWith('.db.enc')) continue;
      const fp = path.join(backupDir, f);
      const st = fs.statSync(fp);
      if (st.mtimeMs < cutoff) {
        try { fs.unlinkSync(fp); pruned++; } catch (e) {}
      }
    }

    return {
      ok: true,
      file: path.basename(encFile),
      full_path: encFile,
      size_bytes: encrypted.length,
      size_kb: Math.round(encrypted.length / 102.4) / 10,
      sha256,
      pruned,
      created_at: new Date().toISOString()
    };
  } finally {
    if (fs.existsSync(tmpSqlite)) {
      try { fs.unlinkSync(tmpSqlite); } catch (e) {}
    }
  }
}

function decryptBackupToFile(encPath, outPath, secretOverride = '') {
  const keyBuf = resolveEncryptionKey(secretOverride);
  const encBuf = fs.readFileSync(encPath);
  const plainBuf = decryptBufferAes256Gcm(encBuf, keyBuf);
  ensureBackupDir(path.dirname(outPath));
  fs.writeFileSync(outPath, plainBuf);
  return { ok: true, out_path: outPath, size_bytes: plainBuf.length };
}

function listBackups(backupDir = DEFAULT_BACKUP_DIR) {
  if (!fs.existsSync(backupDir)) return [];
  return fs.readdirSync(backupDir)
    .filter((f) => f.endsWith('.db.enc'))
    .map((f) => {
      const fp = path.join(backupDir, f);
      const st = fs.statSync(fp);
      return {
        file: f,
        size_kb: Math.round(st.size / 102.4) / 10,
        created_at: st.mtime.toISOString(),
        age_hours: Math.round(((Date.now() - st.mtimeMs) / 3600000) * 10) / 10
      };
    })
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

function scheduleDailyBackups(backupDir = DEFAULT_BACKUP_DIR) {
  if (_dailyTimer) return;
  // Run immediately if no backup exists in the last 23h
  try {
    const existing = listBackups(backupDir);
    if (existing.length === 0 || existing[0].age_hours >= 23) {
      const res = runEncryptedBackup({ backupDir });
      console.log(`🔒 [Backup] Snapshot SQLite chiffré créé : ${res.file} (${res.size_kb} Ko)`);
    }
  } catch (e) {
    console.error('[Backup] Échec snapshot initial:', e.message);
  }
  _dailyTimer = setInterval(() => {
    try {
      const res = runEncryptedBackup({ backupDir });
      console.log(`🔒 [Backup] Snapshot quotidien chiffré créé : ${res.file} (${res.size_kb} Ko)`);
    } catch (e) {
      console.error('[Backup] Échec snapshot quotidien:', e.message);
    }
  }, 24 * 3600 * 1000);
  if (_dailyTimer.unref) _dailyTimer.unref();
}

module.exports = {
  runEncryptedBackup,
  decryptBackupToFile,
  listBackups,
  scheduleDailyBackups,
  encryptBufferAes256Gcm,
  decryptBufferAes256Gcm
};
