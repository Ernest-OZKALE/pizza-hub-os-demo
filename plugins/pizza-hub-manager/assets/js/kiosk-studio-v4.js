(function () {
  'use strict';

  const shell = document.getElementById('ph-k4-shell');
  if (!shell) return;

  const form = document.getElementById('ph-control-center-form');
  const ifr = document.getElementById('ph-k4-iframe');
  const stage = document.getElementById('ph-k4-stage');
  const rightCol = document.querySelector('.ph-k4-right');
  const connBadge = document.getElementById('ph-k4-conn-badge');
  const cfg = window.PH_K4_CFG || {};

  const DEFAULT_CATS = [
    { slug: 'featured', label: 'Incontournables' },
    { slug: 'menus-box', label: 'Menus & Box' },
    { slug: 'pizzas', label: 'Pizzas' },
    { slug: 'burgers-smash', label: 'Burgers Smash' },
    { slug: 'sides-entrees', label: 'Sides & Entrées' },
    { slug: 'desserts', label: 'Desserts' },
    { slug: 'boissons', label: 'Boissons' }
  ];

  let iframeReady = false;
  let queuedApply = false;
  let currentOrient = 'totem27';
  const DEVICES = {
    totem27: { w: 1080, h: 1920, label: 'Totem 27" — 1080 × 1920 px' },
    portrait: { w: 1080, h: 1920, label: 'Totem 27" — 1080 × 1920 px' },
    totem32: { w: 1080, h: 2160, label: 'Totem 32" XL — 1080 × 2160 px' },
    landscape22: { w: 1920, h: 1080, label: 'Comptoir 22" — 1920 × 1080 px' },
    landscape: { w: 1920, h: 1080, label: 'Comptoir 22" — 1920 × 1080 px' },
    ipad13: { w: 1024, h: 1366, label: 'iPad Pro 12.9" — 1024 × 1366 px' },
    tablet: { w: 1024, h: 1366, label: 'iPad Pro 12.9" — 1024 × 1366 px' },
    tablet10: { w: 800, h: 1280, label: 'Tablette 10" — 800 × 1280 px' }
  };
  let currentScreen = 'splash';
  let pmrSim = false;
  let forceLunch = false;
  let forceClosed = false;
  const undoStack = [];
  let undoIdx = -1;
  let suppressUndo = false;

  function collectState() {
    const out = {};
    if (!form) return out;
    form.querySelectorAll('[name^="ph_mod[kiosk"], [name="ph_mod[enableKiosk]"]').forEach((el) => {
      const m = el.name.match(/^ph_mod\[([^\]]+)\]$/);
      if (!m) return;
      if (el.type === 'checkbox') out[m[1]] = el.checked;
      else if (el.type === 'number' || el.type === 'range') out[m[1]] = Number(el.value);
      else out[m[1]] = el.value;
    });
    if (forceLunch) out.__forceShowLunch = true;
    if (forceClosed) out.__forceShowClosed = true;
    return out;
  }

  function pushUndo() {
    if (suppressUndo) return;
    const snap = JSON.stringify(collectState());
    if (undoIdx >= 0 && undoStack[undoIdx] === snap) return;
    undoStack.splice(undoIdx + 1);
    undoStack.push(snap);
    if (undoStack.length > 50) undoStack.shift();
    undoIdx = undoStack.length - 1;
  }

  function applySnapshot(jsonStr) {
    let data;
    try { data = JSON.parse(jsonStr); } catch (_e) { return; }
    suppressUndo = true;
    Object.keys(data).forEach((k) => {
      if (k.startsWith('__')) return;
      const el = form?.querySelector('[name="ph_mod[' + k + ']"]');
      if (!el) return;
      if (el.type === 'checkbox') el.checked = Boolean(data[k]);
      else el.value = data[k];
      syncRangeLabel(el);
      syncBoundChips(el.id, el.value);
    });
    suppressUndo = false;
    const saveBtn = document.getElementById('ph-k4-save-btn');
  function markStudioDirty(dirty) {
    if (!saveBtn) return;
    saveBtn.classList.toggle('is-dirty', Boolean(dirty));
    saveBtn.textContent = dirty ? 'Enregistrer & Publier *' : 'Enregistrer & Publier';
  }
  shell.querySelectorAll('.k4-live, input[type="checkbox"]').forEach((el) => {
    el.addEventListener('change', () => markStudioDirty(true));
    el.addEventListener('input', () => markStudioDirty(true));
  });
  form?.addEventListener('submit', () => { setTimeout(() => markStudioDirty(false), 600); });

  const MOODS = {
    warm: { p: '#B91C1C', bg: '#F8F7F4', card: '#FFFFFF', side: '#FFFFFF', txt: '#1E293B', font: 'Plus Jakarta Sans', cr: 18, br: 12, mat: 'soft-3d', shad: 'soft', bw: 1, hbg: '#FFFFFF', htxt: '#1E293B', dbg: '#FFFFFF', dtxt: '#1E293B' },
    modern: { p: '#0F172A', bg: '#F8FAFC', card: '#FFFFFF', side: '#FFFFFF', txt: '#0F172A', font: 'DM Sans', cr: 12, br: 8, mat: 'flat', shad: 'none', bw: 1, hbg: '#FFFFFF', htxt: '#0F172A', dbg: '#FFFFFF', dtxt: '#0F172A' },
    street: { p: '#F97316', bg: '#111827', card: '#1F2937', side: '#0B1120', txt: '#F9FAFB', font: 'Rubik', cr: 8, br: 8, mat: 'flat', shad: 'medium', bw: 2, hbg: '#0B1120', htxt: '#F9FAFB', dbg: '#1F2937', dtxt: '#F9FAFB' },
    fresh: { p: '#059669', bg: '#F0FDF4', card: '#FFFFFF', side: '#ECFDF5', txt: '#064E3B', font: 'Fredoka', cr: 24, br: 999, mat: 'soft-3d', shad: 'soft', bw: 1, hbg: '#FFFFFF', htxt: '#064E3B', dbg: '#FFFFFF', dtxt: '#064E3B' }
  };
  document.querySelectorAll('.ph-k4-mood').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = MOODS[btn.dataset.mood];
      if (!m) return;
      setVal('k4_primary', m.p);
      setVal('k4_price_col', m.p);
      setVal('k4_add_col', m.p);
      setVal('k4_accent', m.p);
      setVal('k4_bg', m.bg);
      setVal('k4_card_bg', m.card);
      setVal('k4_side_bg', m.side);
      setVal('k4_text', m.txt);
      setVal('k4_font', m.font);
      setVal('k4_cr', m.cr);
      setVal('k4_br', m.br);
      setVal('k4_mat', m.mat);
      setVal('k4_shad', m.shad);
      setVal('k4_bw', m.bw);
      setVal('k4_hbg', m.hbg);
      setVal('k4_htxt', m.htxt);
      setVal('k4_dbg', m.dbg);
      setVal('k4_dtxt', m.dtxt);
      document.querySelectorAll('.ph-k4-mood').forEach((b) => b.classList.toggle('is-active', b === btn));
      markStudioDirty(true);
      sendToIframe(true);
    });
  });

  document.getElementById('ph-k4-copy-url')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const href = document.getElementById('ph-k4-live-link')?.href || '';
    if (!href) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(href).then(() => {
        btn.textContent = 'Lien copié';
        setTimeout(() => { btn.textContent = 'Copier le lien'; }, 2500);
      }).catch(() => {});
    }
  });

  renderCategoryList();
    renderGallerySlots();
    updateWcag();
    sendToIframe(false);
  }

  function syncRangeLabel(el) {
    if (!el || !el.id) return;
    const lbl = document.querySelector('[data-k4-val="' + el.id + '"]');
    if (lbl) lbl.textContent = el.value;
  }

  function syncBoundChips(targetId, val) {
    if (!targetId) return;
    document.querySelectorAll('.ph-k4-bind[data-target="' + targetId + '"]').forEach((b) => {
      b.classList.toggle('is-active', String(b.dataset.val) === String(val));
    });
  }

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (!el) return;
    el.value = val;
    syncRangeLabel(el);
    syncBoundChips(id, val);
  }

  function sendToIframe(recordUndo) {
    if (recordUndo !== false) pushUndo();
    updateWcag();
    if (!ifr || !ifr.contentWindow) return;
    ifr.contentWindow.postMessage({ type: 'studio:apply', modules: collectState() }, '*');
    if (!iframeReady) queuedApply = true;
  }

  function setScreen(screen) {
    currentScreen = screen;
    document.querySelectorAll('.ph-k4-screen').forEach((b) => b.classList.toggle('is-active', b.dataset.screen === screen));
    if (ifr && ifr.contentWindow) {
      ifr.contentWindow.postMessage({ type: 'studio:screen', screen }, '*');
    }
  }

  function scaleViewport() {
    if (!stage || !ifr || !rightCol) return;
    const dims = DEVICES[currentOrient] || DEVICES.totem27;
    const frameWrap = document.getElementById('ph-k4-frame-wrap');
    const metaEl = document.getElementById('ph-k4-device-meta');
    if (frameWrap) frameWrap.setAttribute('data-device', currentOrient);
    if (metaEl) metaEl.textContent = dims.label;

    const availW = Math.max(260, rightCol.clientWidth - 68);
    const colH = rightCol.clientHeight || Math.max(540, window.innerHeight - 94);
    const availH = Math.max(340, colH - 138);
    const scale = Math.min(availW / dims.w, availH / dims.h);
    stage.style.width = Math.round(dims.w * scale) + 'px';
    stage.style.height = Math.round(dims.h * scale) + 'px';
    ifr.style.width = dims.w + 'px';
    ifr.style.height = dims.h + 'px';
    ifr.style.transform = 'scale(' + scale.toFixed(4) + ')';
  }

  function hexLum(hex) {
    if (!/^#[0-9A-Fa-f]{6}$/.test(hex || '')) return 0.5;
    const rgb = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  function contrastRatio(a, b) {
    const la = hexLum(a);
    const lb = hexLum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  function bestTextOn(bgHex) {
    return hexLum(bgHex) < 0.38 ? '#FFFFFF' : '#0F172A';
  }

  function updateWcag() {
    const box = document.getElementById('ph-k4-wcag');
    const fixBtn = document.getElementById('ph-k4-fix-contrast');
    if (!box) return;
    const bg = document.getElementById('k4_card_bg')?.value || '#FFFFFF';
    const fg = document.getElementById('k4_text')?.value || '#0F172A';
    const hbg = document.getElementById('k4_hbg')?.value || '#FFFFFF';
    const hfg = document.getElementById('k4_htxt')?.value || '#0F172A';
    const dbg = document.getElementById('k4_dbg')?.value || '#FFFFFF';
    const dfg = document.getElementById('k4_dtxt')?.value || '#0F172A';
    const rCard = contrastRatio(bg, fg);
    const rHead = contrastRatio(hbg, hfg);
    const rDock = contrastRatio(dbg, dfg);
    const minRatio = Math.min(rCard, rHead, rDock);
    const ok = minRatio >= 4.5;
    box.className = 'ph-k4-wcag' + (ok ? '' : ' is-warn');
    box.textContent = ok
      ? `Lisibilité globale : ${rCard.toFixed(1)}:1 (Toutes zones conformes)`
      : `Contraste faible (${minRatio.toFixed(1)}:1) — Cliquez sur « Corriger le contraste »`;
    if (fixBtn) fixBtn.style.display = ok ? 'none' : 'inline-flex';
  }

  function harmonizeFromPrimary(mode) {
    const p = document.getElementById('k4_primary')?.value || '#D62828';
    const dark = mode === 'dark';
    setVal('k4_bg', dark ? '#0F1115' : '#F8FAFC');
    setVal('k4_card_bg', dark ? '#181B22' : '#FFFFFF');
    setVal('k4_side_bg', dark ? '#13161C' : '#FFFFFF');
    setVal('k4_text', dark ? '#F8FAFC' : '#0F172A');
    setVal('k4_price_col', dark ? '#F8FAFC' : p);
    setVal('k4_add_col', p);
    setVal('k4_chk_col', p);
    setVal('k4_wiz_col', p);
    setVal('k4_badge_col', p);
    setVal('k4_svc_bg', dark ? '#181B22' : '#FFFFFF');
    setVal('k4_svc_acc', p);
    setVal('k4_accent', p);
    setVal('k4_hstyle', dark ? 'dark' : 'clean');
    setVal('k4_hbg', dark ? '#13161C' : '#FFFFFF');
    setVal('k4_htxt', dark ? '#F8FAFC' : '#0F172A');
    setVal('k4_dbg', dark ? '#181B22' : '#FFFFFF');
    setVal('k4_dtxt', dark ? '#F8FAFC' : '#0F172A');
    sendToIframe(true);
  }

  function renderCategoryList() {
    const box = document.getElementById('ph-k4-cat-list');
    const orderInp = document.getElementById('k4_cat_order');
    const hiddenInp = document.getElementById('k4_cat_hidden');
    if (!box || !orderInp || !hiddenInp) return;

    const orderSlugs = String(orderInp.value || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const hiddenSet = new Set(String(hiddenInp.value || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
    const sorted = [...DEFAULT_CATS].sort((a, b) => {
      const ia = orderSlugs.indexOf(a.slug);
      const ib = orderSlugs.indexOf(b.slug);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

    box.innerHTML = sorted.map((c, idx) => {
      const hid = hiddenSet.has(c.slug);
      return `
        <div class="ph-k4-cat-item ${hid ? 'is-hidden' : ''}" data-slug="${c.slug}">
          <span>${c.label}</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="ph-k4-btn" data-act="up" ${idx === 0 ? 'disabled' : ''}>Monter</button>
            <button type="button" class="ph-k4-btn" data-act="down" ${idx === sorted.length - 1 ? 'disabled' : ''}>Desc.</button>
            <button type="button" class="ph-k4-btn" data-act="toggle">${hid ? 'Afficher' : 'Masquer'}</button>
          </div>
        </div>
      `;
    }).join('');

    box.onclick = (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const slug = btn.closest('[data-slug]').dataset.slug;
      const act = btn.dataset.act;
      const list = sorted.map((x) => x.slug);
      const i = list.indexOf(slug);
      if (act === 'up' && i > 0) {
        [list[i - 1], list[i]] = [list[i], list[i - 1]];
        orderInp.value = list.join(',');
      } else if (act === 'down' && i < list.length - 1) {
        [list[i], list[i + 1]] = [list[i + 1], list[i]];
        orderInp.value = list.join(',');
      } else if (act === 'toggle') {
        if (hiddenSet.has(slug)) hiddenSet.delete(slug);
        else hiddenSet.add(slug);
        hiddenInp.value = Array.from(hiddenSet).join(',');
      }
      const saveBtn = document.getElementById('ph-k4-save-btn');
  function markStudioDirty(dirty) {
    if (!saveBtn) return;
    saveBtn.classList.toggle('is-dirty', Boolean(dirty));
    saveBtn.textContent = dirty ? 'Enregistrer & Publier *' : 'Enregistrer & Publier';
  }
  shell.querySelectorAll('.k4-live, input[type="checkbox"]').forEach((el) => {
    el.addEventListener('change', () => markStudioDirty(true));
    el.addEventListener('input', () => markStudioDirty(true));
  });
  form?.addEventListener('submit', () => { setTimeout(() => markStudioDirty(false), 600); });

  const MOODS = {
    warm: { p: '#B91C1C', bg: '#F8F7F4', card: '#FFFFFF', side: '#FFFFFF', txt: '#1E293B', font: 'Plus Jakarta Sans', cr: 18, br: 12, mat: 'soft-3d', shad: 'soft', bw: 1, hbg: '#FFFFFF', htxt: '#1E293B', dbg: '#FFFFFF', dtxt: '#1E293B' },
    modern: { p: '#0F172A', bg: '#F8FAFC', card: '#FFFFFF', side: '#FFFFFF', txt: '#0F172A', font: 'DM Sans', cr: 12, br: 8, mat: 'flat', shad: 'none', bw: 1, hbg: '#FFFFFF', htxt: '#0F172A', dbg: '#FFFFFF', dtxt: '#0F172A' },
    street: { p: '#F97316', bg: '#111827', card: '#1F2937', side: '#0B1120', txt: '#F9FAFB', font: 'Rubik', cr: 8, br: 8, mat: 'flat', shad: 'medium', bw: 2, hbg: '#0B1120', htxt: '#F9FAFB', dbg: '#1F2937', dtxt: '#F9FAFB' },
    fresh: { p: '#059669', bg: '#F0FDF4', card: '#FFFFFF', side: '#ECFDF5', txt: '#064E3B', font: 'Fredoka', cr: 24, br: 999, mat: 'soft-3d', shad: 'soft', bw: 1, hbg: '#FFFFFF', htxt: '#064E3B', dbg: '#FFFFFF', dtxt: '#064E3B' }
  };
  document.querySelectorAll('.ph-k4-mood').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = MOODS[btn.dataset.mood];
      if (!m) return;
      setVal('k4_primary', m.p);
      setVal('k4_price_col', m.p);
      setVal('k4_add_col', m.p);
      setVal('k4_accent', m.p);
      setVal('k4_bg', m.bg);
      setVal('k4_card_bg', m.card);
      setVal('k4_side_bg', m.side);
      setVal('k4_text', m.txt);
      setVal('k4_font', m.font);
      setVal('k4_cr', m.cr);
      setVal('k4_br', m.br);
      setVal('k4_mat', m.mat);
      setVal('k4_shad', m.shad);
      setVal('k4_bw', m.bw);
      setVal('k4_hbg', m.hbg);
      setVal('k4_htxt', m.htxt);
      setVal('k4_dbg', m.dbg);
      setVal('k4_dtxt', m.dtxt);
      document.querySelectorAll('.ph-k4-mood').forEach((b) => b.classList.toggle('is-active', b === btn));
      markStudioDirty(true);
      sendToIframe(true);
    });
  });

  document.getElementById('ph-k4-copy-url')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const href = document.getElementById('ph-k4-live-link')?.href || '';
    if (!href) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(href).then(() => {
        btn.textContent = 'Lien copié';
        setTimeout(() => { btn.textContent = 'Copier le lien'; }, 2500);
      }).catch(() => {});
    }
  });

  renderCategoryList();
      sendToIframe(true);
    };
  }

  function renderGallerySlots() {
    const box = document.getElementById('ph-k4-gallery');
    const jsonInp = document.getElementById('k4_gallery_json');
    if (!box || !jsonInp) return;
    let urls = [];
    try {
      const p = JSON.parse(jsonInp.value || '[]');
      if (Array.isArray(p)) urls = p;
    } catch (_e) {}

    box.innerHTML = [0, 1, 2, 3].map((i) => `
      <div style="display:flex;gap:6px;align-items:center;">
        <input class="ph-input" data-gidx="${i}" type="url" placeholder="Slide ${i + 1} (https://...)" value="${String(urls[i] || '').replace(/"/g, '&quot;')}">
        <button type="button" class="ph-k4-btn" data-gpick="${i}">Média</button>
        <button type="button" class="ph-k4-btn" data-gdel="${i}">Effacer</button>
      </div>
    `).join('');

    const syncGal = () => {
      jsonInp.value = JSON.stringify(Array.from(box.querySelectorAll('[data-gidx]')).map((x) => x.value.trim()).filter(Boolean));
      sendToIframe(true);
    };
    box.oninput = (e) => { if (e.target.hasAttribute('data-gidx')) syncGal(); };
    box.onclick = (e) => {
      const del = e.target.closest('[data-gdel]');
      const pick = e.target.closest('[data-gpick]');
      if (del) {
        const inp = box.querySelector('[data-gidx="' + del.dataset.gdel + '"]');
        if (inp) { inp.value = ''; syncGal(); }
      } else if (pick && window.wp && window.wp.media) {
        const frame = window.wp.media({ title: 'Image de veille', library: { type: 'image' }, multiple: false });
        frame.on('select', () => {
          const att = frame.state().get('selection').first().toJSON();
          const inp = box.querySelector('[data-gidx="' + pick.dataset.gpick + '"]');
          if (inp && att && att.url) { inp.value = att.url; syncGal(); }
        });
        frame.open();
      }
    };
  }

  // Onglets éditeur
  document.querySelectorAll('.ph-k4-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll('.ph-k4-tab').forEach((b) => b.classList.toggle('is-active', b === btn));
      document.querySelectorAll('.ph-k4-pane').forEach((p) => p.classList.toggle('is-active', p.dataset.pane === tab));
      if (btn.dataset.screen) setScreen(btn.dataset.screen);
    });
  });

  // Champs live
  shell.querySelectorAll('.k4-live, input[type="checkbox"][name^="ph_mod[kiosk"]').forEach((el) => {
    el.addEventListener('input', () => { syncRangeLabel(el); sendToIframe(true); });
    el.addEventListener('change', () => { syncRangeLabel(el); sendToIframe(true); });
  });

  // Chips bindés
  document.querySelectorAll('.ph-k4-bind').forEach((btn) => {
    btn.addEventListener('click', () => {
      setVal(btn.dataset.target, btn.dataset.val);
      sendToIframe(true);
    });
  });

  // Palettes métier & Harmonisation rapide
  document.getElementById('ph-k4-harmony-light')?.addEventListener('click', () => harmonizeFromPrimary('light'));
  document.getElementById('ph-k4-harmony-dark')?.addEventListener('click', () => harmonizeFromPrimary('dark'));
  document.getElementById('ph-k4-fix-contrast')?.addEventListener('click', () => {
    const cardBg = document.getElementById('k4_card_bg')?.value || '#FFFFFF';
    const hbg = document.getElementById('k4_hbg')?.value || '#FFFFFF';
    const dbg = document.getElementById('k4_dbg')?.value || '#FFFFFF';
    setVal('k4_text', bestTextOn(cardBg));
    setVal('k4_htxt', bestTextOn(hbg));
    setVal('k4_dtxt', bestTextOn(dbg));
    sendToIframe(true);
  });

  document.querySelectorAll('.ph-k4-sector').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dark = hexLum(btn.dataset.bg) < 0.25;
      setVal('k4_primary', btn.dataset.p);
      setVal('k4_price_col', btn.dataset.p);
      setVal('k4_add_col', btn.dataset.p);
      setVal('k4_accent', btn.dataset.p);
      setVal('k4_bg', btn.dataset.bg);
      setVal('k4_card_bg', btn.dataset.card);
      setVal('k4_text', btn.dataset.txt);
      setVal('k4_side_bg', btn.dataset.side);
      setVal('k4_hstyle', dark ? 'dark' : 'clean');
      setVal('k4_hbg', btn.dataset.side);
      setVal('k4_htxt', bestTextOn(btn.dataset.side));
      setVal('k4_dbg', btn.dataset.card);
      setVal('k4_dtxt', bestTextOn(btn.dataset.card));
      sendToIframe(true);
    });
  });

  // 10 Thèmes complets
  document.querySelectorAll('.ph-k4-tpl').forEach((btn) => {
    btn.addEventListener('click', () => {
      const map = {
        k4_preset: btn.dataset.id,
        k4_primary: btn.dataset.primary,
        k4_price_col: btn.dataset.primary,
        k4_add_col: btn.dataset.primary,
        k4_chk_col: btn.dataset.primary,
        k4_wiz_col: btn.dataset.primary,
        k4_badge_col: btn.dataset.primary,
        k4_svc_bg: btn.dataset.cardbg,
        k4_svc_acc: btn.dataset.primary,
        k4_add_style: 'solid',
        k4_fbar_style: 'card',
        k4_orient: 'vertical',
        k4_bcol: '',
        k4_bg: btn.dataset.bg,
        k4_card_bg: btn.dataset.cardbg,
        k4_text: btn.dataset.text,
        k4_side_bg: btn.dataset.side,
        k4_font: btn.dataset.font,
        k4_hweight: btn.dataset.hweight,
        k4_cr: btn.dataset.cr,
        k4_br: btn.dataset.br,
        k4_cols: btn.dataset.cols,
        k4_cstyle: btn.dataset.cstyle,
        k4_accent: btn.dataset.accent,
        k4_nav: btn.dataset.nav,
        k4_catstyle: btn.dataset.catstyle,
        k4_attract: btn.dataset.attract,
        k4_fit: btn.dataset.fit,
        k4_photoh: btn.dataset.photoh,
        k4_gap: btn.dataset.gap,
        k4_sidew: btn.dataset.sidew,
        k4_hstyle: btn.dataset.hstyle,
        k4_hbg: btn.dataset.hbg,
        k4_htxt: btn.dataset.htxt,
        k4_dstyle: btn.dataset.dstyle,
        k4_dbg: btn.dataset.dbg,
        k4_dtxt: btn.dataset.dtxt,
        k4_pbadge: btn.dataset.pbadge,
        k4_svclayout: btn.dataset.svclayout
      };
      Object.keys(map).forEach((id) => { if (map[id] !== undefined) setVal(id, map[id]); });
      if (btn.dataset.id === 'poke') {
        setVal('k4_price_col', '#111815');
        setVal('k4_badge_col', '#111815');
        setVal('k4_mat', 'soft-3d');
        setVal('k4_prad', 0);
        setVal('k4_shad', 'soft');
        setVal('k4_bw', 1);
      } else if (btn.dataset.id === 'mcdo') {
        setVal('k4_price_col', '#111317');
        setVal('k4_chk_col', '#14532D');
        setVal('k4_badge_col', '#111317');
        setVal('k4_mat', 'flat');
        setVal('k4_prad', 14);
        setVal('k4_shad', 'none');
        setVal('k4_bw', 1);
      } else if (btn.dataset.id === 'izakaya') {
        setVal('k4_price_col', '#E2CFA0');
        setVal('k4_mat', 'flat');
        setVal('k4_prad', 0);
        setVal('k4_shad', 'soft');
        setVal('k4_bw', 1);
      } else if (btn.dataset.id === 'bk') {
        setVal('k4_badge_col', '#1F1410');
        setVal('k4_mat', 'soft-3d');
        setVal('k4_prad', 20);
        setVal('k4_shad', 'strong');
        setVal('k4_bw', 0);
      } else if (btn.dataset.id === 'trattoria') {
        setVal('k4_badge_col', '#18181B');
        setVal('k4_mat', 'flat');
        setVal('k4_prad', 12);
        setVal('k4_shad', 'none');
        setVal('k4_bw', 0);
      } else if (btn.dataset.id === 'sweet') {
        setVal('k4_price_col', '#111113');
        setVal('k4_badge_col', '#111113');
        setVal('k4_mat', 'flat');
        setVal('k4_prad', 12);
        setVal('k4_shad', 'none');
        setVal('k4_bw', 1);
        setVal('k4_fbar_style', 'transparent');
      } else if (btn.dataset.id === 'neon') {
        setVal('k4_price_col', '#E5B869');
        setVal('k4_mat', 'flat');
        setVal('k4_prad', 8);
        setVal('k4_shad', 'soft');
        setVal('k4_bw', 1);
      } else if (btn.dataset.id === 'kraft') {
        setVal('k4_price_col', '#78350F');
        setVal('k4_mat', 'flat');
        setVal('k4_prad', 6);
        setVal('k4_shad', 'none');
        setVal('k4_bw', 1);
      } else if (btn.dataset.id === 'brasserie') {
        setVal('k4_price_col', '#8A6B32');
        setVal('k4_badge_col', '#122B22');
        setVal('k4_mat', 'flat');
        setVal('k4_prad', 6);
        setVal('k4_shad', 'none');
        setVal('k4_bw', 1);
      }
      document.querySelectorAll('.ph-k4-tpl').forEach((b) => b.classList.toggle('is-active', b === btn));
      markStudioDirty(true);
      sendToIframe(true);
    });
  });

  // Écrans, Formats, Langue, PMR
  document.querySelectorAll('.ph-k4-screen').forEach((b) => b.addEventListener('click', () => setScreen(b.dataset.screen)));
  document.querySelectorAll('.ph-k4-orient').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentOrient = btn.dataset.orient;
      document.querySelectorAll('.ph-k4-orient').forEach((b) => b.classList.toggle('is-active', b === btn));
      scaleViewport();
    });
  });
  document.getElementById('ph-k4-lang-sim')?.addEventListener('change', (e) => {
    if (ifr && ifr.contentWindow) ifr.contentWindow.postMessage({ type: 'studio:lang', lang: e.target.value }, '*');
  });
  document.getElementById('ph-k4-pmr-sim')?.addEventListener('click', (e) => {
    pmrSim = !pmrSim;
    e.currentTarget.classList.toggle('is-active', pmrSim);
    if (ifr && ifr.contentWindow) ifr.contentWindow.postMessage({ type: 'studio:pmr', enabled: pmrSim }, '*');
  });
  document.getElementById('ph-k4-force-lunch')?.addEventListener('change', (e) => {
    forceLunch = e.target.checked;
    setScreen('splash');
    sendToIframe(false);
  });
  document.getElementById('ph-k4-force-closed')?.addEventListener('change', (e) => {
    forceClosed = e.target.checked;
    sendToIframe(false);
  });

  // Reload iframe, Undo/Redo, Fullscreen, Save
  document.getElementById('ph-k4-reload-prev')?.addEventListener('click', () => {
    if (ifr) {
      iframeReady = false;
      if (connBadge) { connBadge.className = 'ph-k4-badge'; connBadge.textContent = 'Chargement...'; }
      ifr.src = ifr.src;
    }
  });
  document.getElementById('ph-k4-undo')?.addEventListener('click', () => { if (undoIdx > 0) { undoIdx--; applySnapshot(undoStack[undoIdx]); } });
  document.getElementById('ph-k4-redo')?.addEventListener('click', () => { if (undoIdx < undoStack.length - 1) { undoIdx++; applySnapshot(undoStack[undoIdx]); } });
  document.getElementById('ph-k4-fs')?.addEventListener('click', (e) => {
    const on = shell.classList.toggle('is-fullscreen');
    e.currentTarget.textContent = on ? 'Quitter Plein Écran' : 'Plein Écran';
    setTimeout(scaleViewport, 40);
  });
  document.getElementById('ph-k4-save-btn')?.addEventListener('click', () => {
    form?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });

  // Test alerte POS & Rechargement distant bornes
  document.getElementById('ph-k4-test-pos')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    fetch(cfg.nodeUrl + '/api/kiosk/help?tenant=' + encodeURIComponent(cfg.tenantId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device: document.getElementById('k4_dev_label')?.value || 'Borne Salle' })
    }).then(() => {
      btn.textContent = 'Alerte envoyée';
      setTimeout(() => { btn.textContent = 'Tester alerte POS'; }, 3000);
    }).catch(() => {});
  });

  document.getElementById('ph-k4-force-reload-kiosks')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const fd = new FormData();
    fd.set('action', 'ph_reload_kiosks');
    fd.set('ph_cc_nonce', form?.querySelector('input[name="ph_cc_nonce"]')?.value || '');
    btn.textContent = 'Envoi...';
    try {
      const res = await fetch(cfg.ajaxUrl, { method: 'POST', body: fd });
      const data = await res.json();
      btn.textContent = data?.success ? 'Bornes rechargées' : 'Erreur';
    } catch (_e) {
      btn.textContent = 'Erreur réseau';
    }
    setTimeout(() => { btn.textContent = 'Recharger toutes les bornes'; }, 3000);
  });

  // Export / Import JSON Borne
  document.getElementById('ph-k4-export')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(collectState(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'borne-theme-' + (cfg.tenantId || 'studio') + '.json';
    a.click();
  });
  document.getElementById('ph-k4-import')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = () => { applySnapshot(String(r.result || '{}')); pushUndo(); };
    r.readAsText(file);
  });
  document.getElementById('ph-k4-reset-defaults')?.addEventListener('click', () => {
    const defaultsSnap = JSON.stringify({
      enableKiosk: true,
      kioskThemePreset: 'classic',
      kioskPrimaryColor: '#D62828',
      kioskBgColor: '#F7F7F8',
      kioskCardBgColor: '#FFFFFF',
      kioskSidebarBg: '#FFFFFF',
      kioskTextColor: '#0F172A',
      kioskPriceColor: '#D62828',
      kioskAddBtnColor: '#D62828',
      kioskAddBtnStyle: 'solid',
      kioskAddBtnLabel: '+ AJOUTER',
      kioskSurfaceMaterial: 'soft-3d',
      kioskPhotoRadius: 14,
      kioskCardPadding: 'normal',
      kioskBadgeStyle: 'tag',
      kioskFontFamily: 'Plus Jakarta Sans',
      kioskHeadingWeight: 800,
      kioskFontScale: 'standard',
      kioskGridCols: 3,
      kioskCardRadius: 20,
      kioskBtnRadius: 14,
      kioskPhotoHeight: 176,
      kioskGridGap: 16,
      kioskSidebarWidth: 224,
      kioskHeaderHeight: 68,
      kioskHeaderStyle: 'clean',
      kioskHeaderBg: '#FFFFFF',
      kioskHeaderTextColor: '#0F172A',
      kioskDockStyle: 'full',
      kioskDockBg: '#FFFFFF',
      kioskDockTextColor: '#0F172A',
      kioskNavPosition: 'left',
      kioskCatStyle: 'pill-slide',
      kioskCardStyle: 'photo-top',
      kioskPriceBadgeStyle: 'plain',
      kioskPriceAlign: 'left',
      kioskImgFit: 'cover',
      kioskAttractAlign: 'center',
      kioskPromoBannerStyle: 'bar',
      kioskAttractSlideSec: 6,
      kioskShowAttractQr: false,
      kioskEnableSearch: true,
      kioskShowCardTags: true,
      kioskShowCardQtyBadge: true,
      kioskShowPaymentLogos: true,
      kioskShowCartTaxBreakdown: true,
      kioskShowAllergens: true,
      kioskKioskLockMode: false,
      kioskEnableTouchSound: false
    });
    applySnapshot(defaultsSnap);
    pushUndo();
  });

  // Handshake iframe + ping fallback si l'iframe a déjà chargé avant le script footer
  function pingIframe() {
    if (iframeReady || !ifr || !ifr.contentWindow) return;
    ifr.contentWindow.postMessage({ type: 'studio:ping' }, '*');
  }
  ifr?.addEventListener('load', () => {
    pingIframe();
    setTimeout(() => { sendToIframe(false); setScreen(currentScreen); }, 200);
  });
  let pingTries = 0;
  const pingTimer = setInterval(() => {
    pingTries++;
    if (iframeReady || pingTries > 15) { clearInterval(pingTimer); return; }
    pingIframe();
  }, 350);
  pingIframe();

  let inspectEnabled = true;
  const INSPECTOR_ZONES = {
    header: {
      title: 'En-tête & Logo',
      tab: 'catalog',
      fields: [
        { name: 'kioskHeaderBg', label: 'Fond en-tête', type: 'color' },
        { name: 'kioskHeaderTextColor', label: 'Texte en-tête', type: 'color' },
        { name: 'kioskHeaderHeight', label: 'Hauteur (px)', type: 'range', min: 52, max: 110, step: 2 },
        { name: 'kioskHeaderTagline', label: 'Sous-titre en-tête', type: 'text', full: true },
        { name: 'kioskShowHeaderLogo', label: 'Afficher le logo', type: 'checkbox' },
        { name: 'kioskShowHeaderWaitTime', label: 'Temps d\'attente', type: 'checkbox' }
      ]
    },
    sidebar: {
      title: 'Menu & Catégories',
      tab: 'catalog',
      fields: [
        { name: 'kioskSidebarBg', label: 'Fond catégories', type: 'color' },
        { name: 'kioskSidebarWidth', label: 'Largeur colonne (px)', type: 'range', min: 150, max: 320, step: 4 },
        { name: 'kioskCatRadius', label: 'Arrondi onglets (px)', type: 'range', min: 0, max: 40, step: 2 },
        { name: 'kioskNavPosition', label: 'Position menu', type: 'select', options: [['left', 'Colonne Gauche'], ['top', 'Barre Horizontale Haut']] },
        { name: 'kioskCatStyle', label: 'Style onglets', type: 'select', options: [['pill-slide', 'Pilule'], ['blocks', 'Blocs'], ['minimal', 'Filet']] },
        { name: 'kioskShowCatThumbs', label: 'Vignettes catégories', type: 'checkbox' }
      ]
    },
    card: {
      title: 'Cartes Produits & Prix',
      tab: 'catalog',
      fields: [
        { name: 'kioskCardBgColor', label: 'Fond cartes', type: 'color' },
        { name: 'kioskPriceColor', label: 'Couleur prix', type: 'color' },
        { name: 'kioskAddBtnColor', label: 'Bouton d\'ajout', type: 'color' },
        { name: 'kioskAddBtnLabel', label: 'Texte bouton d\'ajout', type: 'text' },
        { name: 'kioskGridCols', label: 'Colonnes', type: 'select', options: [['2', '2 Colonnes'], ['3', '3 Colonnes'], ['4', '4 Colonnes']] },
        { name: 'kioskCardOrientation', label: 'Orientation carte', type: 'select', options: [['vertical', 'Verticale'], ['horizontal', 'Horizontale']] },
        { name: 'kioskPhotoHeight', label: 'Hauteur photo (px)', type: 'range', min: 110, max: 280, step: 4 },
        { name: 'kioskCardRadius', label: 'Arrondi carte (px)', type: 'range', min: 0, max: 36, step: 2 }
      ]
    },
    dock: {
      title: 'Dock Panier Bas',
      tab: 'catalog',
      fields: [
        { name: 'kioskDockBg', label: 'Fond dock', type: 'color' },
        { name: 'kioskDockTextColor', label: 'Texte dock', type: 'color' },
        { name: 'kioskDockStyle', label: 'Style dock', type: 'select', options: [['full', 'Dock Plein'], ['floating', 'Dock Flottant'], ['pill', 'Dock Pilule'], ['minimal', 'Dock Minimal']] },
        { name: 'kioskCheckoutLabel', label: 'Bouton validation', type: 'text', full: true }
      ]
    },
    dietbar: {
      title: 'Barre Recherche & Régimes',
      tab: 'catalog',
      fields: [
        { name: 'kioskFilterBarStyle', label: 'Style de la barre', type: 'select', options: [['card', 'Assortie aux cartes'], ['transparent', 'Transparente'], ['tinted', 'Teintée marque']] },
        { name: 'kioskEnableSearch', label: 'Recherche instantanée', type: 'checkbox' },
        { name: 'kioskShowDietBar', label: 'Afficher la barre régimes', type: 'checkbox' }
      ]
    },
    bestsellers: {
      title: 'Carrousel Top Ventes',
      tab: 'catalog',
      fields: [
        { name: 'kioskShowBestSellersRail', label: 'Afficher Top Ventes', type: 'checkbox' },
        { name: 'kioskShowStarRating', label: 'Afficher les étoiles', type: 'checkbox' },
        { name: 'kioskBestSellersLimit', label: 'Nombre affiché (3-8)', type: 'range', min: 3, max: 8, step: 1 }
      ]
    },
    'splash-hero': {
      title: 'Écran d\'Accueil & Veille',
      tab: 'attract',
      fields: [
        { name: 'kioskWelcomeHeadline', label: 'Titre principal', type: 'text', full: true },
        { name: 'kioskAttractSubheadline', label: 'Sous-titre d\'accroche', type: 'text', full: true },
        { name: 'kioskAttractTemplate', label: 'Mise en page', type: 'select', options: [['split-promo', 'Vitrine 50/50'], ['video-fullscreen', 'Vidéo Plein Écran'], ['minimal-brand', 'Minimaliste Logo'], ['classic', 'Classique Cinéma']] },
        { name: 'kioskAttractAlign', label: 'Alignement', type: 'select', options: [['center', 'Centré'], ['bottom-left', 'Bas gauche'], ['top-center', 'Haut centré']] },
        { name: 'kioskAttractOverlayOpacity', label: 'Opacité voile (%)', type: 'range', min: 0, max: 90, step: 5 },
        { name: 'kioskShowAttractQr', label: 'QR Code mobile', type: 'checkbox' }
      ]
    },
    'splash-cta': {
      title: 'Bouton d\'Action Veille',
      tab: 'attract',
      fields: [
        { name: 'kioskCtaLabel', label: 'Texte du bouton', type: 'text', full: true },
        { name: 'kioskPrimaryColor', label: 'Couleur bouton', type: 'color' },
        { name: 'kioskCtaStyle', label: 'Style bouton', type: 'select', options: [['solid', 'Plein couleur'], ['outline', 'Contour'], ['glass', 'Verre flouté']] },
        { name: 'kioskCtaAnim', label: 'Animation', type: 'select', options: [['pulse', 'Pulse doux'], ['none', 'Statique']] }
      ]
    },
    'service-screen': {
      title: 'Écran Choix du Service',
      tab: 'flow',
      fields: [
        { name: 'kioskServiceHeadline', label: 'Question de l\'écran', type: 'text', full: true },
        { name: 'kioskServiceLayout', label: 'Disposition', type: 'select', options: [['cards-2col', '2 Cartes'], ['split-vertical', 'Plein Split'], ['list-large', 'Bandeaux']] },
        { name: 'kioskServiceCardRadius', label: 'Arrondi cartes (px)', type: 'range', min: 8, max: 36, step: 2 },
        { name: 'kioskServiceCardBg', label: 'Fond cartes', type: 'color' },
        { name: 'kioskServiceAccentColor', label: 'Accent bordure', type: 'color' },
        { name: 'kioskDineInLabel', label: 'Libellé Sur Place', type: 'text' },
        { name: 'kioskTakeawayLabel', label: 'Libellé À Emporter', type: 'text' },
        { name: 'kioskShowServiceIcons', label: 'Icônes Plateau & Sac', type: 'checkbox' }
      ]
    },
    'cart-drawer': {
      title: 'Tiroir Panier & Paiement',
      tab: 'flow',
      fields: [
        { name: 'kioskCartTitle', label: 'Titre du panier', type: 'text', full: true },
        { name: 'kioskCartPromoBanner', label: 'Message promo panier', type: 'text', full: true },
        { name: 'kioskCheckoutBtnColor', label: 'Couleur bouton Payer', type: 'color' },
        { name: 'kioskCartThumbRadius', label: 'Vignettes panier', type: 'select', options: [['rounded', 'Carré arrondi'], ['circle', 'Rond'], ['square', 'Angles droits']] },
        { name: 'kioskEnablePromoCode', label: 'Champ Code Promo', type: 'checkbox' },
        { name: 'kioskEnableLoyaltyInput', label: 'Saisie Fidélité', type: 'checkbox' },
        { name: 'kioskShowCartClearBtn', label: 'Bouton Vider panier', type: 'checkbox' },
        { name: 'kioskShowCartTaxBreakdown', label: 'Détail TVA', type: 'checkbox' }
      ]
    }
  };

  function openZoneInspector(zone) {
    const def = INSPECTOR_ZONES[zone];
    const card = document.getElementById('ph-k4-inspector-card');
    const titleEl = document.getElementById('ph-k4-insp-title');
    const fieldsEl = document.getElementById('ph-k4-insp-fields');
    if (!def || !card || !fieldsEl) return;

    if (def.tab) {
      document.querySelector('.ph-k4-tab[data-tab="' + def.tab + '"]')?.click();
    }
    if (titleEl) titleEl.textContent = 'Module dédié : ' + def.title;
    fieldsEl.innerHTML = '';

    def.fields.forEach((f) => {
      const src = form?.querySelector('[name="ph_mod[' + f.name + ']"]');
      if (!src) return;
      const wrap = document.createElement('div');
      wrap.className = 'ph-form-row' + (f.full ? ' is-full' : '');

      if (f.type === 'checkbox') {
        const lbl = document.createElement('label');
        lbl.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;cursor:pointer;padding:6px 8px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;';
        const inp = document.createElement('input');
        inp.type = 'checkbox';
        inp.checked = src.checked;
        inp.addEventListener('change', () => {
          src.checked = inp.checked;
          markStudioDirty(true);
          sendToIframe(true);
        });
        lbl.appendChild(inp);
        lbl.appendChild(document.createTextNode(f.label));
        wrap.appendChild(lbl);
      } else {
        const lbl = document.createElement('label');
        lbl.className = 'ph-label';
        lbl.textContent = f.label;
        wrap.appendChild(lbl);

        let inp;
        if (f.type === 'select') {
          inp = document.createElement('select');
          inp.className = 'ph-input';
          f.options.forEach(([val, txt]) => {
            const opt = document.createElement('option');
            opt.value = val;
            opt.textContent = txt;
            if (String(src.value) === String(val)) opt.selected = true;
            inp.appendChild(opt);
          });
        } else {
          inp = document.createElement('input');
          inp.type = f.type;
          if (f.type === 'range') {
            inp.min = f.min; inp.max = f.max; inp.step = f.step;
            inp.style.width = '100%';
          } else {
            inp.className = 'ph-input';
            if (f.type === 'color') inp.style.cssText = 'height:36px;padding:2px;';
          }
          inp.value = src.value;
        }
        const syncBack = () => {
          src.value = inp.value;
          syncRangeLabel(src);
          syncBoundChips(src.id, src.value);
          markStudioDirty(true);
          sendToIframe(true);
        };
        inp.addEventListener('input', syncBack);
        inp.addEventListener('change', syncBack);
        wrap.appendChild(inp);
      }
      fieldsEl.appendChild(wrap);
    });

    card.style.display = 'block';
  }

  document.getElementById('ph-k4-insp-close')?.addEventListener('click', () => {
    const card = document.getElementById('ph-k4-inspector-card');
    if (card) card.style.display = 'none';
  });

  document.getElementById('ph-k4-inspect-btn')?.addEventListener('click', (e) => {
    inspectEnabled = !inspectEnabled;
    e.currentTarget.classList.toggle('is-active', inspectEnabled);
    e.currentTarget.textContent = inspectEnabled ? 'Édition directe : ON' : 'Édition directe : OFF';
    if (ifr && ifr.contentWindow) {
      ifr.contentWindow.postMessage({ type: 'studio:inspect', enabled: inspectEnabled }, '*');
    }
  });

  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'kiosk:ready') {
      iframeReady = true;
      if (connBadge) { connBadge.className = 'ph-k4-badge is-ready'; connBadge.textContent = 'Aperçu connecté'; }
      scaleViewport();
      sendToIframe(false);
      setScreen(currentScreen);
      if (ifr && ifr.contentWindow) {
        ifr.contentWindow.postMessage({ type: 'studio:inspect', enabled: inspectEnabled }, '*');
      }
      if (queuedApply) queuedApply = false;
    } else if (e.data && e.data.type === 'kiosk:inspect-select' && e.data.zone) {
      openZoneInspector(String(e.data.zone));
    }
  });

  if (typeof ResizeObserver !== 'undefined' && rightCol) {
    new ResizeObserver(() => scaleViewport()).observe(rightCol);
  }
  window.addEventListener('resize', scaleViewport);

  const initialSnapshot = JSON.stringify(collectState());
  let compareShowingOrig = false;
  let draftBeforeCompare = '';

  document.getElementById('ph-k4-compare-orig')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (!compareShowingOrig) {
      draftBeforeCompare = JSON.stringify(collectState());
      compareShowingOrig = true;
      btn.classList.add('is-active');
      btn.textContent = 'Voir mes modifications';
      applySnapshot(initialSnapshot);
    } else {
      compareShowingOrig = false;
      btn.classList.remove('is-active');
      btn.textContent = 'Comparer Avant/Après';
      if (draftBeforeCompare) applySnapshot(draftBeforeCompare);
    }
  });

  document.getElementById('ph-k4-grid-overlay')?.addEventListener('click', (e) => {
    const on = stage?.classList.toggle('show-guides');
    e.currentTarget.classList.toggle('is-active', Boolean(on));
  });

  document.querySelectorAll('.ph-k4-quick-style').forEach((btn) => {
    btn.addEventListener('click', () => {
      setVal('k4_mat', btn.dataset.mat);
      setVal('k4_cr', btn.dataset.cr);
      setVal('k4_br', btn.dataset.br);
      setVal('k4_shad', btn.dataset.shad);
      setVal('k4_bw', btn.dataset.bw);
      document.querySelectorAll('.ph-k4-quick-style').forEach((b) => b.classList.toggle('is-active', b === btn));
      sendToIframe(true);
    });
  });

  const settingSearch = document.getElementById('ph-k4-setting-search');
  const settingClear = document.getElementById('ph-k4-setting-clear');
  function filterEditorSettings(q) {
    const query = String(q || '').trim().toLowerCase();
    if (settingClear) settingClear.style.display = query ? 'inline-flex' : 'none';
    const panes = document.querySelectorAll('.ph-k4-pane');
    let firstMatchPane = null;
    panes.forEach((pane) => {
      let hits = 0;
      pane.querySelectorAll('.ph-form-row, .ph-cc-toggle-row').forEach((row) => {
        const ok = !query || (row.textContent || '').toLowerCase().includes(query);
        row.classList.toggle('ph-k4-is-filtered', !ok);
        if (ok) hits++;
      });
      if (query && hits > 0 && !firstMatchPane) firstMatchPane = pane.dataset.pane;
    });
    if (query && firstMatchPane) {
      const activePane = document.querySelector('.ph-k4-pane.is-active');
      const curHits = activePane ? activePane.querySelectorAll('.ph-form-row:not(.ph-k4-is-filtered), .ph-cc-toggle-row:not(.ph-k4-is-filtered)').length : 0;
      if (curHits === 0) {
        document.querySelector('.ph-k4-tab[data-tab="' + firstMatchPane + '"]')?.click();
      }
    }
  }
  settingSearch?.addEventListener('input', (e) => filterEditorSettings(e.target.value));
  settingClear?.addEventListener('click', () => {
    if (settingSearch) settingSearch.value = '';
    filterEditorSettings('');
  });

  const saveBtn = document.getElementById('ph-k4-save-btn');
  function markStudioDirty(dirty) {
    if (!saveBtn) return;
    saveBtn.classList.toggle('is-dirty', Boolean(dirty));
    saveBtn.textContent = dirty ? 'Enregistrer & Publier *' : 'Enregistrer & Publier';
  }
  shell.querySelectorAll('.k4-live, input[type="checkbox"]').forEach((el) => {
    el.addEventListener('change', () => markStudioDirty(true));
    el.addEventListener('input', () => markStudioDirty(true));
  });
  form?.addEventListener('submit', () => { setTimeout(() => markStudioDirty(false), 600); });

  const MOODS = {
    warm: { p: '#B91C1C', bg: '#F8F7F4', card: '#FFFFFF', side: '#FFFFFF', txt: '#1E293B', font: 'Plus Jakarta Sans', cr: 18, br: 12, mat: 'soft-3d', shad: 'soft', bw: 1, hbg: '#FFFFFF', htxt: '#1E293B', dbg: '#FFFFFF', dtxt: '#1E293B' },
    modern: { p: '#0F172A', bg: '#F8FAFC', card: '#FFFFFF', side: '#FFFFFF', txt: '#0F172A', font: 'DM Sans', cr: 12, br: 8, mat: 'flat', shad: 'none', bw: 1, hbg: '#FFFFFF', htxt: '#0F172A', dbg: '#FFFFFF', dtxt: '#0F172A' },
    street: { p: '#F97316', bg: '#111827', card: '#1F2937', side: '#0B1120', txt: '#F9FAFB', font: 'Rubik', cr: 8, br: 8, mat: 'flat', shad: 'medium', bw: 2, hbg: '#0B1120', htxt: '#F9FAFB', dbg: '#1F2937', dtxt: '#F9FAFB' },
    fresh: { p: '#059669', bg: '#F0FDF4', card: '#FFFFFF', side: '#ECFDF5', txt: '#064E3B', font: 'Fredoka', cr: 24, br: 999, mat: 'soft-3d', shad: 'soft', bw: 1, hbg: '#FFFFFF', htxt: '#064E3B', dbg: '#FFFFFF', dtxt: '#064E3B' }
  };
  document.querySelectorAll('.ph-k4-mood').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = MOODS[btn.dataset.mood];
      if (!m) return;
      setVal('k4_primary', m.p);
      setVal('k4_price_col', m.p);
      setVal('k4_add_col', m.p);
      setVal('k4_accent', m.p);
      setVal('k4_bg', m.bg);
      setVal('k4_card_bg', m.card);
      setVal('k4_side_bg', m.side);
      setVal('k4_text', m.txt);
      setVal('k4_font', m.font);
      setVal('k4_cr', m.cr);
      setVal('k4_br', m.br);
      setVal('k4_mat', m.mat);
      setVal('k4_shad', m.shad);
      setVal('k4_bw', m.bw);
      setVal('k4_hbg', m.hbg);
      setVal('k4_htxt', m.htxt);
      setVal('k4_dbg', m.dbg);
      setVal('k4_dtxt', m.dtxt);
      document.querySelectorAll('.ph-k4-mood').forEach((b) => b.classList.toggle('is-active', b === btn));
      markStudioDirty(true);
      sendToIframe(true);
    });
  });

  document.getElementById('ph-k4-copy-url')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const href = document.getElementById('ph-k4-live-link')?.href || '';
    if (!href) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(href).then(() => {
        btn.textContent = 'Lien copié';
        setTimeout(() => { btn.textContent = 'Copier le lien'; }, 2500);
      }).catch(() => {});
    }
  });

  renderCategoryList();
  renderGallerySlots();
  updateWcag();
  pushUndo();
  scaleViewport();
})();
