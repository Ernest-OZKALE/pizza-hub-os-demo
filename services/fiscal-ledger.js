'use strict';

const crypto = require('crypto');
const store = require('../db/sqlite-store');

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function computeCanonicalFiscalHash(fields) {
  const canonical = [
    String(fields.tenant_id || 'default'),
    String(fields.seq_num || 0),
    String(fields.event_type || ''),
    String(fields.created_at || ''),
    String(fields.order_id || 0),
    String(fields.reference || ''),
    round2(fields.amount_ttc).toFixed(2),
    round2(fields.amount_ht).toFixed(2),
    round2(fields.amount_tva).toFixed(2),
    round2(fields.grand_total_ttc).toFixed(2),
    String(fields.vat_json || '{}'),
    String(fields.prev_hash || 'GENESIS')
  ].join('|');
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function appendFiscalEvent(tenantId, eventType, data = {}) {
  const tid = String(tenantId || 'default');
  const db = store.getDb();
  const type = String(eventType || 'SALE').toUpperCase();
  const createdAt = String(data.created_at || new Date().toISOString());
  const orderId = Number(data.order_id || 0);
  const reference = String(data.reference || (orderId > 0 ? `ORD-${orderId}` : `${type}-${Date.now()}`)).slice(0, 80);
  const staffName = String(data.staff_name || 'POS').trim().slice(0, 60);
  const amountTtc = round2(data.amount_ttc || 0);
  const amountHt = round2(data.amount_ht || 0);
  const amountTva = round2(data.amount_tva || 0);
  const vatJson = JSON.stringify(data.vat_breakdown || {});
  const paymentJson = JSON.stringify(data.payment || {});
  const payloadJson = JSON.stringify(data.payload || {});

  db.exec('BEGIN IMMEDIATE');
  try {
    const prev = db.prepare('SELECT seq_num, grand_total_ttc, entry_hash FROM fiscal_ledger WHERE tenant_id = ? ORDER BY seq_num DESC LIMIT 1').get(tid);
    const seqNum = prev ? Number(prev.seq_num) + 1 : 1;
    const prevHash = prev ? String(prev.entry_hash) : 'GENESIS';
    const prevGrand = prev ? round2(prev.grand_total_ttc) : 0;

    let grandDelta = 0;
    if (type === 'SALE') grandDelta = Math.abs(amountTtc);
    else if (type === 'CANCELLATION' && data.refunded !== false) grandDelta = -Math.abs(amountTtc);
    const grandTotalTtc = round2(prevGrand + grandDelta);

    const entryHash = computeCanonicalFiscalHash({
      tenant_id: tid,
      seq_num: seqNum,
      event_type: type,
      created_at: createdAt,
      order_id: orderId,
      reference,
      amount_ttc: amountTtc,
      amount_ht: amountHt,
      amount_tva: amountTva,
      grand_total_ttc: grandTotalTtc,
      vat_json: vatJson,
      prev_hash: prevHash
    });

    db.prepare(`
      INSERT INTO fiscal_ledger (
        tenant_id, seq_num, event_type, order_id, reference, staff_name,
        amount_ttc, amount_ht, amount_tva, grand_total_ttc,
        vat_json, payment_json, payload_json, prev_hash, entry_hash, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      tid, seqNum, type, orderId, reference, staffName,
      amountTtc, amountHt, amountTva, grandTotalTtc,
      vatJson, paymentJson, payloadJson, prevHash, entryHash, createdAt
    );

    db.exec('COMMIT');
    return {
      tenant_id: tid,
      seq_num: seqNum,
      event_type: type,
      order_id: orderId,
      reference,
      amount_ttc: amountTtc,
      grand_total_ttc: grandTotalTtc,
      prev_hash: prevHash,
      entry_hash: entryHash,
      seal_short: entryHash.slice(0, 16).toUpperCase(),
      created_at: createdAt
    };
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e) {}
    throw err;
  }
}

function verifyFiscalChain(tenantId) {
  const tid = String(tenantId || 'default');
  const db = store.getDb();
  const rows = db.prepare('SELECT * FROM fiscal_ledger WHERE tenant_id = ? ORDER BY seq_num ASC').all(tid);

  let expectedPrev = 'GENESIS';
  let expectedSeq = 1;
  let lastHash = 'GENESIS';
  let grandTotal = 0;

  for (const r of rows) {
    if (Number(r.seq_num) !== expectedSeq) {
      return {
        valid: false,
        reason: `Rupture de séquence détectée (attendu #${expectedSeq}, trouvé #${r.seq_num})`,
        broken_at_seq: r.seq_num,
        checked_entries: expectedSeq - 1
      };
    }
    if (String(r.prev_hash) !== expectedPrev) {
      return {
        valid: false,
        reason: `Chaînage rompu à l'entrée #${r.seq_num}`,
        broken_at_seq: r.seq_num,
        checked_entries: expectedSeq - 1
      };
    }
    const recomputed = computeCanonicalFiscalHash({
      tenant_id: r.tenant_id,
      seq_num: r.seq_num,
      event_type: r.event_type,
      created_at: r.created_at,
      order_id: r.order_id,
      reference: r.reference,
      amount_ttc: r.amount_ttc,
      amount_ht: r.amount_ht,
      amount_tva: r.amount_tva,
      grand_total_ttc: r.grand_total_ttc,
      vat_json: r.vat_json,
      prev_hash: r.prev_hash
    });
    if (recomputed !== r.entry_hash) {
      return {
        valid: false,
        reason: `Empreinte SHA-256 altérée à l'entrée #${r.seq_num}`,
        broken_at_seq: r.seq_num,
        checked_entries: expectedSeq - 1
      };
    }
    expectedPrev = r.entry_hash;
    lastHash = r.entry_hash;
    grandTotal = round2(r.grand_total_ttc);
    expectedSeq++;
  }

  return {
    valid: true,
    tenant_id: tid,
    checked_entries: rows.length,
    last_seq: rows.length,
    last_hash: lastHash,
    seal_short: lastHash === 'GENESIS' ? 'GENESIS' : lastHash.slice(0, 16).toUpperCase(),
    grand_total_ttc: grandTotal,
    verified_at: new Date().toISOString()
  };
}

function fmtFecAmount(n) {
  return round2(Math.abs(n)).toFixed(2).replace('.', ',');
}

function fmtFecDate(iso) {
  return String(iso || new Date().toISOString()).slice(0, 10).replace(/-/g, '');
}

function resolvePaymentAccount(paymentObj) {
  const m = String(paymentObj?.payment_method || paymentObj?.method || 'cb').toLowerCase();
  if (m === 'cod' || m === 'cash' || m === 'especes') return { num: '530000', lib: 'Caisse Espèces' };
  if (m === 'ticket_resto') return { num: '511400', lib: 'Titres-Restaurant à encaisser' };
  if (m === 'check' || m === 'cheque') return { num: '511200', lib: 'Chèques à encaisser' };
  if (m === 'voucher' || m === 'avoir') return { num: '419100', lib: 'Avoirs & Fidélité clients' };
  return { num: '512000', lib: 'Banque CB / TPE' };
}

// Export FEC officiel DGFIP (18 colonnes réglementaires séparées par TAB)
function generateFecExport(tenantId, fromDate = '', toDate = '') {
  const tid = String(tenantId || 'default').replace(/[^a-z0-9_-]/gi, '') || 'default';
  const db = store.getDb();
  const cleanFrom = String(fromDate || '').replace(/[^\d-]/g, '').slice(0, 10);
  const cleanTo = String(toDate || '').replace(/[^\d-]/g, '').slice(0, 10);
  const fromIso = /^\d{4}-\d{2}-\d{2}$/.test(cleanFrom) ? `${cleanFrom}T00:00:00.000Z` : '1970-01-01T00:00:00.000Z';
  const toIso = /^\d{4}-\d{2}-\d{2}$/.test(cleanTo) ? `${cleanTo}T23:59:59.999Z` : '2999-12-31T23:59:59.999Z';

  const rows = db.prepare(`
    SELECT * FROM fiscal_ledger
    WHERE tenant_id = ? AND event_type IN ('SALE', 'CANCELLATION')
      AND created_at >= ? AND created_at <= ?
    ORDER BY seq_num ASC
  `).all(tid, fromIso, toIso);

  const header = [
    'JournalCode', 'JournalLib', 'EcritureNum', 'EcritureDate',
    'CompteNum', 'CompteLib', 'CompAuxNum', 'CompAuxLib',
    'PieceRef', 'PieceDate', 'EcritureLib',
    'Debit', 'Credit', 'EcritureLet', 'DateLet', 'ValidDate',
    'Montantdevise', 'Idevise'
  ].join('\t');

  const lines = [header];
  let writeIdx = 1;

  for (const r of rows) {
    const ttc = round2(Math.abs(r.amount_ttc));
    if (ttc <= 0) continue;
    const isCancel = r.event_type === 'CANCELLATION';
    const dStr = fmtFecDate(r.created_at);
    const ecNum = `VT${dStr}-${String(writeIdx++).padStart(5, '0')}`;
    const ref = String(r.reference || `SEQ-${r.seq_num}`).replace(/[\t\r\n]/g, ' ');
    const lib = `${isCancel ? 'Avoir/Annulation' : 'Vente'} ${ref} [SHA:${String(r.entry_hash).slice(0, 8)}]`;

    let payObj = {};
    let vatObj = {};
    try { payObj = JSON.parse(r.payment_json || '{}'); } catch (e) {}
    try { vatObj = JSON.parse(r.vat_json || '{}'); } catch (e) {}

    const acc = resolvePaymentAccount(payObj);
    const pushLine = (cNum, cLib, debit, credit) => {
      lines.push([
        'VT', 'Journal des Ventes POS', ecNum, dStr,
        cNum, cLib, '', '',
        ref, dStr, lib,
        fmtFecAmount(debit), fmtFecAmount(credit),
        '', '', dStr, '', 'EUR'
      ].join('\t'));
    };

    // Counterpart (Cash / Bank / TR)
    if (isCancel) pushLine(acc.num, acc.lib, 0, ttc);
    else pushLine(acc.num, acc.lib, ttc, 0);

    // Revenue HT & VAT by rate (5.5% / 10% / 20%)
    const rates = vatObj.rates || vatObj;
    let allocated = 0;
    const rateDefs = [
      { key: '5.5', revAcc: '706055', revLib: 'Ventes Restauration 5.5% HT', vatAcc: '445711', vatLib: 'TVA Collectée 5.5%' },
      { key: '10',  revAcc: '706100', revLib: 'Ventes Restauration 10% HT',  vatAcc: '445712', vatLib: 'TVA Collectée 10%' },
      { key: '20',  revAcc: '706200', revLib: 'Ventes Boissons/Alcool 20% HT', vatAcc: '445713', vatLib: 'TVA Collectée 20%' }
    ];

    for (const def of rateDefs) {
      const bucket = rates && rates[def.key];
      const bHt = round2(bucket?.ht || 0);
      const bTva = round2(bucket?.tva || 0);
      if (bHt > 0) {
        if (isCancel) pushLine(def.revAcc, def.revLib, bHt, 0);
        else pushLine(def.revAcc, def.revLib, 0, bHt);
        allocated = round2(allocated + bHt);
      }
      if (bTva > 0) {
        if (isCancel) pushLine(def.vatAcc, def.vatLib, bTva, 0);
        else pushLine(def.vatAcc, def.vatLib, 0, bTva);
        allocated = round2(allocated + bTva);
      }
    }

    // Fallback or rounding balance check to guarantee Debit === Credit strictly
    const diff = round2(ttc - allocated);
    if (Math.abs(diff) >= 0.01) {
      const htFallback = round2(diff / 1.1);
      const tvaFallback = round2(diff - htFallback);
      if (htFallback !== 0) {
        if (isCancel) pushLine('706100', 'Ventes Restauration 10% HT', htFallback, 0);
        else pushLine('706100', 'Ventes Restauration 10% HT', 0, htFallback);
      }
      if (tvaFallback !== 0) {
        if (isCancel) pushLine('445712', 'TVA Collectée 10%', tvaFallback, 0);
        else pushLine('445712', 'TVA Collectée 10%', 0, tvaFallback);
      }
    }
  }

  return {
    filename: `FEC-${tid}-${fmtFecDate(fromIso)}-${fmtFecDate(toIso)}.txt`,
    entries_count: rows.length,
    lines_count: lines.length - 1,
    content: '\uFEFF' + lines.join('\r\n') + '\r\n'
  };
}

function generateAttestationHtml(tenant, verifySummary) {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const todayFr = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>Attestation Individuelle — Loi Anti-Fraude TVA (Art. 286 CGI)</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #111827; max-width: 780px; margin: 32px auto; padding: 28px; border: 2px solid #111827; border-radius: 12px; line-height: 1.55; }
    h1 { font-size: 20px; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 2px solid #D62828; padding-bottom: 10px; }
    .meta { background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; padding: 14px 18px; margin: 18px 0; font-size: 13px; }
    .seal { font-family: monospace; background: #111827; color: #22C55E; padding: 10px 14px; border-radius: 8px; font-size: 12px; word-break: break-all; }
    .btn { margin-top: 20px; padding: 10px 18px; background: #111827; color: #fff; border: none; border-radius: 8px; font-weight: 700; cursor: pointer; }
    @media print { .btn { display: none; } body { border: none; margin: 0; } }
  </style>
</head>
<body>
  <h1>Attestation Individuelle de Conformité — Logiciel de Caisse (Art. 286 I 3° bis CGI)</h1>
  <p>Modèle conforme au bulletin officiel des finances publiques (<strong>BOI-LETTRE-000242</strong>).</p>
  <div class="meta">
    <div><strong>Éditeur :</strong> Pizza Hub OS FoodTech</div>
    <div><strong>Logiciel :</strong> Pizza Hub OS — Module Caisse POS Pro — Version majeure <strong>10.0</strong></div>
    <div><strong>Établissement assujetti :</strong> ${esc(tenant?.name || tenant?.tenant_id)} (ID Tenant : <code>${esc(tenant?.tenant_id)}</code>)</div>
    <div><strong>Date d'édition :</strong> ${esc(todayFr)}</div>
  </div>
  <p>L'éditeur atteste que le logiciel de caisse <strong>Pizza Hub OS v10.0</strong> satisfait aux conditions d'<strong>inaltérabilité</strong>, de <strong>sécurisation</strong>, de <strong>conservation</strong> et d'<strong>archivage</strong> des données de règlement en vue du contrôle de l'administration fiscale :</p>
  <ul>
    <li><strong>Inaltérabilité :</strong> journal fiscal SQLite WAL protégé par déclencheurs d'immutabilité (<code>UPDATE</code>/<code>DELETE</code> bloqués) et chaînage cryptographique <strong>SHA-256</strong> séquentiel sans rupture.</li>
    <li><strong>Sécurisation :</strong> traçabilité de chaque vente, remise, annulation/avoir avec motif obligatoire, mouvement tiroir, duplicata et clôture Z.</li>
    <li><strong>Conservation &amp; Archivage :</strong> Grand Total Perpétuel cumulatif, export comptable normalisé <strong>FEC</strong> (18 colonnes DGFIP) et sauvegardes quotidiennes chiffrées AES-256-GCM.</li>
  </ul>
  <div class="seal">
    INTÉGRITÉ CHAÎNE SHA-256 : ${verifySummary.valid ? 'VALIDE ✓' : 'ANOMALIE ✗'} | ÉCRITURES VÉRIFIÉES : ${verifySummary.checked_entries} | GRAND TOTAL PERPÉTUEL TTC : ${round2(verifySummary.grand_total_ttc).toFixed(2)} €<br>
    DERNIER SCEAU : ${esc(verifySummary.last_hash)}
  </div>
  <p style="margin-top:24px;font-size:12px;color:#475569;"><em>Note : Cette attestation individuelle d'éditeur répond aux obligations de l'article 286 I 3° bis du CGI (distincte de la marque de certification tierce NF525).</em></p>
  <button id="btn-print-attestation" type="button" class="btn">🖨️ Imprimer / Enregistrer en PDF</button>
  <script src="/assets/js/attestation-print.js"></script>
</body>
</html>`;
}

module.exports = {
  appendFiscalEvent,
  verifyFiscalChain,
  generateFecExport,
  generateAttestationHtml,
  computeCanonicalFiscalHash
};
