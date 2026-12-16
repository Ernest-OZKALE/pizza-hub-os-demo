'use strict';

/**
 * Pizza Hub OS — Routes POS Caisse, Rapports X/Z, Sceau Fiscal NF525, Mode 86 & Additions de Table.
 * Conserve SEC-025 (anti-injection CSV & Content-Disposition, anti-double settle) et SEC-040 (RBAC ['manager', 'pos']).
 */

function registerPosFinanceRoutes(app, deps = {}) {
  const pass = (_req, _res, next) => next();
  const requireTenantOperator = typeof deps.requireTenantOperator === 'function' ? deps.requireTenantOperator : () => pass;
  const {
    sqliteStore = { dbGetKV: () => null, dbSetKV: () => {} },
    fiscalLedger = {},
    ensureSqliteBoot = () => {},
    sanitizeTenantId = (s) => String(s || 'default'),
    asSafeStr = (v) => String(v || ''),
    csvSafeCell = (v) => String(v ?? ''),
    safeDateSlug = (v, fb) => String(v || fb || '').slice(0, 10),
    getTodayDateKey = () => new Date().toISOString().slice(0, 10),
    roundEur2 = (n) => Math.round((Number(n) || 0) * 100) / 100,
    readTenantDailyZ = () => ({ entries: [] }),
    recordTenantDailyZEntry = () => {},
    readTenantZClosures = () => [],
    readTenantCancellations = () => [],
    appendTenantCancellation = () => ({}),
    readTenantCatalog = () => null,
    writeTenantCatalog = () => {},
    readTenantSales = () => ({ counts: {} }),
    readTenantTableBills = () => [],
    writeTenantTableBills = () => {},
    normalizeTableBill = (b) => b,
    getOrderRuntimeMeta = () => ({}),
    syncOrderRuntimeToDb = () => {},
    emitToTenant = () => {}
  } = deps;

  function readTenantCashDrawer(tenantId) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    ensureSqliteBoot();
    const parsed = sqliteStore.dbGetKV('cash_drawer', safeTid, null);
    if (parsed && Array.isArray(parsed.movements)) return parsed;
    return { tenant_id: safeTid, movements: [], updated_at: new Date().toISOString() };
  }

  function appendCashDrawerMovement(tenantId, entry) {
    const safeTid = sanitizeTenantId(tenantId) || 'default';
    const store = readTenantCashDrawer(safeTid);
    const rec = {
      id: 'cd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      date_key: getTodayDateKey(),
      created_at: new Date().toISOString(),
      action: String(entry.action || 'open_drawer'),
      amount: roundEur2(entry.amount || 0),
      reason: String(entry.reason || '').trim().slice(0, 160),
      staff_name: String(entry.staff_name || 'Caisse POS').trim().slice(0, 60)
    };
    store.movements.unshift(rec);
    if (store.movements.length > 1000) store.movements.length = 1000;
    store.updated_at = new Date().toISOString();
    sqliteStore.dbSetKV('cash_drawer', safeTid, store);
    try {
      fiscalLedger.appendFiscalEvent(safeTid, 'CASH_MOVEMENT', {
        reference: rec.id,
        staff_name: rec.staff_name,
        amount_ttc: rec.amount,
        payload: rec
      });
    } catch (e) {}
    return rec;
  }

  function buildPosReportSnapshot(tenantId, dateKey) {
    const safeDate = String(dateKey || getTodayDateKey()).slice(0, 10);
    const zStore = readTenantDailyZ(tenantId);
    const dayEntries = (zStore.entries || []).filter((e) => e.date_key === safeDate);
    const breakdown = { cb: 0, contactless: 0, cash: 0, ticket_resto: 0, check: 0, voucher: 0, other: 0 };
    const vatTotals = {
      '5.5': { rate: 5.5, ht: 0, tva: 0, ttc: 0 },
      '10': { rate: 10, ht: 0, tva: 0, ttc: 0 },
      '20': { rate: 20, ht: 0, tva: 0, ttc: 0 }
    };

    let totalTtc = 0;
    let totalDiscounts = 0;
    let totalComps = 0;

    dayEntries.forEach((e) => {
      const ordTot = roundEur2(e.total || 0);
      totalTtc = roundEur2(totalTtc + ordTot);
      totalDiscounts = roundEur2(totalDiscounts + (Number(e.discount_amount || 0)));
      totalComps = roundEur2(totalComps + (Number(e.comped_amount || 0)));
      (e.splits || []).forEach((sp) => {
        const b = breakdown[sp.bucket] !== undefined ? sp.bucket : 'other';
        breakdown[b] = roundEur2(breakdown[b] + Number(sp.amount || 0));
      });
      if (e.vat_breakdown && e.vat_breakdown.rates) {
        ['5.5', '10', '20'].forEach((r) => {
          const src = e.vat_breakdown.rates[r];
          if (!src) return;
          vatTotals[r].ht = roundEur2(vatTotals[r].ht + Number(src.ht || 0));
          vatTotals[r].tva = roundEur2(vatTotals[r].tva + Number(src.tva || 0));
          vatTotals[r].ttc = roundEur2(vatTotals[r].ttc + Number(src.ttc || 0));
        });
      } else {
        const ht10 = roundEur2(ordTot / 1.1);
        vatTotals['10'].ht = roundEur2(vatTotals['10'].ht + ht10);
        vatTotals['10'].tva = roundEur2(vatTotals['10'].tva + roundEur2(ordTot - ht10));
        vatTotals['10'].ttc = roundEur2(vatTotals['10'].ttc + ordTot);
      }
    });

    const totalHt = roundEur2(vatTotals['5.5'].ht + vatTotals['10'].ht + vatTotals['20'].ht);
    const totalTva = roundEur2(vatTotals['5.5'].tva + vatTotals['10'].tva + vatTotals['20'].tva);

    const cancellations = readTenantCancellations(tenantId).filter((c) => getTodayDateKey(new Date(c.created_at || Date.now())) === safeDate);
    const totalCancelledAmount = roundEur2(cancellations.reduce((s, c) => s + Number(c.amount || 0), 0));

    const drawer = readTenantCashDrawer(tenantId);
    const dayMoves = (drawer.movements || []).filter((m) => m.date_key === safeDate);
    let openingFloat = 0;
    let cashIn = 0;
    let cashOut = 0;
    let drawerOpens = 0;
    dayMoves.forEach((m) => {
      if (m.action === 'float_open') openingFloat = roundEur2(openingFloat + m.amount);
      else if (m.action === 'cash_in') cashIn = roundEur2(cashIn + m.amount);
      else if (m.action === 'cash_out' || m.action === 'cash_drop') cashOut = roundEur2(cashOut + m.amount);
      else if (m.action === 'open_drawer') drawerOpens += 1;
    });
    const expectedCash = roundEur2(openingFloat + breakdown.cash + cashIn - cashOut);

    const closures = readTenantZClosures(tenantId).filter((z) => z.date === safeDate);

    return {
      date: safeDate,
      tenant_id: tenantId,
      generated_at: new Date().toISOString(),
      orders_count: dayEntries.length,
      total_ca: totalTtc,
      total_ttc: totalTtc,
      total_ht: totalHt,
      total_tva: totalTva,
      average_basket: dayEntries.length > 0 ? roundEur2(totalTtc / dayEntries.length) : 0,
      vat_breakdown: vatTotals,
      breakdown,
      total_discounts: totalDiscounts,
      total_comps: totalComps,
      cancellations_count: cancellations.length,
      cancellations_total: totalCancelledAmount,
      cancellations: cancellations.slice(0, 50),
      cash_drawer: {
        opening_float: openingFloat,
        cash_sales: breakdown.cash,
        cash_in: cashIn,
        cash_out: cashOut,
        expected_cash: expectedCash,
        drawer_opens: drawerOpens,
        movements: dayMoves.slice(0, 60)
      },
      closures_today: closures,
      entries: dayEntries.slice(-80).reverse()
    };
  }

  app.get('/api/pos/cash-drawer', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const dateKey = String(req.query.date || getTodayDateKey()).slice(0, 10);
    const snap = buildPosReportSnapshot(req.tenant.tenant_id, dateKey);
    res.json(snap.cash_drawer);
  });

  app.post('/api/pos/cash-drawer', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const b = req.body || {};
    const action = String(b.action || 'open_drawer').trim();
    const allowed = ['open_drawer', 'float_open', 'cash_in', 'cash_out', 'cash_drop'];
    if (!allowed.includes(action)) {
      return res.status(400).json({ error: 'Action tiroir-caisse invalide.' });
    }
    const amount = action === 'open_drawer' ? 0 : Math.max(0, roundEur2(b.amount || 0));
    if (action !== 'open_drawer' && !(amount > 0)) {
      return res.status(400).json({ error: 'Montant positif requis pour ce mouvement de caisse.' });
    }
    const reason = String(b.reason || (action === 'float_open' ? 'Fond de caisse ouverture' : (action === 'open_drawer' ? 'Ouverture tiroir manuelle' : ''))).trim();
    if ((action === 'cash_out' || action === 'cash_drop') && !reason) {
      return res.status(400).json({ error: 'Motif obligatoire pour une sortie ou un prélèvement espèces.' });
    }
    const rec = appendCashDrawerMovement(req.tenant.tenant_id, {
      action,
      amount,
      reason,
      staff_name: req.staffSession?.name || b.staff_name || 'Caisse POS'
    });
    const snap = buildPosReportSnapshot(req.tenant.tenant_id, getTodayDateKey());
    emitToTenant(req.tenant.tenant_id, 'pos:cash_drawer_updated', snap.cash_drawer);
    res.status(201).json({ success: true, movement: rec, cash_drawer: snap.cash_drawer });
  });

  app.get('/api/pos/reports/x', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const dateKey = safeDateSlug(req.query.date, getTodayDateKey());
    const report = buildPosReportSnapshot(req.tenant.tenant_id, dateKey);
    report.report_type = 'X';
    if (asSafeStr(req.query.format).toLowerCase() === 'csv') {
      const csvLines = [
        `RAPPORT_X;${report.date};Tenant=${report.tenant_id}`,
        `CA_TTC;${report.total_ttc.toFixed(2)};CA_HT;${report.total_ht.toFixed(2)};TVA;${report.total_tva.toFixed(2)};Commandes;${report.orders_count}`,
        `TVA_5.5;HT=${report.vat_breakdown['5.5'].ht.toFixed(2)};TVA=${report.vat_breakdown['5.5'].tva.toFixed(2)};TTC=${report.vat_breakdown['5.5'].ttc.toFixed(2)}`,
        `TVA_10;HT=${report.vat_breakdown['10'].ht.toFixed(2)};TVA=${report.vat_breakdown['10'].tva.toFixed(2)};TTC=${report.vat_breakdown['10'].ttc.toFixed(2)}`,
        `TVA_20;HT=${report.vat_breakdown['20'].ht.toFixed(2)};TVA=${report.vat_breakdown['20'].tva.toFixed(2)};TTC=${report.vat_breakdown['20'].ttc.toFixed(2)}`,
        `PAIEMENTS;CB=${report.breakdown.cb.toFixed(2)};SansContact=${report.breakdown.contactless.toFixed(2)};Especes=${report.breakdown.cash.toFixed(2)};TicketResto=${report.breakdown.ticket_resto.toFixed(2)};Cheque=${report.breakdown.check.toFixed(2)};Avoir=${report.breakdown.voucher.toFixed(2)}`,
        `REMISE_OFFERTS_ANNUL;Remises=${report.total_discounts.toFixed(2)};Offerts=${report.total_comps.toFixed(2)};Annulations=${report.cancellations_count} (${report.cancellations_total.toFixed(2)})`,
        `TIROIR;Fond=${report.cash_drawer.opening_float.toFixed(2)};Entrees=${report.cash_drawer.cash_in.toFixed(2)};Sorties=${report.cash_drawer.cash_out.toFixed(2)};Theorique=${report.cash_drawer.expected_cash.toFixed(2)}`,
        '',
        'Date;Commande;Heure;Source;Equipier;Mode;Total_TTC_EUR',
        ...report.entries.map((e) => [
          csvSafeCell(e.date_key), `#${csvSafeCell(e.order_id)}`, new Date(e.created_at).toLocaleTimeString('fr-FR'),
          csvSafeCell(e.source || 'pos'), csvSafeCell(e.staff_name || ''), csvSafeCell(e.payment_title || e.payment_method || ''),
          Number(e.total || 0).toFixed(2).replace('.', ',')
        ].join(';'))
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="rapport-x-${sanitizeTenantId(report.tenant_id) || 'default'}-${dateKey}.csv"`);
      return res.send('\uFEFF' + csvLines.join('\r\n'));
    }
    res.json(report);
  });

  app.post('/api/pos/reports/z', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    const b = req.body || {};
    const dateKey = String(b.date || getTodayDateKey()).slice(0, 10);
    const report = buildPosReportSnapshot(tid, dateKey);
    const closures = readTenantZClosures(tid);
    const seq = closures.filter((c) => c.date === dateKey).length + 1;
    const zNumber = `Z-${dateKey.replace(/-/g, '')}-${String(seq).padStart(2, '0')}`;
    const hasCounted = b.counted_cash !== undefined && b.counted_cash !== '' && Number.isFinite(Number(b.counted_cash));
    const countedCash = hasCounted ? roundEur2(Math.max(0, Number(b.counted_cash))) : report.cash_drawer.expected_cash;
    const variance = roundEur2(countedCash - report.cash_drawer.expected_cash);

    const closure = {
      z_number: zNumber,
      report_type: 'Z',
      closed_at: new Date().toISOString(),
      closed_by: req.staffSession?.name || String(b.staff_name || 'Manager'),
      counted_cash: countedCash,
      expected_cash: report.cash_drawer.expected_cash,
      cash_variance: variance,
      cash_breakdown_notes: String(b.notes || '').trim().slice(0, 240),
      ...report
    };
    try {
      const fEvt = fiscalLedger.appendFiscalEvent(tid, 'Z_CLOSURE', {
        reference: zNumber,
        staff_name: closure.closed_by,
        amount_ttc: report.total_ttc,
        amount_ht: report.total_ht,
        amount_tva: report.total_tva,
        vat_breakdown: report.vat_breakdown,
        payload: { z_number: zNumber, date: dateKey, orders_count: report.orders_count, cash_variance: variance }
      });
      closure.fiscal_seq = fEvt.seq_num;
      closure.fiscal_hash = fEvt.entry_hash;
      closure.fiscal_seal = fEvt.seal_short;
      closure.grand_total_ttc = fEvt.grand_total_ttc;
    } catch (e) {}
    closures.unshift(closure);
    sqliteStore.dbSetKV('z_closures', tid, closures.slice(0, 365));
    emitToTenant(tid, 'pos:z_closed', { z_number: zNumber, date: dateKey, total_ttc: closure.total_ttc, variance });
    res.status(201).json({ success: true, closure });
  });

  app.post('/api/pos/catalog-86', requireTenantOperator(), async (req, res) => {
    const tid = req.tenant.tenant_id;
    const prodId = parseInt(req.body?.product_id, 10);
    const stockStatus = req.body?.stock_status === 'outofstock' ? 'outofstock' : 'instock';
    if (!Number.isInteger(prodId) || prodId <= 0) {
      return res.status(400).json({ error: 'product_id invalide.' });
    }
    const localCat = readTenantCatalog(tid);
    if (localCat && Array.isArray(localCat.products)) {
      const idx = localCat.products.findIndex((p) => Number(p.id) === prodId);
      if (idx >= 0) {
        localCat.products[idx].stock_status = stockStatus;
        writeTenantCatalog(tid, localCat.products, localCat.categories || []);
      }
    }
    if (Array.isArray(req.tenantState?.demoCatalog)) {
      const dp = req.tenantState.demoCatalog.find((p) => Number(p.id) === prodId);
      if (dp) dp.stock_status = stockStatus;
    }
    if (req.tenantState?.wcApi && req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret) {
      req.tenantState.wcApi.put(`/products/${prodId}`, { stock_status: stockStatus }).catch(() => {});
    }
    emitToTenant(tid, 'catalog_stock_updated', { product_id: prodId, stock_status: stockStatus });
    res.json({ success: true, product_id: prodId, stock_status: stockStatus });
  });

  app.post('/api/pos/orders/:id/duplicate', requireTenantOperator(), (req, res) => {
    const numId = parseInt(req.params.id, 10);
    const rt = getOrderRuntimeMeta(req.tenantState, numId);
    rt.duplicate_count = (rt.duplicate_count || 0) + 1;
    syncOrderRuntimeToDb(req.tenant.tenant_id, numId, req.tenantState);
    try {
      fiscalLedger.appendFiscalEvent(req.tenant.tenant_id, 'DUPLICATE', {
        order_id: numId,
        reference: `DUP-${numId}-${rt.duplicate_count}`,
        staff_name: req.staffSession?.name || 'POS',
        payload: { duplicate_number: rt.duplicate_count }
      });
    } catch (e) {}
    res.json({ success: true, order_id: numId, duplicate_number: rt.duplicate_count });
  });

  app.get('/api/pos/reports/fiscal-verify', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    res.json(fiscalLedger.verifyFiscalChain(req.tenant.tenant_id));
  });

  app.get('/api/pos/reports/fec', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const fromDate = String(req.query.from || '').slice(0, 10);
    const toDate = String(req.query.to || '').slice(0, 10);
    const fec = fiscalLedger.generateFecExport(req.tenant.tenant_id, fromDate, toDate);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fec.filename}"`);
    return res.send(fec.content);
  });

  app.get('/api/pos/reports/attestation', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const verify = fiscalLedger.verifyFiscalChain(req.tenant.tenant_id);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(fiscalLedger.generateAttestationHtml(req.tenant, verify));
  });

  app.get('/api/merchandising/stats', (req, res) => {
    const data = readTenantSales(req.tenant.tenant_id);
    res.json(data);
  });

  app.get('/api/pos/table-bills', requireTenantOperator({ roles: ['manager', 'pos', 'kds'] }), (req, res) => {
    const list = readTenantTableBills(req.tenant.tenant_id)
      .map(normalizeTableBill)
      .filter((b) => b.status === 'unpaid');
    res.json(list);
  });

  app.post('/api/pos/table-bills/:id/pay', requireTenantOperator({ roles: ['manager', 'pos'] }), async (req, res) => {
    const tid = req.tenant.tenant_id;
    const list = readTenantTableBills(tid).map(normalizeTableBill);
    const bill = list.find((b) => b.id === req.params.id || String(b.order_id) === String(req.params.id));
    if (!bill) return res.status(404).json({ error: 'Addition de table introuvable.' });
    if (bill.status === 'cancelled') return res.status(400).json({ error: 'Cette addition a été annulée.' });

    const b = req.body || {};
    const method = String(b.method || b.payment_method || 'cod').trim();
    const label = String(b.label || b.payment_method_title || method).trim();
    const rawAmt = roundEur2(b.amount);
    if (!(rawAmt > 0)) return res.status(400).json({ error: 'Montant du règlement invalide.' });
    const appliedAmount = Math.min(rawAmt, bill.remainingAmount > 0 ? bill.remainingAmount : rawAmt);
    const tendered = roundEur2(b.tendered ?? rawAmt);
    const change = Math.max(0, roundEur2(b.change ?? (tendered - appliedAmount)));

    const paidItemsPayload = Array.isArray(b.paid_items) ? b.paid_items : [];
    if (paidItemsPayload.length > 0) {
      paidItemsPayload.forEach((pi) => {
        const target = bill.items.find((it) => it.uid === pi.uid);
        if (target) {
          target.paid_qty = Math.min(target.quantity, (target.paid_qty || 0) + Math.max(1, parseInt(pi.qty, 10) || 1));
        }
      });
    }

    const payEntry = {
      id: 'pay_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      method,
      label,
      amount: appliedAmount,
      tendered,
      change,
      paid_items: paidItemsPayload,
      timestamp: new Date().toISOString()
    };
    bill.payments.push(payEntry);
    normalizeTableBill(bill);

    if (bill.status === 'paid') {
      bill.paid_at = new Date().toISOString();
      bill.settled_by = String(b.staff_name || 'POS');
      bill.payment_method = bill.payments.length > 1 ? 'mixed' : method;
      bill.payment_method_title = bill.payments.length > 1
        ? bill.payments.map((p) => `${p.label} (${p.amount.toFixed(2)}€)`).join(' + ')
        : label;

      try {
        recordTenantDailyZEntry(
          tid,
          { id: bill.order_id, total: bill.total, line_items: bill.items },
          {
            payment_method: bill.payment_method,
            payment_method_title: bill.payment_method_title,
            payment_splits: bill.payments.map((p) => ({ method: p.method, amount: p.amount })),
            pos_staff_name: bill.settled_by,
            source: 'table_qr'
          }
        );
      } catch (e) {}

      if (bill.order_id > 0) {
        if (!req.tenantState.orderPaymentStatus) req.tenantState.orderPaymentStatus = new Map();
        req.tenantState.orderPaymentStatus.set(Number(bill.order_id), 'paid');
        const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);
        if (hasWc && req.tenantState?.wcApi) {
          req.tenantState.wcApi.put(`/orders/${bill.order_id}`, {
            set_paid: true,
            payment_method: bill.payment_method,
            payment_method_title: bill.payment_method_title,
            meta_data: [{ key: '_payment_status', value: 'paid' }]
          }).catch(() => {});
        }
      }
    }

    writeTenantTableBills(tid, list);
    emitToTenant(tid, 'table_bills_updated', list.filter((x) => x.status === 'unpaid'));
    const paidPayload = {
      id: bill.order_id,
      order_id: bill.order_id,
      status: bill.status === 'paid' ? 'paid' : 'in_progress',
      total: bill.total,
      discount_amount: bill.discount_amount,
      payment_method: bill.payment_method || method,
      payment_method_title: bill.payment_method_title || label,
      payments: bill.payments,
      bill
    };
    emitToTenant(tid, 'order:updated', paidPayload);
    if (bill.status === 'paid') {
      emitToTenant(tid, 'order:paid', paidPayload);
    }
    emitToTenant(tid, 'orders:update', { type: 'table_payment', id: bill.order_id, bill });
    res.json({ success: true, bill, payment: payEntry });
  });

  app.post('/api/pos/table-bills/:id/discount', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    const list = readTenantTableBills(tid).map(normalizeTableBill);
    const bill = list.find((b) => b.id === req.params.id || String(b.order_id) === String(req.params.id));
    if (!bill) return res.status(404).json({ error: 'Addition introuvable.' });

    const b = req.body || {};
    if (b.item_uid) {
      const it = bill.items.find((x) => x.uid === b.item_uid);
      if (!it) return res.status(404).json({ error: 'Article introuvable sur la table.' });
      it.is_comped = b.is_comped !== undefined ? Boolean(b.is_comped) : !it.is_comped;
    } else {
      bill.discount_type = ['pct', 'eur', ''].includes(b.type) ? b.type : '';
      bill.discount_value = Math.max(0, Number(b.value || 0));
    }

    normalizeTableBill(bill);
    writeTenantTableBills(tid, list);
    emitToTenant(tid, 'table_bills_updated', list.filter((x) => x.status === 'unpaid'));
    emitToTenant(tid, 'order:updated', { id: bill.order_id, order_id: bill.order_id, subtotal: bill.subtotal, discount_amount: bill.discount_amount, total: bill.total, bill });
    emitToTenant(tid, 'orders:update', { type: 'table_discount', id: bill.order_id, bill });
    res.json({ success: true, bill });
  });

  app.post('/api/pos/table-bills/:id/add-items', requireTenantOperator(), async (req, res) => {
    const tid = req.tenant.tenant_id;
    const list = readTenantTableBills(tid).map(normalizeTableBill);
    const bill = list.find((b) => b.id === req.params.id || String(b.order_id) === String(req.params.id));
    if (!bill) return res.status(404).json({ error: 'Addition introuvable.' });
    const newItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!newItems.length) return res.status(400).json({ error: 'Aucun article à ajouter.' });

    const ts = Date.now();
    const formatted = newItems.map((li, idx) => {
      const qty = Math.max(1, parseInt(li.quantity, 10) || 1);
      const price = roundEur2(li.price || 0);
      const isComped = Boolean(li.is_comped);
      return {
        uid: `it_add_${ts}_${idx}`,
        product_id: Number(li.product_id || 0),
        name: String(li.name || 'Article'),
        quantity: qty,
        price,
        is_comped: isComped,
        total: isComped ? 0 : roundEur2(price * qty),
        paid_qty: 0,
        added_by: String(li.added_by || 'Caisse POS'),
        details: Array.isArray(li.details) ? li.details : []
      };
    });

    bill.items.push(...formatted);
    normalizeTableBill(bill);
    writeTenantTableBills(tid, list);

    const st = req.tenantState;
    if (!st.demoOrderSeq) st.demoOrderSeq = 1001;
    const kdsId = st.demoOrderSeq++;
    const kdsOrder = {
      id: kdsId,
      number: String(kdsId),
      status: 'processing',
      kds_stage: 'prep',
      order_channel: `Table ${bill.table_number}`,
      table_number: bill.table_number,
      date_created: new Date().toISOString(),
      total: roundEur2(formatted.reduce((s, it) => s + it.total, 0)).toFixed(2),
      billing: { first_name: `Table ${bill.table_number} (Ajout)`, last_name: `[TABLE ${bill.table_number}]`, email: `table-${bill.table_number}@pizzahub.local` },
      line_items: formatted.map((it, idx) => ({
        id: idx + 1,
        product_id: it.product_id,
        name: it.name,
        quantity: it.quantity,
        total: it.total.toFixed(2),
        meta_data: [
          { key: 'Table', value: `TABLE ${bill.table_number}` },
          ...(it.details.length ? [{ key: 'Note', value: it.details.join(' • ') }] : [])
        ]
      })),
      meta_data: [
        { key: '_kds_stage', value: 'prep' },
        { key: '_table_number', value: String(bill.table_number) },
        { key: '_order_source', value: `Table ${bill.table_number}` }
      ]
    };
    if (!Array.isArray(st.demoOrders)) st.demoOrders = [];
    st.demoOrders.unshift(kdsOrder);
    st.orderStages.set(kdsId, 'prep');

    emitToTenant(tid, 'table_bills_updated', list.filter((x) => x.status === 'unpaid'));
    emitToTenant(tid, 'new_order', kdsOrder);
    emitToTenant(tid, 'order:new', kdsOrder);
    emitToTenant(tid, 'orders:update', { type: 'table_add_items', id: kdsId, order: kdsOrder, bill });
    res.json({ success: true, bill, kds_order_id: kdsId });
  });

  app.post('/api/pos/table-bills/:id/transfer', requireTenantOperator(), (req, res) => {
    const tid = req.tenant.tenant_id;
    const toTable = String(req.body?.to_table || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16);
    if (!toTable) return res.status(400).json({ error: 'Numéro de table cible requis.' });
    const list = readTenantTableBills(tid).map(normalizeTableBill);
    const bill = list.find((b) => b.id === req.params.id || String(b.order_id) === String(req.params.id));
    if (!bill) return res.status(404).json({ error: 'Addition introuvable.' });

    const fromTable = bill.table_number;
    bill.table_number = toTable;
    bill.transferred_from = fromTable;
    bill.transferred_at = new Date().toISOString();
    writeTenantTableBills(tid, list);

    if (Array.isArray(req.tenantState?.demoOrders)) {
      const ord = req.tenantState.demoOrders.find((o) => Number(o.id) === Number(bill.order_id));
      if (ord) {
        ord.table_number = toTable;
        ord.order_channel = `Table ${toTable}`;
        if (ord.billing) ord.billing.last_name = `[TABLE ${toTable}]`;
      }
    }

    emitToTenant(tid, 'table_bills_updated', list.filter((x) => x.status === 'unpaid'));
    emitToTenant(tid, 'order:updated', { id: bill.order_id, order_id: bill.order_id, table_number: toTable, channel_label: `TABLE ${toTable}`, bill });
    emitToTenant(tid, 'orders:update', { type: 'table_transfer', id: bill.order_id, from_table: fromTable, to_table: toTable, bill });
    res.json({ success: true, bill, from_table: fromTable, to_table: toTable });
  });

  app.post('/api/pos/table-bills/merge', requireTenantOperator(), (req, res) => {
    const tid = req.tenant.tenant_id;
    const sourceId = String(req.body?.source_bill_id || '').trim();
    const targetId = String(req.body?.target_bill_id || '').trim();
    if (!sourceId || !targetId || sourceId === targetId) {
      return res.status(400).json({ error: 'Sélectionnez deux tables distinctes à fusionner.' });
    }
    const list = readTenantTableBills(tid).map(normalizeTableBill);
    const srcBill = list.find((b) => (b.id === sourceId || String(b.order_id) === sourceId) && b.status === 'unpaid');
    const dstBill = list.find((b) => (b.id === targetId || String(b.order_id) === targetId) && b.status === 'unpaid');
    if (!srcBill || !dstBill) {
      return res.status(404).json({ error: 'Table source ou cible introuvable.' });
    }
    dstBill.items = [...(dstBill.items || []), ...(srcBill.items || [])];
    dstBill.guests = Array.from(new Set([...(dstBill.guests || []), ...(srcBill.guests || [])]));
    dstBill.payments = [...(dstBill.payments || []), ...(srcBill.payments || [])];
    normalizeTableBill(dstBill);
    srcBill.status = 'cancelled';
    srcBill.cancel_reason = `Fusionnée dans Table ${dstBill.table_number}`;
    srcBill.cancelled_at = new Date().toISOString();
    writeTenantTableBills(tid, list);
    emitToTenant(tid, 'table_bills_updated', list.filter((x) => x.status === 'unpaid'));
    res.json({ success: true, merged_into: dstBill, from_table: srcBill.table_number, to_table: dstBill.table_number });
  });

  app.post('/api/pos/table-bills/:id/cancel', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    const reason = String(req.body?.reason || 'Autre').trim().slice(0, 120);
    const list = readTenantTableBills(tid).map(normalizeTableBill);
    const bill = list.find((b) => b.id === req.params.id || String(b.order_id) === String(req.params.id));
    if (!bill) return res.status(404).json({ error: 'Addition introuvable.' });

    bill.status = 'cancelled';
    bill.cancel_reason = reason;
    bill.cancelled_at = new Date().toISOString();
    writeTenantTableBills(tid, list);

    if (Array.isArray(req.tenantState?.demoOrders)) {
      const demoOrd = req.tenantState.demoOrders.find((o) => Number(o.id) === Number(bill.order_id));
      if (demoOrd) {
        demoOrd.status = 'cancelled';
        demoOrd.cancel_reason = reason;
        demoOrd.kds_stage = 'completed';
      }
    }
    if (req.tenantState?.orderStages && bill.order_id) {
      req.tenantState.orderStages.set(Number(bill.order_id), 'completed');
    }
    if (req.tenantState?.orderPaymentStatus && bill.order_id) {
      req.tenantState.orderPaymentStatus.set(Number(bill.order_id), 'cancelled');
    }

    const logEntry = appendTenantCancellation(tid, {
      type: 'table_bill',
      bill_id: bill.id,
      order_id: bill.order_id,
      table_number: bill.table_number,
      amount: bill.total,
      reason,
      staff_name: String(req.body?.staff_name || 'POS')
    });

    emitToTenant(tid, 'table_bills_updated', list.filter((x) => x.status === 'unpaid'));
    const cancelPayload = { id: bill.order_id, order_id: bill.order_id, status: 'cancelled', cancel_reason: reason, reason, bill };
    emitToTenant(tid, 'order:cancelled', cancelPayload);
    emitToTenant(tid, 'order:updated', cancelPayload);
    emitToTenant(tid, 'orders:update', { type: 'cancelled', id: bill.order_id, reason });
    res.json({ success: true, bill, cancellation: logEntry });
  });

  app.post('/api/pos/cancellations', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const tid = req.tenant.tenant_id;
    const b = req.body || {};
    const logEntry = appendTenantCancellation(tid, {
      type: String(b.type || 'pos_ticket'),
      order_id: Number(b.order_id || 0),
      table_number: String(b.table_number || ''),
      amount: roundEur2(b.amount || 0),
      items_count: Number(b.items_count || 0),
      reason: String(b.reason || 'Autre').trim().slice(0, 120),
      staff_name: String(b.staff_name || 'POS')
    });
    res.status(201).json({ success: true, cancellation: logEntry });
  });

  app.get('/api/pos/cancellations', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    res.json(readTenantCancellations(req.tenant.tenant_id));
  });

  app.post('/api/pos/table-bills/:id/settle', requireTenantOperator({ roles: ['manager', 'pos'] }), async (req, res) => {
    const tid = req.tenant.tenant_id;
    const list = readTenantTableBills(tid);
    const bill = list.find((b) => b.id === req.params.id || String(b.order_id) === String(req.params.id));
    if (!bill) return res.status(404).json({ error: 'Addition de table introuvable.' });
    if (bill.status === 'paid' || bill.status === 'cancelled') {
      return res.status(409).json({ error: 'Addition déjà soldée ou annulée.' });
    }
    const b = req.body || {};
    bill.status = 'paid';
    bill.paid_at = new Date().toISOString();
    bill.settled_by = String(b.staff_name || 'POS');
    bill.payment_method = String(b.payment_method || 'cod');
    bill.payment_method_title = String(b.payment_method_title || bill.payment_method);
    writeTenantTableBills(tid, list);

    try {
      recordTenantDailyZEntry(
        tid,
        { id: bill.order_id, total: bill.total, line_items: bill.items },
        {
          payment_method: bill.payment_method,
          payment_method_title: bill.payment_method_title,
          payment_splits: Array.isArray(b.payment_splits) ? b.payment_splits : [],
          pos_staff_name: bill.settled_by,
          source: 'table_qr'
        }
      );
    } catch (e) {}

    if (bill.order_id > 0 && req.tenantState?.wcApi) {
      req.tenantState.wcApi.put(`/orders/${bill.order_id}`, {
        set_paid: true,
        payment_method: bill.payment_method,
        payment_method_title: bill.payment_method_title
      }).catch(() => {});
    }

    emitToTenant(tid, 'table_bills_updated', list.filter((x) => x.status === 'unpaid'));
    const settlePayload = {
      id: bill.order_id,
      order_id: bill.order_id,
      status: 'paid',
      total: bill.total,
      payment_method: bill.payment_method,
      payment_method_title: bill.payment_method_title,
      payments: bill.payments,
      bill
    };
    emitToTenant(tid, 'order:paid', settlePayload);
    emitToTenant(tid, 'order:updated', settlePayload);
    emitToTenant(tid, 'orders:update', { type: 'table_settled', id: bill.order_id, bill });
    res.json({ success: true, bill });
  });

  app.get('/api/pos/daily-z', requireTenantOperator({ roles: ['manager', 'pos'] }), (req, res) => {
    const dateKey = String(req.query.date || getTodayDateKey()).slice(0, 10);
    const store = readTenantDailyZ(req.tenant.tenant_id);
    const dayEntries = store.entries.filter((e) => e.date_key === dateKey);
    const breakdown = { cb: 0, cash: 0, ticket_resto: 0, other: 0 };
    let totalCa = 0;

    dayEntries.forEach((e) => {
      totalCa += Number(e.total || 0);
      (e.splits || []).forEach((sp) => {
        const b = breakdown[sp.bucket] !== undefined ? sp.bucket : 'other';
        breakdown[b] += Number(sp.amount || 0);
      });
    });

    const round2 = (n) => Math.round(n * 100) / 100;
    const ordersCount = dayEntries.length;
    const summary = {
      date: dateKey,
      tenant_id: req.tenant.tenant_id,
      orders_count: ordersCount,
      total_ca: round2(totalCa),
      average_basket: ordersCount > 0 ? round2(totalCa / ordersCount) : 0,
      breakdown: {
        cb: round2(breakdown.cb),
        cash: round2(breakdown.cash),
        ticket_resto: round2(breakdown.ticket_resto),
        other: round2(breakdown.other)
      },
      entries: dayEntries.slice(-50).reverse()
    };

    if (asSafeStr(req.query.format).toLowerCase() === 'csv') {
      const safeDate = safeDateSlug(dateKey, getTodayDateKey());
      const csvLines = [
        'Date;Commande;Heure;Source;Equipier;Mode;Total_TTC_EUR',
        ...dayEntries.map((e) => [
          csvSafeCell(e.date_key),
          `#${csvSafeCell(e.order_id)}`,
          new Date(e.created_at).toLocaleTimeString('fr-FR'),
          csvSafeCell(e.source || 'pos'),
          csvSafeCell(e.staff_name || ''),
          csvSafeCell(e.payment_title || e.payment_method || ''),
          Number(e.total || 0).toFixed(2).replace('.', ',')
        ].join(';')),
        '',
        `RESUME_JOUR;${safeDate};Commandes=${ordersCount};CB=${summary.breakdown.cb.toFixed(2)};Especes=${summary.breakdown.cash.toFixed(2)};TicketResto=${summary.breakdown.ticket_resto.toFixed(2)};CA_Total=${summary.total_ca.toFixed(2)}`
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="cloture-z-${sanitizeTenantId(req.tenant.tenant_id) || 'default'}-${safeDate}.csv"`);
      return res.send('\uFEFF' + csvLines.join('\r\n'));
    }

    res.json(summary);
  });
}

module.exports = { registerPosFinanceRoutes };
