(function () {
  'use strict';

  const form = document.getElementById('ph-control-center-form');
  if (!form) return;

  const cfg = window.PH_CC_CFG || {};
  const ccShell = document.getElementById('ph-cc-shell');
  const subInp = document.getElementById('ph_cc_subtab_input');
  const navBtns = document.querySelectorAll('[data-cc-tab]');
  const panes = document.querySelectorAll('[data-cc-pane]');
  const statusEl = document.getElementById('ph-cc-status-badge');
  const toastEl = document.getElementById('ph-cc-toast');
  let isDirty = false;

  function showToast(msg, type) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.className = 'ph-cc-toast' + (type ? ' is-' + type : '');
    toastEl.style.display = 'block';
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => { toastEl.style.display = 'none'; }, 3500);
  }

  function setDirty(dirty) {
    isDirty = Boolean(dirty);
    if (!statusEl) return;
    statusEl.className = 'ph-cc-status-badge ' + (isDirty ? 'is-dirty' : 'is-saved');
    statusEl.textContent = isDirty ? 'Modifications non publiées' : 'Synchronisé';
  }

  function refreshTabCounters() {
    panes.forEach((pane) => {
      const tabId = pane.getAttribute('data-cc-pane');
      const cbs = pane.querySelectorAll('input[type="checkbox"][name^="ph_mod["]');
      const badge = document.querySelector('[data-cc-count="' + tabId + '"]');
      if (!badge || !cbs.length) return;
      let on = 0;
      cbs.forEach((c) => { if (c.checked) on++; });
      badge.textContent = on + '/' + cbs.length;
    });
  }

  function switchTab(target) {
    navBtns.forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-cc-tab') === target));
    panes.forEach((p) => p.classList.toggle('is-active', p.getAttribute('data-cc-pane') === target));
    if (subInp) subInp.value = target;
    if (ccShell) ccShell.classList.toggle('is-studio-mode', target === 'kiosk');
    document.body.classList.toggle('ph-studio-active', target === 'kiosk');
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('subtab', target);
      window.history.replaceState({}, '', url.toString());
    } catch (_e) {}
  }

  navBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-cc-tab')));
  });

  // Recherche instantanée parmi tous les onglets
  const searchInp = document.getElementById('ph-cc-search');
  if (searchInp) {
    searchInp.addEventListener('input', () => {
      const q = searchInp.value.trim().toLowerCase();
      let firstMatchedTab = null;
      panes.forEach((pane) => {
        if (pane.getAttribute('data-cc-pane') === 'kiosk') return;
        let paneHits = 0;
        pane.querySelectorAll('.ph-cc-toggle-row, .ph-cc-field-row').forEach((row) => {
          const match = !q || row.textContent.toLowerCase().includes(q);
          row.classList.toggle('is-search-hidden', !match);
          if (match) paneHits++;
        });
        if (q && paneHits > 0 && !firstMatchedTab) {
          firstMatchedTab = pane.getAttribute('data-cc-pane');
        }
      });
      if (q && firstMatchedTab) {
        const curPane = document.querySelector('.ph-cc-pane.is-active');
        const curHits = curPane ? curPane.querySelectorAll('.ph-cc-toggle-row:not(.is-search-hidden), .ph-cc-field-row:not(.is-search-hidden)').length : 0;
        if (curHits === 0) switchTab(firstMatchedTab);
      }
    });
  }

  // Sauvegarde AJAX sans rechargement
  async function saveControlCenterAjax() {
    if (!cfg.ajaxUrl) {
      form.submit();
      return;
    }
    if (statusEl) {
      statusEl.className = 'ph-cc-status-badge is-dirty';
      statusEl.textContent = 'Enregistrement...';
    }
    const fd = new FormData(form);
    fd.set('action', 'ph_save_control_center');
    try {
      const res = await fetch(cfg.ajaxUrl, { method: 'POST', body: fd });
      const data = await res.json();
      if (res.ok && data && data.success) {
        setDirty(false);
        const nodeOk = data.data?.nodeSync?.ok;
        showToast(nodeOk ? 'Enregistré et synchronisé sur tous les écrans.' : 'Enregistré sur WordPress (Node.js non joignable).', nodeOk ? 'ok' : 'err');
      } else {
        showToast(data?.data?.message || 'Erreur lors de la sauvegarde.', 'err');
      }
    } catch (_e) {
      showToast('Erreur réseau pendant la sauvegarde.', 'err');
    }
  }

  form.addEventListener('submit', (e) => {
    if (document.getElementById('ph_cc_action_input')?.value === 'reset') return;
    e.preventDefault();
    saveControlCenterAjax();
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveControlCenterAjax();
    }
  });

  form.addEventListener('input', () => { setDirty(true); refreshTabCounters(); });
  form.addEventListener('change', () => { setDirty(true); refreshTabCounters(); });

  window.addEventListener('beforeunload', (e) => {
    if (isDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // Modale Reset propre (sans window.confirm)
  const resetModal = document.getElementById('ph-cc-reset-modal');
  document.querySelectorAll('.ph-cc-reset-trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (resetModal) resetModal.style.display = 'flex';
    });
  });
  document.getElementById('ph-cc-reset-cancel')?.addEventListener('click', () => {
    if (resetModal) resetModal.style.display = 'none';
  });
  document.getElementById('ph-cc-reset-confirm')?.addEventListener('click', () => {
    isDirty = false;
    document.getElementById('ph_cc_action_input').value = 'reset';
    form.submit();
  });

  // Aperçu live Identité & Typographie + WCAG
  const fDisp = document.getElementById('ph_des_fontDisplay');
  const fWeight = document.getElementById('ph_des_fontDisplayWeight');
  const fBody = document.getElementById('ph_des_fontBody');
  const fScale = document.getElementById('ph_des_fontScale');
  const inpBrand = document.getElementById('ph_des_brandName');
  const inpTag = document.getElementById('ph_des_tagline');
  const inpPrim = document.getElementById('ph_des_primary');
  const inpBg = document.getElementById('ph_des_bg');
  const prevBox = document.getElementById('ph-cc-live-preview');
  const prevBrand = document.getElementById('ph-prev-brand');
  const prevTag = document.getElementById('ph-prev-tagline');
  const prevCta = document.getElementById('ph-prev-cta');
  const prevContrast = document.getElementById('ph-prev-contrast');

  function hexLum(hex) {
    if (!/^#[0-9A-Fa-f]{6}$/.test(hex || '')) return 0.5;
    const rgb = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  function updateIdentityPreview() {
    const scaleMap = { compact: 0.94, standard: 1, large: 1.1 };
    const sc = scaleMap[fScale?.value || 'standard'] || 1;
    const df = fDisp?.value || 'Plus Jakarta Sans';
    const dw = fWeight?.value || '700';
    const bf = fBody?.value || 'Plus Jakarta Sans';
    if (prevBrand) {
      prevBrand.style.fontFamily = `'${df}', sans-serif`;
      prevBrand.style.fontWeight = dw;
      prevBrand.style.fontSize = Math.round(30 * sc) + 'px';
      if (inpBrand) prevBrand.textContent = inpBrand.value || 'Mon Restaurant';
    }
    if (prevTag) {
      prevTag.style.fontFamily = `'${bf}', sans-serif`;
      prevTag.style.fontSize = Math.round(14.5 * sc) + 'px';
      if (inpTag) prevTag.textContent = inpTag.value || '';
    }
    const selTheme = document.querySelector('.ph-cc-theme-card.is-selected');
    const clearP = document.querySelector('input[name="ph_des[clearPrimary]"]')?.checked;
    const clearB = document.querySelector('input[name="ph_des[clearBg]"]')?.checked;
    const effPrim = (!clearP && inpPrim?.value) ? inpPrim.value : (selTheme?.getAttribute('data-theme-primary') || '#D61C1C');
    const effBg = (!clearB && inpBg?.value) ? inpBg.value : (selTheme?.getAttribute('data-theme-bg') || '#FFFFFF');
    if (prevCta) {
      prevCta.style.fontFamily = `'${df}', sans-serif`;
      prevCta.style.fontWeight = dw;
      prevCta.style.background = effPrim;
    }
    if (prevBox) prevBox.style.background = effBg;
    if (prevContrast) {
      const ratio = (Math.max(hexLum(effPrim), 1) + 0.05) / (Math.min(hexLum(effPrim), 1) + 0.05);
      prevContrast.textContent = `Contraste bouton blanc/primaire : ${ratio.toFixed(1)}:1`;
    }
  }

  [fDisp, fWeight, fBody, fScale, inpBrand, inpTag, inpPrim, inpBg].forEach((el) => {
    el?.addEventListener('input', updateIdentityPreview);
    el?.addEventListener('change', updateIdentityPreview);
  });
  document.querySelectorAll('input[name="ph_des[clearPrimary]"], input[name="ph_des[clearBg]"]').forEach((cb) => {
    cb.addEventListener('change', updateIdentityPreview);
  });
  document.querySelectorAll('.ph-cc-theme-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.ph-cc-theme-card').forEach((c) => c.classList.remove('is-selected'));
      card.classList.add('is-selected');
      const r = card.querySelector('input[type="radio"]');
      if (r) r.checked = true;
      updateIdentityPreview();
    });
  });

  document.querySelectorAll('[data-typo-combo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (fDisp) fDisp.value = btn.dataset.disp;
      if (fWeight) fWeight.value = btn.dataset.weight;
      if (fBody) fBody.value = btn.dataset.body;
      setDirty(true);
      updateIdentityPreview();
    });
  });

  document.getElementById('ph-cc-copy-id-to-kiosk')?.addEventListener('click', () => {
    const selTheme = document.querySelector('.ph-cc-theme-card.is-selected');
    const clearP = document.querySelector('input[name="ph_des[clearPrimary]"]')?.checked;
    const effPrim = (!clearP && inpPrim?.value) ? inpPrim.value : (selTheme?.getAttribute('data-theme-primary') || '#D62828');
    const kPrim = document.getElementById('ph-kiosk-primary-col');
    if (kPrim) {
      kPrim.value = effPrim;
      kPrim.dispatchEvent(new Event('input', { bubbles: true }));
    }
    showToast('Couleur principale copiée vers le Studio Borne.', 'ok');
  });

  // Médiathèque WordPress avec miniature
  document.querySelectorAll('.ph-cc-media-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (!window.wp || !window.wp.media) return;
      const targetId = btn.getAttribute('data-target');
      const mType = btn.getAttribute('data-media-type') || 'image';
      const frame = window.wp.media({
        title: mType === 'video' ? 'Sélectionner une vidéo MP4' : 'Sélectionner une image',
        library: { type: mType },
        button: { text: 'Utiliser ce média' },
        multiple: false
      });
      frame.on('select', () => {
        const att = frame.state().get('selection').first().toJSON();
        const inp = document.getElementById(targetId);
        if (inp && att && att.url) {
          inp.value = att.url;
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          const thumb = document.getElementById(targetId + '_thumb');
          if (thumb) { thumb.src = att.url; thumb.style.display = 'block'; }
        }
      });
      frame.open();
    });
  });

  // Dépendance Web Ordering
  const webOrderCb = form.querySelector('input[name="ph_mod[enableWebOrdering]"]');
  function syncWebDep() {
    const off = webOrderCb ? !webOrderCb.checked : false;
    document.querySelectorAll('[data-web-dep]').forEach((el) => el.classList.toggle('is-disabled-opt', off));
  }
  webOrderCb?.addEventListener('change', syncWebDep);
  syncWebDep();

  // Préréglages Web & Profils POS
  function setModCheckbox(name, val) {
    const el = form.querySelector('input[name="ph_mod[' + name + ']"]');
    if (el) el.checked = Boolean(val);
  }

  document.querySelectorAll('[data-web-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.webPreset;
      if (p === 'cc') {
        setModCheckbox('enableWebOrdering', true);
        setModCheckbox('enableDineIn', true);
        setModCheckbox('enableTakeaway', true);
        setModCheckbox('enableDelivery', false);
      } else if (p === 'full') {
        setModCheckbox('enableWebOrdering', true);
        setModCheckbox('enableDineIn', true);
        setModCheckbox('enableTakeaway', true);
        setModCheckbox('enableDelivery', true);
      } else if (p === 'showcase') {
        setModCheckbox('enableWebOrdering', false);
      }
      syncWebDep();
      setDirty(true);
      refreshTabCounters();
      showToast('Préréglage Web appliqué.', 'ok');
    });
  });

  document.querySelectorAll('[data-pos-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.posPreset;
      const isTable = p === 'table';
      setModCheckbox('posEnableTables', isTable);
      setModCheckbox('posEnableSplitBill', isTable);
      setModCheckbox('posEnableParkingTicket', true);
      setModCheckbox('posEnableDiscounts', true);
      setModCheckbox('posEnableComps', isTable);
      setModCheckbox('posEnableTicketResto', true);
      setModCheckbox('posEnableDeliveryDispatch', p !== 'kiosk_only');
      setModCheckbox('posEnableCashDrawer', true);
      setDirty(true);
      refreshTabCounters();
      showToast('Profil Caisse POS appliqué.', 'ok');
    });
  });

  // Aperçu Avis Google 5★
  const gTextInp = form.querySelector('input[name="ph_mod[googleReviewIncentiveText]"]');
  const gPrev = document.getElementById('ph-cc-google-prev-txt');
  gTextInp?.addEventListener('input', () => {
    if (gPrev) gPrev.textContent = gTextInp.value || 'Votre avis 5★ aide énormément notre équipe !';
  });

  // Durée TV rapide
  const tvSecInp = form.querySelector('input[name="ph_mod[tvSlideDurationSec]"]');
  document.querySelectorAll('[data-tv-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (tvSecInp) {
        tvSecInp.value = btn.dataset.tvSec;
        setDirty(true);
      }
    });
  });

  // Force Sync Node
  document.getElementById('ph-cc-force-sync-btn')?.addEventListener('click', async () => {
    if (!cfg.ajaxUrl) return;
    const fd = new FormData();
    fd.set('action', 'ph_force_sync_node');
    fd.set('ph_cc_nonce', form.querySelector('input[name="ph_cc_nonce"]')?.value || '');
    try {
      const res = await fetch(cfg.ajaxUrl, { method: 'POST', body: fd });
      const data = await res.json();
      showToast(data?.data?.nodeSync?.ok ? 'Synchronisation Node.js réussie (HTTP 200).' : 'Échec de synchronisation Node.js.', data?.data?.nodeSync?.ok ? 'ok' : 'err');
    } catch (_e) {
      showToast('Erreur réseau vers Node.js.', 'err');
    }
  });

  // Export Global Config
  document.getElementById('ph-cc-export-all-btn')?.addEventListener('click', () => {
    const fd = new FormData(form);
    const out = { modules: {}, design: {} };
    for (const [k, v] of fd.entries()) {
      const mm = k.match(/^ph_mod\[([^\]]+)\]$/);
      const dm = k.match(/^ph_des\[([^\]]+)\]$/);
      if (mm) out.modules[mm[1]] = v;
      if (dm) out.design[dm[1]] = v;
    }
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pizza-hub-config-' + (cfg.tenantId || 'site') + '.json';
    a.click();
  });

  refreshTabCounters();
  updateIdentityPreview();
})();
