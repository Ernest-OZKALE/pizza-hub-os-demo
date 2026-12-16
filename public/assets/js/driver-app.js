(function () {
  const params = new URLSearchParams(window.location.search);
  const tenantId = (params.get('tenant') || 'default').trim() || 'default';
  document.getElementById('drv-tenant-sub').textContent = 'Établissement : ' + tenantId;

  const NAME_STORE = 'ph_drv_name_' + tenantId;
  let drvName = localStorage.getItem(NAME_STORE) || '';
  let authenticated = false;
  let filterMode = 'active';
  let missions = [];

  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeHttpUrl = (u) => {
    const s = String(u || '').trim();
    return /^https?:\/\//i.test(s) ? s : '';
  };
  const fmtEur = (n) => Number(n || 0).toFixed(2).replace('.', ',') + ' €';

  if (drvName) {
    const nameEl = document.getElementById('drv-name');
    if (nameEl) nameEl.value = drvName;
  }

  function showLoggedIn() {
    authenticated = true;
    document.getElementById('drv-auth-card').classList.add('hidden');
    document.getElementById('drv-list-wrap').classList.remove('hidden');
    document.getElementById('drv-logout-btn').classList.remove('hidden');
  }

  function showLoggedOut() {
    authenticated = false;
    document.getElementById('drv-auth-card').classList.remove('hidden');
    document.getElementById('drv-list-wrap').classList.add('hidden');
    document.getElementById('drv-logout-btn').classList.add('hidden');
  }

  window.setDrvFilter = function (f) {
    filterMode = f;
    document.querySelectorAll('.drv-f-btn').forEach((b) => {
      b.className = b.dataset.f === f
        ? 'drv-f-btn flex-1 py-2 rounded-xl bg-[#1C1917] text-white text-xs font-medium cursor-pointer'
        : 'drv-f-btn flex-1 py-2 rounded-xl bg-[#F4F4F5] text-[#44403C] text-xs font-medium cursor-pointer';
    });
    renderMissions();
  };

  function renderMissions() {
    const box = document.getElementById('drv-missions-list');
    const list = missions.filter((m) => filterMode === 'delivered' ? m.status === 'delivered' : (m.status === 'assigned' || m.status === 'picked_up'));
    if (!list.length) {
      box.innerHTML = '<div class="bg-white border warm-border rounded-2xl p-6 text-center text-sm text-[#78716C]">Aucune course dans cette vue.</div>';
      return;
    }
    const sourceLabels = { ubereats: 'Uber Eats', deliveroo: 'Deliveroo', justeat: 'Just Eat', hubrise: 'Plateforme', direct: 'Site direct' };
    box.innerHTML = list.map((m) => `
      <article class="bg-white border warm-border rounded-2xl p-5 space-y-3.5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-display text-base text-[#1C1917]">Commande #${esc(m.order_id || m.id.slice(-4))}</span>
              <span class="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#F4F4F5] text-[#44403C]">${esc(sourceLabels[m.source_channel] || 'Direct')}</span>
            </div>
            <div class="text-sm font-medium text-[#1C1917] mt-1">${esc(m.customer_name)}</div>
            <div class="text-xs text-[#57534E] mt-0.5">${esc(m.address || 'Adresse non renseignée')}</div>
            ${m.note ? `<div class="text-xs text-[#B91C1C] mt-1">Note : ${esc(m.note)}</div>` : ''}
          </div>
          <div class="text-right tabular-nums shrink-0">
            <div class="font-display text-base text-[#1C1917]">${fmtEur(m.total_ttc)}</div>
            <div class="text-[11px] text-[#78716C]">${m.payment_status === 'paid' ? 'Payée' : 'À encaisser'}</div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2 pt-2 border-t warm-border">
          ${safeHttpUrl(m.maps_url) ? `<a href="${esc(safeHttpUrl(m.maps_url))}" target="_blank" rel="noopener" class="btn-tap py-2.5 rounded-xl bg-[#F7F7F8] border warm-border text-xs font-medium text-center text-[#1C1917]">Itinéraire GPS</a>` : '<span></span>'}
          ${m.customer_phone ? `<a href="tel:${esc(m.customer_phone.replace(/[^\d+]/g, ''))}" class="btn-tap py-2.5 rounded-xl bg-[#F7F7F8] border warm-border text-xs font-medium text-center text-[#1C1917]">Appeler</a>` : '<span></span>'}
        </div>

        ${m.status === 'assigned' ? `<button type="button" data-drv-mission-id="${esc(m.id)}" data-drv-next-status="picked_up" class="w-full py-3 rounded-xl bg-[#1C1917] text-white text-xs font-medium cursor-pointer">Prendre en charge</button>` : ''}
        ${m.status === 'picked_up' ? `<button type="button" data-drv-mission-id="${esc(m.id)}" data-drv-next-status="delivered" class="w-full py-3 rounded-xl bg-[#B91C1C] text-white text-xs font-medium cursor-pointer">Confirmer la livraison</button>` : ''}
      </article>
    `).join('');
  }

  window.loadDriverMissions = async function () {
    if (!authenticated) return;
    const res = await fetch('/api/driver/missions?tenant=' + encodeURIComponent(tenantId), {
      credentials: 'same-origin'
    });
    if (res.status === 401 || res.status === 403) {
      showLoggedOut();
      return;
    }
    const data = await res.json();
    missions = Array.isArray(data.missions) ? data.missions : [];
    renderMissions();
  };

  window.advanceMission = async function (id, nextStatus) {
    const res = await fetch('/api/driver/missions/' + encodeURIComponent(id) + '?tenant=' + encodeURIComponent(tenantId), {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus, driver_name: drvName || 'Livreur' })
    });
    if (res.status === 401 || res.status === 403) {
      showLoggedOut();
      return;
    }
    await window.loadDriverMissions();
  };

  window.connectDriver = async function () {
    const err = document.getElementById('drv-auth-err');
    const btn = document.getElementById('drv-submit-btn');
    err.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Connexion...';
    try {
      drvName = document.getElementById('drv-name').value.trim() || 'Livreur';
      const code = document.getElementById('drv-code').value.trim();
      const res = await fetch('/api/driver/login?tenant=' + encodeURIComponent(tenantId), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driver_name: drvName, code })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.authenticated) {
        throw new Error(data.error || 'Code refusé.');
      }
      localStorage.setItem(NAME_STORE, drvName);
      document.getElementById('drv-code').value = '';
      showLoggedIn();
      await window.loadDriverMissions();
    } catch (ex) {
      err.textContent = ex.message || 'Connexion refusée.';
      err.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Accéder à mes courses';
    }
  };

  window.connectDriverDemo = async function () {
    const err = document.getElementById('drv-auth-err');
    err.classList.add('hidden');
    drvName = (document.getElementById('drv-name')?.value || '').trim() || 'Livreur Démo';
    const res = await fetch('/api/driver/login?tenant=' + encodeURIComponent(tenantId), {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ driver_name: drvName, demo_mode: true })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.authenticated) {
      localStorage.setItem(NAME_STORE, drvName);
      showLoggedIn();
      await window.loadDriverMissions();
    } else {
      err.textContent = data.error || 'Mode démo non autorisé sur cet établissement.';
      err.classList.remove('hidden');
    }
  };

  window.logoutDriver = async function () {
    await fetch('/api/driver/logout?tenant=' + encodeURIComponent(tenantId), {
      method: 'POST',
      credentials: 'same-origin'
    }).catch(() => {});
    showLoggedOut();
  };

  document.getElementById('drv-refresh-btn')?.addEventListener('click', () => window.loadDriverMissions());
  document.getElementById('drv-logout-btn')?.addEventListener('click', () => window.logoutDriver());
  document.getElementById('drv-login-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    window.connectDriver();
  });
  document.getElementById('drv-demo-btn')?.addEventListener('click', () => window.connectDriverDemo());
  document.querySelectorAll('.drv-f-btn').forEach((btn) => {
    btn.addEventListener('click', () => window.setDrvFilter(btn.dataset.f || 'active'));
  });
  document.getElementById('drv-missions-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-drv-mission-id]');
    if (!btn) return;
    window.advanceMission(btn.dataset.drvMissionId, btn.dataset.drvNextStatus);
  });

  async function bootDriver() {
    const pairTok = (params.get('pair') || '').trim();
    if (pairTok) {
      const pRes = await fetch('/api/driver/login?tenant=' + encodeURIComponent(tenantId), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pair_token: pairTok, driver_name: drvName || 'Livreur' })
      });
      params.delete('pair');
      const cleanQs = params.toString();
      window.history.replaceState({}, '', window.location.pathname + (cleanQs ? '?' + cleanQs : ''));
      if (pRes.ok) {
        showLoggedIn();
        await window.loadDriverMissions();
        return;
      }
    }
    try {
      const res = await fetch('/api/driver/session?tenant=' + encodeURIComponent(tenantId), { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (data.tenant_name) {
        document.getElementById('drv-tenant-sub').textContent = data.tenant_name + ' (' + tenantId + ')';
      }
      if (data.is_demo) {
        document.getElementById('drv-demo-box').classList.remove('hidden');
      }
      if (data.authenticated) {
        if (data.driver_name) drvName = data.driver_name;
        showLoggedIn();
        await window.loadDriverMissions();
      }
    } catch (e) {}
  }

  bootDriver();
  setInterval(() => { if (authenticated) window.loadDriverMissions(); }, 15000);
})();
