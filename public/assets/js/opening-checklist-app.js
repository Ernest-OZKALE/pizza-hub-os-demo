(function () {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const tenantId = (params.get('tenant') || 'default').trim() || 'default';
  const initTab = (params.get('view') === 'menu-print' || params.get('tab') === 'menu-print') ? 'menu-print' : 'checklist';

  let activeTab = initTab;
  let activeFilter = 'all';
  let checklistState = { poles: [], items: [], summary: {}, catalog_packs: [] };
  let catalogData = { categories: [], products: [] };
  let tenantConfig = { modules: {}, design: {} };
  let selectedPackId = '';

  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtE = (n) => Number(n || 0).toFixed(2).replace('.', ',') + ' €';

  function withTenantUrl(path) {
    const sep = path.includes('?') ? '&' : '?';
    return `${path}${sep}tenant=${encodeURIComponent(tenantId)}`;
  }

  async function apiFetch(path, opts = {}) {
    const headers = { ...(opts.headers || {}), 'X-Tenant-Id': tenantId };
    return fetch(withTenantUrl(path), { ...opts, headers, credentials: 'same-origin' });
  }

  async function ensureOperatorSession() {
    const pairTok = (params.get('pair') || '').trim();
    if (pairTok) {
      try {
        await apiFetch('/api/devices/pair', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pairing_code: /^\d{6}$/.test(pairTok) ? pairTok : undefined,
            license_key: /^\d{6}$/.test(pairTok) ? undefined : pairTok,
            role: 'pos',
            staff_name: 'Checklist Ouverture'
          })
        });
      } catch (_e) {}
    }
    try {
      await apiFetch('/api/pos/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'pos' })
      });
    } catch (_e) {}
  }

  function openPairModal() {
    const m = document.getElementById('oc-pair-modal');
    if (m) m.classList.replace('hidden', 'flex');
  }

  function switchMainTab(tab) {
    activeTab = tab === 'menu-print' ? 'menu-print' : 'checklist';
    const vCheck = document.getElementById('oc-view-checklist');
    const vMenu = document.getElementById('oc-view-menu-print');
    if (vCheck) vCheck.classList.toggle('hidden', activeTab !== 'checklist');
    if (vMenu) vMenu.classList.toggle('hidden', activeTab !== 'menu-print');

    const nav = document.getElementById('oc-main-tabs');
    document.querySelectorAll('.oc-tab-btn').forEach((btn) => {
      const isAct = btn.dataset.val === activeTab;
      btn.className = isAct
        ? 'oc-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer'
        : 'oc-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#44403C] cursor-pointer';
      if (isAct && window.PHMotion?.syncSlidingPill && nav) {
        window.PHMotion.syncSlidingPill(nav, btn, '#1C1917');
      }
    });

    if (activeTab === 'menu-print') renderPaperMenuA4();
  }

  function setChecklistFilter(flt) {
    activeFilter = flt || 'all';
    document.querySelectorAll('.oc-flt-btn').forEach((btn) => {
      const isAct = btn.dataset.val === activeFilter;
      btn.className = isAct
        ? 'oc-flt-btn px-3.5 py-2 rounded-lg bg-[#18181B] text-white text-xs font-semibold cursor-pointer transition-colors'
        : 'oc-flt-btn px-3.5 py-2 rounded-lg bg-white border border-[rgba(24,24,27,0.1)] text-[#3F3F46] text-xs font-semibold cursor-pointer transition-colors';
    });
    renderChecklist();
  }

  function getCoverageBadge(item) {
    if (item.coverage === 'included') {
      return '<span class="px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[10.5px] font-semibold">Inclus dans Pizza Hub OS</span>';
    }
    if (item.coverage === 'addon_pack') {
      const pack = (checklistState.catalog_packs || []).find((h) => h.id === item.linked_hw_id);
      const priceHint = pack ? ` — dès ${fmtE(pack.lease_24m_ht)} HT/m` : '';
      return `<span class="px-2 py-0.5 rounded-md bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] text-[10.5px] font-semibold">Pack sur commande${esc(priceHint)}</span>`;
    }
    return '<span class="px-2 py-0.5 rounded-md bg-[#F4F4F5] text-[#52525B] border border-[rgba(24,24,27,0.09)] text-[10.5px] font-semibold">Démarche administrative</span>';
  }

  function renderChecklist() {
    const sum = checklistState.summary || {};
    const pct = Number(sum.progress_pct || 0);
    const pctEl = document.getElementById('oc-pct-label');
    const barEl = document.getElementById('oc-progress-bar');
    const topHairline = document.getElementById('oc-top-hairline');
    const cntEl = document.getElementById('oc-count-label');
    if (pctEl) pctEl.textContent = `${pct} %`;
    if (barEl) barEl.style.width = `${pct}%`;
    if (topHairline) topHairline.style.width = `${pct}%`;
    if (cntEl) cntEl.textContent = `${sum.done_count || 0} sur ${sum.total_count || 0} étapes validées`;

    const container = document.getElementById('oc-poles-container');
    if (!container) return;

    const itemMatches = (it) => {
      if (activeFilter === 'todo') return !it.done;
      if (activeFilter === 'included') return it.coverage === 'included';
      if (activeFilter === 'addon_pack') return it.coverage === 'addon_pack';
      if (activeFilter === 'external_guide') return it.coverage === 'external_guide';
      return true;
    };

    const html = (checklistState.poles || []).map((pole) => {
      const poleItems = (checklistState.items || []).filter((i) => i.pole === pole.id && itemMatches(i));
      if (!poleItems.length) return '';
      return `
        <div class="soft-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div class="flex items-center justify-between gap-3 pb-3 border-b border-[rgba(24,24,27,0.08)]">
            <h2 class="text-base sm:text-lg font-bold text-[#18181B]">${esc(pole.title)}</h2>
            <span class="px-2.5 py-1 rounded-md bg-[#F7F7F8] border border-[rgba(24,24,27,0.09)] text-xs font-semibold text-[#52525B] tabular-nums">${pole.done_count}/${pole.total_count}</span>
          </div>
          <div class="space-y-2.5">
            ${poleItems.map((it) => `
              <div class="rounded-xl p-3.5 sm:p-4 border transition-colors ${it.done ? 'bg-[#F0FDF4]/60 border-[#BBF7D0]' : 'bg-white border-[rgba(24,24,27,0.08)]'} flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex items-start gap-3 min-w-0 flex-1">
                  <button type="button" data-oc-act="toggle-item" data-id="${esc(it.id)}" aria-pressed="${it.done}" class="mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${it.done ? 'bg-[#16A34A] border-[#16A34A] text-white font-bold text-xs' : 'bg-white border-[rgba(24,24,27,0.24)] text-transparent hover:border-[#18181B]'}">✓</button>
                  <div class="min-w-0 space-y-1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="text-sm font-semibold ${it.done ? 'line-through text-[#52525B]' : 'text-[#18181B]'}">${esc(it.title)}</span>
                      ${getCoverageBadge(it)}
                    </div>
                    <p class="text-xs text-[#52525B] leading-relaxed">${esc(it.desc)}</p>
                  </div>
                </div>
                ${it.coverage === 'addon_pack' && it.linked_hw_id ? `
                  <div class="shrink-0 pl-9 sm:pl-0">
                    <button type="button" data-oc-act="request-pack" data-pack="${esc(it.linked_hw_id)}" class="px-3 py-2 rounded-lg bg-[#F7F7F8] hover:bg-[#18181B] hover:text-white border border-[rgba(24,24,27,0.14)] text-xs font-semibold text-[#18181B] transition-colors cursor-pointer whitespace-nowrap">Commander ce pack</button>
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = html || '<div class="soft-card rounded-2xl p-8 text-center text-sm text-[#57534E]">Aucune étape dans ce filtre. Bravo !</div>';
  }

  async function toggleChecklistItem(itemId, btnEl) {
    const target = (checklistState.items || []).find((i) => i.id === itemId);
    if (!target) return;
    const nextDone = !Boolean(target.done);
    target.done = nextDone;
    if (window.PHMotion && btnEl) window.PHMotion.bump(btnEl);
    try {
      const res = await apiFetch('/api/tenant/opening-checklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toggle_id: itemId, done: nextDone })
      });
      if (res.status === 401) { openPairModal(); return; }
      const data = await res.json();
      if (res.ok) {
        checklistState = { ...checklistState, poles: data.poles, items: data.items, summary: data.summary };
        renderChecklist();
      }
    } catch (_e) {}
  }

  function openPackModal(packId) {
    selectedPackId = packId || '';
    const isPrint = selectedPackId === 'brand_print_pack';
    const pack = (checklistState.catalog_packs || []).find((h) => h.id === selectedPackId);
    const titleEl = document.getElementById('oc-pack-title');
    const priceEl = document.getElementById('oc-pack-pricing');
    const modeSel = document.getElementById('oc-pack-mode');
    const modeLbl = document.getElementById('oc-pack-mode-lbl');
    const qtyWrap = document.getElementById('oc-pack-qty-wrap');
    const msgLbl = document.getElementById('oc-pack-msg-lbl');
    const submitBtn = document.getElementById('oc-pack-submit');

    if (isPrint) {
      if (titleEl) titleEl.textContent = 'Impression Menus Papier & Création Graphique';
      if (priceEl) priceEl.textContent = 'Devis imprimé sur mesure — livraison directe au restaurant sous 5 jours ouvrés.';
      if (modeLbl) modeLbl.textContent = 'Prestation souhaitée';
      if (modeSel) {
        modeSel.innerHTML =
          '<option value="buy">Impression seule à partir de ma maquette PDF (prêt à imprimer)</option>' +
          '<option value="buy_design">Mise en page pro par graphiste + impression</option>' +
          '<option value="buy_full">Création Logo + Charte complète + Menus papier clé en main</option>';
      }
      if (qtyWrap) qtyWrap.classList.remove('hidden');
      if (msgLbl) msgLbl.textContent = 'Précisions (format A4 / A5 / set de table, recto-verso, délai souhaité)';
      if (submitBtn) submitBtn.textContent = 'Recevoir mon devis d\'impression';
    } else {
      if (titleEl) titleEl.textContent = pack ? pack.name : 'Pack Clé-en-Main Restaurant';
      if (priceEl) {
        priceEl.textContent = pack
          ? `Location 24 mois : ${fmtE(pack.lease_24m_ht)} HT/mois — ou Achat comptant : ${fmtE(pack.buy_price_ht)} HT`
          : 'Tarif hybride Location mensuelle ou Achat comptant + pose.';
      }
      if (modeLbl) modeLbl.textContent = 'Formule souhaitée';
      if (modeSel) {
        modeSel.innerHTML =
          '<option value="lease">Location mensuelle tout-inclus (24 mois)</option>' +
          '<option value="buy">Achat comptant + installation sur site</option>';
      }
      if (qtyWrap) qtyWrap.classList.add('hidden');
      if (msgLbl) msgLbl.textContent = 'Précisions (date d\'ouverture prévue, surface, configuration)';
      if (submitBtn) submitBtn.textContent = 'Envoyer ma demande d\'installation';
    }
    const modal = document.getElementById('oc-pack-modal');
    if (modal) modal.classList.replace('hidden', 'flex');
  }

  function closePackModal() {
    const modal = document.getElementById('oc-pack-modal');
    if (modal) modal.classList.replace('flex', 'hidden');
  }

  async function submitPackRequest() {
    const btn = document.getElementById('oc-pack-submit');
    const isPrint = selectedPackId === 'brand_print_pack';
    const rawMode = document.getElementById('oc-pack-mode')?.value || 'buy';
    const mode = rawMode === 'lease' ? 'lease' : 'buy';
    const qty = isPrint ? (document.getElementById('oc-pack-qty')?.value || '') : '';
    const modeText = document.getElementById('oc-pack-mode')?.selectedOptions?.[0]?.textContent || '';
    const phone = (document.getElementById('oc-pack-phone')?.value || '').trim();
    const rawMsg = (document.getElementById('oc-pack-msg')?.value || '').trim();
    const msg = isPrint
      ? [modeText, qty ? ('Quantité : ' + qty) : '', rawMsg].filter(Boolean).join(' | ')
      : rawMsg;
    if (window.PHMotion && btn) window.PHMotion.morphButtonState(btn, 'loading', 'Transmission...');
    try {
      const res = await apiFetch('/api/tenant/opening-checklist/request-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pack_id: selectedPackId, preferred_mode: mode, contact_phone: phone, message: msg })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la demande.');
      if (window.PHMotion && btn) window.PHMotion.morphButtonState(btn, 'success', 'Demande envoyée');
      if (window.PHMotion?.toast) window.PHMotion.toast(data.message || 'Demande transmise !');
      setTimeout(() => {
        closePackModal();
        if (window.PHMotion && btn) window.PHMotion.morphButtonState(btn, 'idle', isPrint ? 'Recevoir mon devis d\'impression' : 'Envoyer ma demande d\'installation');
      }, 950);
    } catch (e) {
      if (window.PHMotion && btn) window.PHMotion.morphButtonState(btn, 'error', 'Réessayer');
      if (window.PHMotion?.toast) window.PHMotion.toast(e.message || 'Erreur réseau', { type: 'error' });
    }
  }

  function renderQrBox(elId, url) {
    const box = document.getElementById(elId);
    if (!box) return;
    box.innerHTML = '';
    if (!url || typeof window.QRCode !== 'function') return;
    try {
      new window.QRCode(box, { text: url, width: 64, height: 64, colorDark: '#1C1917', colorLight: '#FFFFFF' });
    } catch (_e) {}
  }

  const MP_THEMES = [
    { id: 'classic',      name: 'Classique',     bg: '#FFFFFF', ink: '#18181B', muted: '#52525B', accent: '#18181B', border: 'rgba(24,24,27,0.18)',   font: 'sans',      headerBg: '',        headerInk: '',        dark: false },
    { id: 'trattoria',    name: 'Trattoria',     bg: '#FCFBF8', ink: '#2B1D19', muted: '#6D5850', accent: '#8B2635', border: 'rgba(139,38,53,0.32)',  font: 'playfair',  headerBg: '',        headerInk: '',        dark: false },
    { id: 'napolitaine',  name: 'Napolitaine',   bg: '#FBF9F4', ink: '#1E2923', muted: '#5A665E', accent: '#1B5E20', border: 'rgba(27,94,32,0.30)',   font: 'cormorant', headerBg: '',        headerInk: '',        dark: false },
    { id: 'ardoise',      name: 'Ardoise',       bg: '#18181B', ink: '#F4F4F5', muted: '#A1A1AA', accent: '#D4AF37', border: 'rgba(212,175,55,0.40)', font: 'playfair',  headerBg: '',        headerInk: '',        dark: true  },
    { id: 'palace',       name: 'Palace Or',     bg: '#0D0D0F', ink: '#F5EFE6', muted: '#B8ADA0', accent: '#D9B36C', border: 'rgba(217,179,108,0.45)',font: 'cormorant', headerBg: '',        headerInk: '',        dark: true  },
    { id: 'diner',        name: 'Diner Grill',   bg: '#FFFFFF', ink: '#18181B', muted: '#52525B', accent: '#C81E1E', border: 'rgba(200,30,30,0.34)',  font: 'oswald',    headerBg: '#C81E1E', headerInk: '#FFFFFF', dark: false },
    { id: 'boulanger',    name: 'Boulanger',     bg: '#F7F1E8', ink: '#3B281E', muted: '#7A6254', accent: '#6B4226', border: 'rgba(107,66,38,0.28)',  font: 'fraunces',  headerBg: '',        headerInk: '',        dark: false },
    { id: 'brasserie',    name: 'Brasserie Or',  bg: '#FAF8F2', ink: '#14362B', muted: '#4B635A', accent: '#B08D57', border: 'rgba(176,141,87,0.42)', font: 'playfair',  headerBg: '#14362B', headerInk: '#FAF8F2', dark: false },
    { id: 'mediterranee', name: 'Méditerranée',  bg: '#FFFFFF', ink: '#0F2942', muted: '#516B84', accent: '#0E4D92', border: 'rgba(14,77,146,0.28)',  font: 'playfair',  headerBg: '#0E4D92', headerInk: '#FFFFFF', dark: false },
    { id: 'cantina',      name: 'Terracotta',    bg: '#FAF3EC', ink: '#2F1F1B', muted: '#735850', accent: '#B4432C', border: 'rgba(180,67,44,0.30)',  font: 'fraunces',  headerBg: '',        headerInk: '',        dark: false },
    { id: 'izakaya',      name: 'Izakaya',       bg: '#FFFFFF', ink: '#111827', muted: '#6B7280', accent: '#B91C1C', border: 'rgba(17,24,39,0.22)',   font: 'sans',      headerBg: '',        headerInk: '',        dark: false },
    { id: 'kcafe',        name: 'K-Café Pastel', bg: '#FFFDFE', ink: '#3D232A', muted: '#7E5E67', accent: '#9E2A4D', border: 'rgba(158,42,77,0.26)',  font: 'fraunces',  headerBg: '',        headerInk: '',        dark: false },
    { id: 'streetneon',   name: 'Street Night',  bg: '#11131A', ink: '#F8FAFC', muted: '#94A3B8', accent: '#F59E0B', border: 'rgba(245,158,11,0.40)', font: 'oswald',    headerBg: '#F59E0B', headerInk: '#11131A', dark: true  },
    { id: 'minimal',      name: 'Minimal',       bg: '#FFFFFF', ink: '#0F172A', muted: '#64748B', accent: '#0F172A', border: 'rgba(15,23,42,0.12)',   font: 'sans',      headerBg: '',        headerInk: '',        dark: false }
  ];

  const MP_STORAGE_KEY = 'ph_paper_menu_v3_' + tenantId;
  let mpThemeId = 'trattoria';
  let mpCustomAccent = '';
  let mpCustomBg = '';
  let mpCustomInk = '';
  let mpCustomLogo = '';
  let mpFormulas = [];
  let mpSections = null;

  function loadSavedMenuDraft() {
    try {
      const raw = JSON.parse(localStorage.getItem(MP_STORAGE_KEY) || 'null');
      if (raw && Array.isArray(raw.sections)) {
        mpThemeId = MP_THEMES.some((t) => t.id === raw.themeId) ? raw.themeId : 'trattoria';
        mpCustomAccent = raw.customAccent || '';
        mpCustomBg = raw.customBg || '';
        mpCustomInk = raw.customInk || '';
        mpCustomLogo = raw.customLogo || '';
        mpFormulas = Array.isArray(raw.formulas) ? raw.formulas : [];
        mpSections = raw.sections;
      }
    } catch (_) {}
  }

  function saveMenuDraft() {
    try {
      localStorage.setItem(MP_STORAGE_KEY, JSON.stringify({
        themeId: mpThemeId,
        customAccent: mpCustomAccent,
        customBg: mpCustomBg,
        customInk: mpCustomInk,
        customLogo: mpCustomLogo,
        formulas: mpFormulas,
        sections: mpSections || []
      }));
    } catch (_) {}
  }

  function buildSectionsFromCatalog() {
    const prods = Array.isArray(catalogData.products) ? catalogData.products.filter((p) => p && p.stock_status !== 'outofstock') : [];
    const groups = new Map();
    prods.forEach((p) => {
      const catName = (Array.isArray(p.categories) && p.categories[0]?.name) ? p.categories[0].name : (p.category || 'Nos Spécialités');
      if (!groups.has(catName)) groups.set(catName, []);
      const desc = String(p.short_description || p.description || '').replace(/<[^>]*>/g, '').trim().slice(0, 110);
      const img = (Array.isArray(p.images) && p.images[0]?.src) ? p.images[0].src : '';
      groups.get(catName).push({
        id: 'it_' + (p.id || Math.random().toString(36).slice(2, 8)),
        name: String(p.name || 'Plat'),
        price: Number(p.price || 0),
        desc,
        badge: '',
        img
      });
    });
    const out = [];
    let ci = 0;
    for (const [title, items] of groups.entries()) {
      out.push({ id: 'cat_' + (++ci), title, hidden: false, items });
    }
    return out;
  }

  function ensureMpSections() {
    if (!mpSections) {
      loadSavedMenuDraft();
    }
    if (!mpSections || !mpSections.length) {
      mpSections = buildSectionsFromCatalog();
    }
  }

  function renderThemePicker() {
    const wrap = document.getElementById('mp-theme-picker');
    if (!wrap) return;
    wrap.innerHTML = MP_THEMES.map((t) => {
      const active = t.id === mpThemeId;
      return `
        <button type="button" data-oc-act="mp-pick-theme" data-val="${esc(t.id)}"
          class="p-2 rounded-lg border text-left cursor-pointer transition-all ${active ? 'border-[#18181B] ring-2 ring-[#18181B]/20 bg-[#F7F7F8]' : 'border-[rgba(24,24,27,0.12)] bg-white hover:border-[rgba(24,24,27,0.3)]'}">
          <div class="flex items-center gap-1.5 mb-1">
            <span class="w-4 h-4 rounded-sm border border-black/15 shrink-0" style="background:${t.bg};"></span>
            <span class="w-4 h-4 rounded-sm border border-black/10 shrink-0" style="background:${t.accent};"></span>
          </div>
          <div class="text-[11px] font-bold text-[#18181B] truncate">${esc(t.name)}</div>
        </button>
      `;
    }).join('');
  }

  function renderMpEditor() {
    ensureMpSections();
    const fEl = document.getElementById('mp-formulas-editor');
    if (fEl) {
      fEl.innerHTML = mpFormulas.length ? mpFormulas.map((fm, fi) => `
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-2">
          <input type="text" data-mp-formula-field="title" data-fidx="${fi}" value="${esc(fm.title)}" placeholder="Titre (ex: Formule Midi)" class="sm:col-span-3 px-2 py-1 rounded border border-[rgba(24,24,27,0.14)] bg-white text-xs font-bold">
          <input type="text" data-mp-formula-field="desc" data-fidx="${fi}" value="${esc(fm.desc)}" placeholder="1 Pizza + 1 Boisson + 1 Café" class="sm:col-span-6 px-2 py-1 rounded border border-[rgba(24,24,27,0.14)] bg-white text-xs">
          <input type="text" data-mp-formula-field="price" data-fidx="${fi}" value="${esc(fm.price)}" placeholder="14,90 €" class="sm:col-span-2 px-2 py-1 rounded border border-[rgba(24,24,27,0.14)] bg-white text-xs font-bold text-right">
          <button type="button" data-oc-act="mp-del-formula" data-fidx="${fi}" class="sm:col-span-1 px-2 py-1 rounded bg-[#FEF2F2] text-[#991B1B] text-[11px] font-bold cursor-pointer">✕</button>
        </div>
      `).join('') : '';
    }
    const listEl = document.getElementById('mp-editor-list');
    if (!listEl) return;
    if (!mpSections.length) {
      listEl.innerHTML = '<div class="text-xs text-[#71717A] py-4 text-center">Aucune catégorie. Cliquez sur « + Catégorie » ou « Réimporter WooCommerce ».</div>';
      return;
    }
    listEl.innerHTML = mpSections.map((sec, sIdx) => `
      <div class="border border-[rgba(24,24,27,0.12)] rounded-xl p-3.5 bg-[#F7F7F8] space-y-2.5">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2 flex-1 min-w-[180px]">
            <input type="text" data-mp-cat-title="${sIdx}" value="${esc(sec.title)}" class="flex-1 px-2.5 py-1.5 rounded-lg border border-[rgba(24,24,27,0.16)] bg-white text-xs font-bold text-[#18181B]">
            <label class="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52525B] whitespace-nowrap cursor-pointer">
              <input type="checkbox" data-mp-cat-hide="${sIdx}" ${sec.hidden ? 'checked' : ''}> Masquer
            </label>
          </div>
          <div class="flex items-center gap-1">
            <button type="button" data-oc-act="mp-cat-up" data-sidx="${sIdx}" class="px-2 py-1 rounded bg-white border border-[rgba(24,24,27,0.14)] text-[11px] font-bold cursor-pointer">Haut</button>
            <button type="button" data-oc-act="mp-cat-down" data-sidx="${sIdx}" class="px-2 py-1 rounded bg-white border border-[rgba(24,24,27,0.14)] text-[11px] font-bold cursor-pointer">Bas</button>
            <button type="button" data-oc-act="mp-add-item" data-sidx="${sIdx}" class="px-2.5 py-1 rounded bg-[#18181B] text-white text-[11px] font-semibold cursor-pointer">+ Plat</button>
            <button type="button" data-oc-act="mp-del-cat" data-sidx="${sIdx}" class="px-2 py-1 rounded bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] text-[11px] font-semibold cursor-pointer">Suppr.</button>
          </div>
        </div>
        <div class="space-y-1.5">
          ${(sec.items || []).map((it, iIdx) => `
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center bg-white border border-[rgba(24,24,27,0.08)] rounded-lg p-2">
              <input type="text" data-mp-item-field="name" data-sidx="${sIdx}" data-iidx="${iIdx}" value="${esc(it.name)}" placeholder="Nom du plat" class="sm:col-span-3 px-2 py-1 rounded border border-[rgba(24,24,27,0.14)] text-xs font-semibold">
              <input type="number" step="0.10" min="0" data-mp-item-field="price" data-sidx="${sIdx}" data-iidx="${iIdx}" value="${Number(it.price || 0).toFixed(2)}" class="sm:col-span-2 px-2 py-1 rounded border border-[rgba(24,24,27,0.14)] text-xs font-bold text-right">
              <input type="text" data-mp-item-field="desc" data-sidx="${sIdx}" data-iidx="${iIdx}" value="${esc(it.desc || '')}" placeholder="Ingrédients / description" class="sm:col-span-3 px-2 py-1 rounded border border-[rgba(24,24,27,0.14)] text-xs">
              <select data-mp-item-field="badge" data-sidx="${sIdx}" data-iidx="${iIdx}" class="sm:col-span-2 px-2 py-1 rounded border border-[rgba(24,24,27,0.14)] text-[11px] bg-white">
                <option value="" ${!it.badge ? 'selected' : ''}>Sans badge</option>
                <option value="Maison" ${it.badge === 'Maison' ? 'selected' : ''}>Maison</option>
                <option value="Végé" ${it.badge === 'Végé' ? 'selected' : ''}>Végé</option>
                <option value="Piquant" ${it.badge === 'Piquant' ? 'selected' : ''}>Piquant</option>
                <option value="Best-Seller" ${it.badge === 'Best-Seller' ? 'selected' : ''}>Best-Seller</option>
              </select>
              <div class="sm:col-span-2 flex gap-1 justify-end">
                <button type="button" data-oc-act="mp-dup-item" data-sidx="${sIdx}" data-iidx="${iIdx}" class="px-2 py-1 rounded bg-[#F4F4F5] text-[#18181B] text-[10.5px] font-semibold cursor-pointer" title="Dupliquer">Dup.</button>
                <button type="button" data-oc-act="mp-del-item" data-sidx="${sIdx}" data-iidx="${iIdx}" class="px-2 py-1 rounded bg-[#FEF2F2] text-[#991B1B] text-[11px] font-bold cursor-pointer">✕</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  }

  function renderPaperMenuA4() {
    ensureMpSections();
    renderThemePicker();

    const theme = MP_THEMES.find((t) => t.id === mpThemeId) || MP_THEMES[0];
    const bg = mpCustomBg || theme.bg;
    const ink = mpCustomInk || theme.ink;
    const accent = mpCustomAccent || theme.accent;

    const bgInp = document.getElementById('mp-bg-color');
    const accentInp = document.getElementById('mp-accent');
    const inkInp = document.getElementById('mp-ink-color');
    if (bgInp && document.activeElement !== bgInp) bgInp.value = bg;
    if (accentInp && document.activeElement !== accentInp) accentInp.value = accent;
    if (inkInp && document.activeElement !== inkInp) inkInp.value = ink;

    const format = document.getElementById('mp-format')?.value || 'a4-2';
    const density = document.getElementById('mp-density')?.value || 'normal';
    const fontPick = document.getElementById('mp-font')?.value || 'auto';
    const resolvedFont = fontPick === 'auto' ? theme.font : fontPick;
    const hdrStylePick = document.getElementById('mp-header-style')?.value || 'auto';
    const resolvedHdrStyle = hdrStylePick === 'auto' ? (theme.headerBg ? 'banner' : 'centered') : hdrStylePick;
    const frameStyle = document.getElementById('mp-frame-style')?.value || 'thin';
    const catStyle = document.getElementById('mp-cat-style')?.value || 'underline';
    const scalePct = Math.max(85, Math.min(120, Number(document.getElementById('mp-scale')?.value || 100)));
    const scaleVal = document.getElementById('mp-scale-val');
    if (scaleVal) scaleVal.textContent = String(scalePct);

    const showDesc = document.getElementById('mp-opt-desc')?.checked !== false;
    const showPhotos = Boolean(document.getElementById('mp-opt-photos')?.checked);
    const showLeaders = document.getElementById('mp-opt-leaders')?.checked !== false;
    const showQr = document.getElementById('mp-opt-qr')?.checked !== false;

    const brandInp = document.getElementById('mp-brand-input');
    const defaultBrand = tenantConfig.design?.brandName || checklistState.tenant_name || 'Mon Restaurant';
    if (brandInp && !brandInp.value && defaultBrand) brandInp.value = defaultBrand;
    const brand = (brandInp?.value || defaultBrand).trim();
    const subInp = document.getElementById('mp-subtitle')?.value.trim();
    const contactInp = document.getElementById('mp-contact')?.value.trim();
    const promoTxt = document.getElementById('mp-promo-banner')?.value.trim();
    const revInp = (document.getElementById('mp-review-url')?.value || tenantConfig.design?.googleReviewUrl || '').trim();
    const legalTxt = document.getElementById('mp-footer-note')?.value.trim();

    const fontClassMap = { playfair: ' font-serif-title', cormorant: ' font-cormorant', fraunces: ' font-fraunces', oswald: ' font-oswald', sans: '' };
    const sheet = document.getElementById('mp-a4-sheet');
    const inner = document.getElementById('mp-sheet-inner');
    const hdr = document.getElementById('mp-header-block');
    const ftr = document.getElementById('mp-footer-block');
    if (sheet) {
      sheet.className = 'a4-sheet rounded-xl flex flex-col justify-between' +
        (format === 'land-3' ? ' is-landscape' : (format === 'a5-1' ? ' is-a5' : '')) +
        (fontClassMap[resolvedFont] || '');
      sheet.style.backgroundColor = bg;
      sheet.style.color = ink;
      sheet.style.fontSize = (scalePct / 100) + 'rem';
    }
    if (inner) {
      inner.classList.remove('mp-frame-double');
      if (frameStyle === 'none') {
        inner.style.border = 'none';
        inner.style.borderRadius = '0';
        inner.style.padding = '0';
      } else if (frameStyle === 'double') {
        inner.style.border = '4px double ' + accent;
        inner.style.borderRadius = '8px';
        inner.style.padding = '18px 20px';
      } else {
        inner.style.border = '1.5px solid ' + theme.border;
        inner.style.borderRadius = '8px';
        inner.style.padding = '16px 18px';
      }
    }
    if (hdr) {
      hdr.style.textAlign = resolvedHdrStyle === 'left' ? 'left' : 'center';
      if (resolvedHdrStyle === 'banner') {
        hdr.style.backgroundColor = mpCustomAccent || theme.headerBg || accent;
        hdr.style.color = theme.headerInk || (theme.dark ? '#18181B' : '#FFFFFF');
        hdr.style.borderRadius = '10px';
        hdr.style.padding = '16px 18px';
        hdr.style.border = 'none';
      } else if (resolvedHdrStyle === 'boxed') {
        hdr.style.backgroundColor = 'transparent';
        hdr.style.color = ink;
        hdr.style.borderRadius = '8px';
        hdr.style.padding = '14px 16px';
        hdr.style.border = '3px double ' + accent;
      } else {
        hdr.style.backgroundColor = 'transparent';
        hdr.style.color = ink;
        hdr.style.borderRadius = '0';
        hdr.style.padding = '0 0 14px 0';
        hdr.style.border = 'none';
        hdr.style.borderBottom = '1.5px solid ' + theme.border;
      }
    }
    if (ftr) ftr.style.borderTopColor = theme.border;

    const logoEl = document.getElementById('mp-brand-logo');
    const logoUrl = mpCustomLogo || tenantConfig.design?.logoUrl || '';
    if (logoEl) {
      if (logoUrl) {
        logoEl.src = logoUrl;
        logoEl.classList.remove('hidden');
        logoEl.style.marginLeft = resolvedHdrStyle === 'left' ? '0' : 'auto';
        logoEl.style.marginRight = resolvedHdrStyle === 'left' ? '0' : 'auto';
      } else {
        logoEl.classList.add('hidden');
      }
    }

    const nameEl = document.getElementById('mp-brand-name');
    const subEl = document.getElementById('mp-brand-sub');
    const contactEl = document.getElementById('mp-brand-contact');
    if (nameEl && document.activeElement !== nameEl) nameEl.textContent = brand;
    if (subEl && document.activeElement !== subEl) subEl.textContent = subInp || tenantConfig.design?.tagline || 'Sur place, à emporter et livraison';
    if (contactEl && document.activeElement !== contactEl) contactEl.textContent = contactInp;

    const promoBox = document.getElementById('mp-promo-box');
    if (promoBox) {
      if (promoTxt) {
        promoBox.classList.remove('hidden');
        if (document.activeElement !== promoBox) promoBox.textContent = promoTxt;
        promoBox.style.border = '1.5px solid ' + accent;
        promoBox.style.color = accent;
        promoBox.style.backgroundColor = theme.dark ? 'rgba(255,255,255,0.05)' : 'rgba(24,24,27,0.03)';
      } else {
        promoBox.classList.add('hidden');
      }
    }

    const fGrid = document.getElementById('mp-formulas-grid');
    if (fGrid) {
      if (mpFormulas.length) {
        fGrid.classList.remove('hidden');
        fGrid.innerHTML = mpFormulas.map((fm) => `
          <div class="rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3" style="border:1.5px solid ${accent};background:${theme.dark ? 'rgba(255,255,255,0.04)' : 'rgba(24,24,27,0.025)'};">
            <div class="min-w-0">
              <div class="mp-serif text-sm font-bold" style="color:${accent};">${esc(fm.title)}</div>
              <div class="text-[11px] opacity-80">${esc(fm.desc)}</div>
            </div>
            <div class="text-sm font-extrabold tabular-nums shrink-0" style="color:${accent};">${esc(fm.price)}</div>
          </div>
        `).join('');
      } else {
        fGrid.classList.add('hidden');
        fGrid.innerHTML = '';
      }
    }

    const grid = document.getElementById('mp-categories-grid');
    if (grid) {
      const colCls = format === 'land-3'
        ? 'grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-5 mp-print-cols-3'
        : (format === 'a4-1' || format === 'a5-1' ? 'grid grid-cols-1 gap-y-5 mp-print-cols-1' : 'grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 mp-print-cols-2');
      grid.className = colCls;

      // Met à jour dynamiquement @page selon le format choisi (Portrait A4, Paysage A4, Flyer A5)
      let pageStyle = document.getElementById('mp-print-page-style');
      if (!pageStyle) {
        pageStyle = document.createElement('style');
        pageStyle.id = 'mp-print-page-style';
        document.head.appendChild(pageStyle);
      }
      const pageRule = format === 'land-3'
        ? '@media print { @page { size: A4 landscape; margin: 7mm; } }'
        : (format === 'a5-1'
          ? '@media print { @page { size: A5 portrait; margin: 6mm; } }'
          : '@media print { @page { size: A4 portrait; margin: 8mm; } }');
      pageStyle.textContent = pageRule;

      const rowGap = density === 'compact' ? 'space-y-1.5' : (density === 'airy' ? 'space-y-3' : 'space-y-2');
      const titleSize = density === 'compact' ? 'text-base' : (density === 'airy' ? 'text-xl' : 'text-lg');
      const nameSize = density === 'compact' ? 'text-[11px]' : (density === 'airy' ? 'text-[13px]' : 'text-xs');

      const visibleSections = (mpSections || []).map((s, idx) => ({ s, idx })).filter((x) => !x.s.hidden && Array.isArray(x.s.items) && x.s.items.length > 0);
      grid.innerHTML = visibleSections.map(({ s: sec, idx: sIdx }) => {
        const hStyle = catStyle === 'pill'
          ? `background:${accent};color:${theme.dark ? '#18181B' : '#FFFFFF'};padding:4px 10px;border-radius:6px;display:inline-block;`
          : (catStyle === 'centered'
            ? `color:${accent};border-bottom:1.5px solid ${theme.border};text-align:center;padding-bottom:4px;`
            : `color:${accent};border-bottom:1.5px solid ${theme.border};padding-bottom:4px;`);
        return `
        <section class="break-inside-avoid space-y-2">
          <div><h3 contenteditable="true" data-mp-inline-cat="${sIdx}" class="mp-serif ${titleSize} font-bold tracking-tight" style="${hStyle}">${esc(sec.title)}</h3></div>
          <div class="${rowGap}">
            ${sec.items.map((it, iIdx) => `
              <div class="mp-dish-row flex items-start gap-2">
                ${(showPhotos && it.img) ? `<img src="${esc(it.img)}" alt="" class="w-9 h-9 rounded-md object-cover shrink-0 border border-black/10">` : ''}
                <div class="flex-1 min-w-0">
                  <div class="flex items-baseline justify-between gap-1">
                    <span class="${nameSize} font-bold" style="color:${ink};">
                      <span contenteditable="true" data-mp-inline-item="name" data-sidx="${sIdx}" data-iidx="${iIdx}">${esc(it.name)}</span>
                      ${it.badge ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold" style="background:${accent};color:${theme.dark ? '#18181B' : '#FFFFFF'};">${esc(it.badge)}</span>` : ''}
                    </span>
                    ${showLeaders ? '<span class="mp-leader"></span>' : ''}
                    <span class="${nameSize} font-bold tabular-nums shrink-0" style="color:${accent};">${fmtE(it.price)}</span>
                  </div>
                  ${(showDesc && it.desc) ? `<div contenteditable="true" data-mp-inline-item="desc" data-sidx="${sIdx}" data-iidx="${iIdx}" class="text-[10px] leading-snug mt-0.5" style="color:${theme.muted};">${esc(it.desc)}</div>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      `;
      }).join('') || '<div class="col-span-full text-center text-xs opacity-60 py-8">Aucun plat à afficher. Cliquez sur « Éditer plats &amp; formules » pour composer votre carte.</div>';
    }

    const qrOrderWrap = document.getElementById('mp-qr-order-wrap');
    if (qrOrderWrap) {
      qrOrderWrap.style.display = showQr ? 'flex' : 'none';
      if (showQr) {
        const orderUrl = `${window.location.origin}/app.html?tenant=${encodeURIComponent(tenantId)}`;
        renderQrBox('mp-qr-order', orderUrl);
      }
    }

    const revWrap = document.getElementById('mp-qr-review-wrap');
    if (revWrap) {
      if (/^https:\/\//i.test(revInp)) {
        revWrap.classList.replace('hidden', 'flex');
        renderQrBox('mp-qr-review', revInp);
      } else {
        revWrap.classList.replace('flex', 'hidden');
      }
    }

    const legalEl = document.getElementById('mp-footer-legal');
    if (legalEl) legalEl.textContent = legalTxt || '';
    saveMenuDraft();
  }

  async function loadAllData() {
    await ensureOperatorSession();
    try {
      const [chkRes, catRes, cfgRes] = await Promise.all([
        apiFetch('/api/tenant/opening-checklist'),
        apiFetch('/api/catalog'),
        apiFetch('/api/tenant/config')
      ]);

      if (chkRes.status === 401) {
        openPairModal();
        return;
      }
      if (chkRes.ok) {
        checklistState = await chkRes.json();
        const tEl = document.getElementById('oc-tenant-title');
        const sEl = document.getElementById('oc-tenant-sub');
        if (tEl && checklistState.tenant_name) {
          tEl.textContent = isStandaloneMenuPrint
            ? `${checklistState.tenant_name} — Studio Menu Papier (A4 / A5 / Set de table)`
            : `${checklistState.tenant_name} — Checklist d'ouverture 360°`;
        }
        if (sEl && isStandaloneMenuPrint) {
          sEl.textContent = '14 designs graphiques, édition directe sur la feuille et export PDF sans coupure';
        }
      }
      if (catRes.ok) catalogData = await catRes.json();
      if (cfgRes.ok) {
        tenantConfig = await cfgRes.json();
        const revInp = document.getElementById('mp-review-url');
        if (revInp && !revInp.value && tenantConfig.design?.googleReviewUrl) {
          revInp.value = tenantConfig.design.googleReviewUrl;
        }
      }
      renderChecklist();
      switchMainTab(activeTab);
    } catch (_e) {}
  }

  document.getElementById('oc-pair-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = (document.getElementById('oc-pair-input')?.value || '').trim();
    const err = document.getElementById('oc-pair-err');
    const btn = document.getElementById('oc-pair-submit');
    if (err) err.classList.add('hidden');
    if (window.PHMotion && btn) window.PHMotion.morphButtonState(btn, 'loading', 'Vérification...');
    try {
      const isCode = /^\d{6}$/.test(val.replace(/\s+/g, ''));
      const res = await apiFetch('/api/devices/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isCode ? { pairing_code: val.replace(/\s+/g, ''), role: 'pos', staff_name: 'Checklist 360' } : { license_key: val, role: 'pos', staff_name: 'Checklist 360' })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.authenticated) throw new Error(data.error || 'Code ou clé invalide.');
      document.getElementById('oc-pair-modal')?.classList.replace('flex', 'hidden');
      if (window.PHMotion && btn) window.PHMotion.morphButtonState(btn, 'idle', 'Déverrouiller mon espace');
      loadAllData();
    } catch (ex) {
      if (err) { err.textContent = ex.message || 'Accès refusé.'; err.classList.remove('hidden'); }
      if (window.PHMotion && btn) window.PHMotion.morphButtonState(btn, 'error', 'Réessayer');
    }
  });

  document.addEventListener('click', (e) => {
    const bd = e.target.closest('[data-oc-backdrop]');
    if (bd && e.target === bd) { closePackModal(); return; }
    const el = e.target.closest('[data-oc-act]');
    if (!el) return;
    const act = el.dataset.ocAct;
    if (act === 'switch-tab') switchMainTab(el.dataset.val || 'checklist');
    else if (act === 'set-filter') setChecklistFilter(el.dataset.val || 'all');
    else if (act === 'toggle-item') toggleChecklistItem(el.dataset.id || '', el);
    else if (act === 'request-pack') openPackModal(el.dataset.pack || '');
    else if (act === 'close-pack-modal') closePackModal();
    else if (act === 'submit-pack-request') submitPackRequest();
    else if (act === 'print-a4') window.print();
    else if (act === 'mp-pick-theme') {
      mpThemeId = el.dataset.val || 'trattoria';
      mpCustomAccent = '';
      mpCustomBg = '';
      mpCustomInk = '';
      renderPaperMenuA4();
    }
    else if (act === 'mp-reset-accent') {
      mpCustomAccent = '';
      mpCustomBg = '';
      mpCustomInk = '';
      renderPaperMenuA4();
    }
    else if (act === 'mp-clear-logo') {
      mpCustomLogo = '';
      renderPaperMenuA4();
    }
    else if (act === 'mp-export-json') {
      ensureMpSections();
      const payload = JSON.stringify({ themeId: mpThemeId, customAccent: mpCustomAccent, customBg: mpCustomBg, customInk: mpCustomInk, formulas: mpFormulas, sections: mpSections }, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'menu-papier-' + tenantId + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    else if (act === 'mp-add-formula') {
      mpFormulas.push({ title: 'Formule Midi', desc: '1 Plat au choix + 1 Boisson 33cl + 1 Café', price: '14,90 €' });
      renderMpEditor();
      renderPaperMenuA4();
    }
    else if (act === 'mp-del-formula') {
      const fi = Number(el.dataset.fidx);
      mpFormulas.splice(fi, 1);
      renderMpEditor();
      renderPaperMenuA4();
    }
    else if (act === 'mp-dup-item') {
      const si = Number(el.dataset.sidx);
      const ii = Number(el.dataset.iidx);
      if (mpSections && mpSections[si] && mpSections[si].items && mpSections[si].items[ii]) {
        const copy = { ...mpSections[si].items[ii], id: 'it_' + Date.now() };
        mpSections[si].items.splice(ii + 1, 0, copy);
        renderMpEditor();
        renderPaperMenuA4();
      }
    }
    else if (act === 'mp-toggle-editor') {
      const panel = document.getElementById('mp-editor-panel');
      if (panel) {
        const opening = panel.classList.contains('hidden');
        panel.classList.toggle('hidden', !opening);
        if (opening) renderMpEditor();
      }
    }
    else if (act === 'mp-sync-catalog') {
      mpSections = buildSectionsFromCatalog();
      renderMpEditor();
      renderPaperMenuA4();
    }
    else if (act === 'mp-add-cat') {
      ensureMpSections();
      mpSections.unshift({ id: 'cat_' + Date.now(), title: 'Nouvelle Catégorie', hidden: false, items: [{ id: 'it_' + Date.now(), name: 'Nouveau Plat', price: 12.0, desc: 'Description du plat', badge: '', img: '' }] });
      renderMpEditor();
      renderPaperMenuA4();
    }
    else if (act === 'mp-del-cat') {
      const si = Number(el.dataset.sidx);
      if (mpSections && mpSections[si]) {
        mpSections.splice(si, 1);
        renderMpEditor();
        renderPaperMenuA4();
      }
    }
    else if (act === 'mp-cat-up') {
      const si = Number(el.dataset.sidx);
      if (mpSections && si > 0) {
        const tmp = mpSections[si - 1];
        mpSections[si - 1] = mpSections[si];
        mpSections[si] = tmp;
        renderMpEditor();
        renderPaperMenuA4();
      }
    }
    else if (act === 'mp-cat-down') {
      const si = Number(el.dataset.sidx);
      if (mpSections && si < mpSections.length - 1) {
        const tmp = mpSections[si + 1];
        mpSections[si + 1] = mpSections[si];
        mpSections[si] = tmp;
        renderMpEditor();
        renderPaperMenuA4();
      }
    }
    else if (act === 'mp-add-item') {
      const si = Number(el.dataset.sidx);
      if (mpSections && mpSections[si]) {
        mpSections[si].items.push({ id: 'it_' + Date.now(), name: 'Nouveau Plat', price: 11.5, desc: '', badge: '', img: '' });
        renderMpEditor();
        renderPaperMenuA4();
      }
    }
    else if (act === 'mp-del-item') {
      const si = Number(el.dataset.sidx);
      const ii = Number(el.dataset.iidx);
      if (mpSections && mpSections[si] && mpSections[si].items) {
        mpSections[si].items.splice(ii, 1);
        renderMpEditor();
        renderPaperMenuA4();
      }
    }
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el) return;
    if (el.id === 'mp-accent') {
      mpCustomAccent = el.value;
      renderPaperMenuA4();
      return;
    }
    if (el.id === 'mp-bg-color') {
      mpCustomBg = el.value;
      renderPaperMenuA4();
      return;
    }
    if (el.id === 'mp-ink-color') {
      mpCustomInk = el.value;
      renderPaperMenuA4();
      return;
    }
    if (el.dataset?.mpInline) {
      const k = el.dataset.mpInline;
      const val = el.textContent || '';
      if (k === 'brand') { const i = document.getElementById('mp-brand-input'); if (i) i.value = val; }
      else if (k === 'subtitle') { const i = document.getElementById('mp-subtitle'); if (i) i.value = val; }
      else if (k === 'contact') { const i = document.getElementById('mp-contact'); if (i) i.value = val; }
      else if (k === 'promo') { const i = document.getElementById('mp-promo-banner'); if (i) i.value = val; }
      saveMenuDraft();
      return;
    }
    if (el.dataset?.mpInlineCat !== undefined) {
      const si = Number(el.dataset.mpInlineCat);
      if (mpSections && mpSections[si]) { mpSections[si].title = el.textContent || ''; saveMenuDraft(); }
      return;
    }
    if (el.dataset?.mpInlineItem) {
      const si = Number(el.dataset.sidx);
      const ii = Number(el.dataset.iidx);
      const field = el.dataset.mpInlineItem;
      if (mpSections && mpSections[si] && mpSections[si].items && mpSections[si].items[ii]) {
        mpSections[si].items[ii][field] = el.textContent || '';
        saveMenuDraft();
      }
      return;
    }
    if (el.dataset?.mpFormulaField) {
      const fi = Number(el.dataset.fidx);
      if (mpFormulas[fi]) {
        mpFormulas[fi][el.dataset.mpFormulaField] = el.value;
        renderPaperMenuA4();
      }
      return;
    }
    if (el.dataset?.ocInput === 'refresh-menu') {
      renderPaperMenuA4();
      return;
    }
    if (el.dataset?.mpCatTitle !== undefined) {
      const si = Number(el.dataset.mpCatTitle);
      if (mpSections && mpSections[si]) {
        mpSections[si].title = el.value;
        renderPaperMenuA4();
      }
      return;
    }
    if (el.dataset?.mpItemField) {
      const si = Number(el.dataset.sidx);
      const ii = Number(el.dataset.iidx);
      const field = el.dataset.mpItemField;
      if (mpSections && mpSections[si] && mpSections[si].items && mpSections[si].items[ii]) {
        mpSections[si].items[ii][field] = field === 'price' ? (parseFloat(el.value) || 0) : el.value;
        renderPaperMenuA4();
      }
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!el) return;
    if (el.dataset?.ocInput === 'refresh-menu') {
      renderPaperMenuA4();
      return;
    }
    if (el.dataset?.mpCatHide !== undefined) {
      const si = Number(el.dataset.mpCatHide);
      if (mpSections && mpSections[si]) {
        mpSections[si].hidden = Boolean(el.checked);
        renderPaperMenuA4();
      }
      return;
    }
    if (el.dataset?.mpItemField === 'badge') {
      const si = Number(el.dataset.sidx);
      const ii = Number(el.dataset.iidx);
      if (mpSections && mpSections[si] && mpSections[si].items && mpSections[si].items[ii]) {
        mpSections[si].items[ii].badge = el.value;
        renderPaperMenuA4();
      }
    }
  });

  document.getElementById('mp-logo-file')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      mpCustomLogo = String(reader.result || '');
      renderPaperMenuA4();
    };
    reader.readAsDataURL(file);
  });

  const isStandaloneMenuPrint = activeTab === 'menu-print';
  if (isStandaloneMenuPrint) {
    const mainTabs = document.getElementById('oc-main-tabs');
    if (mainTabs) mainTabs.classList.add('hidden');
    const vCheck = document.getElementById('oc-view-checklist');
    const vMenu = document.getElementById('oc-view-menu-print');
    if (vCheck) vCheck.classList.add('hidden');
    if (vMenu) vMenu.classList.remove('hidden');
    const tEl = document.getElementById('oc-tenant-title');
    const sEl = document.getElementById('oc-tenant-sub');
    if (tEl) tEl.textContent = 'Studio Création Menu Papier (A4 / A5 / Set de table)';
    if (sEl) sEl.textContent = '14 designs graphiques, édition directe sur la feuille et export PDF sans coupure';
  }

  const backLink = document.getElementById('oc-back-link');
  if (backLink) {
    const retParam = (params.get('return_url') || '').trim();
    const safeRet = /^https?:\/\//i.test(retParam) ? retParam : '';
    const refWp = (document.referrer && /\/wp-admin\//i.test(document.referrer)) ? document.referrer : '';
    if (safeRet) {
      backLink.href = safeRet;
      backLink.textContent = 'Retour WordPress';
    } else if (refWp) {
      backLink.href = refWp;
      backLink.textContent = 'Retour WordPress';
    } else {
      backLink.href = '#close';
      backLink.textContent = 'Fermer cet onglet';
      backLink.addEventListener('click', (e) => {
        e.preventDefault();
        const wpBase = String(tenantConfig?.wp_url || tenantConfig?.site_url || '').replace(/\/+$/, '');
        if (/^https?:\/\//i.test(wpBase)) {
          window.location.href = wpBase + '/wp-admin/admin.php?page=pizza-hub-os';
          return;
        }
        if (window.history.length > 1) {
          window.history.back();
        } else {
          window.close();
        }
      });
    }
  }

  loadAllData();
})();
