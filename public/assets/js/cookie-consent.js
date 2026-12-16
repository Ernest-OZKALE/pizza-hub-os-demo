(function () {
  const CONSENT_KEY = 'ph_cookie_consent_v1';

  function readConsent() {
    try {
      const raw = localStorage.getItem(CONSENT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveConsent(choice) {
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify({
        essential: true,
        analytics: choice === 'accepted',
        choice,
        updated_at: new Date().toISOString()
      }));
    } catch (_) {}
  }

  function removeBanner() {
    const el = document.getElementById('ph-cookie-banner');
    if (el) el.remove();
  }

  function renderBanner() {
    if (document.getElementById('ph-cookie-banner')) return;
    const banner = document.createElement('aside');
    banner.id = 'ph-cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Préférences de cookies');
    banner.style.cssText = [
      'position:fixed',
      'right:16px',
      'bottom:16px',
      'left:auto',
      'width:calc(100vw - 32px)',
      'max-width:390px',
      'z-index:60',
      'background:#FFFFFF',
      'color:#141A17',
      'border:1px solid rgba(20,26,23,0.14)',
      'border-radius:10px',
      'padding:16px 18px',
      'box-shadow:0 18px 40px -16px rgba(20,26,23,0.18)',
      'font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,sans-serif'
    ].join(';');

    banner.innerHTML = [
      '<div style="display:flex;flex-direction:column;gap:12px;">',
      '  <div style="font-size:14px;font-weight:600;color:#141A17;">Préférences cookies</div>',
      '  <p style="margin:0;font-size:13px;line-height:1.5;color:#525C57;">Cookies techniques indispensables au configurateur. Vous pouvez refuser ou accepter la mesure d\'audience. <a href="/cookies" style="color:#141A17;font-weight:500;text-decoration:underline;text-underline-offset:3px;">En savoir plus</a>.</p>',
      '  <div style="display:flex;flex-wrap:wrap;gap:8px;">',
      '    <button type="button" id="ph-cookie-reject" style="flex:1 1 130px;min-height:40px;padding:8px 14px;border-radius:8px;border:1px solid #141A17;background:#FFFFFF;color:#141A17;font-size:13px;font-weight:500;cursor:pointer;">Tout refuser</button>',
      '    <button type="button" id="ph-cookie-accept" style="flex:1 1 130px;min-height:40px;padding:8px 14px;border-radius:8px;border:1px solid #141A17;background:#141A17;color:#FFFFFF;font-size:13px;font-weight:500;cursor:pointer;">Tout accepter</button>',
      '  </div>',
      '</div>'
    ].join('');

    document.body.appendChild(banner);

    document.getElementById('ph-cookie-reject')?.addEventListener('click', () => {
      saveConsent('rejected');
      removeBanner();
    });
    document.getElementById('ph-cookie-accept')?.addEventListener('click', () => {
      saveConsent('accepted');
      removeBanner();
    });
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-open-cookie-settings]');
    if (!trigger) return;
    e.preventDefault();
    renderBanner();
  });

  if (!readConsent()) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', renderBanner);
    } else {
      renderBanner();
    }
  }
})();
