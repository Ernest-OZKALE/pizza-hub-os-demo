(function () {
  // 1. Indicateur réseau hors-ligne
  (function initOfflineIndicator() {
    const banner = document.getElementById('network-offline-banner');
    if (!banner) return;
    const sync = () => banner.classList.toggle('hidden', navigator.onLine !== false);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    sync();
  })();

  // 2. Menu mobile accessible
  (function initMobileMenu() {
    const btn = document.getElementById('mobile-menu-btn');
    const menu = document.getElementById('mobile-menu');
    if (!btn || !menu) return;
    const closeMenu = () => {
      menu.classList.add('hidden');
      btn.setAttribute('aria-expanded', 'false');
    };
    btn.addEventListener('click', () => {
      const opening = menu.classList.contains('hidden');
      menu.classList.toggle('hidden', !opening);
      btn.setAttribute('aria-expanded', opening ? 'true' : 'false');
    });
    menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.classList.contains('hidden')) {
        closeMenu();
        btn.focus();
      }
    });
  })();

  // 3. Simulateur pédagogique honnête (taux de migration prudent + frais bancaires + coût mensuel)
  (function initHonestSimulator() {
    const ordersEl = document.getElementById('sim-orders');
    const basketEl = document.getElementById('sim-basket');
    const migrationEl = document.getElementById('sim-migration');
    const costBtns = document.querySelectorAll('.sim-cost-btn[data-sim-cost]');
    if (!ordersEl || !basketEl || !migrationEl) return;

    let monthlyCostHt = 89;
    const fmtIntEur = (n) => Math.round(n).toLocaleString('fr-FR') + ' €';
    const fmtSignedEur = (n) => (n >= 0 ? '+' : '-') + Math.round(Math.abs(n)).toLocaleString('fr-FR') + ' €';

    function recalc() {
      const weeklyOrders = Math.max(0, Number(ordersEl.value) || 0);
      const basket = Math.max(0, Number(basketEl.value) || 0);
      const migrationRate = Math.max(0, Math.min(100, Number(migrationEl.value) || 35)) / 100;

      const monthlyOrders = weeklyOrders * 4.33;
      const migratedOrders = monthlyOrders * migrationRate;
      const migratedRev = migratedOrders * basket;
      const grossSaved = migratedRev * 0.30;
      const paymentFees = migratedRev * 0.018 + migratedOrders * 0.25;
      const netMonth = grossSaved - paymentFees - monthlyCostHt;
      const netYear = netMonth * 12;

      const setTxt = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v;
      };

      setTxt('sim-orders-val', String(weeklyOrders));
      setTxt('sim-basket-val', basket + ' €');
      setTxt('sim-migration-val', Math.round(migrationRate * 100) + ' %');
      setTxt('sim-migrated-rev', fmtIntEur(migratedRev));
      setTxt('sim-gross-saved', '+' + fmtIntEur(grossSaved));
      setTxt('sim-pay-fees', '-' + fmtIntEur(paymentFees));
      setTxt('sim-monthly-cost', '-' + fmtIntEur(monthlyCostHt));
      setTxt('sim-net-month', fmtSignedEur(netMonth) + ' / mois');
      setTxt('sim-net-year', 'soit ' + fmtSignedEur(netYear) + ' sur 12 mois selon ces hypothèses');
    }

    ordersEl.addEventListener('input', recalc);
    basketEl.addEventListener('input', recalc);
    migrationEl.addEventListener('input', recalc);
    costBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        monthlyCostHt = Number(btn.dataset.simCost) || 89;
        costBtns.forEach((b) => {
          const active = Number(b.dataset.simCost) === monthlyCostHt;
          b.className = active
            ? 'sim-cost-btn min-h-[38px] px-3.5 rounded-lg border border-[#181614] bg-[#181614] text-[13px] font-medium text-white cursor-pointer'
            : 'sim-cost-btn min-h-[38px] px-3.5 rounded-lg line-all bg-white text-[13px] font-medium text-[#54504B] cursor-pointer';
        });
        recalc();
      });
    });

    recalc();
  })();
})();
