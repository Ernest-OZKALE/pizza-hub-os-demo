'use strict';

const buzzerService = require('../services/buzzer-service');

/**
 * Pizza Hub OS — Routes Commandes Omnicanales, KDS Temps Réel, Suivi Live, File Retrait & Webhooks Boutique.
 * Conserve SEC-001 (Server-Side Price Authority & Anti-Spoof POS), SEC-029 (withTenantLock promos),
 * SEC-040 (RBAC manager/pos & blocage annulation payée par kds), SEC-041 (promoEvalForPi) et SEC-046 (Z clôturé immuable).
 */

function registerOrdersKdsRoutes(app, deps = {}) {
  const pass = (_req, _res, next) => next();
  const requireTenantOperator = typeof deps.requireTenantOperator === 'function' ? deps.requireTenantOperator : () => pass;
  const {
    StripeLib = null,
    sqliteStore = { dbGetKV: () => null, dbSetKV: () => {}, dbFindOfflineIdempotency: () => null, dbSaveOfflineIdempotency: () => {} },
    publicOrderLimiter = pass,
    trackOrderLimiter = pass,
    asSafeStr = (v) => String(v || ''),
    roundEur2 = (n) => Math.round((Number(n) || 0) * 100) / 100,
    normalizeText = (s) => String(s || ''),
    getTodayDateKey = () => new Date().toISOString().slice(0, 10),
    withTenantLock = (_tid, fn) => Promise.resolve().then(fn),
    isRequestVerifiedPosOperator = () => false,
    deriveOrderPaymentStatus = () => 'unpaid',
    deriveOrderChannel = () => 'Web',
    deriveOrderLifecycleStatus = () => 'NEW',
    getOrderRuntimeMeta = () => ({}),
    syncOrderRuntimeToDb = () => {},
    computeOrderVatBreakdown = () => ({ total_ht: 0, total_tva: 0, rates: {} }),
    computeOrderItemsDiff = () => ({ changed: false, summary: [] }),
    computeDynamicEta = () => 15,
    extractKdsOptionsFromItem = () => ({}),
    normalizeOrderLineItems = (o) => o,
    resolveOrderStage = () => 'prep',
    transitionOrderStage = async () => ({}),
    printOrderEscPos = async () => ({}),
    isItemSkipOven = () => false,
    isOrderAllSkipOven = () => false,
    resolveWooProductId = () => 0,
    fetchAllWooProducts = async () => [],
    buildDefaultDemoCatalog = () => [],
    readTenantCatalog = () => null,
    writeTenantCatalog = () => {},
    readTenantConfig = () => ({ modules: {} }),
    readTenantService = () => ({ orders_paused: false }),
    readTenantPayments = () => ({}),
    readTenantPromos = () => ({ codes: [], auto_rules: [] }),
    writeTenantPromos = () => {},
    evaluatePromosForTenant = () => ({ valid: true, total_discount: 0 }),
    normalizePhone = (s) => String(s || ''),
    readTenantLoyalty = () => ({ config: {}, accounts: {} }),
    writeTenantLoyalty = () => {},
    readTenantDailyZ = () => ({ entries: [] }),
    recordTenantDailyZEntry = () => {},
    readTenantZClosures = () => [],
    readTenantCancellations = () => [],
    appendTenantCancellation = () => ({}),
    readTenantTableBills = () => [],
    writeTenantTableBills = () => {},
    normalizeTableBill = (b) => b,
    addTenantTableBill = () => {},
    recordTenantOrderSales = () => {},
    emitToTenant = () => {},
    tenantStates = {}
  } = deps;

  app.get('/api/orders/history', requireTenantOperator({ roles: ['manager', 'pos'] }), async (req, res) => {
    try {
      const tid = req.tenant.tenant_id;
      const st = req.tenantState;
      const dateKey = String(req.query.date || getTodayDateKey()).slice(0, 10);
      const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);

      const dailyZ = readTenantDailyZ(tid);
      const zByOrderId = new Map();
      (dailyZ.entries || []).forEach((e) => {
        if (e && e.order_id) zByOrderId.set(Number(e.order_id), e);
      });

      const tableBills = readTenantTableBills(tid).map(normalizeTableBill);
      const billByOrderId = new Map();
      tableBills.forEach((b) => {
        if (b && b.order_id) billByOrderId.set(Number(b.order_id), b);
      });

      const cancellations = readTenantCancellations(tid);
      const cancelByOrderId = new Map();
      cancellations.forEach((c) => {
        if (c && c.order_id) cancelByOrderId.set(Number(c.order_id), c);
      });

      let rawOrders = [];
      const demoList = Array.isArray(st.demoOrders) ? st.demoOrders : [];
      rawOrders.push(...demoList);

      if (hasWc && st.wcApi) {
        try {
          const { data: wcOrders } = await st.wcApi.get('/orders?status=processing,pending,completed,cancelled,refunded&per_page=80');
          if (Array.isArray(wcOrders)) {
            const seenIds = new Set(rawOrders.map((o) => Number(o.id)));
            wcOrders.forEach((wo) => {
              if (!seenIds.has(Number(wo.id))) rawOrders.push(wo);
            });
          }
        } catch (e) {}
      }

      const toChannelCode = (ch, tableNum) => {
        if (tableNum) return 'TABLE';
        const s = String(ch || '').toUpperCase();
        if (s.includes('TABLE')) return 'TABLE';
        if (s.includes('BORNE') || s.includes('KIOSK')) return 'BORNE';
        if (s.includes('POS') || s.includes('CAISSE')) return 'CAISSE';
        return 'SITE';
      };

      const historyOrders = [];
      for (const ord of rawOrders) {
        if (!ord || !ord.id) continue;
        const createdIso = ord.date_created || new Date().toISOString();
        const ordDateKey = getTodayDateKey(new Date(createdIso));
        if (dateKey && ordDateKey && ordDateKey !== dateKey) continue;

        normalizeOrderLineItems(ord);
        const numId = Number(ord.id);
        const bill = billByOrderId.get(numId);
        const zEntry = zByOrderId.get(numId);
        const canEntry = cancelByOrderId.get(numId);
        const kdsStage = resolveOrderStage(st, ord);
        const rawCh = deriveOrderChannel(ord);
        const meta = Array.isArray(ord.meta_data) ? ord.meta_data : [];
        const tMeta = meta.find((m) => m && (m.key === '_table_number' || m.key === 'Table'));
        const tableNum = String(bill?.table_number || ord.table_number || (tMeta ? String(tMeta.value || '').replace(/^TABLE\s*/i, '') : '')).trim();
        const channel = toChannelCode(rawCh, tableNum);

        const isCancelled = ord.status === 'cancelled' || ord.status === 'refunded' || bill?.status === 'cancelled' || Boolean(canEntry);
        const paySt = deriveOrderPaymentStatus(ord, st);
        const isPaid = !isCancelled && (paySt === 'paid' || bill?.status === 'paid' || Boolean(zEntry) || ord.status === 'completed');
        const status = isCancelled ? 'cancelled' : (isPaid ? 'paid' : 'in_progress');
        const cancelReason = ord.cancel_reason || bill?.cancel_reason || canEntry?.reason || '';

        const items = (ord.line_items || []).map((li) => {
          const opts = extractKdsOptionsFromItem(li);
          const qty = Math.max(1, parseInt(li.quantity, 10) || 1);
          const lineTot = roundEur2(parseFloat(li.total ?? (Number(li.price || 0) * qty)) || 0);
          const unitP = roundEur2(li.price ?? (lineTot / qty));
          const details = [
            opts.menu_tier, opts.size, opts.crust, opts.base, opts.cooking,
            opts.menu_side ? `Side: ${opts.menu_side}` : '',
            opts.menu_drink ? `Boisson: ${opts.menu_drink}` : '',
            opts.included_sauce ? `Sauces: ${opts.included_sauce}` : '',
            opts.flavor, opts.chantilly,
            ...(Array.isArray(opts.removals) ? opts.removals.map((r) => `SANS ${r}`) : []),
            ...(Array.isArray(opts.extras) ? opts.extras.map((e) => `+ ${e}`) : []),
            opts.note
          ].filter(Boolean);
          return {
            product_id: Number(li.product_id || 0),
            name: String(li.name || 'Article'),
            quantity: qty,
            price: unitP,
            total: lineTot,
            is_comped: lineTot === 0 && unitP === 0,
            size: opts.size || '',
            crust: opts.crust || '',
            base: opts.base || '',
            cooking: opts.cooking || '',
            menu_tier: opts.menu_tier || '',
            menu_side: opts.menu_side || '',
            menu_drink: opts.menu_drink || '',
            included_sauce: opts.included_sauce || '',
            removals: opts.removals || [],
            extras: opts.extras || [],
            note: opts.note || '',
            details
          };
        });

        const feeDiscount = (Array.isArray(ord.fee_lines) ? ord.fee_lines : [])
          .filter((f) => Number(f.total || 0) < 0)
          .reduce((s, f) => s + Math.abs(Number(f.total || 0)), 0);
        const discountAmount = roundEur2(bill?.discount_amount || feeDiscount || 0);
        const subtotal = roundEur2(items.reduce((s, i) => s + i.total, 0));
        const total = roundEur2(bill ? bill.total : (parseFloat(ord.total ?? Math.max(0, subtotal - discountAmount)) || 0));

        let payments = [];
        if (bill && Array.isArray(bill.payments) && bill.payments.length > 0) {
          payments = bill.payments.map((p) => ({
            method: p.method,
            label: p.label || p.method,
            amount: roundEur2(p.amount),
            tendered: roundEur2(p.tendered ?? p.amount),
            change: roundEur2(p.change || 0)
          }));
        } else if (zEntry && Array.isArray(zEntry.splits) && zEntry.splits.length > 0) {
          payments = zEntry.splits.map((sp) => ({
            method: sp.method,
            label: sp.label || (sp.method === 'cod' ? 'Espèces' : (sp.method === 'ticket_resto' ? 'Ticket Restaurant' : (sp.method === 'contactless' ? 'Sans contact' : 'CB / TPE'))),
            amount: roundEur2(sp.amount),
            tendered: roundEur2(sp.tendered ?? sp.amount),
            change: roundEur2(sp.change || 0)
          }));
        } else if (isPaid) {
          payments = [{
            method: ord.payment_method || 'cb',
            label: ord.payment_method_title || (ord.payment_method === 'cod' ? 'Espèces' : 'CB / TPE'),
            amount: total,
            tendered: total,
            change: 0
          }];
        }

        historyOrders.push({
          id: numId,
          order_number: String(ord.number || numId),
          created_at: createdIso,
          time_label: new Date(createdIso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          channel,
          channel_label: tableNum ? `TABLE ${tableNum}` : channel,
          table_number: tableNum,
          customer_name: String(ord.billing?.first_name || (tableNum ? `Table ${tableNum}` : 'Client')),
          service: String((ord.billing?.last_name || '').replace(/[\[\]]/g, '').trim() || (tableNum ? `TABLE ${tableNum}` : 'SUR PLACE')),
          status,
          kds_stage: kdsStage,
          cancel_reason: cancelReason,
          subtotal,
          discount_amount: discountAmount,
          total,
          payment_method_title: String(bill?.payment_method_title || zEntry?.payment_title || ord.payment_method_title || ''),
          payments,
          items
        });
      }

      historyOrders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id);

      const paidList = historyOrders.filter((o) => o.status === 'paid');
      const inProgList = historyOrders.filter((o) => o.status === 'in_progress');
      const cancelledList = historyOrders.filter((o) => o.status === 'cancelled');
      const totalCa = roundEur2(paidList.reduce((s, o) => s + o.total, 0));

      res.json({
        tenant_id: tid,
        date: dateKey,
        summary: {
          total_orders: historyOrders.length,
          paid_orders: paidList.length,
          in_progress_orders: inProgList.length,
          cancelled_orders: cancelledList.length,
          total_ca: totalCa
        },
        orders: historyOrders
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/orders/:id/cancel', requireTenantOperator(), async (req, res) => {
    try {
      const tid = req.tenant.tenant_id;
      const st = req.tenantState;
      const numId = parseInt(req.params.id, 10);
      const rawReasonCode = String(req.body?.reason_code || req.body?.reason || '').trim();
      const customReasonText = String(req.body?.custom_reason || req.body?.reason || '').trim();
      if (!rawReasonCode && !customReasonText) {
        return res.status(400).json({ error: 'Motif d\'annulation obligatoire.' });
      }
      const REASON_LABELS = {
        client_abandoned: 'Client parti / abandon',
        entry_error: 'Erreur de saisie',
        out_of_stock: 'Rupture ingrédient / Mode 86',
        customer_request: 'Demande du client',
        other: 'Autre motif'
      };
      const reason = (
        (rawReasonCode === 'other' && customReasonText && customReasonText !== 'other')
          ? customReasonText
          : (REASON_LABELS[rawReasonCode] || customReasonText || rawReasonCode)
      ).slice(0, 120);
      const staffName = String(req.staffSession?.name || req.body?.staff_name || req.body?.cancelledBy || 'POS').trim().slice(0, 60);
      const refunded = Boolean(req.body?.refunded) && req.staffSession?.role !== 'kds';
      // SEC-040 (RT-01) : un écran cuisine (kds) peut annuler un ticket non encaissé (Mode 86), jamais une vente encaissée
      if (req.staffSession?.role === 'kds') {
        const paidInRuntime = st?.orderPaymentStatus?.get?.(numId) === 'paid';
        const paidInZ = (readTenantDailyZ(tid).entries || []).some((e) => Number(e.order_id) === numId);
        if (paidInRuntime || paidInZ) {
          return res.status(403).json({ error: 'Commande déjà encaissée : annulation réservée à la caisse POS / manager.' });
        }
      }
      const cancelledAt = new Date().toISOString();
      const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);

      let orderTotal = 0;
      let tableNum = '';

      const rt = getOrderRuntimeMeta(st, numId);
      rt.lifecycle_status = 'CANCELLED';
      rt.cancel_reason = reason;
      rt.cancelled_by = staffName;
      rt.cancelled_at = cancelledAt;
      rt.refunded = refunded;

      const demoOrd = (Array.isArray(st.demoOrders) ? st.demoOrders : []).find((o) => Number(o.id) === numId);
      if (demoOrd) {
        demoOrd.status = 'cancelled';
        demoOrd.lifecycle_status = 'CANCELLED';
        demoOrd.cancel_reason = reason;
        demoOrd.cancelReason = reason;
        demoOrd.cancelledBy = staffName;
        demoOrd.cancelledAt = cancelledAt;
        demoOrd.refunded = refunded;
        demoOrd.kds_stage = 'completed';
        orderTotal = roundEur2(parseFloat(demoOrd.total || 0) || 0);
        tableNum = String(demoOrd.table_number || '');
      }

      if (hasWc && st.wcApi && !Number.isNaN(numId)) {
        try {
          const { data: wcUpd } = await st.wcApi.put(`/orders/${numId}`, {
            status: 'cancelled',
            meta_data: [
              { key: '_lifecycle_status', value: 'CANCELLED' },
              { key: '_cancel_reason', value: reason },
              { key: '_cancelled_by', value: staffName },
              { key: '_refunded', value: refunded ? '1' : '0' },
              { key: '_kds_stage', value: 'completed' }
            ]
          });
          if (!orderTotal && wcUpd?.total) orderTotal = roundEur2(parseFloat(wcUpd.total) || 0);
        } catch (e) {}
      }

      // Option KDS 1-clic : passer les articles concernés en rupture Mode 86
      const oosIds = Array.isArray(req.body?.out_of_stock_product_ids) ? req.body.out_of_stock_product_ids : [];
      const marked86 = [];
      if (oosIds.length > 0) {
        const localCat = readTenantCatalog(tid);
        let catDirty = false;
        for (const rawPid of oosIds) {
          const pid = parseInt(rawPid, 10);
          if (!Number.isInteger(pid) || pid <= 0) continue;
          if (localCat && Array.isArray(localCat.products)) {
            const p = localCat.products.find((x) => Number(x.id) === pid);
            if (p) {
              p.stock_status = 'outofstock';
              catDirty = true;
            }
          }
          if (hasWc && st.wcApi) {
            st.wcApi.put(`/products/${pid}`, { stock_status: 'outofstock' }).catch(() => {});
          }
          emitToTenant(tid, 'catalog_stock_updated', { product_id: pid, stock_status: 'outofstock' });
          marked86.push(pid);
        }
        if (catDirty && localCat) writeTenantCatalog(tid, localCat.products, localCat.categories || []);
      }

      st.orderStages.set(numId, 'completed');
      if (st.orderPaymentStatus) st.orderPaymentStatus.set(numId, 'cancelled');

      const bills = readTenantTableBills(tid).map(normalizeTableBill);
      const bill = bills.find((b) => Number(b.order_id) === numId);
      if (bill) {
        bill.status = 'cancelled';
        bill.cancel_reason = reason;
        bill.cancelled_at = cancelledAt;
        if (!orderTotal) orderTotal = bill.total;
        if (!tableNum) tableNum = bill.table_number;
        writeTenantTableBills(tid, bills);
        emitToTenant(tid, 'table_bills_updated', bills.filter((x) => x.status === 'unpaid'));
      }

      const zStore = readTenantDailyZ(tid);
      const closedDates = new Set(readTenantZClosures(tid).map((c) => String(c?.date || '').slice(0, 10)).filter(Boolean));
      const targetEntry = (zStore.entries || []).find((e) => Number(e.order_id) === numId);
      let zModified = false;
      if (targetEntry && closedDates.has(String(targetEntry.date_key || '').slice(0, 10))) {
        // RT-08 / NF525 : journée déjà clôturée en Z -> conserver l'entrée historique immuable et inscrire un avoir compensatoire ce jour
        const alreadyReversed = (zStore.entries || []).some((e) => e.type === 'cancellation_reversal' && Number(e.orig_order_id) === numId);
        if (!alreadyReversed) {
          const revAmt = -Math.abs(roundEur2(targetEntry.total || orderTotal || 0));
          zStore.entries.push({
            order_id: -Math.abs(numId),
            orig_order_id: numId,
            type: 'cancellation_reversal',
            date_key: getTodayDateKey(),
            created_at: cancelledAt,
            total: revAmt,
            discount_amount: 0,
            comped_amount: 0,
            payment_method: targetEntry.payment_method || 'refund',
            payment_title: `Avoir / Annulation #${numId}`,
            splits: Array.isArray(targetEntry.splits)
              ? targetEntry.splits.map((sp) => ({ ...sp, amount: -Math.abs(roundEur2(sp.amount || 0)), tendered: 0, change: 0 }))
              : [{ bucket: 'other', method: 'refund', label: `Avoir #${numId}`, amount: revAmt, tendered: 0, change: 0 }],
            staff_name: staffName,
            source: 'pos_cancel',
            items_count: 0
          });
          zModified = true;
        }
      } else if (targetEntry) {
        zStore.entries = (zStore.entries || []).filter((e) => Number(e.order_id) !== numId);
        zModified = true;
      }
      if (zModified) {
        zStore.updated_at = cancelledAt;
        sqliteStore.dbSetKV('daily_z', tid, zStore);
        if (tenantStates[tid]) tenantStates[tid].dailyZ = zStore;
      }

      const logEntry = appendTenantCancellation(tid, {
        type: 'order_cancel',
        order_id: numId,
        table_number: tableNum,
        amount: orderTotal,
        reason,
        reason_code: rawReasonCode,
        refunded,
        staff_name: staffName,
        marked_86: marked86
      });

      const cancelPayload = {
        id: numId,
        order_id: numId,
        order_number: String(numId),
        status: 'cancelled',
        lifecycle_status: 'CANCELLED',
        cancel_reason: reason,
        cancelReason: reason,
        cancelledBy: staffName,
        cancelledAt,
        refunded,
        reason,
        kds_stage: 'completed',
        total: orderTotal,
        table_number: tableNum,
        marked_86: marked86
      };
      emitToTenant(tid, 'order:cancelled', cancelPayload);
      emitToTenant(tid, 'order:updated', cancelPayload);
      emitToTenant(tid, 'orders:update', { type: 'cancelled', id: numId, reason, cancelledBy: staffName });
      res.json({ success: true, id: numId, status: 'cancelled', lifecycle_status: 'CANCELLED', reason, refunded, marked_86: marked86, cancellation: logEntry });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // File d'attente publique strictement anonymisée pour l'écran Retrait TV (numéro + étape uniquement, zéro PII)
  app.get('/api/pickup/queue', async (req, res) => {
    try {
      const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);
      let list = [];
      if (!hasWc) {
        list = Array.isArray(req.tenantState.demoOrders) ? req.tenantState.demoOrders : [];
      } else {
        const { data } = await req.tenantState.wcApi.get('/orders?status=processing,pending&per_page=40');
        list = Array.isArray(data) ? data : [];
      }
      const sanitized = list
        .map((order) => {
          const stage = resolveOrderStage(req.tenantState, order);
          const lifecycle = deriveOrderLifecycleStatus(order, req.tenantState);
          const rt = getOrderRuntimeMeta(req.tenantState, order.id);
          const bz = buzzerService.extractOrderBuzzerInfo(order, rt);
          return {
            id: Number(order.id),
            number: String(order.number || order.id),
            kds_stage: stage,
            status: order.status,
            lifecycle_status: lifecycle,
            bipper_number: bz.bipper_number,
            buzzer_rang_at: bz.buzzer_rang_at,
            buzzer_ring_count: bz.buzzer_ring_count
          };
        })
        .filter((o) => o.status !== 'cancelled' && o.lifecycle_status !== 'CANCELLED' && o.status !== 'completed' && o.kds_stage !== 'completed' && o.lifecycle_status !== 'COMPLETED' && o.lifecycle_status !== 'AWAITING_PAYMENT' && o.kds_stage !== 'awaiting_payment');
      res.json(sanitized);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/orders', requireTenantOperator({ roles: ['manager', 'pos', 'kds'] }), async (req, res) => {
    try {
      const reqMod = String(req.headers['x-app-module'] || req.query?.module || '').toLowerCase();
      const includeAwaiting = req.query?.include_awaiting === '1' || reqMod === 'pos';
      const tenantCfg = readTenantConfig(req.tenant);
      const allowUnpaidOnKds = Boolean(tenantCfg.modules.kioskSendUnpaidToKitchen);
      const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);

      const enrichOrder = (order) => {
        normalizeOrderLineItems(order);
        const stage = resolveOrderStage(req.tenantState, order);
        const payment_status = deriveOrderPaymentStatus(order, req.tenantState);
        const order_channel = deriveOrderChannel(order);
        const lifecycle_status = deriveOrderLifecycleStatus(order, req.tenantState);
        const rt = getOrderRuntimeMeta(req.tenantState, order.id);
        const bz = buzzerService.extractOrderBuzzerInfo(order, rt);
        return {
          ...order,
          kds_stage: stage,
          lifecycle_status,
          payment_status,
          order_channel,
          is_priority: Boolean(order.is_priority || rt.is_priority),
          is_paused: Boolean(order.is_paused || rt.is_paused),
          revision: Number(order.revision || rt.revision || 1),
          last_diff: order.last_diff || rt.last_diff || null,
          bipper_number: bz.bipper_number,
          buzzer_rang_at: bz.buzzer_rang_at,
          buzzer_ring_count: bz.buzzer_ring_count
        };
      };

      const filterVisible = (o) => {
        if (o.status === 'cancelled' || o.lifecycle_status === 'CANCELLED') return false;
        if (o.status === 'completed' || o.kds_stage === 'completed' || o.lifecycle_status === 'COMPLETED') return false;
        if (o.lifecycle_status === 'AWAITING_PAYMENT' || o.kds_stage === 'awaiting_payment') {
          return includeAwaiting || allowUnpaidOnKds;
        }
        return true;
      };

      if (!hasWc) {
        const activeDemo = (Array.isArray(req.tenantState.demoOrders) ? req.tenantState.demoOrders : [])
          .map(enrichOrder)
          .filter(filterVisible);
        return res.json(activeDemo);
      }
      const { data } = await req.tenantState.wcApi.get('/orders?status=processing,pending&per_page=40');
      const enriched = data.map(enrichOrder).filter(filterVisible);
      res.json(enriched);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/orders/:id/track', trackOrderLimiter, async (req, res) => {
    try {
      const rawParam = String(req.params.id || '').replace(/^#/, '').trim();
      const numericId = parseInt(rawParam, 10);
      const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);

      let order = null;
      let activeOrders = [];

      // 1. Chercher d'abord dans les commandes en mémoire du tenant (essais / mode sans WC)
      const demoList = Array.isArray(req.tenantState.demoOrders) ? req.tenantState.demoOrders : [];
      const foundDemo = demoList.find(
        (o) => String(o.id) === rawParam || String(o.number || '') === rawParam || (!Number.isNaN(numericId) && Number(o.id) === numericId)
      );
      if (foundDemo) {
        order = foundDemo;
        activeOrders = demoList.filter((o) => o.status !== 'completed');
      } else if (hasWc && !Number.isNaN(numericId)) {
        const { data: wcOrder } = await req.tenantState.wcApi.get(`/orders/${numericId}`);
        order = wcOrder;
        try {
          const { data: openOrders } = await req.tenantState.wcApi.get('/orders?status=processing,pending&per_page=30');
          if (Array.isArray(openOrders)) activeOrders = openOrders;
        } catch (e) {}
      }

      if (!order) {
        return res.status(404).json({ error: 'Commande non trouvée' });
      }

      normalizeOrderLineItems(order);
      const stage = resolveOrderStage(req.tenantState, order);
      const etaInfo = computeDynamicEta(req.tenantState, order, stage, activeOrders);
      const channel = deriveOrderChannel(order);
      const tableMeta = (Array.isArray(order.meta_data) ? order.meta_data : []).find((m) => m && (m.key === '_table_number' || m.key === 'Table'));
      const tableNum = String(order.table_number || (tableMeta ? String(tableMeta.value || '').replace(/^TABLE\s*/i, '') : '')).trim();

      const lifecycleStatus = deriveOrderLifecycleStatus(order, req.tenantState);
      const rt = getOrderRuntimeMeta(req.tenantState, order.id);
      const paymentStatus = deriveOrderPaymentStatus(order, req.tenantState);
      const bz = buzzerService.extractOrderBuzzerInfo(order, rt);
      const tCfg = readTenantConfig(req.tenant) || { modules: {}, design: {} };
      const googleReviewUrl = buzzerService.sanitizeGoogleReviewUrl(tCfg.design?.googleReviewUrl || tCfg.modules?.googleReviewUrl || '');
      const enableGoogleReviewBoost = tCfg.modules?.enableGoogleReviewBoost !== false && Boolean(googleReviewUrl);

      res.json({
        id: order.id,
        order_number: String(order.number || order.id),
        tenant_id: req.tenant.tenant_id,
        status: order.status,
        lifecycle_status: lifecycleStatus,
        payment_status: paymentStatus,
        stage,
        kds_stage: stage,
        is_priority: Boolean(order.is_priority || rt.is_priority),
        is_paused: Boolean(order.is_paused || rt.is_paused),
        revision: Number(order.revision || rt.revision || 1),
        cancel_reason: order.cancel_reason || rt.cancel_reason || '',
        total: order.total || '',
        table_number: tableNum,
        bipper_number: bz.bipper_number,
        buzzer_rang_at: bz.buzzer_rang_at,
        buzzer_ring_count: bz.buzzer_ring_count,
        google_review_url: enableGoogleReviewBoost ? googleReviewUrl : '',
        google_review_incentive: String(tCfg.modules?.googleReviewIncentiveText || 'Votre avis 5★ aide énormément notre équipe !'),
        order_channel: channel,
        eta_minutes: etaInfo.eta_minutes,
        queue_ahead: etaInfo.queue_ahead,
        active_kds_orders: etaInfo.active_kds_orders,
        all_skip_oven: isOrderAllSkipOven(order.line_items),
        date_created: order.date_created,
        service: (order.billing?.last_name || '').replace(/[\[\]]/g, '').trim() || 'SUR PLACE',
        client_name: order.billing?.first_name || 'Client',
        line_items: order.line_items || [],
        items: (order.line_items || []).map((i) => {
          const skipOven = isItemSkipOven(i);
          const opts = extractKdsOptionsFromItem(i);
          return {
            name: i.name, quantity: i.quantity, total: i.total || '', format: opts.size, crust: opts.crust, base: opts.base,
            cooking: opts.cooking, menu_tier: opts.menu_tier, menu_side: opts.menu_side, menu_drink: opts.menu_drink,
            flavor: opts.flavor, chantilly: opts.chantilly,
            removals: opts.removals, extras: opts.extras, note: opts.note,
            included_sauce: opts.included_sauce, bundle_name: opts.bundle_name, skip_oven: skipOven
          };
        })
      });
    } catch (err) {
      res.status(404).json({ error: 'Commande non trouvée' });
    }
  });

  app.get('/api/orders/buzzers/active', requireTenantOperator({ roles: ['manager', 'pos', 'kds'] }), async (req, res) => {
    try {
      const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);
      let list = [];
      if (!hasWc) {
        list = Array.isArray(req.tenantState.demoOrders) ? req.tenantState.demoOrders : [];
      } else {
        try {
          const { data } = await req.tenantState.wcApi.get('/orders?status=processing,pending&per_page=40');
          if (Array.isArray(data)) list = data;
        } catch (_e) {}
      }
      const inUse = buzzerService.listActiveBuzzersInUse(list, req.tenantState);
      const suggestedNext = buzzerService.suggestNextFreeBuzzer(list, req.tenantState, 24);
      res.json({ tenant_id: req.tenant.tenant_id, in_use: inUse, suggested_next: suggestedNext });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/orders/:id/ring-buzzer', requireTenantOperator({ roles: ['manager', 'pos', 'kds'] }), async (req, res) => {
    try {
      const numId = parseInt(req.params.id, 10);
      if (!Number.isInteger(numId) || numId <= 0) {
        return res.status(400).json({ error: 'Identifiant commande invalide.' });
      }
      const tid = req.tenant.tenant_id;
      const st = req.tenantState;
      const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);
      let ord = (Array.isArray(st.demoOrders) ? st.demoOrders : []).find((o) => Number(o.id) === numId) || null;
      if (!ord && hasWc && st.wcApi) {
        try {
          const { data: wcFetched } = await st.wcApi.get(`/orders/${numId}`);
          ord = wcFetched;
        } catch (_e) {}
      }
      if (!ord) {
        return res.status(404).json({ error: `Commande #${numId} introuvable.` });
      }
      const rt = getOrderRuntimeMeta(st, numId);
      const overrideBip = req.body?.bipper_number !== undefined ? buzzerService.sanitizeBuzzerNumber(req.body.bipper_number) : '';
      if (overrideBip) {
        rt.bipper_number = overrideBip;
        rt.bipper_explicit = true;
        ord.bipper_number = overrideBip;
      }
      const bz = buzzerService.extractOrderBuzzerInfo(ord, rt);
      if (!bz.bipper_number) {
        return res.status(400).json({ error: 'Aucun numéro de bipeur n\'est associé à cette commande.' });
      }
      rt.bipper_number = bz.bipper_number;
      rt.buzzer_rang_at = new Date().toISOString();
      rt.buzzer_ring_count = Math.max(1, Number(rt.buzzer_ring_count || 0) + 1);
      ord.bipper_number = bz.bipper_number;
      ord.buzzer_rang_at = rt.buzzer_rang_at;
      ord.buzzer_ring_count = rt.buzzer_ring_count;
      syncOrderRuntimeToDb(tid, numId, st);

      const payload = {
        id: numId,
        order_id: numId,
        order_number: String(ord.number || numId),
        bipper_number: bz.bipper_number,
        rang_at: rt.buzzer_rang_at,
        ring_count: rt.buzzer_ring_count,
        triggered_by: req.staffSession?.name || req.staffSession?.role || 'KDS'
      };
      emitToTenant(tid, 'buzzer:ring', payload);
      emitToTenant(tid, 'order:updated', { id: numId, order_id: numId, bipper_number: bz.bipper_number, buzzer_rang_at: rt.buzzer_rang_at, buzzer_ring_count: rt.buzzer_ring_count, order: ord });
      res.json({ success: true, ...payload });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.patch('/api/orders/:id/stage', requireTenantOperator(), async (req, res) => {
    try {
      const { id } = req.params;
      const { stage } = req.body || {};
      if (!['prep', 'oven', 'ready', 'completed'].includes(stage)) {
        return res.status(400).json({ error: 'Stage KDS invalide' });
      }
      await transitionOrderStage(req.tenant, id, stage);
      res.json({ success: true, id: parseInt(id, 10), stage });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Changer statut dans les deux sens (avancer / Undo) + drapeaux isPriority (Rush) et isPaused (Pause)
  app.post('/api/orders/:id/status', requireTenantOperator(), async (req, res) => {
    try {
      const tid = req.tenant.tenant_id;
      const st = req.tenantState;
      const numId = parseInt(req.params.id, 10);
      if (!Number.isInteger(numId) || numId <= 0) {
        return res.status(400).json({ error: 'Identifiant commande invalide.' });
      }
      const b = req.body || {};
      const rt = getOrderRuntimeMeta(st, numId);
      const demoOrd = (Array.isArray(st.demoOrders) ? st.demoOrders : []).find((o) => Number(o.id) === numId);

      const statusToStage = {
        AWAITING_PAYMENT: 'awaiting_payment',
        NEW: 'prep',
        PENDING: 'prep',
        PREPARING: 'oven',
        READY: 'ready',
        COMPLETED: 'completed',
        prep: 'prep',
        oven: 'oven',
        ready: 'ready',
        completed: 'completed'
      };
      const stageToLifecycle = {
        awaiting_payment: 'AWAITING_PAYMENT',
        prep: 'NEW',
        oven: 'PREPARING',
        ready: 'READY',
        completed: 'COMPLETED'
      };

      let nextStage = null;
      if (b.stage && statusToStage[b.stage]) nextStage = statusToStage[b.stage];
      else if (b.status && statusToStage[String(b.status).toUpperCase()]) nextStage = statusToStage[String(b.status).toUpperCase()];

      if (b.isPriority !== undefined) {
        rt.is_priority = Boolean(b.isPriority);
        if (demoOrd) demoOrd.is_priority = rt.is_priority;
      }
      if (b.isPaused !== undefined) {
        rt.is_paused = Boolean(b.isPaused);
        if (demoOrd) demoOrd.is_paused = rt.is_paused;
      }

      if (nextStage && ['prep', 'oven', 'ready', 'completed'].includes(nextStage)) {
        rt.lifecycle_status = stageToLifecycle[nextStage] || 'NEW';
        if (demoOrd) demoOrd.lifecycle_status = rt.lifecycle_status;
        await transitionOrderStage(req.tenant, numId, nextStage);
      }

      const currentStage = nextStage || st.orderStages.get(numId) || 'prep';
      const currentLifecycle = rt.lifecycle_status || stageToLifecycle[currentStage] || 'NEW';

      const payload = {
        id: numId,
        order_id: numId,
        stage: currentStage,
        kds_stage: currentStage,
        lifecycle_status: currentLifecycle,
        is_priority: rt.is_priority,
        is_paused: rt.is_paused,
        order: demoOrd || null
      };
      emitToTenant(tid, 'order:status_changed', payload);
      emitToTenant(tid, 'order:updated', payload);
      res.json({ success: true, ...payload });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/orders/:id/recall', requireTenantOperator(), async (req, res) => {
    try {
      const numericId = parseInt(req.params.id, 10);
      const targetStage = ['prep', 'oven', 'ready'].includes(req.body?.stage) ? req.body.stage : 'ready';
      const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);
      let data = null;
      if (!hasWc) {
        const demoOrd = (Array.isArray(req.tenantState.demoOrders) ? req.tenantState.demoOrders : []).find((o) => Number(o.id) === numericId);
        if (!demoOrd) return res.status(404).json({ error: 'Commande introuvable.' });
        demoOrd.status = 'processing';
        demoOrd.kds_stage = targetStage;
        data = demoOrd;
      } else {
        const resp = await req.tenantState.wcApi.put(`/orders/${numericId}`, {
          status: 'processing',
          meta_data: [{ key: '_kds_stage', value: targetStage }]
        });
        data = resp.data;
      }
      normalizeOrderLineItems(data);
      req.tenantState.orderStages.set(numericId, targetStage);
      data.kds_stage = targetStage;

      emitToTenant(req.tenant.tenant_id, 'order_recalled', data);
      emitToTenant(req.tenant.tenant_id, 'kds_stage_changed', { id: numericId, order_id: numericId, stage: targetStage });
      emitToTenant(req.tenant.tenant_id, 'order:updated', { id: numericId, order_id: numericId, kds_stage: targetStage, stage: targetStage, order: data });
      emitToTenant(req.tenant.tenant_id, 'orders:update', { type: 'recall', id: numericId, stage: targetStage, order: data });
      emitToTenant(req.tenant.tenant_id, 'queue_updated', { id: numericId, stage: targetStage });
      res.json({ success: true, order: data });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/orders/:id/print', requireTenantOperator(), async (req, res) => {
    try {
      const { id } = req.params;
      const { data: order } = await req.tenantState.wcApi.get(`/orders/${id}`);
      printOrderEscPos(req.tenant, order);
      emitToTenant(req.tenant.tenant_id, 'reprint_order', order);
      res.json({ success: true, message: `Ticket #${id} réimprimé` });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post(['/api/webhook/panic', '/api/webhook/store-status'], requireTenantOperator(), (req, res) => {
    const storeStatus = req.body?.data?.status || req.body?.status || 'active';
    emitToTenant(req.tenant.tenant_id, 'store_status_changed', { status: storeStatus });
    res.status(200).json({ success: true, status: storeStatus });
  });

  app.post('/api/webhook/catalog-86', requireTenantOperator(), (req, res) => {
    const data = req.body?.data || req.body;
    emitToTenant(req.tenant.tenant_id, 'catalog_stock_updated', data);
    res.status(200).json({ success: true });
  });

  app.post('/api/webhook/branding', requireTenantOperator(), (req, res) => {
    const data = req.body?.data || req.body;
    emitToTenant(req.tenant.tenant_id, 'branding_updated', data);
    res.status(200).json({ success: true });
  });

  app.post('/api/webhook/rush_mode', requireTenantOperator(), (req, res) => {
    const data = req.body?.data || req.body;
    emitToTenant(req.tenant.tenant_id, 'rush_mode_changed', data);
    res.status(200).json({ success: true });
  });


  app.post('/api/orders', (req, res, next) => {
    if (isRequestVerifiedPosOperator(req, req.tenant)) return next();
    return publicOrderLimiter(req, res, next);
  }, (req, res) => {
    const payload = req.body;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return res.status(400).json({ error: 'Payload commande JSON invalide.' });
    }
    const tenant = req.tenant;
    const st = req.tenantState;
    const verifiedOperator = isRequestVerifiedPosOperator(req, tenant);
    const reqMod = verifiedOperator
      ? asSafeStr(req.headers['x-app-module'] || req.query?.module || payload.source).toLowerCase()
      : asSafeStr(payload.source).toLowerCase();

    // Lot 4 : Idempotence Mode Offline POS (empêche tout doublon lors d'une resynchronisation)
    const clientUuid = asSafeStr(payload.client_uuid).trim().slice(0, 80);
    if (clientUuid) {
      const existingOffline = sqliteStore.dbFindOfflineIdempotency(tenant.tenant_id, clientUuid);
      if (existingOffline && existingOffline.response) {
        return res.status(200).json({ ...existingOffline.response, idempotent_replay: true });
      }
    }

    if (!Array.isArray(payload.line_items) || payload.line_items.length === 0 || payload.line_items.length > 100) {
      return res.status(400).json({ error: 'Panier vide ou invalide.' });
    }

    // Pause Commandes (Rush) : bloque Web / Mobile / Borne sans bloquer une caisse POS réellement authentifiée
    const svcCfg = readTenantService(tenant.tenant_id);
    if (svcCfg.orders_paused && !(verifiedOperator && reqMod === 'pos')) {
      return res.status(503).json({
        error: svcCfg.pause_message || 'Commandes temporairement en pause (Rush cuisine).',
        code: 'ORDERS_PAUSED'
      });
    }

    const processOrder = async () => {
      const pizzaMetaKeys = new Set(['format', 'base', 'taille', 'size', 'sauce', 'pate', 'pâte', 'crust', 'retraits', 'note']);
      const rawLineItems = Array.isArray(payload.line_items) ? payload.line_items : [];
      const initialStage = isOrderAllSkipOven(rawLineItems) ? 'ready' : 'prep';

      // Vecteurs 4 & 5 : Chargement systématique du catalogue officiel du tenant (Server-Side Price Authority + Mode 86)
      let productsList = [];
      const localCat = readTenantCatalog(tenant.tenant_id);
      if (localCat && Array.isArray(localCat.products) && localCat.products.length > 0) {
        productsList = localCat.products;
      } else {
        try { productsList = await fetchAllWooProducts(tenant); }
        catch (e) { productsList = buildDefaultDemoCatalog(); }
      }
      const productById = new Map(productsList.map((p) => [Number(p.id), p]));

      const wcLineItems = [];
      // Vecteur 4 : Ne jamais accepter de fee_lines arbitraires (ex. montants négatifs) depuis le client
      const wcFeeLines = [];

      for (const item of rawLineItems) {
        // Vecteur 5 : Validation stricte de la quantité (entier 1..50, rejet NaN/Infinity/négatif/décimal)
        const rawQty = Number(item?.quantity);
        if (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 1 || rawQty > 50) {
          const qErr = new Error('Quantité invalide : entier entre 1 et 50 requis.');
          qErr.statusCode = 400;
          throw qErr;
        }
        const safeQty = rawQty;

        const skipOven = isItemSkipOven(item);
        let cleanedMeta = Array.isArray(item.meta_data)
          ? item.meta_data.map((m) => ({ key: String(m?.key || '').trim().slice(0, 64), value: String(m?.value ?? '').trim().slice(0, 300) })).filter((m) => m.key !== '' && m.value !== '')
          : [];

        const upsertMeta = (key, val) => {
          const cleanKey = String(key || '').trim();
          const cleanVal = Array.isArray(val) ? val.map((v) => String(v || '').trim()).filter(Boolean).join(', ') : String(val ?? '').trim();
          if (!cleanKey || !cleanVal) return;
          const already = cleanedMeta.some((m) => normalizeText(m.key) === normalizeText(cleanKey));
          if (!already) cleanedMeta.push({ key: cleanKey, value: cleanVal.slice(0, 300) });
        };

        if (!skipOven) {
          upsertMeta('Menu', item.menu_tier);
          upsertMeta('Format', item.size);
          upsertMeta('Pâte', item.crust);
          upsertMeta('Base', item.base);
          upsertMeta('Cuisson', item.cooking);
          upsertMeta('Accompagnement', item.menu_side);
          upsertMeta('Boisson', item.menu_drink);
          upsertMeta('Retraits', item.removals);
          upsertMeta('Note', item.note);
        }
        upsertMeta('Parfum', item.flavor);
        upsertMeta('Chantilly', item.chantilly);
        upsertMeta('Extras', item.extras);
        upsertMeta('Sauces incluses', item.included_sauce);
        upsertMeta('Formule', item.bundle_name);
        upsertMeta('Convive', item.added_by || item.addedBy);

        if (skipOven) {
          cleanedMeta = cleanedMeta.filter((m) => !pizzaMetaKeys.has(m.key.trim().toLowerCase()));
          if (!cleanedMeta.some((m) => m.key === '_skip_oven')) {
            cleanedMeta.push({ key: '_skip_oven', value: '1' });
          }
        }

        const resolvedProductId = parseInt(resolveWooProductId(item, productsList), 10) || 0;
        const officialProd = productById.get(resolvedProductId);
        if (!officialProd) {
          const nfErr = new Error(`Produit introuvable dans le catalogue officiel (id=${resolvedProductId}).`);
          nfErr.statusCode = 400;
          throw nfErr;
        }
        if (officialProd.stock_status === 'outofstock' || (officialProd.status && officialProd.status !== 'publish')) {
          const oosErr = new Error(`Le produit « ${officialProd.name} » est actuellement indisponible (Mode 86).`);
          oosErr.statusCode = 409;
          throw oosErr;
        }

        // Vecteur 4 & 5 : Prix recalculé 100 % côté serveur (prix officiel produit/variation)
        let authoritativeUnitPrice = Math.max(0, parseFloat(officialProd.price ?? officialProd.regular_price ?? 0) || 0);
        const wcItem = {
          product_id: resolvedProductId,
          quantity: safeQty,
          name: String(officialProd.name || '').trim()
        };

        if (item.variation_id && parseInt(item.variation_id, 10) > 0) {
          const reqVarId = parseInt(item.variation_id, 10);
          const prodVars = Array.isArray(officialProd.variations) ? officialProd.variations : [];
          if (prodVars.length > 0) {
            const matchedVar = prodVars.find((v) => Number(typeof v === 'object' ? v.id : v) === reqVarId);
            if (!matchedVar) {
              const varErr = new Error(`Variation ${reqVarId} invalide pour le produit « ${officialProd.name} ».`);
              varErr.statusCode = 400;
              throw varErr;
            }
            if (typeof matchedVar === 'object' && matchedVar.price !== undefined) {
              authoritativeUnitPrice = Math.max(0, parseFloat(matchedVar.price) || authoritativeUnitPrice);
            }
          }
          wcItem.variation_id = reqVarId;
        }

        const computedLineTotal = (Math.round(authoritativeUnitPrice * safeQty * 100) / 100).toFixed(2);
        wcItem.subtotal = computedLineTotal;
        wcItem.total = computedLineTotal;

        if (cleanedMeta.length > 0) {
          wcItem.meta_data = cleanedMeta;
        }
        wcLineItems.push(wcItem);
      }

      const metaData = (Array.isArray(payload.meta_data) ? payload.meta_data : [])
        .filter((m) => m.key !== '_kds_stage')
        .map((m) => ({ key: String(m.key || ''), value: String(m.value ?? '') }));
      metaData.push({ key: '_kds_stage', value: initialStage });

      const scheduledSlot = String(payload.scheduled_slot || '').trim();
      if (scheduledSlot && scheduledSlot.toUpperCase() !== 'ASAP') {
        metaData.push({ key: '_scheduled_slot', value: scheduledSlot });
        metaData.push({ key: 'Créneau', value: scheduledSlot });
      }
      const posStaffName = String(payload.pos_staff_name || '').trim();
      if (posStaffName) {
        metaData.push({ key: '_pos_staff_name', value: posStaffName });
        metaData.push({ key: 'Équipier', value: posStaffName });
      }
      const tableNumMeta = String(payload.table_number || '').trim();
      if (tableNumMeta) {
        metaData.push({ key: '_table_number', value: tableNumMeta });
        metaData.push({ key: 'Table', value: 'TABLE ' + tableNumMeta });
        const guestsArr = Array.isArray(payload.table_guests) ? payload.table_guests.map(g => String(g || '').trim()).filter(Boolean) : [];
        if (guestsArr.length) {
          metaData.push({ key: '_table_guests', value: guestsArr.join(', ') });
          metaData.push({ key: 'Convives', value: guestsArr.join(', ') });
        }
      }
      const rawSourceClaim = String(payload.source || '').toLowerCase();
      // SEC-001 : Un appelant anonyme ne peut JAMAIS usurper source='pos', ni forcer set_paid=true / payment_status='paid'
      const srcRaw = (rawSourceClaim === 'pos' && !verifiedOperator) ? 'web' : rawSourceClaim;
      const channelLabel = tableNumMeta
        ? `Table ${tableNumMeta}`
        : (srcRaw === 'kiosk' ? 'Borne' : (srcRaw === 'pos' ? 'POS' : (String(payload.customer_note || '').toLowerCase().includes('app mobile') ? 'App' : 'Web')));
      metaData.push({ key: '_order_source', value: channelLabel });

      const pmLower = String(payload.payment_method || '').toLowerCase();
      const tenantCfg = readTenantConfig(tenant);
      const isDemoTenant = (tenant.environment || (tenant.tenant_id === 'default' ? 'demo' : 'production')) === 'demo';
      const isOperatorPos = verifiedOperator && srcRaw === 'pos';

      // Remise / Offert autorisés UNIQUEMENT sur caisse POS réellement authentifiée (jamais par simple !posEnablePinLock)
      let authorizedDiscount = 0;
      if (isOperatorPos) {
        const reqDisc = Math.max(0, roundEur2(payload.discount_amount || 0));
        if (reqDisc > 0) {
          authorizedDiscount = reqDisc;
          wcFeeLines.push({ name: String(payload.discount_label || 'Remise POS').slice(0, 80), total: (-reqDisc).toFixed(2) });
        }
        rawLineItems.forEach((rawIt, idx) => {
          if (rawIt?.is_comped && wcLineItems[idx]) {
            wcLineItems[idx].is_comped = true;
            wcLineItems[idx].orig_price = roundEur2(parseFloat(wcLineItems[idx].total || 0) / Math.max(1, wcLineItems[idx].quantity || 1));
            wcLineItems[idx].subtotal = '0.00';
            wcLineItems[idx].total = '0.00';
          }
        });
      }

      // Calcul du sous-total serveur pour vérification stricte des paiements Stripe
      const serverItemsTotal = roundEur2(wcLineItems.reduce((s, it) => s + (parseFloat(it.total || 0) || 0), 0));
      let isOrderPaid = false;
      let verifiedStripePiId = '';
      if (isOperatorPos) {
        isOrderPaid = payload.payment_status === 'paid'
          || payload.set_paid === true
          || srcRaw === 'pos'
          || ['card', 'kiosk_nfc', 'contactless', 'stripe', 'ticket_resto', 'check', 'voucher', 'mixed'].includes(pmLower);
      } else if (verifiedOperator && payload.set_paid === true && !payload.stripe_payment_intent_id) {
        // Appel serveur-à-serveur authentifié (ex. webhook WooCommerce déjà encaissé)
        isOrderPaid = true;
      } else if (payload.stripe_payment_intent_id) {
        // Vérification cryptographique & API obligatoire auprès de Stripe côté serveur (+ anti-replay)
        const payCfg = readTenantPayments(tenant.tenant_id);
        const piId = asSafeStr(payload.stripe_payment_intent_id).trim();
        const redeemedPis = sqliteStore.dbGetKV('redeemed_stripe_pis', tenant.tenant_id, {}) || {};
        if (piId && redeemedPis[piId]) {
          const repErr = new Error('Ce paiement Stripe a déjà été validé pour une autre commande.');
          repErr.statusCode = 409;
          throw repErr;
        }
        if (StripeLib && payCfg.secret_key && /^pi_[A-Za-z0-9_]+$/.test(piId)) {
          try {
            const stripe = new StripeLib(payCfg.secret_key);
            const pi = await stripe.paymentIntents.retrieve(piId);
            const piTenant = String(pi?.metadata?.tenant_id || '');
            let verifiedLoyaltyCreditEur = 0;
            const loyaltyPhoneForPi = normalizePhone(asSafeStr(payload.loyalty_phone || payload.billing?.phone));
            if (payload.loyalty_redeem && loyaltyPhoneForPi.length >= 8) {
              const loyCheck = readTenantLoyalty(tenant.tenant_id);
              const accCheck = loyCheck.accounts[loyaltyPhoneForPi];
              if (loyCheck.config.enabled && accCheck && accCheck.points >= loyCheck.config.reward_threshold) {
                verifiedLoyaltyCreditEur = Math.max(0, Number(loyCheck.config.reward_value_eur || 5));
              }
            }
            const promoEvalForPi = evaluatePromosForTenant(tenant.tenant_id, asSafeStr(payload.promo_code || pi?.metadata?.promo_code || ''), serverItemsTotal);
            const verifiedPromoDiscountEur = Math.max(0, Number(promoEvalForPi?.total_discount || 0));
            const minExpectedCents = Math.max(50, Math.round((serverItemsTotal - authorizedDiscount - verifiedPromoDiscountEur - verifiedLoyaltyCreditEur) * 100) - 10);
            if (pi && pi.status === 'succeeded' && (!piTenant || piTenant === tenant.tenant_id) && Number(pi.amount_received || pi.amount || 0) >= minExpectedCents) {
              isOrderPaid = true;
              verifiedStripePiId = piId;
            }
          } catch (stripeErr) {
            console.warn('[SEC-001] Vérification PaymentIntent échouée:', stripeErr.message);
          }
        }
      } else if (isDemoTenant && (pmLower === 'card' || pmLower === 'kiosk_nfc' || pmLower === 'stripe')) {
        const payCfg = readTenantPayments(tenant.tenant_id);
        if (!payCfg.secret_key) {
          // Bac à sable démo sans clé Stripe réelle uniquement
          isOrderPaid = true;
        }
      }

      const computedPayStatus = isOrderPaid ? 'paid' : 'unpaid';
      metaData.push({ key: '_payment_status', value: computedPayStatus });

      // RÈGLE STRICTE : Toute commande client non payée (ou paiement comptoir/espèces) -> AWAITING_PAYMENT
      const isCounterUnpaid = !isOrderPaid;
      const holdForPayment = isCounterUnpaid && !tenantCfg.modules.kioskSendUnpaidToKitchen;
      const lifecycleStatus = holdForPayment ? 'AWAITING_PAYMENT' : 'NEW';
      metaData.push({ key: '_lifecycle_status', value: lifecycleStatus });
      if (payload.delivery_info && typeof payload.delivery_info === 'object') {
        metaData.push({ key: '_delivery_address', value: String(payload.delivery_info.address || '').slice(0, 200) });
        metaData.push({ key: '_delivery_driver', value: String(payload.delivery_info.driver || '').slice(0, 60) });
        const delFee = Math.max(0, roundEur2(payload.delivery_info.fee || 0));
        if (delFee > 0) wcFeeLines.push({ name: 'Frais de livraison', total: delFee.toFixed(2) });
      }
      if (payload.bipper_number) {
        metaData.push({ key: '_bipper_number', value: String(payload.bipper_number).trim().slice(0, 24) });
      }

      const promoCode = String(payload.promo_code || '').trim().toUpperCase();
      if (promoCode) {
        metaData.push({ key: '_promo_code', value: promoCode });
      }
      const loyaltyPhone = normalizePhone(payload.loyalty_phone || payload.billing?.phone || '');
      if (loyaltyPhone.length >= 8) {
        metaData.push({ key: '_loyalty_phone', value: loyaltyPhone });
      }
      if (payload.stripe_payment_intent_id) {
        metaData.push({ key: '_stripe_payment_intent_id', value: String(payload.stripe_payment_intent_id) });
      }

      const serviceModeLabel = String(payload.service_mode || payload.billing?.last_name || (tableNumMeta ? `TABLE ${tableNumMeta}` : 'Sur Place')).replace(/[\[\]]/g, '').trim();
      const vatBreakdown = computeOrderVatBreakdown(wcLineItems, serviceModeLabel, authorizedDiscount);

      const wcPayload = { status: holdForPayment ? 'pending' : (verifiedOperator && payload.status ? String(payload.status) : 'processing'), meta_data: metaData };
      if (holdForPayment) {
        const idxStage = wcPayload.meta_data.findIndex((m) => m.key === '_kds_stage');
        if (idxStage >= 0) wcPayload.meta_data[idxStage].value = 'awaiting_payment';
        else wcPayload.meta_data.push({ key: '_kds_stage', value: 'awaiting_payment' });
      }
      if (payload.payment_method) wcPayload.payment_method = String(payload.payment_method).slice(0, 40);
      if (payload.payment_method_title) wcPayload.payment_method_title = String(payload.payment_method_title).slice(0, 80);
      wcPayload.set_paid = Boolean(isOrderPaid);
      if (payload.billing && typeof payload.billing === 'object' && !Array.isArray(payload.billing)) {
        const cleanBilling = {};
        cleanBilling.first_name = asSafeStr(payload.billing.first_name, tableNumMeta ? `Table ${tableNumMeta}` : 'Client').trim().slice(0, 80) || 'Client';
        cleanBilling.last_name = asSafeStr(payload.billing.last_name, tableNumMeta ? `[TABLE ${tableNumMeta}]` : '').trim().slice(0, 80);
        cleanBilling.phone = asSafeStr(payload.billing.phone).trim().slice(0, 40);
        if (payload.billing.address_1) cleanBilling.address_1 = asSafeStr(payload.billing.address_1).trim().slice(0, 160);
        if (payload.billing.city) cleanBilling.city = asSafeStr(payload.billing.city).trim().slice(0, 80);
        if (payload.billing.postcode) cleanBilling.postcode = asSafeStr(payload.billing.postcode).trim().slice(0, 20);
        const rawEmail = asSafeStr(payload.billing.email).trim();
        if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          const safeTbl = tableNumMeta.toLowerCase().replace(/[^a-z0-9_-]/g, '');
          cleanBilling.email = safeTbl ? `table-${safeTbl}@pizzahub.local` : 'client@pizzahub.local';
        } else {
          cleanBilling.email = rawEmail;
        }
        wcPayload.billing = cleanBilling;
      } else if (tableNumMeta) {
        const safeTbl = tableNumMeta.toLowerCase().replace(/[^a-z0-9_-]/g, '');
        wcPayload.billing = {
          first_name: `Table ${tableNumMeta}`,
          last_name: `[TABLE ${tableNumMeta}]`,
          email: `table-${safeTbl || '1'}@pizzahub.local`
        };
      }
      if (payload.shipping) wcPayload.shipping = payload.shipping;
      if (payload.customer_note) wcPayload.customer_note = String(payload.customer_note).slice(0, 400);
      if (verifiedOperator && payload.customer_id) wcPayload.customer_id = parseInt(payload.customer_id, 10);
      if (verifiedOperator && Array.isArray(payload.coupon_lines)) wcPayload.coupon_lines = payload.coupon_lines;
      if (verifiedOperator && Array.isArray(payload.shipping_lines)) wcPayload.shipping_lines = payload.shipping_lines;
      if (wcLineItems.length > 0) wcPayload.line_items = wcLineItems;
      if (wcFeeLines.length > 0) wcPayload.fee_lines = wcFeeLines;

      // Tour 3 : Réserver le code promo AVANT de persister la commande (zéro commande orpheline si promo refusée), avec rollback si WooCommerce échoue
      let reservedPromoKey = null;
      if (promoCode) {
        await withTenantLock(tenant.tenant_id, () => {
          const pr = readTenantPromos(tenant.tenant_id);
          const target = (pr.codes || []).find((c) => c.code === promoCode);
          if (!target || !target.active) return;
          if (target.expires_at && /^\d{4}-\d{2}-\d{2}$/.test(target.expires_at) && Date.now() > Date.parse(`${target.expires_at}T23:59:59Z`)) {
            const expErr = new Error(`Le code promo « ${promoCode} » a expiré.`);
            expErr.statusCode = 400;
            throw expErr;
          }
          if (target.max_uses > 0 && (target.uses || 0) >= target.max_uses) {
            const limErr = new Error(`Le code promo « ${promoCode} » a atteint sa limite globale d'utilisations.`);
            limErr.statusCode = 409;
            throw limErr;
          }
          const clientKey = loyaltyPhone.length >= 8 ? `tel:${loyaltyPhone}` : `ip:${String(req.ip || 'unknown')}`;
          if (!target.used_by || typeof target.used_by !== 'object') target.used_by = {};
          const maxPerClient = Math.max(0, parseInt(target.max_uses_per_client ?? 0, 10) || 0);
          if (maxPerClient > 0 && (target.used_by[clientKey] || 0) >= maxPerClient) {
            const cliErr = new Error(`Vous avez déjà atteint la limite d'utilisation pour le code « ${promoCode} ».`);
            cliErr.statusCode = 409;
            throw cliErr;
          }
          target.uses = (target.uses || 0) + 1;
          target.used_by[clientKey] = (target.used_by[clientKey] || 0) + 1;
          writeTenantPromos(tenant.tenant_id, pr);
          reservedPromoKey = clientKey;
        });
      }

      const hasWc = Boolean(tenant?.wp_url && tenant?.wc_key && tenant?.wc_secret);
      let data = null;
      try {
        if (!hasWc) {
          if (!Array.isArray(st.demoOrders)) st.demoOrders = [];
          if (!st.demoOrderSeq) {
            const maxBillId = readTenantTableBills(tenant.tenant_id).reduce((m, b) => Math.max(m, Number(b.order_id || 0)), 1000);
            const maxZId = (readTenantDailyZ(tenant.tenant_id).entries || []).reduce((m, e) => Math.max(m, Number(e.order_id || 0)), 1000);
            const maxCanId = readTenantCancellations(tenant.tenant_id).reduce((m, c) => Math.max(m, Number(c.order_id || 0)), 1000);
            st.demoOrderSeq = Math.max(1000, maxBillId, maxZId, maxCanId) + 1;
          }
          const newId = st.demoOrderSeq++;
          const totalNum = wcLineItems.reduce((acc, it) => acc + (parseFloat(it.total || 0) || 0), 0)
            + wcFeeLines.reduce((acc, f) => acc + (parseFloat(f.total || 0) || 0), 0);
          data = {
            id: newId,
            number: String(newId),
            status: wcPayload.status || 'processing',
            date_created: new Date().toISOString(),
            total: Math.max(0, totalNum).toFixed(2),
            payment_method: wcPayload.payment_method || 'cod',
            payment_method_title: wcPayload.payment_method_title || 'Paiement au comptoir',
            set_paid: Boolean(wcPayload.set_paid),
            customer_note: wcPayload.customer_note || '',
            billing: wcPayload.billing || { first_name: 'Client', last_name: '[WEB]', email: 'client@pizzahub.local' },
            line_items: wcLineItems.map((it, idx) => ({ id: idx + 1, ...it })),
            fee_lines: wcFeeLines,
            meta_data: metaData
          };
          st.demoOrders.unshift(data);
          if (st.demoOrders.length > 100) st.demoOrders.length = 100;
        } else {
          const resp = await st.wcApi.post('/orders', wcPayload);
          data = resp.data;
        }
      } catch (persistErr) {
        if (promoCode && reservedPromoKey) {
          try {
            await withTenantLock(tenant.tenant_id, () => {
              const pr = readTenantPromos(tenant.tenant_id);
              const target = (pr.codes || []).find((c) => c.code === promoCode);
              if (target) {
                target.uses = Math.max(0, (target.uses || 0) - 1);
                if (target.used_by && target.used_by[reservedPromoKey]) {
                  target.used_by[reservedPromoKey] = Math.max(0, target.used_by[reservedPromoKey] - 1);
                }
                writeTenantPromos(tenant.tenant_id, pr);
              }
            });
          } catch (rbErr) {}
        }
        throw persistErr;
      }
      normalizeOrderLineItems(data);

      if (verifiedStripePiId) {
        try {
          await withTenantLock(tenant.tenant_id, () => {
            const map = sqliteStore.dbGetKV('redeemed_stripe_pis', tenant.tenant_id, {}) || {};
            map[verifiedStripePiId] = { order_id: data.id, redeemed_at: new Date().toISOString() };
            const keys = Object.keys(map);
            if (keys.length > 500) {
              keys.slice(0, keys.length - 500).forEach((k) => delete map[k]);
            }
            sqliteStore.dbSetKV('redeemed_stripe_pis', tenant.tenant_id, map);
          });
        } catch (e) {}
      }

      // Fidélité : crédit automatique UNIQUEMENT sur commande effectivement payée (anti-fraude points gratuits)
      let loyaltySummary = null;
      if (loyaltyPhone.length >= 8 && isOrderPaid) {
        try {
          const loy = readTenantLoyalty(tenant.tenant_id);
          if (loy.config.enabled) {
            const cur = loy.accounts[loyaltyPhone] || { phone: loyaltyPhone, name: '', points: 0, lifetime_points: 0, orders_count: 0, total_spent: 0 };
            if (payload.loyalty_redeem && cur.points >= loy.config.reward_threshold) {
              cur.points -= loy.config.reward_threshold;
            }
            const orderPaid = Math.max(0, parseFloat(data.total || 0) || 0);
            const earned = Math.floor(orderPaid * (loy.config.points_per_euro || 10));
            cur.points += earned;
            cur.lifetime_points += earned;
            cur.orders_count += 1;
            cur.total_spent = Math.round(((cur.total_spent || 0) + orderPaid) * 100) / 100;
            if (payload.billing?.first_name && !['Borne', 'Client'].includes(payload.billing.first_name)) {
              cur.name = String(payload.billing.first_name).trim();
            }
            cur.updated_at = new Date().toISOString();
            loy.accounts[loyaltyPhone] = cur;
            writeTenantLoyalty(tenant.tenant_id, loy);
            loyaltySummary = { phone: loyaltyPhone, earned_points: earned, points: cur.points };
          }
        } catch (e) {}
      }
      if (loyaltySummary) data.loyalty = loyaltySummary;

      const finalStage = holdForPayment
        ? 'awaiting_payment'
        : ((Array.isArray(data.line_items) && data.line_items.length > 0 && isOrderAllSkipOven(data.line_items)) ? 'ready' : initialStage);
      if (!holdForPayment && finalStage !== initialStage) {
        try {
          await st.wcApi.put(`/orders/${data.id}`, { meta_data: [{ key: '_kds_stage', value: finalStage }] });
        } catch (err) {}
      }

      st.orderStages.set(data.id, finalStage);
      data.kds_stage = finalStage;
      data.lifecycle_status = lifecycleStatus;
      data.revision = 1;
      data.is_priority = false;
      data.is_paused = false;
      data.discount_amount = authorizedDiscount;
      data.vat_breakdown = vatBreakdown;
      if (payload.delivery_info) data.delivery_info = payload.delivery_info;
      const cleanBipNew = buzzerService.sanitizeBuzzerNumber(payload.bipper_number || '');
      if (cleanBipNew) data.bipper_number = cleanBipNew;

      const rtNew = getOrderRuntimeMeta(st, data.id);
      rtNew.lifecycle_status = lifecycleStatus;
      rtNew.revision = 1;
      if (cleanBipNew) {
        rtNew.bipper_number = cleanBipNew;
        rtNew.bipper_explicit = Boolean(payload.bipper_explicit || !payload.table_number || payload.table_number !== cleanBipNew);
      }

      if (!st.orderPaymentStatus) st.orderPaymentStatus = new Map();
      st.orderPaymentStatus.set(Number(data.id), computedPayStatus);
      data.payment_status = computedPayStatus;
      data.order_channel = channelLabel;

      if (payload.table_number) {
        data.table_number = String(payload.table_number);
        data.table_guests = Array.isArray(payload.table_guests) ? payload.table_guests : [];
      }

      try {
        recordTenantOrderSales(tenant.tenant_id, data.line_items);
        if (payload.table_number && !isOrderPaid) {
          addTenantTableBill(tenant.tenant_id, data, payload);
        } else if (isOrderPaid) {
          recordTenantDailyZEntry(tenant.tenant_id, data, { ...payload, discount_amount: authorizedDiscount, service_mode: serviceModeLabel });
        }
      } catch (statErr) {
        console.warn('Erreur stats merchandising/daily-z/table-bills:', statErr.message);
      }

      if (Array.isArray(payload.payment_splits) && payload.payment_splits.length > 0) {
        data.payment_splits = payload.payment_splits;
        data.payments = payload.payment_splits;
      }

      if (holdForPayment) {
        // NE PART JAMAIS AU KDS : uniquement vers la file « À encaisser (Borne / Comptoir) » du POS
        emitToTenant(tenant.tenant_id, 'pos:awaiting_payment', data);
        emitToTenant(tenant.tenant_id, 'order:awaiting_payment', data);
        emitToTenant(tenant.tenant_id, 'orders:update', { type: 'awaiting_payment', order: data, id: data.id, stage: 'awaiting_payment' });
      } else {
        emitToTenant(tenant.tenant_id, 'new_order', data);
        emitToTenant(tenant.tenant_id, 'order:new', data);
        if (isOrderPaid) {
          emitToTenant(tenant.tenant_id, 'order:paid', data);
        }
        emitToTenant(tenant.tenant_id, 'orders:update', { type: 'new', order: data, id: data.id, stage: finalStage });
        emitToTenant(tenant.tenant_id, 'queue_updated', { id: data.id, stage: finalStage });
        printOrderEscPos(tenant, data);
      }

      syncOrderRuntimeToDb(tenant.tenant_id, data.id, st);
      if (clientUuid) {
        sqliteStore.dbSaveOfflineIdempotency(tenant.tenant_id, clientUuid, data.id, data);
      }
      return data;
    };

    st.orderQueue = st.orderQueue.then(processOrder)
      .then((data) => res.status(201).json(data))
      .catch((err) => {
        const wcErr = err.response?.data || err.message;
        console.error("[Erreur File d'attente]", err.response?.status || 500, typeof wcErr === 'object' ? JSON.stringify(wcErr) : wcErr);
        const clientMsg = (err.response?.data && typeof err.response.data.message === 'string')
          ? err.response.data.message
          : err.message;
        res.status(err.response?.status || 500).json({ error: clientMsg, details: err.response?.data || null });
      });
  });

  async function handlePayAndSendOrder(req, res) {
    try {
      const orderId = parseInt(req.params.id, 10);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({ error: 'Identifiant de commande invalide.' });
      }
      const tid = req.tenant.tenant_id;
      const st = req.tenantState;
      const b = req.body || {};
      const sendWithoutPayment = Boolean(b.send_without_payment);
      const method = String(b.payment_method || 'cod');
      const title = String(b.payment_method_title || (method === 'cod' ? 'Espèces (Comptoir)' : (method === 'ticket_resto' ? 'Ticket Resto / Swile' : (method === 'contactless' ? 'Sans contact' : (method === 'check' ? 'Chèque' : (method === 'voucher' ? 'Avoir / Fidélité' : 'Carte Bancaire (TPE)'))))));
      const rawSplits = Array.isArray(b.payments) && b.payments.length > 0
        ? b.payments
        : (Array.isArray(b.payment_splits) ? b.payment_splits : []);

      const demoOrd = (Array.isArray(st.demoOrders) ? st.demoOrders : []).find((o) => Number(o.id) === orderId);
      const prevStage = st.orderStages.get(orderId) || demoOrd?.kds_stage || 'awaiting_payment';
      const wasAwaiting = prevStage === 'awaiting_payment' || demoOrd?.lifecycle_status === 'AWAITING_PAYMENT';
      const nextKdsStage = (demoOrd && Array.isArray(demoOrd.line_items) && demoOrd.line_items.length > 0 && isOrderAllSkipOven(demoOrd.line_items))
        ? 'ready'
        : (wasAwaiting ? 'prep' : (prevStage === 'completed' ? 'prep' : prevStage));

      if (!st.orderPaymentStatus) st.orderPaymentStatus = new Map();
      if (!sendWithoutPayment) {
        st.orderPaymentStatus.set(orderId, 'paid');
      }
      st.orderStages.set(orderId, nextKdsStage);
      const rt = getOrderRuntimeMeta(st, orderId);
      rt.lifecycle_status = nextKdsStage === 'ready' ? 'READY' : 'NEW';
      const settleBip = b.bipper_number !== undefined ? buzzerService.sanitizeBuzzerNumber(b.bipper_number) : '';
      if (settleBip) {
        rt.bipper_number = settleBip;
        rt.bipper_explicit = true;
      }
      const effectiveBip = settleBip || buzzerService.extractOrderBuzzerInfo(demoOrd, rt).bipper_number;

      if (demoOrd) {
        if (effectiveBip) demoOrd.bipper_number = effectiveBip;
        if (!sendWithoutPayment) {
          demoOrd.payment_status = 'paid';
          demoOrd.set_paid = true;
          demoOrd.date_paid = new Date().toISOString();
          demoOrd.payment_method = method;
          demoOrd.payment_method_title = title;
          if (rawSplits.length > 0) {
            demoOrd.payment_splits = rawSplits;
            demoOrd.payments = rawSplits;
          }
        }
        demoOrd.status = 'processing';
        demoOrd.kds_stage = nextKdsStage;
        demoOrd.lifecycle_status = rt.lifecycle_status;
        const serviceMode = String(demoOrd.billing?.last_name || 'Sur Place').replace(/[\[\]]/g, '').trim();
        demoOrd.vat_breakdown = computeOrderVatBreakdown(demoOrd.line_items || [], serviceMode, demoOrd.discount_amount || 0);
      }

      let updated = {
        ...(demoOrd || {}),
        id: orderId,
        order_id: orderId,
        status: 'processing',
        lifecycle_status: rt.lifecycle_status,
        kds_stage: nextKdsStage,
        bipper_number: effectiveBip || undefined,
        payment_status: sendWithoutPayment ? (demoOrd?.payment_status || 'unpaid') : 'paid',
        payment_method: method,
        payment_method_title: title,
        payments: rawSplits.length > 0 ? rawSplits : undefined
      };

      const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);
      if (hasWc && st.wcApi) {
        try {
          const wcUpdPayload = {
            status: 'processing',
            meta_data: [
              { key: '_kds_stage', value: nextKdsStage },
              { key: '_lifecycle_status', value: rt.lifecycle_status },
              ...(effectiveBip ? [{ key: '_bipper_number', value: effectiveBip }] : [])
            ]
          };
          if (!sendWithoutPayment) {
            wcUpdPayload.set_paid = true;
            wcUpdPayload.payment_method = method;
            wcUpdPayload.payment_method_title = title;
            wcUpdPayload.meta_data.push({ key: '_payment_status', value: 'paid' });
          }
          const { data } = await st.wcApi.put(`/orders/${orderId}`, wcUpdPayload);
          normalizeOrderLineItems(data);
          updated = {
            ...data,
            kds_stage: nextKdsStage,
            lifecycle_status: rt.lifecycle_status,
            bipper_number: effectiveBip || buzzerService.extractOrderBuzzerInfo(data, rt).bipper_number,
            payment_status: sendWithoutPayment ? 'unpaid' : 'paid',
            order_channel: deriveOrderChannel(data),
            payments: rawSplits.length > 0 ? rawSplits : undefined
          };
        } catch (e) {}
      }
      syncOrderRuntimeToDb(tid, orderId, st);

      if (!sendWithoutPayment) {
        try {
          recordTenantDailyZEntry(
            tid,
            { id: orderId, total: parseFloat(updated.total || 0) || 0, line_items: updated.line_items || [], vat_breakdown: updated.vat_breakdown, discount_amount: updated.discount_amount || 0 },
            {
              payment_method: method,
              payment_method_title: title,
              payment_splits: rawSplits,
              pos_staff_name: req.staffSession?.name || b.staff_name || 'Caisse POS',
              source: 'pos_settle'
            }
          );
          const bills = readTenantTableBills(tid);
          let billChanged = false;
          bills.forEach((tb) => {
            if (Number(tb.order_id) === orderId && tb.status !== 'paid') {
              tb.status = 'paid';
              tb.paid_at = new Date().toISOString();
              billChanged = true;
            }
          });
          if (billChanged) {
            writeTenantTableBills(tid, bills);
            emitToTenant(tid, 'table_bills_updated', bills.filter((x) => x.status === 'unpaid'));
          }
        } catch (e) {}
      }

      // Si la commande était en AWAITING_PAYMENT, elle est MAINTENANT envoyée au KDS !
      if (wasAwaiting) {
        emitToTenant(tid, 'new_order', updated);
        emitToTenant(tid, 'order:new', updated);
        emitToTenant(tid, 'queue_updated', { id: orderId, stage: nextKdsStage });
        printOrderEscPos(req.tenant, updated);
      }
      if (!sendWithoutPayment) {
        emitToTenant(tid, 'order:paid', updated);
      }
      emitToTenant(tid, 'order_updated', updated);
      emitToTenant(tid, 'order:updated', updated);
      emitToTenant(tid, 'orders:update', { type: wasAwaiting ? 'new' : 'paid', id: orderId, order: updated, stage: nextKdsStage });
      res.json({ success: true, sent_to_kds: wasAwaiting, order: updated });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }

  app.post('/api/orders/:id/pay-and-send', requireTenantOperator({ roles: ['manager', 'pos'] }), handlePayAndSendOrder);
  app.post('/api/orders/:id/pay', requireTenantOperator({ roles: ['manager', 'pos'] }), handlePayAndSendOrder);

  // Modification complète d'une commande existante (articles, options, notes, service, table, remise, offert -> diff MODIFIÉ sur KDS)
  app.patch('/api/orders/:id', requireTenantOperator({ roles: ['manager', 'pos'] }), async (req, res) => {
    try {
      const orderId = parseInt(req.params.id, 10);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({ error: 'Identifiant de commande invalide.' });
      }
      const tid = req.tenant.tenant_id;
      const st = req.tenantState;
      const b = req.body || {};
      const hasWc = Boolean(req.tenant?.wp_url && req.tenant?.wc_key && req.tenant?.wc_secret);

      let existingOrd = (Array.isArray(st.demoOrders) ? st.demoOrders : []).find((o) => Number(o.id) === orderId) || null;
      if (!existingOrd && hasWc && st.wcApi) {
        try {
          const { data: wcFetched } = await st.wcApi.get(`/orders/${orderId}`);
          existingOrd = wcFetched;
        } catch (e) {}
      }
      if (!existingOrd) {
        return res.status(404).json({ error: `Commande #${orderId} introuvable.` });
      }

      const prevItems = Array.isArray(existingOrd.line_items) ? JSON.parse(JSON.stringify(existingOrd.line_items)) : [];
      const nextLineItems = Array.isArray(b.line_items) && b.line_items.length > 0
        ? b.line_items.map((it, idx) => {
            const qty = Math.max(1, Math.min(50, parseInt(it.quantity, 10) || 1));
            const unitPrice = Math.max(0, roundEur2(it.is_comped ? 0 : (it.price ?? (Number(it.total || 0) / qty))));
            const lineTotal = roundEur2(unitPrice * qty);
            const meta = Array.isArray(it.meta_data)
              ? it.meta_data.map((m) => ({ key: String(m.key || '').slice(0, 64), value: String(m.value ?? '').slice(0, 300) })).filter((m) => m.key && m.value)
              : [];
            const pushM = (k, v) => {
              const val = Array.isArray(v) ? v.filter(Boolean).join(', ') : String(v || '').trim();
              if (val && !meta.some((m) => normalizeText(m.key) === normalizeText(k))) meta.push({ key: k, value: val });
            };
            pushM('Format', it.size);
            pushM('Pâte', it.crust);
            pushM('Base', it.base);
            pushM('Cuisson', it.cooking);
            pushM('Menu', it.menu_tier);
            pushM('Accompagnement', it.menu_side);
            pushM('Boisson', it.menu_drink);
            pushM('Extras', it.extras);
            pushM('Retraits', it.removals);
            pushM('Note', it.note);
            return {
              id: it.id || idx + 1,
              product_id: Number(it.product_id || 0),
              name: String(it.name || 'Article').trim().slice(0, 140),
              quantity: qty,
              price: unitPrice,
              orig_price: roundEur2(it.orig_price ?? it.price ?? unitPrice),
              is_comped: Boolean(it.is_comped),
              subtotal: lineTotal.toFixed(2),
              total: lineTotal.toFixed(2),
              skip_oven: Boolean(it.skip_oven),
              meta_data: meta
            };
          })
        : prevItems;

      const serviceMode = String(b.order_type || b.service_mode || existingOrd.billing?.last_name || 'Sur Place').replace(/[\[\]]/g, '').trim();
      const tableNum = b.table_number !== undefined ? String(b.table_number || '').trim().slice(0, 16) : String(existingOrd.table_number || '');
      const bipperNum = b.bipper_number !== undefined
        ? buzzerService.sanitizeBuzzerNumber(b.bipper_number)
        : buzzerService.extractOrderBuzzerInfo(existingOrd, getOrderRuntimeMeta(st, orderId)).bipper_number;
      const discountAmount = b.discount_amount !== undefined ? Math.max(0, roundEur2(b.discount_amount)) : Math.max(0, roundEur2(existingOrd.discount_amount || 0));
      const vatBreakdown = computeOrderVatBreakdown(nextLineItems, serviceMode, discountAmount);
      const deliveryFee = b.delivery_info ? Math.max(0, roundEur2(b.delivery_info.fee || 0)) : 0;
      const newTotal = roundEur2(vatBreakdown.total_ttc + deliveryFee);

      const diff = computeOrderItemsDiff(prevItems, nextLineItems);
      const rt = getOrderRuntimeMeta(st, orderId);
      rt.revision = Math.max(1, Number(existingOrd.revision || rt.revision || 1)) + 1;
      rt.last_diff = {
        ...diff,
        modified_at: new Date().toISOString(),
        modified_by: req.staffSession?.name || String(b.staff_name || 'Caisse POS'),
        note_changed: b.customer_note !== undefined && String(b.customer_note) !== String(existingOrd.customer_note || ''),
        service_changed: b.order_type !== undefined
      };

      existingOrd.line_items = nextLineItems;
      existingOrd.total = newTotal.toFixed(2);
      existingOrd.discount_amount = discountAmount;
      existingOrd.vat_breakdown = vatBreakdown;
      existingOrd.revision = rt.revision;
      existingOrd.last_diff = rt.last_diff;
      existingOrd.table_number = tableNum;
      existingOrd.bipper_number = bipperNum;
      rt.bipper_number = bipperNum;
      if (b.bipper_number !== undefined) rt.bipper_explicit = Boolean(bipperNum && (!tableNum || bipperNum !== tableNum));
      syncOrderRuntimeToDb(tid, orderId, st);
      if (b.customer_note !== undefined) existingOrd.customer_note = String(b.customer_note).slice(0, 500);
      if (b.delivery_info) existingOrd.delivery_info = b.delivery_info;
      existingOrd.billing = {
        ...(existingOrd.billing || {}),
        first_name: b.customer_name !== undefined ? String(b.customer_name).trim().slice(0, 80) : (existingOrd.billing?.first_name || 'Client'),
        last_name: tableNum ? `[TABLE ${tableNum}]` : `[${serviceMode}]`,
        phone: b.customer_phone !== undefined ? String(b.customer_phone).trim().slice(0, 30) : (existingOrd.billing?.phone || '')
      };
      if (tableNum) existingOrd.order_channel = `Table ${tableNum}`;

      if (hasWc && st.wcApi) {
        try {
          await st.wcApi.put(`/orders/${orderId}`, {
            customer_note: existingOrd.customer_note || '',
            billing: existingOrd.billing,
            meta_data: [
              { key: '_order_revision', value: String(rt.revision) },
              { key: '_table_number', value: tableNum }
            ]
          });
        } catch (e) {}
      }

      // Mettre à jour le Z si la commande est déjà encaissée
      if (deriveOrderPaymentStatus(existingOrd, st) === 'paid') {
        try {
          recordTenantDailyZEntry(tid, existingOrd, {
            payment_method: existingOrd.payment_method || 'cb',
            payment_method_title: existingOrd.payment_method_title || 'Modifié POS',
            payment_splits: existingOrd.payments || existingOrd.payment_splits || [],
            discount_amount: discountAmount,
            service_mode: serviceMode,
            pos_staff_name: req.staffSession?.name || 'Caisse POS',
            source: 'pos_edit'
          });
        } catch (e) {}
      }

      const modPayload = {
        ...existingOrd,
        id: orderId,
        order_id: orderId,
        revision: rt.revision,
        diff: rt.last_diff,
        last_diff: rt.last_diff,
        order: existingOrd
      };

      emitToTenant(tid, 'order:modified', modPayload);
      emitToTenant(tid, 'order_updated', existingOrd);
      emitToTenant(tid, 'order:updated', modPayload);
      emitToTenant(tid, 'orders:update', { type: 'modified', id: orderId, order: existingOrd, diff: rt.last_diff });
      res.json({ success: true, order: existingOrd, revision: rt.revision, diff: rt.last_diff, vat_breakdown: vatBreakdown });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = { registerOrdersKdsRoutes };
