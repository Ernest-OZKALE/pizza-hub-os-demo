(function () {
  window.selectGuideRole = function (role, updateUrl) {
    const active = role === 'revendeur' ? 'revendeur' : 'restaurateur';
    const pRest = document.getElementById('panel-restaurateur');
    const pRev = document.getElementById('panel-revendeur');
    const tRest = document.getElementById('tab-restaurateur');
    const tRev = document.getElementById('tab-revendeur');

    if (pRest) pRest.classList.toggle('hidden', active !== 'restaurateur');
    if (pRev) pRev.classList.toggle('hidden', active !== 'revendeur');
    if (tRest) tRest.setAttribute('aria-selected', String(active === 'restaurateur'));
    if (tRev) tRev.setAttribute('aria-selected', String(active === 'revendeur'));

    if (updateUrl) {
      try {
        const u = new URL(window.location.href);
        u.searchParams.set('role', active);
        if (active === 'revendeur') u.searchParams.delete('app');
        window.history.replaceState({}, '', u.toString());
      } catch (e) {}
    }
  };

  window.filterRestaurateurTopic = function (topic) {
    const valid = ['all', 'web', 'kiosk', 'pos', 'kds', 'tv-table'];
    const target = valid.includes(topic) ? topic : 'all';

    document.querySelectorAll('#panel-restaurateur section[data-rtopic]').forEach((sec) => {
      const secTopic = sec.dataset.rtopic;
      const hasChildMatch = Boolean(sec.querySelector('[data-rtopic="' + target + '"]'));
      sec.style.display = (target === 'all' || secTopic === target || hasChildMatch) ? '' : 'none';
    });

    document.querySelectorAll('.topic-pill').forEach((btn) => {
      const on = btn.dataset.rfilter === target;
      btn.className = on
        ? 'topic-pill px-3.5 py-2 rounded-lg bg-[#18181B] text-white text-xs font-medium cursor-pointer'
        : 'topic-pill px-3.5 py-2 rounded-lg bg-[#F4F4F5] text-[#3F3F46] hover:text-[#18181B] text-xs font-medium cursor-pointer';
    });

    try {
      const u = new URL(window.location.href);
      if (target === 'all') u.searchParams.delete('app');
      else u.searchParams.set('app', target);
      window.history.replaceState({}, '', u.toString());
    } catch (e) {}
  };

  const STORAGE_KEY = 'ph_guides_restaurateur_v10_1';
  let state = {};
  try { state = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (e) {}
  const cbs = Array.from(document.querySelectorAll('.guide-cb'));
  function refreshProgress() {
    const done = cbs.filter((c) => c.checked).length;
    const pct = cbs.length ? Math.round((done / cbs.length) * 100) : 0;
    const txt = document.getElementById('guide-progress-txt');
    const bar = document.getElementById('guide-progress-bar');
    if (txt) txt.textContent = done + ' / ' + cbs.length;
    if (bar) bar.style.width = pct + '%';
  }
  cbs.forEach((cb) => {
    cb.checked = Boolean(state[cb.dataset.step]);
    cb.addEventListener('change', () => {
      state[cb.dataset.step] = cb.checked;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
      refreshProgress();
    });
  });

  window.submitGuidesPartnerForm = async function () {
    const fb = document.getElementById('gp-feedback');
    const btn = document.getElementById('gp-submit-btn');
    fb.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Envoi de votre demande...';
    try {
      const res = await fetch('/api/saas/partners/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: document.getElementById('gp-company').value.trim(),
          contact_name: document.getElementById('gp-name').value.trim(),
          email: document.getElementById('gp-email').value.trim(),
          phone: document.getElementById('gp-phone').value.trim(),
          profile: document.getElementById('gp-profile').value,
          estimated_clients: document.getElementById('gp-volume').value,
          message: document.getElementById('gp-message').value.trim(),
          source: 'guides-page'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Impossible d\'enregistrer votre demande pour le moment.');
      fb.className = 'rounded-xl p-3.5 text-xs font-medium bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0]';
      fb.textContent = data.message || 'Votre demande revendeur a bien été enregistrée. Nous vous recontactons sous 24h ouvrées.';
      fb.classList.remove('hidden');
      document.getElementById('guides-partner-form').reset();
    } catch (e) {
      fb.className = 'rounded-xl p-3.5 text-xs font-medium bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]';
      fb.textContent = e.message;
      fb.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Envoyer ma demande revendeur';
    }
  };

  document.querySelectorAll('[data-guide-role]').forEach((btn) => {
    btn.addEventListener('click', () => window.selectGuideRole(btn.dataset.guideRole, true));
  });
  document.querySelectorAll('.topic-pill[data-rfilter]').forEach((btn) => {
    btn.addEventListener('click', () => window.filterRestaurateurTopic(btn.dataset.rfilter));
  });
  document.getElementById('guides-partner-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    window.submitGuidesPartnerForm();
  });

  const params = new URLSearchParams(window.location.search);
  const initRole = params.get('role') === 'revendeur' ? 'revendeur' : 'restaurateur';
  const initApp = params.get('app') || 'all';
  window.selectGuideRole(initRole, false);
  if (initRole === 'restaurateur') {
    window.filterRestaurateurTopic(initApp);
  }
  refreshProgress();
})();
