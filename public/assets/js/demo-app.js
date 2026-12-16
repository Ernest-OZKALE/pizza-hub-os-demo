(function () {
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

  const fmtEur = (n) => Number(n || 0).toFixed(2).replace('.', ',') + ' €';

  const STEPS = [
    {
      id: 'kiosk',
      label: 'Borne salle',
      title: 'Prise de commande sur la borne tactile',
      desc: 'Composez un panier sur la borne de droite comme un client en salle. Si vous choisissez le règlement au comptoir, la commande attend la validation caisse avant d\'entrer en cuisine.',
      primary: 'kiosk',
      secondary: 'pos',
      actions: [
        'Choisissez sur place ou à emporter, puis ajoutez un produit et une boisson au panier.',
        'Validez la commande avec paiement au comptoir pour observer la protection contre les commandes abandonnées.',
        'Activez la vue synchronisée sur grand écran pour voir la commande apparaître aussitôt dans la caisse.'
      ]
    },
    {
      id: 'pos',
      label: 'Caisse POS',
      title: 'Encaissement en caisse POS multi-TVA',
      desc: 'Retrouvez les commandes borne en attente, appliquez un règlement mixte (carte bancaire, espèces ou titres-restaurant) et déclenchez l\'envoi immédiat vers la cuisine.',
      primary: 'pos',
      secondary: 'kds',
      actions: [
        'Ouvrez l\'onglet À encaisser pour sélectionner votre commande borne ou créez un ticket au comptoir.',
        'Encaissez en carte bancaire, espèces ou titres-restaurant : la ventilation TVA 5,5 %, 10 % et 20 % est calculée automatiquement.',
        'Explorez aussi le tiroir de caisse, le mode rupture 86 et les rapports X / Z scellés SHA-256.'
      ]
    },
    {
      id: 'kds',
      label: 'Cuisine KDS',
      title: 'Suivi de production sur le KDS trois colonnes',
      desc: 'Chaque ticket payé arrive instantanément en colonne Garniture, passe au Four puis en Prêt. L\'équipe cuisine consulte les fiches recettes et allergènes sans quitter son poste.',
      primary: 'kds',
      secondary: 'pickup',
      actions: [
        'Cliquez sur le ticket reçu pour le faire passer de Garniture vers Four, puis vers Prêt.',
        'Consultez la fiche recette et les 14 allergènes légaux directement depuis la ligne produit.',
        'En vue synchronisée, observez le numéro basculer en temps réel sur l\'écran Retrait salle.'
      ]
    },
    {
      id: 'pickup',
      label: 'Retrait et suivi',
      title: 'Appel salle et suivi mobile du client',
      desc: 'Dès que la cuisine marque une commande prête, l\'écran de retrait appelle le numéro en salle et la page mobile du client passe au statut prêt sans rafraîchissement manuel.',
      primary: 'pickup',
      secondary: 'track',
      actions: [
        'Vérifiez la séparation claire entre les commandes en préparation et les commandes prêtes au comptoir.',
        'Si vous avez créé une commande dans cette session, ouvrez son suivi mobile dédié pour constater l\'état en direct.',
        'Activez la vue synchronisée pour observer côte à côte l\'écran salle et le suivi téléphone.'
      ]
    },
    {
      id: 'tv_table',
      label: 'TV 4K et Table QR',
      title: 'Affichage TV Menu Board 4K et commande à table',
      desc: 'Votre carte WordPress alimente automatiquement vos écrans TV 4K et vos QR codes de table. Un produit passé en rupture en caisse disparaît partout au même instant.',
      primary: 'tv',
      secondary: 'table',
      actions: [
        'Visualisez la rotation dynamique des plats et formules sur le TV Menu Board 4K.',
        'Passez en vue synchronisée ou sélectionnez App Table QR pour tester la commande partagée à la table 4.',
        'Toutes les commandes table rejoignent le même circuit caisse et cuisine sans double saisie.'
      ]
    }
  ];

  const SCREEN_LABELS = {
    kiosk: 'Borne tactile salle',
    pos: 'Caisse POS Pro',
    kds: 'Cuisine KDS 3 colonnes',
    pickup: 'Écran Retrait salle',
    track: 'Suivi commande client',
    tv: 'TV Menu Board 4K',
    table: 'App Table QR (Table 4)',
    driver: 'Application Livreur'
  };

  let bootstrap = null;
  let activeStepIdx = 0;
  let viewMode = 'single';
  let railCollapsed = false;
  let currentPrimaryScreen = 'kiosk';
  let currentSecondaryScreen = 'pos';
  let loadedPrimarySrc = '';
  let loadedSecondarySrc = '';
  let lastTrackedOrder = null;
  const visitedSteps = new Set(['kiosk']);
  const liveEvents = [];
  let socket = null;

  const $ = (id) => document.getElementById(id);

  function getScreenUrl(screenKey) {
    if (!bootstrap || !bootstrap.screens) return '';
    if (screenKey === 'track' && lastTrackedOrder && lastTrackedOrder.id) {
      return `${bootstrap.screens.track}&order=${encodeURIComponent(String(lastTrackedOrder.id))}`;
    }
    return bootstrap.screens[screenKey] || bootstrap.screens.kiosk || '';
  }

  function syncUrlParams() {
    try {
      const step = STEPS[activeStepIdx] || STEPS[0];
      const url = new URL(window.location.href);
      url.searchParams.set('step', step.id);
      if (viewMode === 'split') url.searchParams.set('view', 'split');
      else url.searchParams.delete('view');
      window.history.replaceState({}, '', url.pathname + url.search);
    } catch (e) {}
  }

  function updateProgress() {
    const pct = Math.round(((activeStepIdx + 1) / STEPS.length) * 100);
    const bar = $('demo-progress-bar');
    const fill = $('demo-progress-fill');
    if (bar) bar.setAttribute('aria-valuenow', String(pct));
    if (fill) fill.style.width = `${pct}%`;
    const counter = $('demo-step-counter');
    if (counter) counter.textContent = `Poste ${activeStepIdx + 1} sur ${STEPS.length}`;
  }

  function syncStepTabs() {
    const step = STEPS[activeStepIdx] || STEPS[0];
    document.querySelectorAll('[data-demo-step]').forEach((btn) => {
      const isSelected = btn.dataset.demoStep === step.id;
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });
    const prevBtn = $('demo-prev-btn');
    const nextBtn = $('demo-next-btn');
    if (prevBtn) prevBtn.disabled = activeStepIdx <= 0;
    if (nextBtn) {
      nextBtn.textContent = activeStepIdx >= STEPS.length - 1 ? 'Démarrer l\'essai 14 jours' : 'Poste suivant';
    }
  }

  function renderStepGuide() {
    const step = STEPS[activeStepIdx] || STEPS[0];
    const titleEl = $('demo-step-title');
    const descEl = $('demo-step-desc');
    const actionsEl = $('demo-step-actions');

    if (titleEl) titleEl.textContent = step.title;
    if (descEl) descEl.textContent = step.desc;
    if (actionsEl) {
      actionsEl.innerHTML = step.actions.map((line) => `
        <li class="flex items-start gap-2.5">
          <svg class="mt-0.5 text-[#B91C1C] shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
          <span>${esc(line)}</span>
        </li>
      `).join('');
    }

    const sampleBlock = $('demo-quick-order-block');
    if (sampleBlock) {
      sampleBlock.classList.toggle('hidden', step.id !== 'kiosk' && step.id !== 'pos');
    }
    const pinBox = $('demo-pin-hint-box');
    if (pinBox) {
      const showPin = Boolean(bootstrap?.pin_required && bootstrap?.pin_hint && (step.id === 'pos' || step.id === 'kds'));
      pinBox.classList.toggle('hidden', !showPin);
      if (showPin && $('demo-pin-code')) {
        $('demo-pin-code').textContent = bootstrap.pin_hint;
      }
    }
  }

  function setIframeSrc(slot, screenKey, forceReload) {
    const iframe = $(slot === 'primary' ? 'demo-iframe-primary' : 'demo-iframe-secondary');
    const loader = $(slot === 'primary' ? 'demo-loader-primary' : 'demo-loader-secondary');
    const extLink = $(slot === 'primary' ? 'demo-ext-primary' : 'demo-ext-secondary');
    const select = $(slot === 'primary' ? 'demo-select-primary' : 'demo-select-secondary');

    if (select && select.value !== screenKey) {
      select.value = screenKey;
    }

    const url = getScreenUrl(screenKey);
    if (!url || !iframe) return;

    if (extLink) {
      extLink.href = url;
      extLink.setAttribute('aria-label', `Ouvrir ${SCREEN_LABELS[screenKey] || 'cet écran'} en plein écran`);
    }

    const currentLoaded = slot === 'primary' ? loadedPrimarySrc : loadedSecondarySrc;
    if (!forceReload && currentLoaded === url) {
      return;
    }

    if (loader) loader.classList.remove('is-hidden');
    const finalUrl = forceReload
      ? (url + (url.includes('?') ? '&' : '?') + '_r=' + Date.now())
      : url;

    iframe.title = `${SCREEN_LABELS[screenKey] || 'Écran'} (Pizza Hub OS)`;
    iframe.src = finalUrl;
    if (slot === 'primary') loadedPrimarySrc = url;
    else loadedSecondarySrc = url;
  }

  function applyViewMode(mode) {
    viewMode = mode === 'split' ? 'split' : 'single';
    const grid = $('demo-frames-grid');
    const paneSec = $('demo-pane-secondary');
    const btnSingle = $('demo-view-single');
    const btnSplit = $('demo-view-split');

    if (grid) grid.classList.toggle('is-split', viewMode === 'split');
    if (paneSec) paneSec.classList.toggle('hidden', viewMode !== 'split');

    if (btnSingle) {
      btnSingle.className = viewMode === 'single'
        ? 'px-2.5 py-1.5 rounded-md bg-white text-[#18181B] text-xs font-medium shadow-2xs cursor-pointer'
        : 'px-2.5 py-1.5 rounded-md text-[#52525B] text-xs font-medium cursor-pointer';
    }
    if (btnSplit) {
      btnSplit.className = viewMode === 'split'
        ? 'px-2.5 py-1.5 rounded-md bg-white text-[#18181B] text-xs font-medium shadow-2xs cursor-pointer'
        : 'px-2.5 py-1.5 rounded-md text-[#52525B] text-xs font-medium cursor-pointer';
    }

    if (viewMode === 'split') {
      setIframeSrc('secondary', currentSecondaryScreen, false);
    }
    syncUrlParams();
  }

  function selectStep(stepId) {
    const idx = STEPS.findIndex((s) => s.id === stepId);
    activeStepIdx = idx >= 0 ? idx : 0;
    const step = STEPS[activeStepIdx];
    visitedSteps.add(step.id);

    currentPrimaryScreen = step.primary;
    currentSecondaryScreen = step.secondary;

    syncStepTabs();
    updateProgress();
    renderStepGuide();

    if (bootstrap) {
      setIframeSrc('primary', currentPrimaryScreen, false);
      if (viewMode === 'split') {
        setIframeSrc('secondary', currentSecondaryScreen, false);
      }
    }
    syncUrlParams();
  }

  function updateTrackedOrderCard(order) {
    if (!order || !order.id) return;
    lastTrackedOrder = {
      id: order.id,
      number: String(order.number || order.id),
      total: Number(order.total || 0),
      stage: String(order.kds_stage || order.stage || 'awaiting_payment').toLowerCase()
    };

    const box = $('demo-track-shortcut-box');
    const meta = $('demo-tracked-meta');
    const ext = $('demo-tracked-ext-link');
    if (!box || !meta || !bootstrap) return;

    const stageLabels = {
      awaiting_payment: 'En attente de règlement en caisse',
      prep: 'En préparation (Garniture)',
      oven: 'Au four',
      ready: 'Prête au comptoir',
      completed: 'Remise au client',
      cancelled: 'Annulée'
    };

    const stageLabel = stageLabels[lastTrackedOrder.stage] || lastTrackedOrder.stage;
    meta.textContent = `Commande #${lastTrackedOrder.number} (${fmtEur(lastTrackedOrder.total)}) : ${stageLabel}`;
    if (ext) {
      ext.href = getScreenUrl('track');
    }
    box.classList.remove('hidden');

    if (currentPrimaryScreen === 'track') {
      setIframeSrc('primary', 'track', false);
    }
    if (viewMode === 'split' && currentSecondaryScreen === 'track') {
      setIframeSrc('secondary', 'track', false);
    }
  }

  function pushLiveEvent(text, targetStep) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    liveEvents.unshift({ time: `${hh}:${mm}:${ss}`, text, targetStep });
    if (liveEvents.length > 5) liveEvents.length = 5;
    renderEventFeed();
  }

  function renderEventFeed() {
    const box = $('demo-event-feed');
    if (!box) return;
    if (liveEvents.length === 0) {
      box.innerHTML = `
        <div class="rounded-xl bg-white border hairline p-3 text-[#71717A] leading-relaxed">
          Les commandes passées, encaissées et cuites pendant votre test s'affichent ici en direct.
        </div>
      `;
      return;
    }
    box.innerHTML = liveEvents.map((ev, i) => `
      <div class="rounded-xl bg-white border hairline p-3 space-y-1.5">
        <div class="flex items-center justify-between gap-2 text-[11px] text-[#71717A] tabular-nums">
          <span>${esc(ev.time)}</span>
          ${ev.targetStep ? `<button type="button" data-jump-step="${esc(ev.targetStep)}" class="font-medium text-[#B91C1C] hover:text-[#991B1B] underline cursor-pointer">Voir le poste</button>` : ''}
        </div>
        <div class="text-xs text-[#18181B] leading-snug ${i === 0 ? 'font-medium' : ''}">${esc(ev.text)}</div>
      </div>
    `).join('');
  }

  function connectLiveSocket(tenantId) {
    const syncEl = $('demo-sync-state');
    if (typeof window.io !== 'function') {
      if (syncEl) syncEl.textContent = 'Mode standard';
      return;
    }
    try {
      socket = window.io({ query: { tenant: tenantId, module: 'demo' } });
      socket.on('connect', () => {
        if (syncEl) syncEl.textContent = 'Temps réel actif';
      });
      socket.on('disconnect', () => {
        if (syncEl) syncEl.textContent = 'Reconnexion...';
      });
      socket.on('order:awaiting_payment', (ord) => {
        if (!ord || !ord.id) return;
        updateTrackedOrderCard({ ...ord, kds_stage: 'awaiting_payment' });
        pushLiveEvent(`Commande #${ord.number || ord.id} reçue de la borne : à encaisser sur la caisse POS.`, 'pos');
      });
      socket.on('order:paid', (ord) => {
        if (!ord || !ord.id) return;
        updateTrackedOrderCard({ ...ord, kds_stage: ord.kds_stage || 'prep' });
        pushLiveEvent(`Commande #${ord.number || ord.id} encaissée et transmise en cuisine KDS.`, 'kds');
      });
      socket.on('kds_stage_changed', (payload) => {
        if (!payload || !payload.id) return;
        const st = String(payload.stage || '').toLowerCase();
        if (lastTrackedOrder && Number(lastTrackedOrder.id) === Number(payload.id)) {
          updateTrackedOrderCard({ ...lastTrackedOrder, kds_stage: st });
        }
        const map = {
          prep: { msg: `Ticket #${payload.id} en colonne Garniture.`, step: 'kds' },
          oven: { msg: `Ticket #${payload.id} passé au Four.`, step: 'kds' },
          ready: { msg: `Ticket #${payload.id} prêt au comptoir (écran Retrait mis à jour).`, step: 'pickup' },
          completed: { msg: `Ticket #${payload.id} remis au client.`, step: 'pickup' }
        };
        if (map[st]) pushLiveEvent(map[st].msg, map[st].step);
      });
      socket.on('order:cancelled', (payload) => {
        if (!payload) return;
        pushLiveEvent(`Commande #${payload.number || payload.id || ''} annulée avec motif tracé.`, 'pos');
      });
    } catch (e) {
      if (syncEl) syncEl.textContent = 'Mode standard';
    }
  }

  async function sendQuickSampleOrder() {
    const btn = $('demo-send-sample-btn');
    const fb = $('demo-sample-feedback');
    if (!bootstrap || !btn || !fb) return;

    const samples = Array.isArray(bootstrap.quick_sample_items) ? bootstrap.quick_sample_items : [];
    if (samples.length === 0) {
      fb.className = 'rounded-xl p-3 text-xs bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]';
      fb.textContent = 'Aucun produit disponible dans le catalogue démo. Utilisez directement la borne à droite.';
      fb.classList.remove('hidden');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Envoi de la commande borne...';
    fb.classList.add('hidden');

    try {
      const picked = samples.slice(0, 2);
      const lineItems = picked.map((p) => ({
        product_id: p.id,
        name: p.name,
        quantity: 1
      }));
      const res = await fetch(`/api/orders?tenant=${encodeURIComponent(bootstrap.tenant_id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'kiosk',
          service_mode: 'Sur place',
          payment_method: 'cod',
          payment_method_title: 'Paiement au comptoir (Démo guidée)',
          billing: { first_name: 'Client Démo', last_name: '[SUR PLACE]' },
          line_items: lineItems
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de créer la commande de démonstration.');
      }

      const ordNum = data.number || data.id;
      const ordTotal = fmtEur(data.total);
      updateTrackedOrderCard({
        id: data.id,
        number: ordNum,
        total: data.total,
        kds_stage: data.kds_stage || 'awaiting_payment'
      });

      fb.className = 'rounded-xl p-3 text-xs bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0] space-y-2';
      fb.innerHTML = `
        <div>Commande <strong>#${esc(ordNum)}</strong> (${esc(ordTotal)}) créée en attente de règlement.</div>
        <button type="button" data-jump-step="pos" class="px-3 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-medium cursor-pointer">Ouvrir la caisse POS pour l'encaisser</button>
      `;
      fb.classList.remove('hidden');
    } catch (err) {
      fb.className = 'rounded-xl p-3 text-xs bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]';
      fb.textContent = err.message || 'Erreur réseau lors de la création de la commande.';
      fb.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Créer une commande borne de test';
    }
  }

  async function initBootstrap() {
    const errBanner = $('demo-error-banner');
    const errText = $('demo-error-text');
    if (errBanner) errBanner.classList.add('hidden');

    try {
      const res = await fetch('/api/saas/demo-bootstrap');
      const data = await res.json();
      if (!res.ok || !data.tenant_id) {
        throw new Error(data.error || 'Bac à sable de démonstration indisponible.');
      }
      bootstrap = data;

      const labelEl = $('demo-tenant-label');
      if (labelEl) {
        labelEl.textContent = data.restaurant_name || 'Bac à sable officiel';
      }

      if (Array.isArray(data.recent_orders) && data.recent_orders.length > 0) {
        updateTrackedOrderCard(data.recent_orders[0]);
      }

      const params = new URLSearchParams(window.location.search);
      const requestedStep = String(params.get('step') || 'kiosk').toLowerCase();
      const stepAlias = {
        borne: 'kiosk',
        kiosk: 'kiosk',
        pos: 'pos',
        caisse: 'pos',
        kds: 'kds',
        cuisine: 'kds',
        pickup: 'pickup',
        retrait: 'pickup',
        suivi: 'pickup',
        track: 'pickup',
        tv: 'tv_table',
        table: 'tv_table',
        tv_table: 'tv_table'
      };
      const initialStep = stepAlias[requestedStep] || 'kiosk';
      const requestedView = String(params.get('view') || '').toLowerCase();

      selectStep(initialStep);
      if (requestedView === 'split' && window.innerWidth >= 1024) {
        applyViewMode('split');
      } else {
        applyViewMode('single');
      }

      connectLiveSocket(data.tenant_id);
    } catch (err) {
      if (errText) errText.textContent = err.message || 'Impossible de joindre le serveur de démonstration.';
      if (errBanner) errBanner.classList.remove('hidden');
      const loaderP = $('demo-loader-primary');
      if (loaderP) loaderP.classList.add('is-hidden');
    }
  }

  // Liaison des événements sans attributs inline (CSP stricte)
  document.querySelectorAll('[data-demo-step]').forEach((btn) => {
    btn.addEventListener('click', () => selectStep(btn.dataset.demoStep));
  });

  $('demo-prev-btn')?.addEventListener('click', () => {
    if (activeStepIdx > 0) selectStep(STEPS[activeStepIdx - 1].id);
  });

  $('demo-next-btn')?.addEventListener('click', () => {
    if (activeStepIdx < STEPS.length - 1) {
      selectStep(STEPS[activeStepIdx + 1].id);
    } else {
      window.location.href = '/#demo';
    }
  });

  $('demo-view-single')?.addEventListener('click', () => applyViewMode('single'));
  $('demo-view-split')?.addEventListener('click', () => applyViewMode('split'));

  $('demo-toggle-rail')?.addEventListener('click', () => {
    railCollapsed = !railCollapsed;
    const rail = $('demo-guide-rail');
    const btn = $('demo-toggle-rail');
    const deskLabel = $('demo-toggle-rail-desktop');
    const mobLabel = $('demo-toggle-rail-mobile');
    if (rail) rail.classList.toggle('is-collapsed', railCollapsed);
    if (btn) {
      btn.setAttribute('aria-expanded', railCollapsed ? 'false' : 'true');
    }
    if (deskLabel) deskLabel.textContent = railCollapsed ? 'Afficher le guide' : 'Masquer le guide';
    if (mobLabel) mobLabel.textContent = railCollapsed ? 'Afficher' : 'Guide';
  });

  $('demo-select-primary')?.addEventListener('change', (e) => {
    currentPrimaryScreen = e.target.value;
    setIframeSrc('primary', currentPrimaryScreen, false);
  });

  $('demo-select-secondary')?.addEventListener('change', (e) => {
    currentSecondaryScreen = e.target.value;
    setIframeSrc('secondary', currentSecondaryScreen, false);
  });

  $('demo-reload-primary')?.addEventListener('click', () => {
    setIframeSrc('primary', currentPrimaryScreen, true);
  });

  $('demo-reload-secondary')?.addEventListener('click', () => {
    setIframeSrc('secondary', currentSecondaryScreen, true);
  });

  $('demo-iframe-primary')?.addEventListener('load', () => {
    $('demo-loader-primary')?.classList.add('is-hidden');
  });

  $('demo-iframe-secondary')?.addEventListener('load', () => {
    $('demo-loader-secondary')?.classList.add('is-hidden');
  });

  $('demo-send-sample-btn')?.addEventListener('click', () => {
    sendQuickSampleOrder();
  });

  $('demo-retry-btn')?.addEventListener('click', () => {
    initBootstrap();
  });

  $('demo-open-tracked-in-pane')?.addEventListener('click', () => {
    if (viewMode === 'split') {
      currentSecondaryScreen = 'track';
      setIframeSrc('secondary', 'track', true);
    } else {
      currentPrimaryScreen = 'track';
      setIframeSrc('primary', 'track', true);
    }
  });

  document.addEventListener('click', (e) => {
    const jump = e.target.closest('[data-jump-step]');
    if (!jump) return;
    const stepId = jump.dataset.jumpStep;
    if (stepId) selectStep(stepId);
  });

  initBootstrap();
})();
