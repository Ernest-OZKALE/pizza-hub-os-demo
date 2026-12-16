'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-zt-sec-'));
const sqliteStore = require('../db/sqlite-store');
sqliteStore.getDb(path.join(tmpDir, 'zt.db'));
const deviceAuth = require('../services/device-auth');

test('Zero-Trust Security — Pairing codes, Anti-Privilege-Escalation, Driver PIN, Cross-Tenant Isolation & Instant Revocation', () => {
  const tidA = 'resto-alpha';
  const tidB = 'resto-beta';

  // 1. Génération code 6 chiffres POS + usage unique
  const posPair = deviceAuth.createPairingCode(tidA, { role: 'pos', label: 'Caisse 1' });
  assert.match(posPair.code, /^\d{6}$/);
  assert.ok(posPair.token.length >= 32);

  // Impossible d'utiliser le code du tenant A sur le tenant B
  assert.equal(deviceAuth.consumePairingCredential(tidB, { code: posPair.code, expectedRole: 'pos' }), null);

  // Consommation valide sur tenant A (usage unique : 2e essai refusé)
  const usedPos = deviceAuth.consumePairingCredential(tidA, { code: posPair.code, expectedRole: 'pos' });
  assert.equal(usedPos.role, 'pos');
  assert.equal(deviceAuth.consumePairingCredential(tidA, { code: posPair.code, expectedRole: 'pos' }), null);

  // 2. Anti-escalade de privilèges : un code 'driver' NE PEUT JAMAIS appairer un POS ou un KDS
  const drvPair = deviceAuth.createPairingCode(tidA, { role: 'driver', label: 'Scooter 1' });
  assert.equal(deviceAuth.consumePairingCredential(tidA, { code: drvPair.code, expectedRole: 'pos' }), null);
  assert.equal(deviceAuth.consumePairingCredential(tidA, { code: drvPair.code, expectedRole: 'kds' }), null);
  // Mais il reste valide pour le rôle 'driver'
  const usedDrv = deviceAuth.consumePairingCredential(tidA, { code: drvPair.code, expectedRole: 'driver' });
  assert.equal(usedDrv.role, 'driver');

  // 3. Code PIN Livreur dédié (4-6 chiffres scrypt, jamais la clé maître)
  assert.throws(() => deviceAuth.setDriverPin(tidA, '12'), /4 et 6 chiffres/);
  const pinSet = deviceAuth.setDriverPin(tidA, '4829');
  assert.equal(pinSet.configured, true);
  assert.equal(deviceAuth.verifyDriverPin(tidA, '0000'), null);
  assert.equal(deviceAuth.verifyDriverPin(tidB, '4829'), null);
  const pinOk = deviceAuth.verifyDriverPin(tidA, '4829');
  assert.equal(pinOk.role, 'driver');

  // 4. Isolation sessions par tenant + Révocation ciblée livreurs vs globale
  const posClaims = deviceAuth.buildDeviceSessionClaims(tidA, { role: 'pos', name: 'Caisse' });
  const drvClaims = deviceAuth.buildDeviceSessionClaims(tidA, { role: 'driver', name: 'Mehdi' });

  assert.equal(deviceAuth.isSessionValidForTenant(posClaims, tidA), true);
  assert.equal(deviceAuth.isSessionValidForTenant(posClaims, tidB), false);
  assert.equal(deviceAuth.isSessionValidForTenant(drvClaims, tidA), true);
  assert.equal(deviceAuth.isSessionValidForTenant(drvClaims, tidB), false);

  // Révoquer uniquement les livreurs -> POS reste connecté, Livreur est éjecté immédiatement
  deviceAuth.revokeDeviceSessions(tidA, 'driver');
  assert.equal(deviceAuth.isSessionValidForTenant(drvClaims, tidA), false);
  assert.equal(deviceAuth.isSessionValidForTenant(posClaims, tidA), true);

  // Révoquer tous les appareils -> POS est aussi éjecté immédiatement
  deviceAuth.revokeDeviceSessions(tidA, 'all');
  assert.equal(deviceAuth.isSessionValidForTenant(posClaims, tidA), false);
});
