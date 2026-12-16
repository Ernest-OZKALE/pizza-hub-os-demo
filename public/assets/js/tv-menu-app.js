(function () {
  const socket = io({ transports: ['websocket', 'polling'] });
  window.__phSocket = socket;
  if (window.pizzaHubBindBrandingSocket) window.pizzaHubBindBrandingSocket(socket);

  const urlParams = new URLSearchParams(window.location.search);
  const customTvTitle = (urlParams.get('title') || '').trim();
  const customTvCats = (urlParams.get('cats') || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const customTvRotateOff = urlParams.get('rotate') === '0';

  if (customTvTitle) {
    document.title = customTvTitle + ' — TV Menu';
  }

  let ROTATE_MS = 12000;
  let catalog = [];
  let spotlights = [];
  let currentSlideIdx = 0; // 0 = Board, 1..N = Spotlights
  let rotateTimer = null;

  const __dec = document.createElement('textarea');
  const dec = s => { __dec.innerHTML = String(s || ''); return __dec.value; };
  const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const fmt = n => Number(n || 0).toFixed(2).replace('.', ',') + ' €';

  function tickClock() {
    const el = document.getElementById('tv-clock');
    if (el) el.textContent = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  tickClock();
  setInterval(tickClock, 5000);

  function renderLineItem(p, compact) {
    const oos = p.stock_status === 'outofstock';
    const desc = dec(p.short_description || '').replace(/<[^>]+>/g, '').trim();
    return `
      <div class="flex items-baseline justify-between gap-3 ${oos ? 'tv-item-oos' : ''}">
        <div class="min-w-0 flex-1">
          <div class="tv-item-name font-display ${compact ? 'text-base xl:text-lg' : 'text-xl xl:text-2xl'} font-extrabold leading-tight truncate text-white">
            ${esc(p.name)}
            ${oos ? '<span class="ml-2 px-2 py-0.5 rounded bg-white/15 text-white/80 text-[10px] font-black uppercase align-middle">Épuisé</span>' : ''}
          </div>
          ${(!compact && desc) ? `<div class="tv-item-desc text-xs xl:text-sm text-white/55 truncate mt-0.5">${esc(desc)}</div>` : ''}
        </div>
        <span class="tv-item-price font-display ${compact ? 'text-base xl:text-lg' : 'text-xl xl:text-2xl'} font-black text-[#FDE047] shrink-0">${fmt(p.price)}</span>
      </div>
    `;
  }

  function pickByCat(slugs, limit) {
    const list = Array.isArray(slugs) ? slugs : [slugs];
    const pool = catalog.filter(p => (p.categories || []).some(c => list.includes(c.slug)));
    const sorted = window.PHMerchandising ? window.PHMerchandising.sortProductsByPopularity(pool) : pool;
    return sorted.slice(0, limit);
  }

  function getProductImg(p) {
    if (p && Array.isArray(p.images) && p.images[0] && p.images[0].src) return p.images[0].src;
    if (p && typeof p.image === 'string' && p.image.trim()) return p.image.trim();
    return '';
  }

  function populateSpotlightCard(p, rankIdx) {
    if (!p) return;
    const imgEl = document.getElementById('tv-spot-img');
    if (imgEl) imgEl.src = getProductImg(p);
    const titleEl = document.getElementById('tv-spot-title');
    if (titleEl) titleEl.textContent = p.name;
    const descEl = document.getElementById('tv-spot-desc');
    if (descEl) descEl.textContent = dec(p.short_description || '').replace(/<[^>]+>/g, '').trim() || 'Préparé minute avec des ingrédients frais du jour.';
    const priceEl = document.getElementById('tv-spot-price');
    if (priceEl) priceEl.textContent = fmt(p.price);
    const badgeEl = document.getElementById('tv-spot-badge');
    if (badgeEl) badgeEl.textContent = rankIdx === 0 ? '🏆 N°1 DES VENTES' : '🔥 SÉLECTION DU CHEF';
    const catName = (p.categories && p.categories[0] && p.categories[0].name) ? p.categories[0].name : 'SIGNATURE';
    const catEl = document.getElementById('tv-spot-cat');
    if (catEl) catEl.textContent = catName.toUpperCase();
  }

  function renderBoard() {
    const ctx = window.PHMerchandising ? window.PHMerchandising.getMealContext() : { badge: 'LA CARTE' };
    const ctxEl = document.getElementById('tv-context-pill');
    if (ctxEl) ctxEl.textContent = customTvTitle || ctx.badge;

    const is720p = window.innerHeight <= 780;

    if (customTvCats.length > 0) {
      const boardEl = document.getElementById('tv-slide-board');
      if (boardEl) {
        const grouped = [];
        customTvCats.forEach(slug => {
          const items = pickByCat([slug], is720p ? 10 : 14);
          if (items.length > 0) {
            const matchedCat = (items[0].categories || []).find(c => String(c.slug || '').toLowerCase() === slug);
            grouped.push({
              slug,
              name: matchedCat && matchedCat.name ? matchedCat.name : slug.replace(/-/g, ' '),
              items
            });
          }
        });

        const cols = grouped.length <= 1 ? 1 : (grouped.length === 2 ? 2 : 3);
        boardEl.className = 'tv-slide is-active p-6 xl:p-8 grid gap-6';
        boardEl.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;

        if (grouped.length === 0) {
          boardEl.innerHTML = '<div class="rounded-3xl bg-[#14141C] border border-white/10 p-8 flex items-center justify-center text-white/70 font-display text-2xl font-bold">Aucun produit actif dans les catégories sélectionnées pour cet écran TV.</div>';
        } else {
          boardEl.innerHTML = grouped.map(g => `
            <section class="rounded-3xl bg-[#14141C] border border-white/10 p-5 xl:p-6 flex flex-col min-h-0">
              <div class="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-white/10 shrink-0">
                <h2 class="font-display text-2xl xl:text-3xl font-black uppercase tracking-tight text-white truncate">${esc(g.name)}</h2>
                <span class="text-xs font-bold uppercase tracking-wider text-white/50 shrink-0">${g.items.length} plats</span>
              </div>
              <div class="space-y-3 overflow-hidden flex-1">
                ${g.items.map(p => renderLineItem(p, is720p || g.items.length > 8)).join('')}
              </div>
            </section>
          `).join('');
        }
      }

      const filteredPool = catalog.filter(p => (p.categories || []).some(c => customTvCats.includes(String(c.slug || '').toLowerCase())));
      spotlights = (window.PHMerchandising ? window.PHMerchandising.getFeaturedHomeProducts(filteredPool, 8) : filteredPool)
        .filter(p => p.stock_status !== 'outofstock' && Boolean(getProductImg(p)))
        .slice(0, 3);
      if (spotlights.length === 0) {
        spotlights = filteredPool.filter(p => p.stock_status !== 'outofstock').slice(0, 3);
      }
      if (spotlights[0]) {
        populateSpotlightCard(spotlights[0], 0);
      }
      renderSlideIndicators();
      return;
    }

    document.getElementById('tv-col-menus').innerHTML = pickByCat(['menus-box', 'formules'], is720p ? 4 : 6).map(p => renderLineItem(p, is720p)).join('');
    document.getElementById('tv-col-sides').innerHTML = pickByCat(['sides-entrees', 'sides-tapas'], is720p ? 4 : 5).map(p => renderLineItem(p, true)).join('');
    document.getElementById('tv-col-pizzas').innerHTML = pickByCat(['pizzas'], is720p ? 9 : 10).map(p => renderLineItem(p, is720p)).join('');
    document.getElementById('tv-col-burgers').innerHTML = pickByCat(['burgers-smash', 'burgers'], is720p ? 4 : 6).map(p => renderLineItem(p, is720p)).join('');
    document.getElementById('tv-col-desserts').innerHTML = pickByCat(['desserts'], is720p ? 4 : 5).map(p => renderLineItem(p, true)).join('');
    document.getElementById('tv-col-drinks').innerHTML = pickByCat(['boissons', 'drinks'], is720p ? 4 : 5).map(p => renderLineItem(p, true)).join('');

    spotlights = (window.PHMerchandising ? window.PHMerchandising.getFeaturedHomeProducts(catalog, 8) : catalog)
      .filter(p => p.stock_status !== 'outofstock' && Boolean(getProductImg(p)))
      .slice(0, 3);
    if (spotlights.length === 0) {
      spotlights = catalog.filter(p => p.stock_status !== 'outofstock').slice(0, 3);
    }
    if (spotlights[0]) {
      populateSpotlightCard(spotlights[0], 0);
    }
    renderSlideIndicators();
  }

  function renderSlideIndicators() {
    const totalSlides = 1 + spotlights.length;
    const box = document.getElementById('tv-slide-pills');
    if (!box) return;
    box.innerHTML = Array.from({ length: totalSlides }).map((_, idx) =>
      `<span class="h-2 rounded-full transition-all ${idx === currentSlideIdx ? 'w-8 bg-brand' : 'w-2.5 bg-white/25'}"></span>`
    ).join('');
  }

  function restartProgressBar() {
    const bar = document.getElementById('tv-rot-bar');
    if (!bar) return;
    bar.classList.remove('tv-progress-fill');
    void bar.offsetWidth;
    bar.classList.add('tv-progress-fill');
  }

  function showSlide(idx) {
    const totalSlides = 1 + spotlights.length;
    currentSlideIdx = idx % Math.max(1, totalSlides);
    const board = document.getElementById('tv-slide-board');
    const spot = document.getElementById('tv-slide-spotlight');
    if (currentSlideIdx === 0 || !spotlights[currentSlideIdx - 1]) {
      board.classList.add('is-active');
      board.setAttribute('aria-hidden', 'false');
      spot.classList.remove('is-active');
      spot.setAttribute('aria-hidden', 'true');
    } else {
      const p = spotlights[currentSlideIdx - 1];
      populateSpotlightCard(p, currentSlideIdx - 1);
      board.classList.remove('is-active');
      board.setAttribute('aria-hidden', 'true');
      spot.classList.add('is-active');
      spot.setAttribute('aria-hidden', 'false');
    }
    renderSlideIndicators();
    restartProgressBar();
  }

  let tvPromoRotationEnabled = !customTvRotateOff;
  function startRotation() {
    if (rotateTimer) clearInterval(rotateTimer);
    if (customTvRotateOff || !tvPromoRotationEnabled) {
      showSlide(0);
      return;
    }
    rotateTimer = setInterval(() => {
      showSlide(currentSlideIdx + 1);
    }, ROTATE_MS);
  }

  function applyTvModularConfig(cfg) {
    if (!cfg || !cfg.modules) return;
    tvPromoRotationEnabled = !customTvRotateOff && (cfg.modules.tvEnablePromoRotation !== false);
    const sec = parseInt(cfg.modules.tvSlideDurationSec, 10);
    if (sec >= 5 && sec <= 60) {
      ROTATE_MS = sec * 1000;
      const bar = document.getElementById('tv-rot-bar');
      if (bar) bar.style.animationDuration = sec + 's';
    }
    startRotation();
  }
  window.addEventListener('pizza-hub:config', (e) => applyTvModularConfig(e.detail));
  if (window.__PH_TENANT_CONFIG__) applyTvModularConfig(window.__PH_TENANT_CONFIG__);

  async function loadCatalog() {
    try {
      const tid = new URLSearchParams(window.location.search).get('tenant') || '';
      const url = tid ? ('/api/products?tenant=' + encodeURIComponent(tid)) : '/api/products';
      const res = await fetch(url);
      const raw = await res.json();
      catalog = Array.isArray(raw) ? raw.map(p => ({
        ...p,
        name: dec(p.name),
        short_description: dec(p.short_description),
        categories: Array.isArray(p.categories) ? p.categories.map(c => ({ ...c, name: dec(c.name) })) : []
      })) : [];
      renderBoard();
      showSlide(0);
      startRotation();
    } catch (e) {}
  }

  socket.on('catalog_stock_updated', (payload) => {
    if (!payload || !payload.product_id) return;
    const tid = parseInt(payload.product_id, 10);
    catalog = catalog.map(p => parseInt(p.id, 10) === tid ? { ...p, stock_status: payload.stock_status } : p);
    renderBoard();
  });

  loadCatalog();
})();
