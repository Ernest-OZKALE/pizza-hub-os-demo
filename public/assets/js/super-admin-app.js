(function () {
  // Nettoyage d'éventuels anciens secrets laissés en sessionStorage avant le passage HttpOnly (SEC-037)
  try { sessionStorage.removeItem('ph_admin_secret'); } catch (e) {}

  let isAuthenticated = false;
  let tenantsCache = [];
  let activeFilter = 'all';
  let searchQuery = '';
  let selectedIds = new Set();

  const loginGate = document.getElementById('sa-login-gate');
  const loginForm = document.getElementById('sa-login-form');
  const loginError = document.getElementById('sa-login-error');
  const secretInput = document.getElementById('sa-secret-input');
  const tenantsListEl = document.getElementById('sa-tenants-list');

  const MODULE_LABELS = {
    kiosk: 'Borne',
    pos: 'POS',
    kds: 'KDS',
    pickup: 'Retrait',
    tv: 'TV',
    mobile_app: 'App Mobile',
    mode86: 'Ruptures de stock'
  };

  function showToast(msg, isError) {
    const c = document.getElementById('sa-toast-container');
    const t = document.createElement('div');
    t.className = 'sa-toast' + (isError ? ' error' : '');
    t.textContent = msg;
    c.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, function (m) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m];
    });
  }

  function safeUrl(u) {
    const s = String(u || '').trim();
    return (/^https?:\/\//i.test(s) || (s.startsWith('/') && !s.startsWith('//'))) ? s : '#';
  }

  async function apiAdmin(path, options = {}) {
    const headers = Object.assign({
      'Content-Type': 'application/json'
    }, options.headers || {});
    const res = await fetch(path, Object.assign({ credentials: 'same-origin' }, options, { headers }));
    if (res.status === 401 || res.status === 403) {
      isAuthenticated = false;
      loginGate.style.display = 'flex';
      throw new Error('UNAUTHORIZED');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || ('Erreur HTTP ' + res.status));
    }
    return data;
  }

  function getDaysRemaining(t) {
    if (t.plan === 'lifetime') return Infinity;
    if (!t.expires_at) return Infinity;
    const expMs = Date.parse(t.expires_at);
    if (isNaN(expMs)) return Infinity;
    return Math.ceil((expMs - Date.now()) / 86400000);
  }

  function isExpiringSoon(t) {
    if (t.status !== 'active' || t.plan === 'lifetime') return false;
    const days = getDaysRemaining(t);
    return days >= 0 && days <= 7;
  }

  function updateKpis(tenants) {
    let activeCount = 0;
    let blockedCount = 0;
    let screensCount = 0;
    let expiringCount = 0;

    tenants.forEach(t => {
      const days = getDaysRemaining(t);
      const isExpired = t.plan !== 'lifetime' && days < 0;
      if (t.status === 'active' && !isExpired) activeCount++;
      else blockedCount++;
      if (isExpiringSoon(t)) expiringCount++;
      screensCount += Number(t.connected_screens || 0);
    });

    document.getElementById('kpi-total').textContent = tenants.length;
    document.getElementById('kpi-active').textContent = activeCount;
    document.getElementById('kpi-blocked-sub').textContent = blockedCount + ' suspendue(s) / expirée(s)';
    document.getElementById('kpi-screens').textContent = screensCount;
    document.getElementById('kpi-expiring').textContent = expiringCount;
  }

  function updateBulkBar() {
    const bar = document.getElementById('sa-bulk-bar');
    const countEl = document.getElementById('sa-bulk-count');
    if (selectedIds.size > 0) {
      bar.classList.add('visible');
      countEl.textContent = selectedIds.size + ' client(s) sélectionné(s)';
    } else {
      bar.classList.remove('visible');
    }
  }

  function filterTenants(list) {
    return list.filter(t => {
      const days = getDaysRemaining(t);
      const isExpired = t.plan !== 'lifetime' && days < 0;
      if (activeFilter === 'active' && (t.status !== 'active' || isExpired)) return false;
      if (activeFilter === 'trial' && t.plan !== 'trial') return false;
      if (activeFilter === 'expiring' && !isExpiringSoon(t)) return false;
      if (activeFilter === 'blocked' && (t.status === 'active' && !isExpired)) return false;

      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const hay = [
          t.name,
          t.tenant_id,
          t.license_key,
          t.contact_name,
          t.contact_email,
          t.notes,
          t.wp_url
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function countEnabledModules(mods) {
    const m = mods || {};
    const keys = Object.keys(MODULE_LABELS);
    const active = keys.filter(k => m[k] !== false).length;
    return `${active}/${keys.length} modules`;
  }

  function renderTenants() {
    updateKpis(tenantsCache);
    const filtered = filterTenants(tenantsCache);
    tenantsListEl.innerHTML = '';

    if (filtered.length === 0) {
      tenantsListEl.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 48px 24px; color: var(--text-muted);">
            Aucune licence ne correspond à votre recherche.
          </td>
        </tr>
      `;
      updateBulkBar();
      return;
    }

    filtered.forEach(t => {
      const days = getDaysRemaining(t);
      const isExpired = t.plan !== 'lifetime' && days < 0;
      const effectiveStatus = isExpired ? 'expired' : (t.status || 'active');

      let statusBadge = '';
      if (effectiveStatus === 'active' && isExpiringSoon(t)) {
        statusBadge = '<span class="sa-badge sa-badge-expiring">Expire bientôt</span>';
      } else if (effectiveStatus === 'active') {
        statusBadge = '<span class="sa-badge sa-badge-active">Actif</span>';
      } else if (effectiveStatus === 'suspended') {
        statusBadge = '<span class="sa-badge sa-badge-blocked">Suspendu</span>';
      } else {
        statusBadge = '<span class="sa-badge sa-badge-blocked">Expiré</span>';
      }

      const plan = t.plan || 'pro';
      const planLabels = { trial: 'Essai', starter: 'Starter', pro: 'Pro', lifetime: 'Illimité' };
      const planClass = plan === 'trial' ? 'sa-badge-trial' : (plan === 'lifetime' ? 'sa-badge-active' : 'sa-badge-neutral');
      const planBadge = `<span class="sa-badge ${planClass}">${planLabels[plan] || plan}</span>`;

      let expiryHtml = '';
      if (plan === 'lifetime') {
        expiryHtml = '<span style="color: var(--text-main); font-weight: 500;">Illimité</span>';
      } else if (days < 0) {
        expiryHtml = `<div style="color: #B91C1C; font-weight: 500;">${escapeHtml(t.expires_at)}</div><div style="font-size: 12px; color: #B91C1C;">Expiré (${Math.abs(days)}j)</div>`;
      } else if (days <= 7) {
        expiryHtml = `<div style="color: #B45309; font-weight: 500;">${escapeHtml(t.expires_at)}</div><div style="font-size: 12px; color: #B45309;">Dans ${days} jour(s)</div>`;
      } else {
        expiryHtml = `<div style="color: var(--text-main); font-weight: 500;">${escapeHtml(t.expires_at || '—')}</div><div style="font-size: 12px; color: var(--text-muted);">${days} jours restants</div>`;
      }

      const screensText = t.max_screens > 0
        ? `${t.connected_screens || 0} / ${t.max_screens}`
        : `${t.connected_screens || 0}`;

      const accessUrl = `${window.location.origin}/kiosk.html?tenant=${encodeURIComponent(t.tenant_id)}`;

      const tr = document.createElement('tr');
      if (selectedIds.has(t.tenant_id)) tr.classList.add('selected');

      tr.innerHTML = `
        <td>
          <input type="checkbox" class="sa-checkbox sa-row-check" data-id="${escapeHtml(t.tenant_id)}" ${selectedIds.has(t.tenant_id) ? 'checked' : ''}>
        </td>
        <td>
          <div class="sa-client-name">
            <span>${escapeHtml(t.name)}</span>
            <button type="button" class="sa-key-pill" data-action="copy-key" data-key="${escapeHtml(t.license_key)}" title="Cliquer pour copier la clé">
              ${escapeHtml(t.license_key)}
            </button>
          </div>
          <div class="sa-client-sub">
            <span>#${escapeHtml(t.tenant_id)}</span>
            <span>·</span>
            <span>${escapeHtml(countEnabledModules(t.modules))}</span>
            ${t.contact_email ? `<span>·</span><span>${escapeHtml(t.contact_email)}</span>` : ''}
          </div>
        </td>
        <td>${planBadge}</td>
        <td>${statusBadge}</td>
        <td>${expiryHtml}</td>
        <td>
          <div style="font-weight: 500; color: var(--text-main);">${escapeHtml(screensText)}</div>
          <div style="font-size: 12px; color: var(--text-muted);">${t.max_screens > 0 ? 'Quota max' : 'Illimité'}</div>
        </td>
        <td style="text-align: right; white-space: nowrap;">
          <div style="display: inline-flex; align-items: center; gap: 6px;">
            <select class="sa-extend-select" data-id="${escapeHtml(t.tenant_id)}" aria-label="Prolonger la licence">
              <option value="">Prolonger...</option>
              <option value="+7d">+ 7 jours</option>
              <option value="+30d">+ 1 mois</option>
              <option value="+90d">+ 3 mois</option>
              <option value="+365d">+ 1 an</option>
              <option value="lifetime">Illimité (À vie)</option>
            </select>
            <button type="button" class="sa-btn sa-btn-secondary sa-btn-sm" data-action="copy-link" data-link="${escapeHtml(accessUrl)}" title="Copier le lien Borne du client">
              Lien
            </button>
            <button type="button" class="sa-btn sa-btn-secondary sa-btn-sm" data-action="edit" data-id="${escapeHtml(t.tenant_id)}">
              Gérer
            </button>
          </div>
        </td>
      `;
      tenantsListEl.appendChild(tr);
    });

    updateBulkBar();
  }

  async function loadTenants() {
    try {
      const data = await apiAdmin('/admin/tenants');
      isAuthenticated = true;
      loginGate.style.display = 'none';
      tenantsCache = Array.isArray(data) ? data : (data.tenants || []);
      if (window.saLoadCockpit) window.saLoadCockpit();
      if (window.saLoadResellers) window.saLoadResellers();
      if (window.saLoadLeads) window.saLoadLeads();
      if (window.saLoadSmtpStatus) window.saLoadSmtpStatus();
      renderTenants();
    } catch (err) {
      if (err.message !== 'UNAUTHORIZED') {
        showToast(err.message, true);
      }
    }
  }

  // Connexion via cookie HttpOnly signé (POST /admin/auth/login)
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.style.display = 'none';
    const secret = secretInput.value.trim();
    try {
      const authRes = await fetch('/admin/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret })
      });
      if (!authRes.ok) {
        const errData = await authRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Authentification refusée');
      }
      secretInput.value = '';
      isAuthenticated = true;
      await loadTenants();
      showToast('Connecté');
    } catch (err) {
      loginError.textContent = err.message || 'Mot de passe administrateur incorrect.';
      loginError.style.display = 'block';
    }
  });

  // Recherche & filtres
  document.getElementById('sa-search-input').addEventListener('input', (e) => {
    searchQuery = e.target.value.trim();
    renderTenants();
  });

  document.getElementById('sa-filter-pills').addEventListener('click', (e) => {
    const btn = e.target.closest('.sa-filter-pill');
    if (!btn) return;
    document.querySelectorAll('.sa-filter-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeFilter = btn.getAttribute('data-filter') || 'all';
    renderTenants();
  });

  // Tout sélectionner
  document.getElementById('sa-select-all').addEventListener('change', (e) => {
    const checked = e.target.checked;
    const visible = filterTenants(tenantsCache);
    visible.forEach(t => {
      if (checked) selectedIds.add(t.tenant_id);
      else selectedIds.delete(t.tenant_id);
    });
    renderTenants();
  });

  document.getElementById('sa-bulk-clear').addEventListener('click', () => {
    selectedIds.clear();
    document.getElementById('sa-select-all').checked = false;
    renderTenants();
  });

  // Actions groupées
  document.querySelectorAll('[data-bulk-action]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const action = btn.getAttribute('data-bulk-action');
      const ids = Array.from(selectedIds);
      if (!ids.length) return;
      try {
        await apiAdmin('/admin/tenants/bulk', {
          method: 'POST',
          body: JSON.stringify({ ids, action, duration: '+30d' })
        });
        showToast(`Action appliquée sur ${ids.length} licence(s)`);
        selectedIds.clear();
        document.getElementById('sa-select-all').checked = false;
        loadTenants();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });

  // Suppression groupée (confirmation inline 2 clics)
  const bulkDeleteBtn = document.getElementById('sa-bulk-delete-btn');
  bulkDeleteBtn.addEventListener('click', async () => {
    const ids = Array.from(selectedIds).filter(id => id !== 'default');
    if (!ids.length) {
      showToast('La licence par défaut ne peut pas être supprimée.', true);
      return;
    }
    if (bulkDeleteBtn.getAttribute('data-confirming') !== '1') {
      bulkDeleteBtn.setAttribute('data-confirming', '1');
      bulkDeleteBtn.textContent = `Confirmer (${ids.length}) ?`;
      setTimeout(() => {
        bulkDeleteBtn.removeAttribute('data-confirming');
        bulkDeleteBtn.textContent = 'Supprimer';
      }, 4000);
      return;
    }
    bulkDeleteBtn.removeAttribute('data-confirming');
    bulkDeleteBtn.textContent = 'Supprimer';
    try {
      await apiAdmin('/admin/tenants/bulk', {
        method: 'POST',
        body: JSON.stringify({ ids, action: 'delete' })
      });
      showToast(`${ids.length} licence(s) supprimée(s)`);
      selectedIds.clear();
      document.getElementById('sa-select-all').checked = false;
      loadTenants();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  // Export JSON via cookie HttpOnly
  document.getElementById('sa-export-btn').addEventListener('click', async () => {
    try {
      const res = await fetch('/admin/tenants/export', { credentials: 'same-origin' });
      if (!res.ok) throw new Error('Erreur export HTTP ' + res.status);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tenants-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Export JSON téléchargé');
    } catch (err) {
      showToast(err.message, true);
    }
  });

  // Événements du tableau (sélection + menu déroulant de prolongation)
  tenantsListEl.addEventListener('change', async (e) => {
    const cb = e.target.closest('.sa-row-check');
    if (cb) {
      const id = cb.getAttribute('data-id');
      if (cb.checked) selectedIds.add(id);
      else selectedIds.delete(id);
      const row = cb.closest('tr');
      if (row) row.classList.toggle('selected', cb.checked);
      updateBulkBar();
      return;
    }

    const sel = e.target.closest('.sa-extend-select');
    if (sel && sel.value) {
      const id = sel.getAttribute('data-id');
      const duration = sel.value;
      sel.value = '';
      try {
        const res = await apiAdmin(`/admin/tenants/${encodeURIComponent(id)}/extend`, {
          method: 'POST',
          body: JSON.stringify({ duration })
        });
        const tObj = res.tenant || res;
        showToast(`Licence prolongée jusqu'au ${tObj.expires_at}`);
        loadTenants();
      } catch (err) {
        showToast(err.message, true);
      }
    }
  });

  // Clics sur les boutons d'action du tableau
  tenantsListEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const id = btn.getAttribute('data-id');

    if (action === 'copy-key') {
      const key = btn.getAttribute('data-key');
      navigator.clipboard.writeText(key).then(() => showToast('Clé copiée : ' + key));
    } else if (action === 'copy-link') {
      const link = btn.getAttribute('data-link');
      navigator.clipboard.writeText(link).then(() => showToast('Lien client copié'));
    } else if (action === 'edit') {
      openEditModal(id);
    }
  });

  // Modale Créer / Gérer
  const tenantModal = document.getElementById('sa-tenant-modal');
  const tenantForm = document.getElementById('sa-tenant-form');
  const modalError = document.getElementById('sa-modal-error');
  const regenBox = document.getElementById('sa-regen-box');
  const regenBtn = document.getElementById('sa-regen-key-btn');
  const modalDeleteBtn = document.getElementById('sa-modal-delete-btn');
  let editingTenantId = null;

  function openCreateModal() {
    editingTenantId = null;
    document.getElementById('tm-mode').value = 'create';
    document.getElementById('sa-modal-heading').textContent = 'Nouvelle licence';
    tenantForm.reset();
    document.getElementById('tm-id').disabled = false;
    document.getElementById('tm-plan').value = 'pro';
    document.getElementById('tm-status').value = 'active';
    document.getElementById('tm-expires').value = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    document.getElementById('tm-max-screens').value = '0';
    Object.keys(MODULE_LABELS).forEach(k => {
      const el = document.getElementById('mod-' + k);
      if (el) el.checked = true;
    });
    regenBox.style.display = 'none';
    modalDeleteBtn.style.display = 'none';
    modalError.style.display = 'none';
    tenantModal.style.display = 'flex';
  }

  function openEditModal(tenantId) {
    const t = tenantsCache.find(x => x.tenant_id === tenantId);
    if (!t) return;
    editingTenantId = t.tenant_id;
    document.getElementById('tm-mode').value = 'edit';
    document.getElementById('sa-modal-heading').textContent = t.name || 'Gérer la licence';
    document.getElementById('tm-name').value = t.name || '';
    document.getElementById('tm-id').value = t.tenant_id;
    document.getElementById('tm-id').disabled = true;
    document.getElementById('tm-plan').value = t.plan || 'pro';
    document.getElementById('tm-status').value = t.status || 'active';
    document.getElementById('tm-expires').value = (t.expires_at || '').slice(0, 10);
    document.getElementById('tm-max-screens').value = Number(t.max_screens || 0);
    document.getElementById('tm-contact-name').value = t.contact_name || '';
    document.getElementById('tm-contact-email').value = t.contact_email || '';
    document.getElementById('tm-notes').value = t.notes || '';
    document.getElementById('tm-wp-url').value = t.wp_url || '';
    document.getElementById('tm-wc-key').value = '';
    document.getElementById('tm-wc-secret').value = '';

    const mods = t.modules || {};
    Object.keys(MODULE_LABELS).forEach(k => {
      const el = document.getElementById('mod-' + k);
      if (el) el.checked = mods[k] !== false;
    });

    document.getElementById('sa-modal-current-key').textContent = t.license_key;
    regenBox.style.display = 'flex';
    regenBtn.removeAttribute('data-confirming');
    regenBtn.textContent = 'Régénérer';

    if (t.tenant_id !== 'default') {
      modalDeleteBtn.style.display = 'inline-flex';
      modalDeleteBtn.removeAttribute('data-confirming');
      modalDeleteBtn.textContent = 'Supprimer la licence';
    } else {
      modalDeleteBtn.style.display = 'none';
    }

    modalError.style.display = 'none';
    tenantModal.style.display = 'flex';
  }

  // Copier la clé depuis la modale
  document.getElementById('sa-modal-current-key').addEventListener('click', () => {
    const key = document.getElementById('sa-modal-current-key').textContent;
    if (key) navigator.clipboard.writeText(key).then(() => showToast('Clé copiée : ' + key));
  });

  // Prolongation rapide depuis la modale
  document.querySelectorAll('[data-modal-extend]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!editingTenantId) return;
      const duration = btn.getAttribute('data-modal-extend');
      try {
        const res = await apiAdmin(`/admin/tenants/${encodeURIComponent(editingTenantId)}/extend`, {
          method: 'POST',
          body: JSON.stringify({ duration })
        });
        const tObj = res.tenant || res;
        document.getElementById('tm-expires').value = (tObj.expires_at || '').slice(0, 10);
        document.getElementById('tm-plan').value = tObj.plan || document.getElementById('tm-plan').value;
        document.getElementById('tm-status').value = tObj.status || 'active';
        showToast(`Licence prolongée jusqu'au ${tObj.expires_at}`);
        loadTenants();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });

  // Régénération de clé (confirmation inline en 2 clics)
  regenBtn.addEventListener('click', async () => {
    if (!editingTenantId) return;
    if (regenBtn.getAttribute('data-confirming') !== '1') {
      regenBtn.setAttribute('data-confirming', '1');
      regenBtn.textContent = 'Confirmer ?';
      setTimeout(() => {
        regenBtn.removeAttribute('data-confirming');
        regenBtn.textContent = 'Régénérer';
      }, 4000);
      return;
    }
    regenBtn.removeAttribute('data-confirming');
    regenBtn.textContent = 'Régénérer';
    try {
      const res = await apiAdmin(`/admin/tenants/${encodeURIComponent(editingTenantId)}/regenerate-key`, {
        method: 'POST'
      });
      document.getElementById('sa-modal-current-key').textContent = res.license_key;
      showToast('Nouvelle clé générée : ' + res.license_key);
      loadTenants();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  // Suppression depuis la modale (confirmation inline en 2 clics)
  modalDeleteBtn.addEventListener('click', async () => {
    if (!editingTenantId || editingTenantId === 'default') return;
    if (modalDeleteBtn.getAttribute('data-confirming') !== '1') {
      modalDeleteBtn.setAttribute('data-confirming', '1');
      modalDeleteBtn.textContent = 'Confirmer la suppression ?';
      setTimeout(() => {
        modalDeleteBtn.removeAttribute('data-confirming');
        modalDeleteBtn.textContent = 'Supprimer la licence';
      }, 4000);
      return;
    }
    try {
      await apiAdmin(`/admin/tenants/${encodeURIComponent(editingTenantId)}`, { method: 'DELETE' });
      selectedIds.delete(editingTenantId);
      tenantModal.style.display = 'none';
      showToast('Licence supprimée');
      loadTenants();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('sa-open-create-btn').addEventListener('click', openCreateModal);
  document.getElementById('sa-close-modal-btn').addEventListener('click', () => { tenantModal.style.display = 'none'; });
  document.getElementById('sa-cancel-modal-btn').addEventListener('click', () => { tenantModal.style.display = 'none'; });

  tenantForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    modalError.style.display = 'none';

    const modules = {};
    Object.keys(MODULE_LABELS).forEach(k => {
      const el = document.getElementById('mod-' + k);
      modules[k] = el ? el.checked : true;
    });

    const payload = {
      name: document.getElementById('tm-name').value.trim(),
      tenant_id: document.getElementById('tm-id').value.trim().toLowerCase(),
      plan: document.getElementById('tm-plan').value,
      status: document.getElementById('tm-status').value,
      expires_at: document.getElementById('tm-expires').value,
      max_screens: Number(document.getElementById('tm-max-screens').value || 0),
      modules,
      contact_name: document.getElementById('tm-contact-name').value.trim(),
      contact_email: document.getElementById('tm-contact-email').value.trim(),
      notes: document.getElementById('tm-notes').value.trim(),
      wp_url: document.getElementById('tm-wp-url').value.trim()
    };

    const wcKey = document.getElementById('tm-wc-key').value.trim();
    const wcSecret = document.getElementById('tm-wc-secret').value.trim();
    if (wcKey) payload.wc_key = wcKey;
    if (wcSecret) payload.wc_secret = wcSecret;

    const mode = document.getElementById('tm-mode').value;
    try {
      if (mode === 'create') {
        const res = await apiAdmin('/admin/tenants', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        const tObj = res.tenant || res;
        showToast('Licence créée : ' + tObj.license_key);
      } else {
        await apiAdmin(`/admin/tenants/${encodeURIComponent(editingTenantId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
        showToast('Modifications enregistrées');
      }
      tenantModal.style.display = 'none';
      loadTenants();
    } catch (err) {
      modalError.textContent = err.message;
      modalError.style.display = 'block';
    }
  });

  document.getElementById('sa-refresh-btn').addEventListener('click', () => { loadTenants(); window.saLoadLeads(); window.saLoadSmtpStatus(); });
  document.getElementById('sa-logout-btn').addEventListener('click', async () => {
    await fetch('/admin/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    isAuthenticated = false;
    loginGate.style.display = 'flex';
  });

  window.saLoadSmtpStatus = async function () {
    if (!isAuthenticated) return;
    const pill = document.getElementById('sa-smtp-pill');
    const detail = document.getElementById('sa-smtp-detail');
    const input = document.getElementById('sa-smtp-test-to');
    if (!pill) return;
    try {
      const st = await apiAdmin('/admin/smtp/status');
      if (st.configured) {
        pill.className = 'sa-badge sa-badge-active';
        pill.textContent = '● Configuré';
        if (detail) detail.textContent = `${st.host}:${st.port} • ${st.from}`;
        if (input && !input.value && st.user) input.placeholder = st.user;
      } else {
        pill.className = 'sa-badge sa-badge-expiring';
        pill.textContent = '● Non configuré';
        if (detail) detail.textContent = 'Renseignez SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM dans .env';
      }
    } catch (e) {}
  };

  window.saSendTestEmail = async function (btn) {
    const input = document.getElementById('sa-smtp-test-to');
    const to = input ? input.value.trim() : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Envoi...'; }
    try {
      const res = await apiAdmin('/admin/smtp/test', {
        method: 'POST',
        body: JSON.stringify({ to })
      });
      showToast(res.message || ('✅ Email test envoyé à ' + (res.to || to) + (res.messageId ? ' (messageId: ' + res.messageId + ')' : '')));
    } catch (e) {
      showToast(e.message || 'Échec envoi email test', true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Envoyer un email test'; }
    }
  };

  let leadsCache = [];
  let saCatalogCache = null;
  window.saSwitchMainTab = function (tab) {
    const tabs = {
      cockpit: ['sa-cockpit-section', 'sa-tab-cockpit'],
      licenses: ['sa-licenses-wrapper', 'sa-tab-licenses'],
      leads: ['sa-leads-section', 'sa-tab-leads'],
      resellers: ['sa-resellers-section', 'sa-tab-resellers'],
      pricing: ['sa-pricing-section', 'sa-tab-pricing'],
      health: ['sa-health-section', 'sa-tab-health']
    };
    Object.entries(tabs).forEach(([k, [secId, btnId]]) => {
      const sec = document.getElementById(secId);
      const btn = document.getElementById(btnId);
      if (sec) sec.style.display = (k === tab) ? 'block' : 'none';
      if (btn) btn.className = (k === tab) ? 'sa-btn sa-btn-primary' : 'sa-btn sa-btn-secondary';
    });
    if (tab === 'cockpit') window.saLoadCockpit();
    if (tab === 'leads') window.saLoadLeads();
    if (tab === 'resellers') window.saLoadResellers();
    if (tab === 'pricing') window.saLoadPricingCatalog();
    if (tab === 'health') window.saLoadHealthOverview();
  };

  window.saLoadPricingCatalog = async function () {
    if (!isAuthenticated) return;
    try {
      const data = await apiAdmin('/admin/saas/catalog');
      saCatalogCache = data.catalog;
      const pill = document.getElementById('sa-stripe-status-pill');
      if (pill) {
        pill.textContent = data.stripe_configured ? 'Stripe SaaS : ACTIF ✓' : 'Stripe SaaS : Mode Simulation (clé .env à ajouter)';
        pill.className = data.stripe_configured ? 'sa-badge sa-badge-active' : 'sa-badge sa-badge-trial';
      }
      const s = saCatalogCache.subscription;
      const st = saCatalogCache.setup;
      const body = document.getElementById('sa-pricing-editor-body');
      body.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:16px;">
          <label class="sa-label">Sans eng. (€ HT/m)<input id="sp-m0" type="number" step="1" class="sa-input" value="${s.monthly_no_commit_ht}"></label>
          <label class="sa-label">Eng. 12m (€ HT/m)<input id="sp-m12" type="number" step="1" class="sa-input" value="${s.monthly_12m_ht}"></label>
          <label class="sa-label">Eng. 24m (€ HT/m)<input id="sp-m24" type="number" step="1" class="sa-input" value="${s.monthly_24m_ht}"></label>
          <label class="sa-label">Eng. 36m (€ HT/m)<input id="sp-m36" type="number" step="1" class="sa-input" value="${s.monthly_36m_ht}"></label>
          <label class="sa-label">Coût infra (€/m)<input id="sp-infra" type="number" step="1" class="sa-input" value="${s.infra_cost_monthly_ht}"></label>
          <label class="sa-label">Frais install (€ HT)<input id="sp-setup" type="number" step="1" class="sa-input" value="${st.fee_ht}"></label>
        </div>
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead><tr style="text-align:left;border-bottom:1px solid var(--border);">
              <th style="padding:8px;">Matériel</th><th style="padding:8px;">Coût achat €</th><th style="padding:8px;">Vente comptant €</th><th style="padding:8px;">Loc 12m €/m</th><th style="padding:8px;">Loc 24m €/m</th><th style="padding:8px;">Loc 36m €/m</th>
            </tr></thead>
            <tbody>
              ${(saCatalogCache.hardware || []).map((hw, i) => `
                <tr style="border-bottom:1px solid var(--border);">
                  <td style="padding:6px 8px;font-weight:600;">
                    <span style="display:inline-block;padding:2px 6px;border-radius:6px;background:#F3F4F6;color:#4B5563;font-size:10px;margin-right:6px;">${escapeHtml(hw.category || 'pack')}</span>${escapeHtml(hw.name)}
                  </td>
                  <td style="padding:6px;"><input data-hw-i="${i}" data-hw-k="supplier_cost_ht" type="number" class="sa-input" style="width:90px;" value="${hw.supplier_cost_ht}"></td>
                  <td style="padding:6px;"><input data-hw-i="${i}" data-hw-k="buy_price_ht" type="number" class="sa-input" style="width:90px;" value="${hw.buy_price_ht}"></td>
                  <td style="padding:6px;"><input data-hw-i="${i}" data-hw-k="lease_12m_ht" type="number" class="sa-input" style="width:80px;" value="${hw.lease_12m_ht}"></td>
                  <td style="padding:6px;"><input data-hw-i="${i}" data-hw-k="lease_24m_ht" type="number" class="sa-input" style="width:80px;" value="${hw.lease_24m_ht}"></td>
                  <td style="padding:6px;"><input data-hw-i="${i}" data-hw-k="lease_36m_ht" type="number" class="sa-input" style="width:80px;" value="${hw.lease_36m_ht}"></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      const sim = await apiAdmin('/admin/saas/simulate-profit', {
        method: 'POST',
        body: JSON.stringify({ commitment_months: 24, hardware_mode: 'lease', hardware_quantities: { kiosk_27: 1, pos_pack: 1 } })
      });
      const p = sim.profitability || {};
      document.getElementById('sa-profit-sim-box').innerHTML = `
        <div style="font-weight:700;font-size:13px;margin-bottom:8px;">📈 Simulation Type (1 Abonnement + 1 Borne + 1 Pack Caisse en Location 24 mois)</div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:12.5px;">
          <span>MRR : <strong>${sim.monthly_ht} € HT/mois</strong></span>
          <span>LTV 24m : <strong>${p.ltv_contract_ht} € HT</strong></span>
          <span>Coût matériel : <strong>${p.hardware_supplier_cost_ht} € HT</strong></span>
          <span>Marge brute : <strong style="color:#166534;">${p.gross_margin_eur} € (${p.gross_margin_pct} %)</strong></span>
          <span>Amortissement matériel : <strong>${p.payback_months} mois</strong></span>
        </div>
      `;
      const ordRes = await apiAdmin('/admin/saas/orders');
      const ords = ordRes.orders || [];
      document.getElementById('sa-saas-orders-box').innerHTML = ords.length
        ? `<div style="font-weight:700;font-size:13px;margin-bottom:8px;">Dernières commandes / devis SaaS (${ords.length})</div>` + ords.slice(0, 10).map(o => `<div style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;margin-bottom:6px;font-size:12px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;"><span><strong>${escapeHtml(o.restaurant_name)}</strong> (${escapeHtml(o.contact_email)}) — ${o.commitment_months}m</span><span><strong>${o.monthly_ht} €/m</strong> + ${o.upfront_ht} € init &bull; <em>${escapeHtml(o.status)}</em></span></div>`).join('')
        : '<div style="font-size:12px;color:var(--text-muted);">Aucun devis/commande Stripe SaaS enregistré pour le moment.</div>';
    } catch (e) { showToast(e.message || 'Erreur chargement tarifs', true); }
  };

  window.saSavePricingCatalog = async function (btn) {
    if (!saCatalogCache) return;
    if (btn) { btn.disabled = true; btn.textContent = 'Enregistrement...'; }
    try {
      const payload = JSON.parse(JSON.stringify(saCatalogCache));
      payload.subscription.monthly_no_commit_ht = Number(document.getElementById('sp-m0').value);
      payload.subscription.monthly_12m_ht = Number(document.getElementById('sp-m12').value);
      payload.subscription.monthly_24m_ht = Number(document.getElementById('sp-m24').value);
      payload.subscription.monthly_36m_ht = Number(document.getElementById('sp-m36').value);
      payload.subscription.infra_cost_monthly_ht = Number(document.getElementById('sp-infra').value);
      payload.setup.fee_ht = Number(document.getElementById('sp-setup').value);
      document.querySelectorAll('[data-hw-i]').forEach((inp) => {
        const i = Number(inp.dataset.hwI);
        const k = inp.dataset.hwK;
        if (payload.hardware[i]) payload.hardware[i][k] = Number(inp.value);
      });
      await apiAdmin('/admin/saas/catalog', { method: 'POST', body: JSON.stringify(payload) });
      showToast('✓ Grille tarifaire & matériel mise à jour en direct !');
      window.saLoadPricingCatalog();
    } catch (e) { showToast(e.message || 'Erreur sauvegarde tarifs', true); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '💾 Enregistrer les tarifs'; } }
  };

  window.saLoadHealthOverview = async function () {
    if (!isAuthenticated) return;
    try {
      const h = await apiAdmin('/admin/health/overview');
      const wcHtml = (h.wc_issues || []).length
        ? h.wc_issues.map(i => `<div style="padding:10px 12px;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;color:#991B1B;font-size:12px;margin-bottom:6px;">⚠️ <strong>${escapeHtml(i.name)} (${escapeHtml(i.tenant_id)})</strong> : HTTP ${i.code} — ${escapeHtml(i.message)}</div>`).join('')
        : '<div style="padding:10px 12px;background:#ECFDF5;border:1px solid #A7F3D0;border-radius:8px;color:#065F46;font-size:12px;">✓ Aucune erreur de synchronisation WooCommerce détectée.</div>';
      document.getElementById('sa-health-body').innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:16px;">
          <div class="sa-kpi-card"><span class="sa-kpi-label">SQLite WAL</span><div class="sa-kpi-value" style="font-size:18px;">${h.sqlite?.ok ? 'OK ✓' : 'ERREUR'} (${h.sqlite?.size_kb || 0} Ko)</div></div>
          <div class="sa-kpi-card"><span class="sa-kpi-label">Dernier Backup Chiffré</span><div class="sa-kpi-value" style="font-size:15px;">${h.latest_backup ? escapeHtml(h.latest_backup.file) + ' (' + h.latest_backup.size_kb + ' Ko)' : 'Aucun'}</div></div>
          <div class="sa-kpi-card"><span class="sa-kpi-label">RAM / Disque VPS</span><div class="sa-kpi-value" style="font-size:18px;">${h.memory_mb} Mo / ${h.disk_usage_pct !== null ? h.disk_usage_pct + ' %' : 'N/A'}</div></div>
          <div class="sa-kpi-card"><span class="sa-kpi-label">Canaux d'alerte</span><div class="sa-kpi-value" style="font-size:13px;">SMTP:${h.alert_channels_configured?.email ? '✓' : '—'} • Discord:${h.alert_channels_configured?.discord ? '✓' : '—'} • TG:${h.alert_channels_configured?.telegram ? '✓' : '—'}</div></div>
        </div>
        <div style="margin-bottom:14px;"><strong style="font-size:13px;display:block;margin-bottom:6px;">Synchronisation WooCommerce par tenant</strong>${wcHtml}</div>
      `;
    } catch (e) { showToast(e.message || 'Erreur chargement santé', true); }
  };

  window.saRunBackupNow = async function (btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Sauvegarde...'; }
    try {
      const res = await apiAdmin('/admin/backups/run', { method: 'POST' });
      showToast('🔒 Backup chiffré créé : ' + res.file + ' (' + res.size_kb + ' Ko)');
      window.saLoadHealthOverview();
    } catch (e) { showToast(e.message || 'Erreur backup', true); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '🔒 Lancer Backup Chiffré'; } }
  };

  window.saTestWatchdogAlert = async function (btn) {
    if (btn) btn.disabled = true;
    try {
      const res = await apiAdmin('/admin/alerts/test', { method: 'POST' });
      showToast('🔔 Alerte test envoyée (' + ((res.channels || []).join(', ') || 'journal SQLite') + ')');
    } catch (e) { showToast(e.message || 'Erreur test alerte', true); }
    finally { if (btn) btn.disabled = false; }
  };

  window.saLoadLeads = async function () {
    if (!isAuthenticated) return;
    try {
      const list = await apiAdmin('/admin/leads');
      leadsCache = Array.isArray(list) ? list : [];
      const newCnt = leadsCache.filter(l => l.status !== 'converted' && l.status !== 'auto_converted').length;
      const badge = document.getElementById('sa-leads-badge');
      if (badge) badge.textContent = String(newCnt);
      const body = document.getElementById('sa-leads-body');
      if (!body) return;
      if (!leadsCache.length) {
        body.innerHTML = '<div style="text-align:center;padding:32px;color:var(--text-muted);font-weight:500;">Aucune demande de démo reçue pour le moment.</div>';
        return;
      }
      body.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;">' + leadsCache.map(l => {
        const isAuto = l.status === 'auto_converted';
        const converted = isAuto || l.status === 'converted';
        const statusBadge = isAuto
          ? `<span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#DCFCE7;color:#166534;">⚡ Converti auto &bull; ${escapeHtml(l.license_key)}</span>`
          : (converted
            ? `<span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#DCFCE7;color:#166534;">✓ Licence ${escapeHtml(l.license_key)}</span>`
            : '<span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#FEF3C7;color:#92400E;">Nouvelle demande</span>');
        const emailBadge = isAuto
          ? (l.email_sent
            ? '<span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:#EFF6FF;color:#1D4ED8;">✉ Email envoyé</span>'
            : '<span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:#FFFBEB;color:#B45309;">SMTP non envoyé</span>')
          : '';
        return `
          <div style="border:1px solid var(--border);border-radius:10px;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;background:${converted ? '#F8FAFC' : '#FFFFFF'};">
            <div style="min-width:220px;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong style="font-size:15px;">${escapeHtml(l.restaurant_name)}</strong>
                <span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:#EEF2FF;color:#4338CA;">Offre ${escapeHtml(l.plan || 'Pro')}</span>
                ${statusBadge}
                ${emailBadge}
              </div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">
                ${escapeHtml(l.contact_name)} &bull; ${escapeHtml(l.email)}${l.phone ? ' &bull; ' + escapeHtml(l.phone) : ''} &bull; ${new Date(l.created_at).toLocaleString('fr-FR')}
              </div>
            </div>
            <div>
              ${converted
                ? `<span style="font-family:var(--font-mono);font-size:12px;font-weight:600;color:#166534;">Tenant : ${escapeHtml(l.tenant_id)}</span>`
                : `<button type="button" class="sa-btn sa-btn-indigo" data-sa-action="convert-lead" data-sa-id="${escapeHtml(l.id)}">Convertir en licence d'essai 14j</button>`}
            </div>
          </div>
        `;
      }).join('') + '</div>';
    } catch (e) {}
  };

  window.saConvertLead = async function (leadId, btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Création...'; }
    try {
      const res = await apiAdmin(`/admin/leads/${encodeURIComponent(leadId)}/convert`, { method: 'POST' });
      const key = res.lead?.license_key || res.tenant?.license_key || '';
      showToast('Licence d\'essai créée : ' + key);
      await window.saLoadLeads();
      loadTenants();
    } catch (e) {
      showToast(e.message || 'Erreur conversion', true);
      if (btn) { btn.disabled = false; btn.textContent = 'Convertir en licence d\'essai 14j'; }
    }
  };

  window.saLoadResellers = async function () {
    if (!isAuthenticated) return;
    try {
      const data = await apiAdmin('/admin/resellers');
      const resellers = Array.isArray(data.resellers) ? data.resellers : [];
      const apps = Array.isArray(data.applications) ? data.applications : [];
      const pendingApps = apps.filter(a => a.status !== 'approved');
      const badge = document.getElementById('sa-resellers-badge');
      if (badge) badge.textContent = String(pendingApps.length);

      const appsBody = document.getElementById('sa-reseller-apps-body');
      if (appsBody) {
        if (!apps.length) {
          appsBody.innerHTML = '<div style="color:var(--text-muted);font-size:13px;">Aucune candidature partenaire reçue pour le moment.</div>';
        } else {
          appsBody.innerHTML = '<div style="display:flex;flex-direction:column;gap:10px;">' + apps.map(a => {
            const approved = a.status === 'approved';
            return `
              <div style="border:1px solid var(--border);border-radius:10px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:${approved ? '#F8FAFC' : '#FFFFFF'};">
                <div>
                  <div style="font-weight:700;font-size:14px;">${escapeHtml(a.company || a.restaurant_name)} ${approved ? '<span class="sa-badge sa-badge-active" style="margin-left:6px;">Approuvé</span>' : '<span class="sa-badge sa-badge-trial" style="margin-left:6px;">En attente</span>'}</div>
                  <div style="font-size:12px;color:var(--text-muted);margin-top:3px;">${escapeHtml(a.contact_name)} &bull; ${escapeHtml(a.email)}${a.phone ? ' &bull; ' + escapeHtml(a.phone) : ''} &bull; ${escapeHtml(a.plan || '')}</div>
                  ${a.notes ? `<div style="font-size:12px;color:#475569;margin-top:4px;">${escapeHtml(a.notes)}</div>` : ''}
                </div>
                <div>
                  ${approved
                    ? `<span style="font-size:12px;color:#166534;font-weight:600;">Compte revendeur créé</span>`
                    : `<button type="button" class="sa-btn sa-btn-indigo sa-btn-sm" data-sa-action="approve-reseller" data-sa-id="${escapeHtml(a.id)}" data-sa-company="${escapeHtml(a.company || a.restaurant_name)}" data-sa-contact="${escapeHtml(a.contact_name)}" data-sa-email="${escapeHtml(a.email)}" data-sa-phone="${escapeHtml(a.phone || '')}">Approuver &amp; créer Dashboard</button>`}
                </div>
              </div>
            `;
          }).join('') + '</div>';
        }
      }

      const listBody = document.getElementById('sa-resellers-list-body');
      if (listBody) {
        if (!resellers.length) {
          listBody.innerHTML = '<div style="color:var(--text-muted);font-size:13px;">Aucun compte revendeur créé. Utilisez le formulaire ci-dessus ou approuvez une candidature.</div>';
        } else {
          listBody.innerHTML = '<div style="display:flex;flex-direction:column;gap:10px;">' + resellers.map(r => {
            const st = r.stats || {};
            const active = r.status === 'active';
            return `
              <div style="border:1px solid var(--border);border-radius:10px;padding:13px 16px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <strong style="font-size:14px;">${escapeHtml(r.company)}</strong>
                    <span class="sa-badge ${active ? 'sa-badge-active' : 'sa-badge-suspended'}">${active ? 'Actif' : 'Suspendu'}</span>
                    <span style="font-size:12px;color:var(--text-muted);">${st.total_tenants || 0} / ${r.max_licenses} licences &bull; ${r.commission_rate} % &bull; MRR ${(Number(st.total_mrr_ht || 0)).toFixed(2)} €</span>
                  </div>
                  <div style="font-size:12px;color:var(--text-muted);margin-top:3px;">${escapeHtml(r.contact_name || '—')} &bull; ${escapeHtml(r.email)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="sa-btn sa-btn-secondary sa-btn-sm" data-sa-action="toggle-reseller" data-sa-id="${escapeHtml(r.id)}" data-sa-next="${active ? 'suspended' : 'active'}">${active ? 'Suspendre' : 'Réactiver'}</button>
                  <button type="button" class="sa-btn sa-btn-secondary sa-btn-sm" data-sa-action="reset-reseller-pw" data-sa-id="${escapeHtml(r.id)}">Réinitialiser MDP</button>
                </div>
              </div>
            `;
          }).join('') + '</div>';
        }
      }
    } catch (e) {}
  };

  function showResellerCredsBanner(res) {
    const box = document.getElementById('sa-reseller-creds-banner');
    if (!box || !res) return;
    box.style.display = 'block';
    box.innerHTML = `
      <div style="font-weight:700;font-size:14px;margin-bottom:6px;">Accès Revendeur prêt : ${escapeHtml(res.reseller?.company || '')}</div>
      <div style="font-size:13px;line-height:1.6;">
        Portail : <a href="/reseller.html" target="_blank" style="color:#166534;font-weight:700;text-decoration:underline;">${escapeHtml(res.portal_url || '/reseller.html')}</a><br>
        Email : <code>${escapeHtml(res.reseller?.email || '')}</code><br>
        ${res.generated_password ? `Mot de passe temporaire (à copier maintenant) : <code style="font-weight:700;background:#DCFCE7;padding:2px 6px;border-radius:4px;">${escapeHtml(res.generated_password)}</code>` : ''}
      </div>
    `;
  }

  window.saCreateReseller = async function () {
    const btn = document.getElementById('sr-submit-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Création...'; }
    try {
      const res = await apiAdmin('/admin/resellers', {
        method: 'POST',
        body: JSON.stringify({
          company: document.getElementById('sr-company').value.trim(),
          contact_name: document.getElementById('sr-contact').value.trim(),
          email: document.getElementById('sr-email').value.trim(),
          commission_rate: Number(document.getElementById('sr-comm').value || 20),
          max_licenses: Number(document.getElementById('sr-quota').value || 25)
        })
      });
      document.getElementById('sa-create-reseller-form').reset();
      showResellerCredsBanner(res);
      showToast('Compte revendeur créé');
      await window.saLoadResellers();
    } catch (e) {
      showToast(e.message || 'Erreur création revendeur', true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Créer l\'accès revendeur'; }
    }
  };

  window.saApproveResellerApp = async function (leadId, company, contactName, email, phone, btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Création...'; }
    try {
      const res = await apiAdmin('/admin/resellers', {
        method: 'POST',
        body: JSON.stringify({
          lead_id: leadId,
          company,
          contact_name: contactName,
          email,
          phone,
          commission_rate: 20,
          max_licenses: 25
        })
      });
      showResellerCredsBanner(res);
      showToast('Partenaire approuvé et Dashboard ouvert');
      await window.saLoadResellers();
    } catch (e) {
      showToast(e.message || 'Erreur approbation', true);
      if (btn) { btn.disabled = false; btn.textContent = 'Approuver & créer Dashboard'; }
    }
  };

  window.saToggleResellerStatus = async function (id, nextStatus) {
    try {
      await apiAdmin('/admin/resellers/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      showToast(nextStatus === 'active' ? 'Revendeur réactivé' : 'Revendeur suspendu');
      await window.saLoadResellers();
    } catch (e) { showToast(e.message || 'Erreur mise à jour', true); }
  };

  window.saResetResellerPw = async function (id) {
    if (!window.confirm('Générer un nouveau mot de passe temporaire pour ce revendeur ?')) return;
    try {
      const res = await apiAdmin('/admin/resellers/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify({ reset_password: true })
      });
      showResellerCredsBanner(res);
      showToast('Nouveau mot de passe généré');
    } catch (e) { showToast(e.message || 'Erreur réinitialisation', true); }
  };

  let cockpitDataCache = null;
  const envLabels = {
    demo: { text: 'Démo officielle', bg: '#EEF2FF', color: '#3730A3' },
    production: { text: 'Client production', bg: '#ECFDF5', color: '#065F46' },
    staging: { text: 'Sandbox / Test', bg: '#FFFBEB', color: '#92400E' },
    internal: { text: 'Interne', bg: '#F1F5F9', color: '#334155' }
  };

  window.saLoadCockpit = async function () {
    if (!isAuthenticated) return;
    try {
      cockpitDataCache = await apiAdmin('/admin/hub/overview');
      const c = cockpitDataCache.counts || {};
      const elTotal = document.getElementById('ck-kpi-total');
      if (elTotal) elTotal.textContent = String(c.total_tenants || 0);
      const elDemoSub = document.getElementById('ck-kpi-demos-sub');
      if (elDemoSub) elDemoSub.textContent = `${c.demos || 0} démo(s) · ${c.clients || 0} client(s)`;
      const elRes = document.getElementById('ck-kpi-resellers');
      if (elRes) elRes.textContent = String(c.resellers || 0);
      const elCus = document.getElementById('ck-kpi-custom');
      if (elCus) elCus.textContent = String(c.custom_sites || 0);

      window.saRenderCockpitTenants();
      renderCockpitPlatform();
      renderCockpitCustomSites();
      renderCockpitCloudflare();
    } catch (e) {}
  };

  window.saRenderCockpitTenants = function () {
    const box = document.getElementById('ck-tenants-body');
    if (!box || !cockpitDataCache) return;
    const f = document.getElementById('ck-env-filter')?.value || 'all';
    const list = (cockpitDataCache.tenants || []).filter((t) => {
      if (f === 'all') return true;
      if (f === 'staging') return t.environment === 'staging' || t.environment === 'internal';
      return t.environment === f;
    });
    if (!list.length) {
      box.innerHTML = '<div style="color:var(--text-muted);font-size:13px;">Aucun site dans cette catégorie.</div>';
      return;
    }
    box.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;">' + list.map((t) => {
      const env = envLabels[t.environment] || envLabels.production;
      const l = t.links || {};
      const pingId = 'ck-ping-' + t.tenant_id.replace(/[^a-z0-9_-]/gi, '');
      return `
        <div style="border:1px solid var(--border);border-radius:12px;padding:15px 18px;display:flex;flex-direction:column;gap:10px;background:#FFFFFF;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:15px;color:var(--text-main);">${escapeHtml(t.name)}</strong>
              <span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:${env.bg};color:${env.color};">${env.text}</span>
              <code style="font-size:11.5px;background:#F1F5F9;padding:2px 7px;border-radius:6px;color:#334155;">${escapeHtml(t.tenant_id)}</code>
              <span id="${pingId}" data-ping-url="${escapeHtml(t.wp_url || l.kiosk || '')}" style="font-size:11.5px;color:var(--text-muted);font-variant-numeric:tabular-nums;">${t.wp_url ? escapeHtml(t.wp_url) : 'Sans WordPress lié'}</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button type="button" class="sa-btn sa-btn-secondary sa-btn-sm" data-sa-action="edit-hub-tenant" data-sa-id="${escapeHtml(t.tenant_id)}">Renommer / Domaine</button>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${l.storefront ? `<a href="${escapeHtml(safeUrl(l.storefront))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">Site vitrine</a>` : ''}
            ${l.commander ? `<a href="${escapeHtml(safeUrl(l.commander))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">/commander/</a>` : ''}
            ${l.wp_admin ? `<a href="${escapeHtml(safeUrl(l.wp_admin))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">WP Admin</a>` : ''}
            <a href="${escapeHtml(safeUrl(l.kiosk))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">Borne 32"</a>
            <a href="${escapeHtml(safeUrl(l.pos))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">Caisse POS</a>
            <a href="${escapeHtml(safeUrl(l.kds))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">Cuisine KDS</a>
            <a href="${escapeHtml(safeUrl(l.tv))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">TV 4K</a>
            <a href="${escapeHtml(safeUrl(l.app))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">Table QR</a>
            <a href="${escapeHtml(safeUrl(l.track))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">Suivi Live</a>
            <a href="${escapeHtml(safeUrl(l.driver || ('/driver.html?tenant=' + encodeURIComponent(t.tenant_id))))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">Livreur</a>
          </div>
        </div>
      `;
    }).join('') + '</div>';
  };

  function renderCockpitPlatform() {
    const box = document.getElementById('ck-platform-body');
    if (!box || !cockpitDataCache) return;
    box.innerHTML = '<div style="display:flex;flex-direction:column;gap:8px;">' + (cockpitDataCache.platform_routes || []).map((r) => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border:1px solid var(--border);border-radius:9px;">
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:600;color:var(--text-main);">${escapeHtml(r.name)}</div>
          <div style="font-size:11.5px;color:var(--text-muted);font-family:var(--font-mono);">${escapeHtml(r.path)}</div>
        </div>
        <a href="${escapeHtml(safeUrl(r.url))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">Ouvrir</a>
      </div>
    `).join('') + '</div>';
  }

  function renderCockpitCustomSites() {
    const box = document.getElementById('ck-custom-sites-body');
    if (!box || !cockpitDataCache) return;
    const list = cockpitDataCache.custom_sites || [];
    if (!list.length) {
      box.innerHTML = '<div style="font-size:12.5px;color:var(--text-muted);padding:10px 0;">Ajoutez ici vos panneaux annexes (Coolify, Homarr, Beszel, autres WordPress) pour tout centraliser.</div>';
      return;
    }
    box.innerHTML = '<div style="display:flex;flex-direction:column;gap:8px;">' + list.map((s) => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border:1px solid var(--border);border-radius:9px;">
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:600;color:var(--text-main);">${escapeHtml(s.name)}</div>
          <div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(s.url)}</div>
        </div>
        <div style="display:flex;gap:6px;shrink:0;">
          <a href="${escapeHtml(safeUrl(s.url))}" target="_blank" rel="noopener" class="sa-btn sa-btn-secondary sa-btn-sm">Ouvrir</a>
          <button type="button" class="sa-btn sa-btn-danger sa-btn-sm" data-sa-action="delete-custom-site" data-sa-id="${escapeHtml(s.id)}">Retirer</button>
        </div>
      </div>
    `).join('') + '</div>';
  }

  function renderCockpitCloudflare() {
    const box = document.getElementById('ck-cloudflare-body');
    if (!box || !cockpitDataCache) return;
    box.innerHTML = `
      <table class="sa-table" style="font-size:12.5px;">
        <thead>
          <tr>
            <th>Sous-domaine Cloudflare</th>
            <th>Rôle logique</th>
            <th>Service cible</th>
            <th>Statut</th>
          </tr>
        </thead>
        <tbody>
          ${(cockpitDataCache.cloudflare_blueprint || []).map((b) => `
            <tr>
              <td><code style="font-weight:600;color:var(--text-main);">${escapeHtml(b.subdomain)}</code></td>
              <td>${escapeHtml(b.role)}</td>
              <td><code>${escapeHtml(b.service)}</code></td>
              <td><span class="sa-badge sa-badge-neutral">${escapeHtml(b.status)}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  window.saOpenHubTenantEdit = function (tid) {
    const t = (cockpitDataCache?.tenants || []).find((x) => x.tenant_id === tid);
    if (!t) return;
    document.getElementById('ck-ed-tid').value = t.tenant_id;
    document.getElementById('ck-ed-name').value = t.name || '';
    document.getElementById('ck-ed-env').value = t.environment || 'production';
    document.getElementById('ck-ed-wp').value = t.wp_url || '';
    document.getElementById('ck-ed-domain').value = t.custom_domain || '';
    document.getElementById('ck-edit-tenant-box').style.display = 'block';
  };

  window.saSaveHubTenantEdit = async function () {
    const tid = document.getElementById('ck-ed-tid').value;
    try {
      await apiAdmin('/admin/hub/tenants/' + encodeURIComponent(tid), {
        method: 'PATCH',
        body: JSON.stringify({
          name: document.getElementById('ck-ed-name').value.trim(),
          environment: document.getElementById('ck-ed-env').value,
          wp_url: document.getElementById('ck-ed-wp').value.trim(),
          custom_domain: document.getElementById('ck-ed-domain').value.trim()
        })
      });
      document.getElementById('ck-edit-tenant-box').style.display = 'none';
      showToast('Site mis à jour');
      await window.saLoadCockpit();
      loadTenants();
    } catch (e) { showToast(e.message || 'Erreur mise à jour', true); }
  };

  window.saCreateHubTenant = async function () {
    const btn = document.getElementById('ck-nt-submit');
    if (btn) btn.disabled = true;
    try {
      const name = document.getElementById('ck-nt-name').value.trim();
      const environment = document.getElementById('ck-nt-env').value;
      const wp_url = document.getElementById('ck-nt-wp').value.trim();
      const plan = document.getElementById('ck-nt-plan').value;
      const res = await apiAdmin('/admin/tenants', {
        method: 'POST',
        body: JSON.stringify({ name, plan, wp_url, status: 'active' })
      });
      const tid = res.tenant?.tenant_id;
      if (tid) {
        await apiAdmin('/admin/hub/tenants/' + encodeURIComponent(tid), {
          method: 'PATCH',
          body: JSON.stringify({ environment, wp_url })
        });
      }
      document.getElementById('ck-new-site-form').reset();
      document.getElementById('ck-new-site-box').style.display = 'none';
      showToast('Nouvel environnement créé : ' + (res.tenant?.license_key || tid));
      await window.saLoadCockpit();
      loadTenants();
    } catch (e) { showToast(e.message || 'Erreur création site', true); }
    finally { if (btn) btn.disabled = false; }
  };

  window.saAddCustomSite = async function () {
    try {
      await apiAdmin('/admin/hub/sites', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('ck-cs-name').value.trim(),
          url: document.getElementById('ck-cs-url').value.trim()
        })
      });
      document.getElementById('ck-cs-name').value = '';
      document.getElementById('ck-cs-url').value = '';
      showToast('Site ajouté au Cockpit');
      await window.saLoadCockpit();
    } catch (e) { showToast(e.message || 'Erreur ajout site', true); }
  };

  window.saDeleteCustomSite = async function (id) {
    try {
      await apiAdmin('/admin/hub/sites/' + encodeURIComponent(id), { method: 'DELETE' });
      await window.saLoadCockpit();
    } catch (e) { showToast(e.message || 'Erreur suppression', true); }
  };

  window.saPingAllSites = async function () {
    const btn = document.getElementById('ck-ping-all-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Test en cours...'; }
    try {
      const nodes = Array.from(document.querySelectorAll('[data-ping-url]'));
      await Promise.all(nodes.map(async (el) => {
        const url = el.getAttribute('data-ping-url');
        if (!url) return;
        try {
          const r = await apiAdmin('/admin/hub/ping', { method: 'POST', body: JSON.stringify({ url }) });
          el.innerHTML = r.ok
            ? `<span class="sa-badge sa-badge-active">En ligne ${r.status} · ${r.latency_ms} ms</span>`
            : `<span class="sa-badge sa-badge-suspended">Hors ligne (${r.status || 'timeout'})</span>`;
        } catch (e) {}
      }));
      showToast('Contrôle réseau terminé');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Tester tous les sites'; }
    }
  };

  // Liaison sans attributs HTML inline
  document.getElementById('ck-env-filter')?.addEventListener('change', () => window.saRenderCockpitTenants());
  document.getElementById('ck-new-site-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    window.saCreateHubTenant();
  });
  document.getElementById('ck-edit-tenant-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    window.saSaveHubTenantEdit();
  });
  document.getElementById('ck-custom-site-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    window.saAddCustomSite();
  });
  document.getElementById('sa-create-reseller-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    window.saCreateReseller();
  });

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-sa-tab]');
    if (tabBtn) {
      window.saSwitchMainTab(tabBtn.dataset.saTab);
      return;
    }
    const actEl = e.target.closest('[data-sa-action]');
    if (!actEl) return;
    const act = actEl.dataset.saAction;
    if (act === 'send-test-email') window.saSendTestEmail(actEl);
    else if (act === 'ping-all-sites') window.saPingAllSites();
    else if (act === 'load-cockpit') window.saLoadCockpit();
    else if (act === 'show-new-site-box') { const b = document.getElementById('ck-new-site-box'); if (b) b.style.display = 'block'; }
    else if (act === 'hide-new-site-box') { const b = document.getElementById('ck-new-site-box'); if (b) b.style.display = 'none'; }
    else if (act === 'hide-edit-tenant-box') { const b = document.getElementById('ck-edit-tenant-box'); if (b) b.style.display = 'none'; }
    else if (act === 'load-leads') window.saLoadLeads();
    else if (act === 'load-resellers') window.saLoadResellers();
    else if (act === 'save-pricing') window.saSavePricingCatalog(actEl);
    else if (act === 'load-health') window.saLoadHealthOverview();
    else if (act === 'test-alert') window.saTestWatchdogAlert(actEl);
    else if (act === 'run-backup') window.saRunBackupNow(actEl);
    else if (act === 'convert-lead') window.saConvertLead(actEl.dataset.saId, actEl);
    else if (act === 'approve-reseller') {
      window.saApproveResellerApp(
        actEl.dataset.saId,
        actEl.dataset.saCompany,
        actEl.dataset.saContact,
        actEl.dataset.saEmail,
        actEl.dataset.saPhone,
        actEl
      );
    }
    else if (act === 'toggle-reseller') window.saToggleResellerStatus(actEl.dataset.saId, actEl.dataset.saNext);
    else if (act === 'reset-reseller-pw') window.saResetResellerPw(actEl.dataset.saId);
    else if (act === 'edit-hub-tenant') window.saOpenHubTenantEdit(actEl.dataset.saId);
    else if (act === 'delete-custom-site') window.saDeleteCustomSite(actEl.dataset.saId);
  });

  // Afficher Cockpit Global par défaut à l'ouverture
  window.saSwitchMainTab('cockpit');
  loadTenants();
})();
