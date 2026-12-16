'use strict';

/**
 * Pizza Hub OS — Service Universel Buzzer / Bipeur Client & Avis Google 5★
 * Compatible avec 100 % des bases bipeurs sans fil du marché (ex. Retekess TD157/TD163/T119)
 * ainsi qu'avec le connecteur local Print Bridge (:9100/buzzer/ring) pour les bases USB/Série/IP.
 */

function sanitizeBuzzerNumber(raw) {
  if (raw === null || raw === undefined) return '';
  const cleaned = String(raw)
    .trim()
    .replace(/^(?:bipeur|bipper|buzzer|palet|#)\s*/i, '')
    .replace(/[^A-Za-z0-9-]/g, '')
    .slice(0, 12);
  return cleaned;
}

function sanitizeGoogleReviewUrl(raw) {
  const s = String(raw || '').trim().slice(0, 400);
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.endsWith('.local')) {
      return '';
    }
    return parsed.toString();
  } catch (_e) {
    return '';
  }
}

function extractOrderBuzzerInfo(order, runtimeMeta) {
  const rt = runtimeMeta && typeof runtimeMeta === 'object' ? runtimeMeta : {};
  const ord = order && typeof order === 'object' ? order : {};
  const metaList = Array.isArray(ord.meta_data) ? ord.meta_data : [];
  const metaBip = metaList.find((m) => m && (m.key === '_bipper_number' || m.key === 'Bipeur' || m.key === 'Bipper'));
  const tableNum = String(ord.table_number || '').trim();
  const rawBip = rt.bipper_number || ord.bipper_number || (metaBip ? metaBip.value : '');
  const bipperNumber = sanitizeBuzzerNumber(rawBip);
  // Si table_number === bipperNumber et que la commande est une Table Sur Place pure, on ne confond pas table et bipeur sauf si explicitement attribué en runtime
  const isPureTableDup = Boolean(tableNum && bipperNumber === tableNum && !rt.bipper_explicit && String(ord.order_channel || '').toLowerCase().startsWith('table'));
  return {
    bipper_number: isPureTableDup ? '' : bipperNumber,
    buzzer_rang_at: String(rt.buzzer_rang_at || ord.buzzer_rang_at || ''),
    buzzer_ring_count: Math.max(0, parseInt(rt.buzzer_ring_count ?? ord.buzzer_ring_count ?? 0, 10) || 0)
  };
}

function listActiveBuzzersInUse(orders = [], tenantState = null) {
  const inUse = new Set();
  const list = Array.isArray(orders) ? orders : [];
  for (const ord of list) {
    if (!ord) continue;
    const status = String(ord.status || '').toLowerCase();
    const lc = String(ord.lifecycle_status || '').toUpperCase();
    const stage = String(ord.kds_stage || tenantState?.orderStages?.get(Number(ord.id)) || '').toLowerCase();
    if (status === 'completed' || status === 'cancelled' || status === 'refunded') continue;
    if (lc === 'COMPLETED' || lc === 'CANCELLED' || stage === 'completed') continue;
    const rt = tenantState?.orderRuntimeMeta?.get(Number(ord.id)) || null;
    const info = extractOrderBuzzerInfo(ord, rt);
    if (info.bipper_number) inUse.add(info.bipper_number);
  }
  return Array.from(inUse);
}

function suggestNextFreeBuzzer(orders = [], tenantState = null, maxPucks = 24) {
  const active = new Set(listActiveBuzzersInUse(orders, tenantState).map((x) => String(x).toUpperCase()));
  const cap = Math.max(1, Math.min(99, parseInt(maxPucks, 10) || 24));
  for (let i = 1; i <= cap; i += 1) {
    if (!active.has(String(i))) return String(i);
  }
  return '';
}

module.exports = {
  sanitizeBuzzerNumber,
  sanitizeGoogleReviewUrl,
  extractOrderBuzzerInfo,
  listActiveBuzzersInUse,
  suggestNextFreeBuzzer
};
