(function () {
  const TOKEN_KEY = 'ph_reseller_token_v1';
  let token = sessionStorage.getItem(TOKEN_KEY) || '';
  let resellerProfile = null;
  let tenantsCache = [];
  let blueprintsCache = [];
  let currentFilter = 'all';

  const fmtEur = (n) => Number(n || 0).toFixed(2).replace('.', ',') + ' €';
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => {
    const s = String(u || '').trim();
    return (/^https?:\/\//i.test(s) || (s.startsWith('/') && !s.startsWith('//'))) ? s : '#';
  };

  function showToast(msg, isErr) {
    const el = document.getElementById('res-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl text-xs font-medium shadow-lg toast-enter ' + (isErr ? 'bg-[#B91C1C] text-white' : 'bg-[#1C1917] text-white');
    clearTimeout(window._resToastTimer);
    window._resToastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  window.copyTextValue = function (val, btn) {
    const done = () => {
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = 'Copié';
        setTimeout(() => { btn.textContent = orig; }, 1400);
      }
      showToast('Copié dans le presse-papiers');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(done).catch(done);
    } else {
      done();
    }
  };

  async function apiReseller(url, opts = {}) {
    const res = await fetch(url, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token,
        ...(opts.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      sessionStorage.removeItem(TOKEN_KEY);
      token = '';
      showAuthView();
      throw new Error(data.error || 'Session expirée.');
    }
    if (!res.ok) throw new Error(data.error || 'Erreur serveur');
    return data;
  }

  function showAuthView() {
    document.getElementById('reseller-auth-view').classList.remove('hidden');
    document.getElementById('reseller-app-view').classList.add('hidden');
  }

  function showAppView() {
    document.getElementById('reseller-auth-view').classList.add('hidden');
    document.getElementById('reseller-app-view').classList.remove('hidden');
  }

  function renderStats(stats) {
    if (!stats) return;
    document.getElementById('kpi-quota').textContent = stats.total_tenants + ' / ' + stats.max_licenses;
    document.getElementById('kpi-quota-sub').textContent = stats.remaining_quota + ' disponible(s)';
    document.getElementById('kpi-active').textContent = String(stats.active_licenses);
    document.getElementById('kpi-trials-sub').textContent = stats.trial_licenses + ' essai(s) en cours';
    document.getElementById('kpi-mrr').textContent = fmtEur(stats.total_mrr_ht);
    document.getElementById('kpi-commission').textContent = fmtEur(stats.estimated_commission_ht);
    document.getElementById('kpi-rate-sub').textContent = 'Barème partenaire ' + stats.commission_rate + ' %';
  }

  window.setResFilter = function (f) {
    currentFilter = f;
    document.querySelectorAll('.res-filter-btn').forEach((b) => {
      const on = b.dataset.f === f;
      b.className = on
        ? 'res-filter-btn px-3 py-1.5 rounded-lg bg-[#1C1917] text-white text-xs font-medium cursor-pointer transition-colors'
        : 'res-filter-btn px-3 py-1.5 rounded-lg bg-[#F4F4F5] text-[#44403C] text-xs font-medium cursor-pointer transition-colors';
    });
    window.renderTenantRows();
  };

  window.renderTenantRows = function () {
    const tbody = document.getElementById('res-tenants-tbody');
    if (!tbody) return;
    const q = (document.getElementById('res-search')?.value || '').trim().toLowerCase();
    const filtered = tenantsCache.filter((t) => {
      const alertLvl = t.health?.alert_level || 'ok';
      if (currentFilter === 'active' && !(t.status === 'active' && t.plan !== 'trial')) return false;
      if (currentFilter === 'trial' && !(t.status === 'active' && t.plan === 'trial')) return false;
      if (currentFilter === 'expiring' && !['expiring', 'expired'].includes(alertLvl)) return false;
      if (currentFilter === 'suspended' && t.status === 'active') return false;
      if (q) {
        const hay = `${t.name} ${t.tenant_id} ${t.license_key} ${t.contact_name} ${t.contact_email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-10 px-5 text-center text-sm text-[#78716C]">Aucune licence client dans cette vue. Cliquez sur « Créer une licence client » pour démarrer.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map((t) => {
      const isSuspended = t.status !== 'active';
      const isTrial = t.plan === 'trial';
      const badge = isSuspended
        ? '<span class="inline-flex px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#FEF2F2] text-[#991B1B]">Suspendu</span>'
        : (isTrial
          ? '<span class="inline-flex px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#FEF3C7] text-[#92400E]">Essai 14j</span>'
          : '<span class="inline-flex px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#ECFDF5] text-[#065F46]">Actif</span>');
      const links = t.links || {};
      const h = t.health || {};
      const expTag = h.alert_level === 'expired'
        ? '<span class="ml-1.5 inline-flex px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#991B1B] text-[10px] font-semibold">Expiré</span>'
        : (h.alert_level === 'expiring'
          ? '<span class="ml-1.5 inline-flex px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-semibold">J-' + Math.max(0, Number(h.days_left || 0)) + '</span>'
          : '');
      return `
        <tr class="hover:bg-[#F7F7F8]/70 transition-colors">
          <td class="py-3.5 px-5">
            <div class="font-medium text-[#1C1917]">${esc(t.name)}</div>
            <div class="text-xs text-[#78716C] mt-0.5">${esc(t.tenant_id)}${t.contact_email ? ' — ' + esc(t.contact_email) : ''}</div>
          </td>
          <td class="py-3.5 px-4">
            <div class="inline-flex items-center gap-2">
              <code class="text-xs font-mono bg-[#F4F4F5] px-2 py-1 rounded text-[#1C1917]">${esc(t.license_key)}</code>
              <button type="button" data-res-copy="${esc(t.license_key)}" class="text-xs text-[#57534E] hover:text-[#1C1917] underline cursor-pointer">Copier</button>
            </div>
          </td>
          <td class="py-3.5 px-4">${badge}</td>
          <td class="py-3.5 px-4 text-xs text-[#44403C] tabular-nums">${esc(t.expires_at)}${expTag}</td>
          <td class="py-3.5 px-4">
            <div class="flex items-center gap-2 text-xs font-medium flex-wrap">
              <a href="${esc(safeUrl(links.pos || ('/pos.html?tenant=' + encodeURIComponent(t.tenant_id))))}" target="_blank" rel="noopener" class="text-[#1C1917] hover:text-[#B91C1C] underline">POS</a>
              <a href="${esc(safeUrl(links.kds || ('/kitchen.kds2.html?tenant=' + encodeURIComponent(t.tenant_id))))}" target="_blank" rel="noopener" class="text-[#1C1917] hover:text-[#B91C1C] underline">KDS</a>
              <a href="${esc(safeUrl(links.kiosk || ('/kiosk.html?tenant=' + encodeURIComponent(t.tenant_id))))}" target="_blank" rel="noopener" class="text-[#1C1917] hover:text-[#B91C1C] underline">Borne</a>
              <a href="${esc(safeUrl(links.tv || ('/tv-menu.html?tenant=' + encodeURIComponent(t.tenant_id))))}" target="_blank" rel="noopener" class="text-[#1C1917] hover:text-[#B91C1C] underline">TV</a>
              <a href="${esc(safeUrl(links.driver || ('/driver.html?tenant=' + encodeURIComponent(t.tenant_id))))}" target="_blank" rel="noopener" class="text-[#0F766E] hover:text-[#1C1917] underline">Livreur</a>
            </div>
          </td>
          <td class="py-3.5 px-5 text-right">
            <div class="inline-flex items-center gap-1.5 flex-wrap justify-end">
              <button type="button" data-res-onboard="${esc(t.tenant_id)}" class="px-2.5 py-1 rounded-lg btn-outline text-xs cursor-pointer" title="Copier le message d'accès client">Kit</button>
              <button type="button" data-res-extend="${esc(t.tenant_id)}" class="px-2.5 py-1 rounded-lg btn-outline text-xs cursor-pointer">+30j</button>
              <button type="button" data-res-toggle-status="${esc(t.tenant_id)}" data-res-next-status="${isSuspended ? 'active' : 'suspended'}" class="px-2.5 py-1 rounded-lg btn-outline text-xs cursor-pointer">${isSuspended ? 'Réactiver' : 'Suspendre'}</button>
              <button type="button" data-res-regen="${esc(t.tenant_id)}" class="px-2.5 py-1 rounded-lg btn-outline text-xs cursor-pointer">Clé</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  };

  function updateDemoLinks() {
    const brand = (document.getElementById('demo-brand')?.value || 'Casa Napoli').trim();
    const preset = document.getElementById('demo-preset')?.value || 'trattoria';
    const color = document.getElementById('demo-color')?.value || '#D62828';
    const qs = '?demo=1&brand=' + encodeURIComponent(brand) + '&preset=' + encodeURIComponent(preset) + '&color=' + encodeURIComponent(color);
    const kLink = document.getElementById('demo-open-kiosk');
    const pLink = document.getElementById('demo-open-pos');
    const dLink = document.getElementById('demo-open-kds');
    const tLink = document.getElementById('demo-open-tv');
    if (kLink) kLink.href = '/kiosk.html' + qs;
    if (pLink) pLink.href = '/pos.html?demo=1';
    if (dLink) dLink.href = '/kitchen.kds2.html?demo=1';
    if (tLink) tLink.href = '/tv-menu.html?demo=1';
    return window.location.origin + '/kiosk.html' + qs;
  }

  function renderHealthStrip() {
    const strip = document.getElementById('res-health-strip');
    const txt = document.getElementById('res-health-summary');
    if (!strip || !txt) return;
    const expiring = tenantsCache.filter((t) => ['expiring', 'expired'].includes(t.health?.alert_level));
    if (!expiring.length) {
      strip.classList.add('hidden');
      return;
    }
    strip.classList.remove('hidden');
    txt.textContent = expiring.length + ' établissement(s) expirent dans moins de 14 jours ou sont arrivés à échéance.';
  }

  function renderBlueprints() {
    const srcSel = document.getElementById('bp-source-tenant');
    const ctSel = document.getElementById('ct-blueprint');
    const listEl = document.getElementById('res-blueprints-list');
    if (srcSel) {
      srcSel.innerHTML = tenantsCache.length
        ? tenantsCache.map((t) => `<option value="${esc(t.tenant_id)}">${esc(t.name)}</option>`).join('')
        : '<option value="">Aucun client disponible</option>';
    }
    if (ctSel) {
      ctSel.innerHTML = '<option value="">Configuration par défaut</option>' +
        blueprintsCache.map((b) => `<option value="${esc(b.id)}">${esc(b.name)} (${esc(b.preset || 'poke')})</option>`).join('');
    }
    if (!listEl) return;
    if (!blueprintsCache.length) {
      listEl.innerHTML = '<div class="text-xs text-[#78716C]">Aucun modèle enregistré. Sélectionnez un client configuré ci-dessus pour créer votre premier Blueprint.</div>';
      return;
    }
    const targetOpts = tenantsCache.map((t) => `<option value="${esc(t.tenant_id)}">${esc(t.name)}</option>`).join('');
    listEl.innerHTML = blueprintsCache.map((bp) => `
      <div class="border warm-border rounded-xl p-3 bg-[#F7F7F8] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div class="font-medium text-[#1C1917]">${esc(bp.name)}</div>
          <div class="text-[11px] text-[#78716C]">Source : ${esc(bp.source_name || bp.source_tenant_id)} — Architecture ${esc(bp.preset || 'poke')}</div>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          <select class="bp-apply-target px-2 py-1 rounded-lg border warm-border bg-white text-[11px]" data-bp-id="${esc(bp.id)}">${targetOpts}</select>
          <button type="button" data-res-bp-apply="${esc(bp.id)}" class="px-2.5 py-1 rounded-lg btn-ink text-[11px] font-medium cursor-pointer">Appliquer</button>
          <button type="button" data-res-bp-del="${esc(bp.id)}" class="px-2 py-1 rounded-lg btn-outline text-[11px] cursor-pointer">Suppr.</button>
        </div>
      </div>
    `).join('');
  }

  async function loadPortalData() {
    const [meData, listData, bpData] = await Promise.all([
      apiReseller('/api/reseller/me'),
      apiReseller('/api/reseller/tenants'),
      apiReseller('/api/reseller/blueprints').catch(() => ({ blueprints: [] }))
    ]);
    resellerProfile = meData.reseller;
    tenantsCache = Array.isArray(listData.tenants) ? listData.tenants : [];
    blueprintsCache = Array.isArray(bpData.blueprints) ? bpData.blueprints : [];
    document.getElementById('res-header-brand').textContent = resellerProfile.white_label_name || resellerProfile.company || 'Espace Revendeur';
    document.getElementById('res-header-email').textContent = resellerProfile.email || '';
    if (meData.downloads) {
      if (meData.downloads.plugin) document.getElementById('dl-plugin').href = meData.downloads.plugin;
      if (meData.downloads.theme) document.getElementById('dl-theme').href = meData.downloads.theme;
      if (meData.downloads.print_bridge) document.getElementById('dl-bridge').href = meData.downloads.print_bridge;
    }
    renderStats(listData.stats || meData.stats);
    renderHealthStrip();
    renderBlueprints();
    updateDemoLinks();
    window.renderTenantRows();
  }

  window.handleResellerLogin = async function () {
    const errBox = document.getElementById('login-error');
    const btn = document.getElementById('login-submit-btn');
    errBox.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Connexion...';
    try {
      const res = await fetch('/api/reseller/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: document.getElementById('login-email').value.trim(),
          password: document.getElementById('login-password').value
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Identifiants invalides.');
      token = data.token;
      sessionStorage.setItem(TOKEN_KEY, token);
      showAppView();
      await loadPortalData();
    } catch (e) {
      errBox.textContent = e.message;
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Accéder à mon espace revendeur';
    }
  };

  window.logoutReseller = function () {
    sessionStorage.removeItem(TOKEN_KEY);
    token = '';
    resellerProfile = null;
    tenantsCache = [];
    showAuthView();
  };

  window.openCreateTenantModal = function () {
    document.getElementById('create-tenant-form').reset();
    document.getElementById('create-tenant-form').classList.remove('hidden');
    document.getElementById('ct-result').classList.add('hidden');
    document.getElementById('ct-error').classList.add('hidden');
    document.getElementById('modal-create-tenant').classList.remove('hidden');
  };

  window.closeCreateTenantModal = function () {
    document.getElementById('modal-create-tenant').classList.add('hidden');
  };

  window.submitCreateTenant = async function () {
    const errBox = document.getElementById('ct-error');
    const btn = document.getElementById('ct-submit-btn');
    errBox.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Génération...';
    try {
      const res = await apiReseller('/api/reseller/tenants', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('ct-name').value.trim(),
          contact_name: document.getElementById('ct-contact').value.trim(),
          contact_email: document.getElementById('ct-email').value.trim(),
          mode: document.getElementById('ct-mode').value,
          wp_url: document.getElementById('ct-wp-url').value.trim(),
          blueprint_id: document.getElementById('ct-blueprint')?.value || '',
          notes: document.getElementById('ct-notes').value.trim()
        })
      });
      document.getElementById('ct-res-key').textContent = res.tenant.license_key;
      document.getElementById('ct-res-tid').textContent = res.tenant.tenant_id;
      document.getElementById('create-tenant-form').classList.add('hidden');
      document.getElementById('ct-result').classList.remove('hidden');
      await loadPortalData();
      showToast('Licence créée : ' + res.tenant.license_key);
    } catch (e) {
      errBox.textContent = e.message;
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Générer la licence';
    }
  };

  window.patchResTenant = async function (tid, body) {
    try {
      await apiReseller('/api/reseller/tenants/' + encodeURIComponent(tid), {
        method: 'PATCH',
        body: JSON.stringify(body)
      });
      await loadPortalData();
      showToast('Licence mise à jour');
    } catch (e) {
      showToast(e.message, true);
    }
  };

  window.confirmRegenKey = function (tid) {
    if (!window.confirm('Régénérer la clé de licence de cet établissement ? L\'ancienne clé cessera de fonctionner dans WordPress.')) return;
    window.patchResTenant(tid, { regenerate_key: true });
  };

  window.openPasswordModal = function () {
    document.getElementById('pw-form').reset();
    document.getElementById('pw-feedback').classList.add('hidden');
    document.getElementById('modal-password').classList.remove('hidden');
  };

  window.closePasswordModal = function () {
    document.getElementById('modal-password').classList.add('hidden');
  };

  window.submitChangePassword = async function () {
    const fb = document.getElementById('pw-feedback');
    const btn = document.getElementById('pw-submit-btn');
    fb.classList.add('hidden');
    btn.disabled = true;
    try {
      const data = await apiReseller('/api/reseller/password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: document.getElementById('pw-cur').value,
          new_password: document.getElementById('pw-new').value
        })
      });
      fb.className = 'rounded-xl p-3 text-xs font-medium bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0]';
      fb.textContent = data.message || 'Mot de passe modifié.';
      fb.classList.remove('hidden');
      document.getElementById('pw-form').reset();
    } catch (e) {
      fb.className = 'rounded-xl p-3 text-xs font-medium bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]';
      fb.textContent = e.message;
      fb.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  };

  // Liaison sans attributs HTML inline
  document.getElementById('reseller-login-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    window.handleResellerLogin();
  });
  document.getElementById('create-tenant-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    window.submitCreateTenant();
  });
  document.getElementById('pw-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    window.submitChangePassword();
  });
  document.getElementById('res-search')?.addEventListener('input', () => window.renderTenantRows());
  ['demo-brand', 'demo-preset', 'demo-color'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', updateDemoLinks);
    document.getElementById(id)?.addEventListener('change', updateDemoLinks);
  });
  document.querySelectorAll('.res-filter-btn[data-f]').forEach((btn) => {
    btn.addEventListener('click', () => window.setResFilter(btn.dataset.f || 'all'));
  });
  document.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-res-action]');
    if (actionBtn) {
      const act = actionBtn.dataset.resAction;
      if (act === 'open-pw-modal') window.openPasswordModal();
      else if (act === 'close-pw-modal') window.closePasswordModal();
      else if (act === 'logout') window.logoutReseller();
      else if (act === 'open-create-modal') window.openCreateTenantModal();
      else if (act === 'close-create-modal') window.closeCreateTenantModal();
      else if (act === 'copy-demo-link') {
        window.copyTextValue(updateDemoLinks(), actionBtn);
      }
      else if (act === 'export-csv') {
        const rate = Number(resellerProfile?.commission_rate || 20) / 100;
        const safeCsv = (v) => {
          let s = String(v ?? '').replace(/\r?\n/g, ' ');
          if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
          return '"' + s.replace(/"/g, '""') + '"';
        };
        const header = ['Restaurant', 'Tenant ID', 'Plan', 'Statut', 'Expiration', 'Jours restants', 'MRR HT (EUR)', 'Commission estimee (EUR)', 'Email', 'Site WordPress'];
        const rows = tenantsCache.map((t) => {
          const mrr = t.status === 'active' && t.plan !== 'trial' ? Number(t.mrr_eur || 0) : 0;
          const comm = (mrr * rate).toFixed(2);
          return [
            t.name,
            t.tenant_id,
            t.plan,
            t.status,
            t.expires_at,
            t.health?.days_left ?? '',
            mrr.toFixed(2),
            comm,
            t.contact_email || '',
            t.wp_url || ''
          ].map(safeCsv).join(';');
        });
        const csv = '\uFEFF' + [header.map(safeCsv).join(';'), ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'parc-clients-' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Export CSV téléchargé (' + tenantsCache.length + ' établissement(s))');
      }
      else if (act === 'save-blueprint') {
        const src = document.getElementById('bp-source-tenant')?.value || '';
        const name = (document.getElementById('bp-new-name')?.value || '').trim();
        if (!src || !name) {
          showToast('Choisissez un établissement source et saisissez un nom de modèle.', true);
          return;
        }
        apiReseller('/api/reseller/blueprints', {
          method: 'POST',
          body: JSON.stringify({ name, source_tenant_id: src })
        }).then(() => {
          const inp = document.getElementById('bp-new-name');
          if (inp) inp.value = '';
          showToast('Modèle Blueprint enregistré');
          return loadPortalData();
        }).catch((err) => showToast(err.message, true));
      }
      else if (act === 'copy-el') {
        const el = document.getElementById(actionBtn.dataset.resCopyEl || '');
        if (el) window.copyTextValue(el.textContent, actionBtn);
      }
      return;
    }
    const bpApplyBtn = e.target.closest('[data-res-bp-apply]');
    if (bpApplyBtn) {
      const bpId = bpApplyBtn.dataset.resBpApply;
      const sel = document.querySelector('.bp-apply-target[data-bp-id="' + bpId + '"]');
      const targetId = sel?.value || '';
      if (!targetId) return;
      apiReseller('/api/reseller/blueprints/' + encodeURIComponent(bpId) + '/apply', {
        method: 'POST',
        body: JSON.stringify({ target_tenant_id: targetId })
      }).then(() => {
        showToast('Modèle appliqué sur l\'établissement sélectionné');
        return loadPortalData();
      }).catch((err) => showToast(err.message, true));
      return;
    }
    const bpDelBtn = e.target.closest('[data-res-bp-del]');
    if (bpDelBtn) {
      const bpId = bpDelBtn.dataset.resBpDel;
      apiReseller('/api/reseller/blueprints/' + encodeURIComponent(bpId), { method: 'DELETE' })
        .then(() => {
          showToast('Modèle supprimé');
          return loadPortalData();
        }).catch((err) => showToast(err.message, true));
      return;
    }
    const copyBtn = e.target.closest('[data-res-copy]');
    if (copyBtn) {
      window.copyTextValue(copyBtn.dataset.resCopy || '', copyBtn);
      return;
    }
    const extBtn = e.target.closest('[data-res-extend]');
    if (extBtn) {
      window.patchResTenant(extBtn.dataset.resExtend, { extend_days: 30 });
      return;
    }
    const togBtn = e.target.closest('[data-res-toggle-status]');
    if (togBtn) {
      window.patchResTenant(togBtn.dataset.resToggleStatus, { status: togBtn.dataset.resNextStatus });
      return;
    }
    const regBtn = e.target.closest('[data-res-regen]');
    if (regBtn) {
      window.confirmRegenKey(regBtn.dataset.resRegen);
      return;
    }
    const obBtn = e.target.closest('[data-res-onboard]');
    if (obBtn) {
      const t = tenantsCache.find((x) => x.tenant_id === obBtn.dataset.resOnboard);
      if (!t) return;
      const origin = window.location.origin;
      const msg = [
        'Bonjour' + (t.contact_name ? ' ' + t.contact_name : '') + ',',
        '',
        'Vos accès Pizza Hub OS pour ' + t.name + ' sont actifs :',
        '- Serveur : ' + origin,
        '- Tenant ID : ' + t.tenant_id,
        '- Clé de licence : ' + t.license_key,
        '',
        'Liens directs de vos écrans :',
        '- Borne tactile : ' + origin + '/kiosk.html?tenant=' + encodeURIComponent(t.tenant_id),
        '- Caisse POS : ' + origin + '/pos.html?tenant=' + encodeURIComponent(t.tenant_id),
        '- Cuisine KDS : ' + origin + '/kitchen.kds2.html?tenant=' + encodeURIComponent(t.tenant_id),
        '- Menu TV 4K : ' + origin + '/tv-menu.html?tenant=' + encodeURIComponent(t.tenant_id),
        '- Commande à table QR : ' + origin + '/app.html?tenant=' + encodeURIComponent(t.tenant_id)
      ].join('\n');
      window.copyTextValue(msg, obBtn);
    }
  });

  if (token) {
    showAppView();
    loadPortalData().catch(() => showAuthView());
  } else {
    showAuthView();
  }
})();
