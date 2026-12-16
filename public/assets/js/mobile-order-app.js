
    const socket = io({ transports: ['websocket', 'polling'] });
    window.__phSocket = socket;
    if (window.pizzaHubBindBrandingSocket) window.pizzaHubBindBrandingSocket(socket);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; document.getElementById('app-install-btn').classList.remove('hidden'); });
    document.getElementById('app-install-btn').addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null;
      document.getElementById('app-install-btn').classList.add('hidden');
    });

    const ORDERED_CATS = [
      ['featured', '🔥 Incontournables'],
      ['menus-box', '🎁 Menus & Box'],
      ['pizzas', '🍕 Pizzas'],
      ['burgers-smash', '🍔 Burgers Smash'],
      ['sides-entrees', '🍟 Sides & Entrées'],
      ['desserts', '🍨 Desserts'],
      ['boissons', '🥤 Boissons']
    ];
    const PIZZA_SIZES = [{ id:'31cm', label:'M - 31cm', extra:0 }, { id:'36cm', label:'L - 36cm (+3,00 €)', extra:3 }];
    const PIZZA_CRUSTS = [{ id:'napolitaine', label:'Napolitaine 48h', extra:0 }, { id:'fine', label:'Fine Croustillante', extra:0 }, { id:'cheesy', label:'Bord Farci Fromage (+2,50 €)', extra:2.5 }];
    const PIZZA_BASES = [{ id:'tomate', label:'Tomate', extra:0 }, { id:'creme', label:'Crème fraîche', extra:0 }];
    const PIZZA_EXTRAS = [{ name:'Burrata', price:3.5 }, { name:'Roquette', price:1 }, { name:'Œuf', price:1.2 }, { name:'Champignons', price:1 }, { name:'Olives', price:1 }, { name:'Gorgonzola', price:1.8 }];
    const BURGER_EXTRAS = [{ name:'Double Steak', price:2.5 }, { name:'Cheddar fondu', price:1 }, { name:'Oignons caramélisés', price:0.9 }];
    const BURGER_SAUCES = ['Ketchup', 'Mayo', 'Algérienne', 'Biggy', 'Samouraï'];
    const BOX_SAUCES = ['Ketchup', 'Mayo', 'Algérienne', 'Biggy', 'Samouraï', 'Barbecue'];

    let catalog = [];
    let cart = [];
    let activeCat = 'featured';
    let activeTag = 'all';
    let activeSort = 'default';
    let currentTab = 'menu';
    let floatingBarVisible = false;
    let orderType = 'À Emporter';
    let wiz = null;
    let trackedOrderId = localStorage.getItem('ph_active_order_id') || '';

    // =========================================================================
    // COMMANDE À TABLE PAR QR CODE (?table=X) & PANIER PARTAGÉ EN TEMPS RÉEL
    // =========================================================================
    const __urlParams = new URLSearchParams(window.location.search);
    const activeTableNumber = (__urlParams.get('table') || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16);
    let tableGuest = null; // { firstName, lastName, fullName }
    let tableParticipants = [];
    let tablePayMode = 'counter'; // 'online' | 'counter'

    function getTableSessionKey() {
      const tid = String(window.PH_TENANT_ID || 'default').replace(/[^a-z0-9_-]/gi, '') || 'default';
      return 'ph_table_guest_' + tid + '_' + activeTableNumber;
    }

    function setTablePayMode(mode) {
      tablePayMode = mode === 'online' ? 'online' : 'counter';
      const bOn = document.getElementById('app-tpay-online');
      const bCo = document.getElementById('app-tpay-counter');
      const hint = document.getElementById('app-pay-hint');
      if (bOn && bCo) {
        const act = 'py-2.5 px-2 rounded-xl border-2 border-brand bg-[#FEF2F2] text-brand font-extrabold text-xs';
        const idl = 'app-subsurface py-2.5 px-2 rounded-xl border-2 border-[#ECECEF] bg-[#F7F7F8] text-[#475569] font-extrabold text-xs';
        bOn.className = tablePayMode === 'online' ? act : idl;
        bCo.className = tablePayMode === 'counter' ? act : idl;
      }
      if (hint) {
        hint.textContent = tablePayMode === 'online'
          ? 'Règlement en ligne sécurisé (CB / Apple Pay / Google Pay).'
          : `Règlement au comptoir (Espèces, CB ou Ticket Resto) — Table ${activeTableNumber} remontée en caisse POS.`;
      }
    }

    function updateTableSharedBar() {
      const bar = document.getElementById('table-shared-bar');
      const lbl = document.getElementById('table-shared-label');
      if (!bar || !lbl || !activeTableNumber) return;
      bar.classList.remove('hidden');
      const n = Math.max(1, tableParticipants.length);
      lbl.textContent = `🍽️ Table ${activeTableNumber} • Panier partagé (${n} personne${n > 1 ? 's' : ''})`;
    }

    function openTableGuestsModal() {
      const modal = document.getElementById('table-guests-modal');
      const title = document.getElementById('table-guests-modal-title');
      const list = document.getElementById('table-guests-list');
      if (!modal || !list) return;
      if (title) title.textContent = `🍽️ Convives à la Table ${activeTableNumber}`;
      const guests = tableParticipants.length ? tableParticipants : (tableGuest ? [tableGuest] : []);
      list.innerHTML = guests.map(g => `
        <div class="app-subsurface bg-[#F7F7F8] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold">
          <span class="flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-[#22C55E]"></span>${esc(g.fullName || g.firstName)}</span>
          ${tableGuest && g.fullName === tableGuest.fullName ? '<span class="text-[10px] font-extrabold text-brand">Vous</span>' : ''}
        </div>
      `).join('');
      modal.classList.replace('hidden', 'flex');
    }
    function closeTableGuestsModal() {
      const modal = document.getElementById('table-guests-modal');
      if (modal) modal.classList.replace('flex', 'hidden');
    }

    function joinTableRoom() {
      if (!activeTableNumber || !tableGuest) return;
      socket.emit('table_join', {
        table: activeTableNumber,
        firstName: tableGuest.firstName,
        lastName: tableGuest.lastName
      });
      const nameInput = document.getElementById('app-customer-name');
      if (nameInput && !nameInput.value.trim()) nameInput.value = tableGuest.fullName;
      updateTableSharedBar();
    }

    function confirmTableGuest() {
      const fn = (document.getElementById('tbl-first-name')?.value || '').trim();
      const ln = (document.getElementById('tbl-last-name')?.value || '').trim();
      const err = document.getElementById('tbl-welcome-err');
      if (!fn || !ln) {
        if (err) { err.textContent = 'Merci de renseigner votre prénom et votre nom.'; err.classList.remove('hidden'); }
        return;
      }
      tableGuest = { firstName: fn, lastName: ln, fullName: `${fn} ${ln}` };
      try { sessionStorage.setItem(getTableSessionKey(), JSON.stringify(tableGuest)); } catch (e) {}
      document.getElementById('table-welcome-overlay').classList.replace('flex', 'hidden');
      joinTableRoom();
    }

    function initTableModeIfNeeded() {
      if (!activeTableNumber) return;
      setOrderType('Sur Place');
      const tPayChoice = document.getElementById('app-table-pay-choice');
      if (tPayChoice) tPayChoice.classList.remove('hidden');
      setTablePayMode('counter');
      const titleEl = document.getElementById('table-welcome-title');
      if (titleEl) titleEl.textContent = `Bienvenue à la Table ${activeTableNumber}`;
      try {
        const saved = JSON.parse(sessionStorage.getItem(getTableSessionKey()) || 'null');
        if (saved && saved.firstName) tableGuest = saved;
      } catch (e) {}
      if (tableGuest) {
        joinTableRoom();
      } else {
        document.getElementById('table-welcome-overlay').classList.replace('hidden', 'flex');
      }
    }

    socket.on('connect', () => {
      if (activeTableNumber && tableGuest) joinTableRoom();
    });
    socket.on('catalog_updated', () => {
      loadCatalog();
    });
    socket.on('table_cart_synced', (payload) => {
      if (!activeTableNumber || !payload || String(payload.table) !== String(activeTableNumber)) return;
      tableParticipants = Array.isArray(payload.participants) ? payload.participants : [];
      cart = Array.isArray(payload.items) ? payload.items : [];
      updateTableSharedBar();
      renderCart();
    });
    socket.on('table_order_submitted', (payload) => {
      if (!activeTableNumber || !payload || String(payload.table) !== String(activeTableNumber)) return;
      cart = [];
      renderCart();
      if (payload.order_id) {
        trackedOrderId = String(payload.order_id);
        localStorage.setItem('ph_active_order_id', trackedOrderId);
        showToast(`Commande Table ${activeTableNumber} (#${payload.order_id}) envoyée en cuisine !`);
        switchTab('track');
      }
    });

    const FILTER_TAGS = [
      ['all', '✨ Tous les plats'],
      ['bestseller', '⭐ Best-sellers'],
      ['veggie', '🌿 Veggie'],
      ['spicy', '🌶️ Épicé'],
      ['menu', '🎁 Dispo en Menu'],
      ['instant', '⚡ Prêt de suite']
    ];
    const FILTER_SORTS = [
      ['default', 'Recommandés'],
      ['price_asc', 'Prix ↑'],
      ['price_desc', 'Prix ↓']
    ];

    const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const fmt = n => Number(n || 0).toFixed(2).replace('.', ',') + ' €';
    const getImg = p => (p && p.images && p.images[0] && p.images[0].src) ? p.images[0].src : '';

    function isSkipOven(p) {
      if (p.skip_oven === true || p.skip_oven === '1') return true;
      if (p.skip_oven === false || p.skip_oven === '0') return false;
      const cats = (p.categories || []).map(c => c.slug);
      return cats.includes('boissons') || cats.includes('sauces');
    }

    function getRole(p) {
      const r = norm(p.ph_role || '');
      if (r) return r;
      const vt = norm(p.variation_type || '');
      const catsStr = (p.categories || []).map(c => norm((c.slug || '') + ' ' + (c.name || ''))).join(' ');
      const n = norm(p.name);
      if (vt === 'pizza' && !n.includes('nutella')) return 'pizza';
      if (vt === 'burger') return 'burger';
      if (vt === 'box_chicken') return 'side';
      if (['menu', 'menu_smash', 'menu_pizza_solo', 'menu_pizza_duo', 'menu_pizza_famille'].includes(vt)) return n.includes('box') ? 'side' : 'bundle';
      if (vt === 'simple') return 'direct';
      if (/menu|box|formule/.test(catsStr)) return n.includes('box') ? 'side' : 'bundle';
      if (/burger|smash/.test(catsStr)) return 'burger';
      if (/pizza/.test(catsStr) && !/dessert|nutella/.test(catsStr + ' ' + n)) return 'pizza';
      if ((Array.isArray(p.variations) && p.variations.length > 0) || (p.options && typeof p.options === 'object' && Object.keys(p.options).length > 0) || p.has_variations) {
        return 'custom';
      }
      return 'direct';
    }

    function hasBeef(p) {
      const txt = norm((p.name || '') + ' ' + (p.short_description || ''));
      const r = getRole(p);
      return (r === 'burger' || r === 'panuozzo') && (txt.includes('smash') || txt.includes('steak') || txt.includes('montagnard')) && !txt.includes('veggie') && !txt.includes('crispy chicken');
    }

    function flyToCart(srcEl, imgUrl) {
      const floatBar = document.getElementById('app-floating-cart-bar');
      const floatWrap = document.getElementById('app-floating-cart-wrap');
      const target = (floatWrap && !floatWrap.classList.contains('hidden') && floatBar) ? floatBar : document.getElementById('nav-cart');
      if (window.PHMotion && typeof window.PHMotion.flyToCart === 'function') {
        window.PHMotion.flyToCart(srcEl, target, imgUrl);
        setTimeout(bounceCart, 480);
        return;
      }
      if (!target || !imgUrl || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { bounceCart(); return; }
      const sR = srcEl && srcEl.getBoundingClientRect ? srcEl.getBoundingClientRect() : { left: window.innerWidth/2 - 24, top: window.innerHeight/2 - 24, width: 48, height: 48 };
      const eR = target.getBoundingClientRect();
      const dot = document.createElement('div');
      dot.className = 'ph-fly-dot';
      dot.style.left = (sR.left + sR.width/2 - 24) + 'px';
      dot.style.top = (sR.top + sR.height/2 - 24) + 'px';
      dot.innerHTML = `<img src="${esc(imgUrl)}" alt="">`;
      document.body.appendChild(dot);
      const dx = (eR.left + eR.width/2) - (sR.left + sR.width/2);
      const dy = (eR.top + eR.height/2) - (sR.top + sR.height/2);
      if (dot.animate) {
        const a = dot.animate([
          { transform: 'translate3d(0,0,0) scale(1)', opacity: 1 },
          { transform: `translate3d(${dx*0.5}px,${Math.min(dy*0.4,-60)}px,0) scale(0.8)`, opacity: 0.95, offset: 0.5 },
          { transform: `translate3d(${dx}px,${dy}px,0) scale(0.25)`, opacity: 0.2 }
        ], { duration: 500, easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'forwards' });
        a.onfinish = () => { dot.remove(); bounceCart(); };
      } else { dot.remove(); bounceCart(); }
    }

    function bounceCart() {
      const b = document.getElementById('nav-cart-badge');
      if (b) { b.classList.remove('cart-bouncing'); void b.offsetWidth; b.classList.add('cart-bouncing'); }
      const f = document.getElementById('app-floating-cart-bar');
      if (f && window.PHMotion) window.PHMotion.bump(f);
    }

    function updateFloatingCartBar(count, total) {
      const wrap = document.getElementById('app-floating-cart-wrap');
      const bar = document.getElementById('app-floating-cart-bar');
      const cntEl = document.getElementById('app-float-count');
      const totEl = document.getElementById('app-float-total');
      if (!wrap || !bar) return;
      const shouldShow = currentTab === 'menu' && count > 0;
      if (shouldShow) {
        if (cntEl) cntEl.textContent = count;
        if (totEl) {
          if (window.PHMotion) window.PHMotion.animatePrice(totEl, total, fmt);
          else totEl.textContent = fmt(total);
        }
        if (!floatingBarVisible) {
          wrap.classList.remove('hidden');
          bar.classList.remove('ph-float-bar-enter');
          void bar.offsetWidth;
          bar.classList.add('ph-float-bar-enter');
          floatingBarVisible = true;
        }
      } else {
        wrap.classList.add('hidden');
        floatingBarVisible = false;
      }
    }

    let toastT = null;
    function showToast(msg, img) {
      if (window.PHMotion && typeof window.PHMotion.toast === 'function') {
        window.PHMotion.toast(msg, {
          image: img || '',
          type: 'success',
          duration: 2600,
          actionLabel: 'Voir panier',
          onAction: () => switchTab('cart')
        });
        return;
      }
      const t = document.getElementById('app-toast');
      const im = document.getElementById('app-toast-img');
      document.getElementById('app-toast-msg').textContent = msg;
      if (img) { im.src = img; im.classList.remove('hidden'); } else im.classList.add('hidden');
      t.classList.replace('hidden', 'flex');
      clearTimeout(toastT);
      toastT = setTimeout(() => t.classList.replace('flex', 'hidden'), 3000);
    }

    function switchTab(tab) {
      currentTab = tab;
      ['menu', 'cart', 'track'].forEach(k => {
        document.getElementById('view-' + k).classList.toggle('hidden', k !== tab);
        const nav = document.getElementById('nav-' + k);
        nav.classList.toggle('is-active', k === tab);
        nav.classList.toggle('text-brand', k === tab);
        nav.classList.toggle('font-extrabold', k === tab);
        nav.classList.toggle('text-[#6B7280]', k !== tab);
      });
      const count = cart.reduce((s, i) => s + i.qty, 0);
      updateFloatingCartBar(count, computeSummary().total);
      if (tab === 'cart') renderCart();
      if (tab === 'track' && trackedOrderId) { document.getElementById('app-track-input').value = trackedOrderId; fetchTrackOrder(trackedOrderId); }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function setOrderType(t) {
      orderType = t;
      const take = document.getElementById('app-type-take'), dine = document.getElementById('app-type-dine');
      take.className = t === 'À Emporter' ? 'py-2.5 rounded-xl bg-brand text-[#FFFFFF] font-bold text-xs' : 'app-subsurface py-2.5 rounded-xl bg-[#F7F7F8] text-[#6B7280] font-bold text-xs';
      dine.className = t === 'Sur Place' ? 'py-2.5 rounded-xl bg-brand text-[#FFFFFF] font-bold text-xs' : 'app-subsurface py-2.5 rounded-xl bg-[#F7F7F8] text-[#6B7280] font-bold text-xs';
    }

    const __appEnt = document.createElement('textarea');
    function decodeEnt(str) { __appEnt.innerHTML = String(str || ''); return __appEnt.value; }

    async function loadCatalog() {
      const listEl = document.getElementById('app-products-list');
      if (listEl && catalog.length === 0 && window.PHMotion) {
        window.PHMotion.renderSkeletonGrid(listEl, 5, 'row');
      }
      try {
        const res = await fetch('/api/products');
        const raw = await res.json();
        catalog = Array.isArray(raw) ? raw.map(p => ({
          ...p,
          name: decodeEnt(p.name),
          short_description: decodeEnt(p.short_description),
          description: decodeEnt(p.description),
          categories: Array.isArray(p.categories) ? p.categories.map(c => ({ ...c, name: decodeEnt(c.name) })) : []
        })) : [];
        renderCats();
        renderProducts();
      } catch (e) {}
    }

    function getDynamicCats() {
      const seen = new Map();
      catalog.forEach(p => {
        (p.categories || []).forEach(c => {
          if (c && c.slug && !seen.has(c.slug)) {
            seen.set(c.slug, c.name || c.slug);
          }
        });
      });
      const rankOf = (slug, name) => {
        const s = norm(slug + ' ' + name);
        if (/menu|box|formule/.test(s)) return 1;
        if (/pizza/.test(s)) return 2;
        if (/burger|smash/.test(s)) return 3;
        if (/panuozzo|wrap|taco/.test(s)) return 4;
        if (/bistrot|bowl|plat/.test(s)) return 5;
        if (/side|frite|tapas/.test(s)) return 6;
        if (/dessert|gourmand/.test(s)) return 7;
        if (/boisson|drink/.test(s)) return 8;
        if (/sauce/.test(s)) return 9;
        return 50;
      };
      const iconOf = (slug, name) => {
        const s = norm(slug + ' ' + name);
        if (/menu|box|formule/.test(s)) return '🎁 ';
        if (/pizza/.test(s)) return '🍕 ';
        if (/burger|smash/.test(s)) return '🍔 ';
        if (/panuozzo|wrap|taco/.test(s)) return '🥖 ';
        if (/bistrot|bowl|plat/.test(s)) return '🍝 ';
        if (/side|frite|tapas/.test(s)) return '🍟 ';
        if (/dessert|gourmand/.test(s)) return '🍨 ';
        if (/boisson|drink/.test(s)) return '🥤 ';
        if (/sauce/.test(s)) return '🌶️ ';
        return '';
      };
      const dyn = Array.from(seen.entries())
        .sort((a, b) => rankOf(a[0], a[1]) - rankOf(b[0], b[1]) || a[1].localeCompare(b[1]))
        .map(([slug, name]) => [slug, iconOf(slug, name) + name]);
      return [['featured', '🔥 Incontournables'], ['all', '📋 Toute la carte (' + catalog.length + ')'], ...dyn];
    }

    function renderCats() {
      const cats = getDynamicCats();
      document.getElementById('app-cats').innerHTML = cats.map(([s, lbl]) => `
        <button type="button" data-app-act="pick-cat" data-val="${esc(s)}"
          class="px-3.5 py-2 rounded-full text-xs font-extrabold shrink-0 transition ${activeCat === s ? 'bg-brand text-[#FFFFFF] shadow-sm' : 'app-surface bg-[#FFFFFF] border border-[#ECECEF] text-[#475569]'}">
          ${esc(lbl)}
        </button>
      `).join('');
    }

    function getFilteredProducts() {
      const q = (document.getElementById('app-search').value || '').trim().toLowerCase();
      let pool;
      if (q || activeCat === 'all') {
        pool = catalog;
      } else if (activeCat === 'featured') {
        pool = window.PHMerchandising
          ? window.PHMerchandising.getFeaturedHomeProducts(catalog, 24)
          : catalog.filter(p => !(p.categories || []).some(c => /sauce/i.test(c.slug)));
      } else {
        pool = catalog.filter(p => (p.categories || []).some(c => c.slug === activeCat));
        if (window.PHMerchandising) pool = window.PHMerchandising.sortProductsByPopularity(pool);
      }

      let list = pool.filter(p => {
        const txt = norm((p.name || '') + ' ' + (p.short_description || '') + ' ' + (p.description || ''));
        const sOk = !q || txt.includes(norm(q));
        let tOk = true;
        const tags = Array.isArray(p.tags) ? p.tags.map(t => norm(typeof t === 'string' ? t : (t.slug || t.name || ''))) : [];
        const role = getRole(p);
        if (activeTag === 'bestseller') {
          tOk = tags.some(t => t.includes('best') || t.includes('star') || t.includes('populaire')) || p.featured || Number(p.sales_count || 0) > 0;
        } else if (activeTag === 'veggie') {
          tOk = tags.some(t => t.includes('veg')) || txt.includes('veggie') || txt.includes('margherita') || txt.includes('4 fromages') || txt.includes('chevre') || txt.includes('burrata') || txt.includes('truffe');
        } else if (activeTag === 'spicy') {
          tOk = tags.some(t => t.includes('piquant') || t.includes('spicy') || t.includes('epice')) || txt.includes('diavola') || txt.includes('pepperoni') || txt.includes('jalapeno') || txt.includes('samourai') || txt.includes('epice') || txt.includes('algerienne');
        } else if (activeTag === 'menu') {
          tOk = ['pizza', 'burger', 'panuozzo', 'bundle'].includes(role);
        } else if (activeTag === 'instant') {
          tOk = isSkipOven(p);
        }
        return sOk && tOk;
      });
      if (activeSort === 'price_asc') list = [...list].sort((a, b) => parseFloat(a.price || 0) - parseFloat(b.price || 0));
      else if (activeSort === 'price_desc') list = [...list].sort((a, b) => parseFloat(b.price || 0) - parseFloat(a.price || 0));
      return list;
    }

    function updateFilterBadgeUI() {
      const cnt = (activeCat !== 'featured' ? 1 : 0) + (activeTag !== 'all' ? 1 : 0) + (activeSort !== 'default' ? 1 : 0);
      const badge = document.getElementById('app-filter-badge');
      if (badge) {
        badge.textContent = cnt;
        badge.classList.toggle('hidden', cnt === 0);
        badge.classList.toggle('inline-flex', cnt > 0);
      }
      const chipsEl = document.getElementById('app-active-filter-chips');
      if (chipsEl) {
        const chips = [];
        if (activeTag !== 'all') {
          const tLbl = (FILTER_TAGS.find(x => x[0] === activeTag) || ['', activeTag])[1];
          chips.push(`<button type="button" data-app-act="pick-tag" data-val="all" class="px-2.5 py-1 rounded-full bg-[#FEF2F2] text-brand border border-[#FECACA] text-[11px] font-extrabold">${esc(tLbl)} &times;</button>`);
        }
        if (activeSort !== 'default') {
          const sLbl = (FILTER_SORTS.find(x => x[0] === activeSort) || ['', activeSort])[1];
          chips.push(`<button type="button" data-app-act="pick-sort" data-val="default" class="px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#334155] border border-[#CBD5E1] text-[11px] font-extrabold">Tri : ${esc(sLbl)} &times;</button>`);
        }
        chipsEl.innerHTML = chips.join('');
        chipsEl.classList.toggle('hidden', chips.length === 0);
      }
    }

    function openFilterSheet() {
      renderFilterSheet();
      document.getElementById('app-filter-sheet').classList.replace('hidden', 'flex');
    }
    function closeFilterSheet() {
      document.getElementById('app-filter-sheet').classList.replace('flex', 'hidden');
    }
    function resetAppFilters() {
      activeCat = 'featured'; activeTag = 'all'; activeSort = 'default';
      renderCats(); renderProducts(); renderFilterSheet();
    }
    function renderFilterSheet() {
      const tagsEl = document.getElementById('app-filter-tags');
      const catsEl = document.getElementById('app-filter-cats');
      const sortEl = document.getElementById('app-filter-sort');
      const applyBtn = document.getElementById('app-filter-apply-btn');
      if (tagsEl) {
        tagsEl.innerHTML = FILTER_TAGS.map(([id, lbl]) => `
          <button type="button" data-app-act="pick-tag" data-val="${esc(id)}"
            class="px-3.5 py-2 rounded-full text-xs font-extrabold border-2 ${activeTag === id ? 'border-brand bg-[#FEF2F2] text-brand' : 'app-subsurface border-[#ECECEF] bg-[#F7F7F8] text-[#475569]'}">${lbl}</button>
        `).join('');
      }
      if (catsEl) {
        catsEl.innerHTML = ORDERED_CATS.map(([s, lbl]) => `
          <button type="button" data-app-act="pick-cat-sheet" data-val="${esc(s)}"
            class="px-3 py-2.5 rounded-xl text-xs font-extrabold border-2 text-left truncate ${activeCat === s ? 'border-brand bg-[#FEF2F2] text-brand' : 'app-subsurface border-[#ECECEF] bg-[#F7F7F8] text-[#475569]'}">${lbl}</button>
        `).join('');
      }
      if (sortEl) {
        sortEl.innerHTML = FILTER_SORTS.map(([id, lbl]) => `
          <button type="button" data-app-act="pick-sort" data-val="${esc(id)}"
            class="py-2.5 px-2 rounded-xl text-xs font-extrabold border-2 ${activeSort === id ? 'border-brand bg-[#FEF2F2] text-brand' : 'app-subsurface border-[#ECECEF] bg-[#F7F7F8] text-[#475569]'}">${lbl}</button>
        `).join('');
      }
      if (applyBtn) {
        const n = getFilteredProducts().length;
        applyBtn.textContent = `Voir ${n} résultat${n > 1 ? 's' : ''}`;
      }
    }

    function renderReorderCard() {
      const card = document.getElementById('app-reorder-card');
      const sumEl = document.getElementById('app-reorder-summary');
      if (!card || !sumEl || !window.PHMerchandising) return;
      const last = window.PHMerchandising.getLastOrder(window.PH_TENANT_ID);
      if (!last || !Array.isArray(last.items) || !last.items.length) {
        card.classList.add('hidden');
        return;
      }
      sumEl.textContent = `${last.summary || last.items[0].name} • ${fmt(last.total)}`;
      card.classList.remove('hidden');
    }

    function reorderLastMobileOrder() {
      if (!window.PHMerchandising) return;
      const last = window.PHMerchandising.getLastOrder(window.PH_TENANT_ID);
      if (!last || !Array.isArray(last.items) || !last.items.length) return;
      let added = 0;
      last.items.forEach(saved => {
        const live = catalog.find(x => Number(x.id) === Number(saved.productId));
        if (live && live.stock_status === 'outofstock') return;
        cart.push({ ...saved, uid: 're_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) });
        added++;
      });
      if (!added) {
        showToast('Les articles de cette commande sont momentanément épuisés.');
        return;
      }
      renderCart();
      showToast('Dernière commande ajoutée au panier !');
      switchTab('cart');
    }

    function renderProducts() {
      updateFilterBadgeUI();
      if (window.PHMerchandising) {
        const ctx = window.PHMerchandising.getMealContext();
        const badgeEl = document.getElementById('app-hero-context-badge');
        if (badgeEl) badgeEl.textContent = `${ctx.badge} • Click & Collect • 100 % Sans Porc`;
      }
      const popBadges = window.PHMerchandising ? window.PHMerchandising.computePopularityBadges(catalog) : {};
      const list = getFilteredProducts();
      const listEl = document.getElementById('app-products-list');
      if (!list.length) {
        listEl.innerHTML = `
          <div class="app-surface bg-[#FFFFFF] border border-[#ECECEF] rounded-2xl p-6 text-center space-y-2">
            <div class="text-2xl">🔍</div>
            <div class="font-display font-extrabold text-sm">Aucun produit ne correspond à ce filtre</div>
            <button type="button" data-app-act="clear-search-reset" class="mt-1 px-4 py-2 rounded-full bg-brand text-[#FFFFFF] text-xs font-extrabold">Afficher toute la carte</button>
          </div>`;
        return;
      }
      listEl.innerHTML = list.map(p => {
        const oos = p.stock_status === 'outofstock';
        const price = parseFloat(p.price || 0);
        const img = getImg(p);
        const role = getRole(p);
        const isDirect = (role === 'direct' || role === 'drink' || role === 'sauce' || role === 'dessert');
        const btnTxt = isDirect ? '+ Ajouter' : (role === 'bundle' ? 'Composer' : 'Choisir');
        const popBadge = popBadges[String(p.id)] || '';
        const savTxt = p.savings_label || (role === 'bundle' ? (norm(p.name).includes('famille') ? 'Économisez 4,50 €' : (norm(p.name).includes('duo') ? 'Économisez 3,90 €' : (norm(p.name).includes('smash') ? 'Économisez 3,50 €' : 'Économisez 2,50 €'))) : '');
        return `
          <div ${oos ? '' : `data-app-act="tap-product" data-pid="${p.id}"`} class="app-surface bg-[#FFFFFF] border border-[#ECECEF] rounded-2xl p-3 flex gap-3 shadow-[0_6px_18px_rgba(0,0,0,0.04)] ${oos ? 'opacity-55 grayscale' : 'active:scale-[0.99] transition cursor-pointer'}">
            <div class="w-24 h-24 rounded-xl bg-[#F7F7F8] overflow-hidden shrink-0 relative">
              ${img ? `<img src="${esc(img)}" alt="" loading="lazy" class="w-full h-full object-cover">` : ''}
              ${popBadge && !oos ? `<span class="absolute top-1 left-1 px-1.5 py-0.5 rounded-md ${popBadge === 'N°1 DES VENTES' ? 'bg-[#111827] text-[#F59E0B]' : 'bg-[#F59E0B] text-[#111827]'} text-[8px] font-black uppercase shadow">${popBadge === 'N°1 DES VENTES' ? '🏆 N°1' : '🔥 Top'}</span>` : ''}
              ${savTxt && !oos ? `<span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-[8px] font-extrabold shadow">${esc(savTxt)}</span>` : ''}
              ${oos ? '<span class="absolute inset-x-1 bottom-1 bg-black/80 text-white text-[9px] font-extrabold text-center py-0.5 rounded-full">Victime de son succès</span>' : ''}
            </div>
            <div class="flex-1 min-w-0 flex flex-col justify-between">
              <div>
                <div class="font-display font-extrabold text-sm leading-tight">${esc(p.name)}</div>
                <p class="text-[11px] text-[#6B7280] line-clamp-2 mt-0.5">${esc((p.short_description || '').replace(/<[^>]+>/g, ''))}</p>
              </div>
              <div class="flex items-center justify-between mt-2">
                <span class="font-display font-extrabold text-base text-brand">${fmt(price)}</span>
                ${oos
                  ? '<span class="px-2.5 py-1 rounded-lg bg-[#1A1A1A] text-[#FFFFFF] text-[10px] font-bold">Épuisé</span>'
                  : `<button type="button" data-app-act="tap-product" data-pid="${p.id}" data-stop="1" class="px-3.5 py-1.5 rounded-full bg-brand text-[#FFFFFF] text-xs font-extrabold">${btnTxt}</button>`}
              </div>
            </div>
          </div>
        `;
      }).join('');
      if (window.PHMotion && typeof window.PHMotion.initProgressiveImages === 'function') {
        window.PHMotion.initProgressiveImages(listEl);
      }
    }
    document.getElementById('app-search').addEventListener('input', renderProducts);

    function addDirect(p, btnEl) {
      const uid = 'd_' + p.id;
      const itemObj = {
        uid, productId: p.id, name: p.name, price: parseFloat(p.price || 0), unitBasePrice: parseFloat(p.price || 0),
        qty: 1, skip_oven: isSkipOven(p), role: getRole(p), image: getImg(p), removals: [], extras: [],
        addedBy: tableGuest ? tableGuest.fullName : ''
      };
      if (activeTableNumber && tableGuest) {
        socket.emit('table_cart_add', { table: activeTableNumber, item: itemObj, addedBy: tableGuest.fullName });
      } else {
        const ex = cart.find(x => x.uid === uid && !x.bundleId);
        if (ex) ex.qty += 1;
        else cart.push(itemObj);
        renderCart();
      }
      if (btnEl && btnEl.tagName === 'BUTTON') {
        const old = btnEl.textContent;
        btnEl.textContent = '✓ Ajouté'; btnEl.style.background = '#16A34A';
        setTimeout(() => { btnEl.textContent = old; btnEl.style.background = ''; }, 600);
      }
      flyToCart(btnEl, getImg(p));
      showToast(p.name + ' ajouté', getImg(p));
    }

    function tapProduct(pid, el) {
      const p = catalog.find(x => Number(x.id) === Number(pid));
      if (!p || p.stock_status === 'outofstock') return;
      const role = getRole(p);
      if (role === 'direct' || role === 'drink' || role === 'sauce' || role === 'dessert') {
        addDirect(p, el); return;
      }
      const isMain = ['pizza', 'burger', 'panuozzo'].includes(role);
      const isCreme = norm(p.name + ' ' + (p.short_description || '')).includes('creme') || norm(p.name).includes('chevre') || norm(p.name).includes('truffe');
      const defSideObj = { id: 'frites', name: 'Frites Maison', extra: 0 };
      const defDrinkObj = catalog.find(x => x.stock_status !== 'outofstock' && (x.categories || []).some(c => /boisson|drink/i.test(String(c.slug || c.name || '')))) || null;
      const reqSauces = role === 'side' ? 3 : 0;
      const defSauces = role === 'side' ? ['Algérienne', 'Biggy', 'Barbecue'] : [];
      const isSmashMenu = norm(p.name).includes('smash') || norm(p.name).includes('burger');
      const mainsPool = catalog.filter(x => x.stock_status !== 'outofstock' && getRole(x) === (isSmashMenu ? 'burger' : 'pizza'));
      const sidesPoolInit = catalog.filter(x => x.stock_status !== 'outofstock' && (x.categories || []).some(c => /side|frite|entree/i.test(c.slug || c.name || '')) && norm(x.name).includes('frite'));
      const drinksPoolInit = catalog.filter(x => x.stock_status !== 'outofstock' && (x.categories || []).some(c => /boisson|drink/i.test(c.slug || c.name || '')));
      const mainCount = norm(p.name).includes('famille') ? 3 : (norm(p.name).includes('duo') ? 2 : 1);
      const drinkCount = norm(p.name).includes('duo') ? 2 : 1;
      window._appSavedScrollY = window.scrollY || window.pageYOffset || 0;
      wiz = {
        prod: p, role, kind: isMain ? 'main' : role, stepIdx: 0,
        isMenu: false, menuTier: 'normal',
        sizeId: '31cm', crustId: 'napolitaine', baseId: isCreme ? 'creme' : 'tomate',
        cooking: hasBeef(p) ? 'À point' : '', mainSauce: '', burgerSauces: [],
        removals: [], extras: {}, menuSide: isMain ? defSideObj : null, menuDrink: isMain ? defDrinkObj : null, includedSauces: defSauces, extraSauces: {},
        flavor: role === 'sundae' ? 'Caramel Beurre Salé' : 'Vanille Bourbon', chantilly: 'Avec Chantilly', note: '',
        fMainFilter: isSmashMenu ? 'burger' : 'pizza',
        fHasSide: isSmashMenu,
        fSide: isSmashMenu ? (sidesPoolInit[0] || defSideObj) : null,
        fMains: role === 'bundle' ? Array(mainCount).fill(null).map((_, idx) => mainsPool[idx % Math.max(1, mainsPool.length)] || null) : [],
        fDrinks: role === 'bundle' ? Array(drinkCount).fill(null).map((_, idx) => drinksPoolInit[idx % Math.max(1, drinksPoolInit.length)] || null) : [],
        fLargeDrink: false
      };
      document.getElementById('wiz-title').textContent = p.name;
      document.getElementById('wiz-sub').textContent = 'Base ' + fmt(p.price);
      const im = document.getElementById('wiz-img');
      if (getImg(p)) { im.src = getImg(p); im.classList.remove('hidden'); } else im.classList.add('hidden');
      renderWiz('next');
      document.getElementById('app-sheet').classList.replace('hidden', 'flex');
    }

    function closeWiz() {
      document.getElementById('app-sheet').classList.replace('flex', 'hidden');
      wiz = null;
      if (typeof window._appSavedScrollY === 'number') {
        requestAnimationFrame(() => window.scrollTo(0, window._appSavedScrollY));
      }
    }

    function wizSteps() {
      if (!wiz) return [];
      if (wiz.kind === 'main') {
        if (wiz.role === 'pizza') return [{ k:'cust', l:'Personnaliser' }];
        return wiz.isMenu
          ? [{ k:'mode', l:'1. Format' }, { k:'cust', l:'2. Burger' }, { k:'side', l:'3. Frites' }, { k:'drink', l:'4. Boisson' }]
          : [{ k:'mode', l:'1. Format' }, { k:'cust', l:'2. Options' }];
      }
      if (wiz.kind === 'bundle') {
        const s = [{ k:'bmains', l: wiz.fMainFilter === 'burger' ? '1. Burger' : '1. Pizza(s)' }];
        if (wiz.fHasSide) s.push({ k:'bside', l:'2. Frites' });
        s.push({ k:'bdrinks', l: (wiz.fHasSide ? '3. ' : '2. ') + 'Boisson(s)' });
        return s;
      }
      return [{ k:'single', l:'Options' }];
    }

    function wizPrice() {
      let tot = (wiz.kind === 'custom' && wiz.selectedVar && !Number.isNaN(parseFloat(wiz.selectedVar.price)))
        ? parseFloat(wiz.selectedVar.price)
        : parseFloat(wiz.prod.price || 0);
      if (wiz.kind === 'main') {
        if (wiz.isMenu) {
          tot += (wiz.menuTier === 'maxi' ? 5.00 : 3.50);
          if (wiz.menuSide) tot += Number(wiz.menuSide.extra || 0);
          Object.values(wiz.extraSauces).forEach(q => tot += q * 0.50);
        }
        if (wiz.role === 'pizza') {
          tot += (PIZZA_SIZES.find(x => x.id === wiz.sizeId)?.extra || 0);
          tot += (PIZZA_CRUSTS.find(x => x.id === wiz.crustId)?.extra || 0);
          tot += (PIZZA_BASES.find(x => x.id === wiz.baseId)?.extra || 0);
        }
        Object.values(wiz.extras).forEach(e => tot += e.qty * e.price);
      } else if (wiz.kind === 'side') {
        Object.values(wiz.extraSauces).forEach(q => tot += q * 0.50);
      } else if (wiz.kind === 'bistrot') {
        Object.values(wiz.extras).forEach(e => tot += e.qty * e.price);
      }
      return Number(tot.toFixed(2));
    }

    function renderWiz(dir) {
      const wizSc = document.getElementById('wiz-scroll');
      const prevWizScroll = wizSc ? wizSc.scrollTop : 0;
      const steps = wizSteps();
      const cur = steps[wiz.stepIdx] || steps[0];
      const err = document.getElementById('wiz-error'); err.classList.add('hidden');
      const prog = document.getElementById('wiz-prog');
      if (steps.length > 1) {
        prog.classList.remove('hidden');
        document.getElementById('wiz-steps').innerHTML = steps.map((s, i) => `<div class="flex-1 text-center py-1 rounded-md ${i === wiz.stepIdx ? 'bg-brand text-white' : (i < wiz.stepIdx ? 'bg-[#DCFCE7] text-[#166534]' : 'text-[#64748B]')}">${s.l}</div>`).join('');
        document.getElementById('wiz-bar').style.width = Math.round(((wiz.stepIdx + 1) / steps.length) * 100) + '%';
      } else prog.classList.add('hidden');

      document.getElementById('wiz-prev').classList.toggle('hidden', wiz.stepIdx === 0);
      const isLast = wiz.stepIdx >= steps.length - 1;
      document.getElementById('wiz-next-lbl').textContent = isLast ? 'Ajouter au panier' : ('Suivant : ' + steps[wiz.stepIdx + 1].l);
      const wizPriceEl = document.getElementById('wiz-price');
      if (window.PHMotion) window.PHMotion.animatePrice(wizPriceEl, wizPrice(), fmt);
      else wizPriceEl.textContent = fmt(wizPrice());

      const baseP = parseFloat(wiz.prod.price || 0);
      const sidesPool = catalog.filter(p => (p.categories || []).some(c => /side|frite|tapas|entree/i.test(c.slug || c.name || '')) && norm(p.name).includes('frite') && p.stock_status !== 'outofstock');
      const drinksPool = catalog.filter(p => (p.categories || []).some(c => /boisson|drink/i.test(c.slug || c.name || '')) && p.stock_status !== 'outofstock');
      const saucesPool = BOX_SAUCES.map(s => ({ name: s }));

      let html = '';
      // Module 7 : Badges 14 Allergènes Officiels UE
      const alLabels = Array.isArray(wiz.prod?.allergen_labels) ? wiz.prod.allergen_labels : [];
      if (wiz.stepIdx === 0 && alLabels.length > 0) {
        html += `<div class="flex flex-wrap items-center gap-1 mb-2.5"><span class="text-[10px] font-extrabold uppercase text-[#9A3412]">⚠️ Allergènes :</span>${alLabels.map(a => `<span class="bg-[#FFF7ED] text-[#9A3412] border border-[#FDBA74] px-2 py-0.5 rounded-full text-[10px] font-bold">${esc(a)}</span>`).join('')}</div>`;
      }
      if (cur.k === 'mode') {
        html += `
          <div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2 flex items-center gap-1.5">Format <span class="px-2 py-0.5 rounded-full text-[10px] bg-[#FEE2E2] text-[#B91C1C]">Obligatoire</span></div>
          <div class="grid grid-cols-2 gap-2.5">
            <button type="button" data-app-act="wiz-solo" class="p-3.5 rounded-2xl border-2 text-left ${!wiz.isMenu ? 'border-brand bg-[#FEF2F2]/60' : 'border-[#E2E8F0]'}">
              <div class="font-display font-extrabold text-sm mt-1">Burger Seul</div>
              <div class="text-[11px] text-[#64748B] mt-1">Uniquement le burger personnalisé</div>
              <div class="font-display font-black text-sm mt-2">${fmt(baseP)}</div>
            </button>
            <button type="button" data-app-act="wiz-menu" class="relative p-3.5 rounded-2xl border-2 text-left ${wiz.isMenu ? 'border-brand bg-[#FEF2F2]/60' : 'border-[#E2E8F0]'}">
              <span class="absolute -top-2.5 right-2 bg-[#F59E0B] text-[#111] text-[9px] font-black px-2 py-0.5 rounded-full uppercase">★ Menu +3,50 €</span>
              <div class="font-display font-extrabold text-sm mt-1">En Menu (+Frites &amp; Boisson)</div>
              <div class="text-[11px] text-[#64748B] mt-1">+ Frites + Boisson 33cl</div>
              <div class="font-display font-black text-brand text-sm mt-2">${fmt(baseP + 3.5)}</div>
            </button>
          </div>
        `;
      } else if (cur.k === 'cust') {
        if (wiz.role === 'pizza') {
          html = `
            <div class="space-y-4">
              <div><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2 flex items-center gap-1.5">Taille <span class="px-2 py-0.5 rounded-full text-[10px] bg-[#FEE2E2] text-[#B91C1C]">Obligatoire</span></div>
                <div class="grid grid-cols-2 gap-2">${PIZZA_SIZES.map(s => `<button type="button" data-app-act="wiz-size" data-val="${esc(s.id)}" class="p-2.5 rounded-xl border-2 text-xs font-extrabold ${wiz.sizeId===s.id?'border-brand bg-[#FEF2F2] text-brand':'border-[#E2E8F0]'}">${s.label}</button>`).join('')}</div>
              </div>
              <div><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2 flex items-center gap-1.5">Base <span class="px-2 py-0.5 rounded-full text-[10px] bg-[#FEE2E2] text-[#B91C1C]">Obligatoire</span></div>
                <div class="grid grid-cols-2 gap-2">${PIZZA_BASES.map(b => `<button type="button" data-app-act="wiz-base" data-val="${esc(b.id)}" class="p-2.5 rounded-xl border-2 text-xs font-extrabold ${wiz.baseId===b.id?'border-brand bg-[#FEF2F2] text-brand':'border-[#E2E8F0]'}">${b.label}</button>`).join('')}</div>
              </div>
              <div><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2">Retraits gratuits SANS...</div>
                <div class="flex flex-wrap gap-1.5">${['Sans oignons','Sans olives','Sans champignons','Sans fromage'].map(r => {
                  const on = wiz.removals.includes(r);
                  return `<button type="button" data-app-act="wiz-removal" data-val="${esc(r)}" class="px-3 py-1.5 rounded-full text-xs font-bold border ${on?'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]':'border-[#E2E8F0]'}">${on?'✕ ':''}${esc(r)}</button>`;
                }).join('')}</div>
              </div>
              <div><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2 flex items-center gap-1.5">Suppléments Pizza <span class="px-2 py-0.5 rounded-full text-[10px] bg-[#F1F5F9] text-[#475569]">Optionnel</span></div>
                <div class="space-y-1.5">${PIZZA_EXTRAS.map(ex => {
                  const q = wiz.extras[ex.name]?.qty || 0;
                  return `<div class="flex items-center justify-between p-2 rounded-xl border ${q>0?'border-[#16A34A] bg-[#ECFDF5]':'border-[#E2E8F0]'}"><span class="text-xs font-bold">${esc(ex.name)} <small class="text-[#64748B]">+${fmt(ex.price)}</small></span><div class="flex items-center gap-2"><button type="button" data-app-act="wiz-adj-ex" data-name="${esc(ex.name)}" data-price="${ex.price}" data-delta="-1" class="w-7 h-7 rounded-full bg-white border font-black">-</button><span class="text-xs font-extrabold w-4 text-center">${q}</span><button type="button" data-app-act="wiz-adj-ex" data-name="${esc(ex.name)}" data-price="${ex.price}" data-delta="1" class="w-7 h-7 rounded-full bg-white border font-black">+</button></div></div>`;
                }).join('')}</div>
              </div>
              <input type="text" value="${esc(wiz.note)}" data-app-input="wiz-note" placeholder="Note cuisine (bien cuite, non coupée...)" class="app-subsurface w-full bg-[#F7F7F8] border border-[#E2E8F0] rounded-xl px-3 py-2 text-xs font-semibold">
            </div>
          `;
        } else {
          const pickedBS = Array.isArray(wiz.burgerSauces) ? wiz.burgerSauces : [];
          html = `
            <div class="space-y-4">
              ${hasBeef(wiz.prod) ? `
                <div id="wiz-grp-cook"><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2">Cuisson du steak pur bœuf</div>
                  <div class="grid grid-cols-2 gap-2">${['À point','Bien cuit'].map(ck => `<button type="button" data-app-act="wiz-cooking" data-val="${esc(ck)}" class="p-2.5 rounded-xl border text-xs font-extrabold ${wiz.cooking===ck?'border-brand bg-[#FEF2F2] text-brand':'border-[#E2E8F0]'}">🔥 ${esc(ck)}</button>`).join('')}</div>
                </div>` : ''}
              <div><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2 flex items-center gap-1.5">Sauces (max 2) <span class="px-2 py-0.5 rounded-full text-[10px] bg-[#F1F5F9] text-[#475569]">Optionnel (${pickedBS.length}/2)</span></div>
                <div class="grid grid-cols-2 gap-1.5">${BURGER_SAUCES.map(sc => {
                  const on = pickedBS.includes(sc);
                  return `<button type="button" data-app-act="wiz-burger-sauce" data-val="${esc(sc)}" class="p-2 rounded-xl border text-xs font-bold ${on?'border-brand bg-[#FEF2F2] text-brand':'border-[#E2E8F0]'}">${on?'✓ ':''}${esc(sc)}</button>`;
                }).join('')}</div>
              </div>
              <div><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2">Retraits gratuits SANS...</div>
                <div class="flex flex-wrap gap-1.5">${['Sans oignons','Sans cornichons','Sans tomate','Sans salade','Sans sauce'].map(r => {
                  const on = wiz.removals.includes(r);
                  return `<button type="button" data-app-act="wiz-removal" data-val="${esc(r)}" class="px-3 py-1.5 rounded-full text-xs font-bold border ${on?'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]':'border-[#E2E8F0]'}">${on?'✕ ':''}${esc(r)}</button>`;
                }).join('')}</div>
              </div>
              <div><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2 flex items-center gap-1.5">Suppléments Burger <span class="px-2 py-0.5 rounded-full text-[10px] bg-[#F1F5F9] text-[#475569]">Optionnel</span></div>
                <div class="space-y-1.5">${BURGER_EXTRAS.map(ex => {
                  const q = wiz.extras[ex.name]?.qty || 0;
                  return `<div class="flex items-center justify-between p-2 rounded-xl border ${q>0?'border-[#16A34A] bg-[#ECFDF5]':'border-[#E2E8F0]'}"><span class="text-xs font-bold">${esc(ex.name)} <small class="text-[#64748B]">+${fmt(ex.price)}</small></span><div class="flex items-center gap-2"><button type="button" data-app-act="wiz-adj-ex" data-name="${esc(ex.name)}" data-price="${ex.price}" data-delta="-1" class="w-7 h-7 rounded-full bg-white border font-black">-</button><span class="text-xs font-extrabold w-4 text-center">${q}</span><button type="button" data-app-act="wiz-adj-ex" data-name="${esc(ex.name)}" data-price="${ex.price}" data-delta="1" class="w-7 h-7 rounded-full bg-white border font-black">+</button></div></div>`;
                }).join('')}</div>
              </div>
              <input type="button" class="hidden">
              <input type="text" value="${esc(wiz.note)}" data-app-input="wiz-note" placeholder="Note cuisine (optionnel)" class="app-subsurface w-full bg-[#F7F7F8] border border-[#E2E8F0] rounded-xl px-3 py-2 text-xs font-semibold">
            </div>
          `;
        }
      } else if (cur.k === 'side') {
        const opts = sidesPool.slice(0, 4).map(s => ({ id: s.id, name: s.name, img: getImg(s), extra: norm(s.name).includes('cheddar') ? 1.5 : 0 }));
        html = `<div id="wiz-grp-side" class="grid grid-cols-2 gap-2">${opts.map(s => {
          const sel = wiz.menuSide && wiz.menuSide.name === s.name;
          return `<button type="button" data-app-act="wiz-pick-side" data-id="${s.id}" data-name="${esc(s.name)}" data-extra="${s.extra}" class="relative p-2.5 rounded-xl border-2 flex items-center gap-2 text-left ${sel?'border-brand bg-[#FEF2F2]':'border-[#E2E8F0]'}">${sel?'<span class="ph-check-pop absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#16A34A] text-white text-[11px] font-black flex items-center justify-center">✓</span>':''}<img src="${esc(s.img)}" class="w-10 h-10 rounded-lg object-cover shrink-0"><div class="min-w-0"><div class="text-xs font-extrabold leading-tight">${esc(s.name)}</div><div class="text-[10px] font-bold ${s.extra>0?'text-brand':'text-[#16A34A]'}">${s.extra>0?'+'+fmt(s.extra):'Inclus'}</div></div></button>`;
        }).join('')}</div>`;
      } else if (cur.k === 'drink') {
        const drs = drinksPool;
        html = `<div id="wiz-grp-drink" class="grid grid-cols-2 gap-2">${drs.map(d => {
          const sel = wiz.menuDrink && wiz.menuDrink.id === d.id;
          return `<button type="button" data-app-act="wiz-pick-drink" data-id="${d.id}" class="relative p-2.5 rounded-xl border-2 flex items-center gap-2 text-left ${sel?'border-brand bg-[#FEF2F2]':'border-[#E2E8F0]'}">${sel?'<span class="ph-check-pop absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#16A34A] text-white text-[11px] font-black flex items-center justify-center">✓</span>':''}<img src="${esc(getImg(d))}" class="w-10 h-10 rounded-lg object-cover shrink-0"><div class="text-xs font-extrabold leading-tight">${esc(d.name)}</div></button>`;
        }).join('')}</div>`;
      } else if (cur.k === 'sauces' || wiz.kind === 'side') {
        const req = 3;
        html = `
          <div id="wiz-grp-sauces" class="space-y-3">
            <div class="flex justify-between items-center text-xs font-extrabold"><span class="text-[#64748B] uppercase">Vos 3 sauces incluses</span><span class="px-2.5 py-0.5 rounded-full bg-brand text-white">${wiz.includedSauces.length}/${req}</span></div>
            <div class="grid grid-cols-2 gap-2">${saucesPool.map(sc => {
              const cnt = wiz.includedSauces.filter(x => x === sc.name).length;
              return `<button type="button" data-app-act="wiz-inc-sauce" data-name="${esc(sc.name)}" data-req="${req}" class="p-3 rounded-xl border-2 flex items-center justify-between gap-2 text-left ${cnt>0?'border-brand bg-[#FEF2F2]':'border-[#E2E8F0]'}"><div class="text-xs font-extrabold leading-tight">${esc(sc.name)}</div>${cnt>0?`<span class="text-xs font-black text-brand">${cnt>1?'x'+cnt:'✓'}</span>`:''}</button>`;
            }).join('')}</div>
          </div>
        `;
      } else if (wiz.kind === 'sundae' || wiz.kind === 'milkshake') {
        const fls = wiz.kind === 'sundae' ? ['Caramel Beurre Salé','Chocolat Fondant','Coulis Fraise'] : ['Vanille Bourbon','Oreo','Fraise','Chocolat','Bueno'];
        html = `
          <div class="space-y-4">
            <div><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2">${wiz.kind==='sundae'?'Nappage':'Parfum'}</div>
              <div class="grid grid-cols-2 gap-2">${fls.map(f => `<button type="button" data-app-act="wiz-flavor" data-val="${esc(f)}" class="p-2.5 rounded-xl border text-xs font-extrabold ${wiz.flavor===f?'border-brand bg-[#FEF2F2] text-brand':'border-[#E2E8F0]'}">${f}</button>`).join('')}</div>
            </div>
            <div><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2">Chantilly</div>
              <div class="grid grid-cols-2 gap-2">${['Avec Chantilly','Sans Chantilly'].map(c => `<button type="button" data-app-act="wiz-chantilly" data-val="${esc(c)}" class="p-2.5 rounded-xl border text-xs font-extrabold ${wiz.chantilly===c?'border-brand bg-[#FEF2F2] text-brand':'border-[#E2E8F0]'}">${c}</button>`).join('')}</div>
            </div>
          </div>
        `;
      } else if (wiz.kind === 'bistrot') {
        html = `
          <div class="space-y-4">
            <div><div class="text-[11px] font-extrabold text-[#64748B] uppercase mb-2">Retraits gratuits</div>
              <div class="flex flex-wrap gap-1.5">${['Sans parmesan','Sans oignons','Sauce à part'].map(r => {
                const on = wiz.removals.includes(r);
                return `<button type="button" data-app-act="wiz-removal" data-val="${esc(r)}" class="px-3 py-1.5 rounded-full text-xs font-bold border ${on?'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]':'border-[#E2E8F0]'}">${on?'✕ ':''}${r}</button>`;
              }).join('')}</div>
            </div>
            <input type="text" value="${esc(wiz.note)}" data-app-input="wiz-note" placeholder="Note au chef..." class="app-subsurface w-full bg-[#F7F7F8] border border-[#E2E8F0] rounded-xl px-3 py-2 text-xs font-semibold">
          </div>
        `;
      } else if (cur.k === 'bmains') {
        const filterRole = wiz.fMainFilter || 'pizza';
        const mains = catalog.filter(p => getRole(p) === filterRole && p.stock_status !== 'outofstock');
        const noun = filterRole === 'burger' ? 'Burger Smash' : 'Pizza M (31cm)';
        html = wiz.fMains.map((m, i) => `
          <div id="wiz-bm-${i}" class="mb-4"><div class="text-xs font-extrabold text-[#64748B] uppercase mb-2">${noun} #${i+1} ${m ? '— ✓ ' + esc(m.name) : ''} <span class="px-2 py-0.5 rounded-full text-[10px] bg-[#FEE2E2] text-[#B91C1C]">Obligatoire</span></div>
            <div class="grid grid-cols-2 gap-2">${mains.map(p => `<button type="button" data-app-act="wiz-fmain" data-idx="${i}" data-pid="${p.id}" class="p-2 rounded-xl border-2 flex items-center gap-2 text-left ${m && m.id===p.id?'border-brand bg-[#FEF2F2]':'border-[#E2E8F0]'}"><img src="${esc(getImg(p))}" class="w-9 h-9 rounded-lg object-cover shrink-0"><div class="text-[11px] font-extrabold leading-tight">${esc(p.name)}</div></button>`).join('')}</div>
          </div>`).join('');
      } else if (cur.k === 'bside') {
        html = `
          <div id="wiz-bs-0" class="mb-4"><div class="text-xs font-extrabold text-[#64748B] uppercase mb-2">Accompagnement Frites ${wiz.fSide ? '— ✓ ' + esc(wiz.fSide.name) : ''} <span class="px-2 py-0.5 rounded-full text-[10px] bg-[#FEE2E2] text-[#B91C1C]">Obligatoire</span></div>
            <div class="grid grid-cols-2 gap-2">${sidesPool.map(p => `<button type="button" data-app-act="wiz-fside" data-pid="${p.id}" class="p-2 rounded-xl border-2 flex items-center gap-2 text-left ${wiz.fSide && wiz.fSide.id===p.id?'border-brand bg-[#FEF2F2]':'border-[#E2E8F0]'}"><img src="${esc(getImg(p))}" class="w-9 h-9 rounded-lg object-cover shrink-0"><div class="text-[11px] font-extrabold leading-tight">${esc(p.name)}</div></button>`).join('')}</div>
          </div>`;
      } else if (cur.k === 'bdrinks') {
        const drs = drinksPool;
        html = wiz.fDrinks.map((d, i) => `
          <div id="wiz-bd-${i}" class="mb-4"><div class="text-xs font-extrabold text-[#64748B] uppercase mb-2">Boisson #${i+1} ${d ? '— ✓ ' + esc(d.name) : ''} <span class="px-2 py-0.5 rounded-full text-[10px] bg-[#FEE2E2] text-[#B91C1C]">Obligatoire</span></div>
            <div class="grid grid-cols-2 gap-2">${drs.map(p => `<button type="button" data-app-act="wiz-fdrink" data-idx="${i}" data-pid="${p.id}" class="p-2 rounded-xl border-2 flex items-center gap-2 text-left ${d && d.id===p.id?'border-brand bg-[#FEF2F2]':'border-[#E2E8F0]'}"><img src="${esc(getImg(p))}" class="w-9 h-9 rounded-lg object-cover shrink-0"><div class="text-[11px] font-extrabold leading-tight">${esc(p.name)}</div></button>`).join('')}</div>
          </div>`).join('');
      } else if (wiz.kind === 'custom') {
        const vars = Array.isArray(wiz.prod?.variations) ? wiz.prod.variations : [];
        if (vars.length > 0) {
          if (!wiz.selectedVar) wiz.selectedVar = vars[0];
          html += `<div class="mb-4"><div class="text-xs font-extrabold uppercase text-[#64748B] mb-2">Choisissez votre option <span class="px-2 py-0.5 rounded-full text-[10px] bg-[#FEE2E2] text-[#B91C1C]">Obligatoire</span></div>
            <div class="grid grid-cols-2 gap-2">${vars.map((v, idx) => {
              const lbl = Object.values(v.attributes || {}).filter(Boolean).join(' • ') || ('Option ' + (idx + 1));
              const sel = wiz.selectedVar && Number(wiz.selectedVar.id) === Number(v.id);
              return `<button type="button" data-app-act="wiz-var" data-idx="${idx}" class="p-3 rounded-xl border-2 text-left ${sel ? 'border-brand bg-[#FEF2F2]' : 'border-[#E2E8F0]'}"><div class="text-xs font-extrabold">${esc(lbl)}</div><div class="text-xs font-bold text-brand mt-0.5">${fmt(parseFloat(v.price || 0))}</div></button>`;
            }).join('')}</div></div>`;
        }
        const opts = wiz.prod?.options && typeof wiz.prod.options === 'object' ? wiz.prod.options : {};
        if (!wiz.customChoices) wiz.customChoices = {};
        Object.entries(opts).forEach(([gKey, gCfg]) => {
          const choices = Array.isArray(gCfg?.choices) ? gCfg.choices : [];
          if (!choices.length) return;
          if (gCfg.required && !wiz.customChoices[gKey]) wiz.customChoices[gKey] = gCfg.default || choices[0];
          const badge = gCfg.required
            ? '<span class="px-2 py-0.5 rounded-full text-[10px] bg-[#FEE2E2] text-[#B91C1C]">Obligatoire</span>'
            : '<span class="px-2 py-0.5 rounded-full text-[10px] bg-[#F1F5F9] text-[#475569]">Optionnel</span>';
          html += `<div class="mb-4"><div class="text-xs font-extrabold uppercase text-[#64748B] mb-2 flex items-center gap-1.5">${esc(gKey)} ${badge}</div>
            <div class="flex flex-wrap gap-2">${choices.map(ch => {
              const sel = wiz.customChoices[gKey] === ch;
              return `<button type="button" data-app-act="wiz-custom-choice" data-key="${esc(gKey)}" data-val="${esc(ch)}" class="px-3 py-2 rounded-xl border-2 text-xs font-extrabold ${sel ? 'border-brand bg-[#FEF2F2] text-brand' : 'border-[#E2E8F0]'}">${esc(ch)}</button>`;
            }).join('')}</div></div>`;
        });
      }

      const cls = dir === 'prev' ? 'wiz-anim-prev' : (dir === 'next' ? 'wiz-anim-next' : '');
      document.getElementById('wiz-body').innerHTML = `<div class="${cls}">${html}</div>`;
      if (wizSc) wizSc.scrollTop = dir ? 0 : prevWizScroll;
    }

    function toggleArr(arr, v) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); }
    function toggleBurgerSauce(sc) {
      if (!wiz) return;
      if (!Array.isArray(wiz.burgerSauces)) wiz.burgerSauces = [];
      const i = wiz.burgerSauces.indexOf(sc);
      if (i >= 0) wiz.burgerSauces.splice(i, 1);
      else {
        if (wiz.burgerSauces.length >= 2) wiz.burgerSauces.shift();
        wiz.burgerSauces.push(sc);
      }
      wiz.mainSauce = wiz.burgerSauces.join(', ');
    }
    function adjEx(name, price, d) {
      if (!wiz.extras[name]) wiz.extras[name] = { price, qty: 0 };
      wiz.extras[name].qty = Math.max(0, Math.min(5, wiz.extras[name].qty + d));
      if (!wiz.extras[name].qty) delete wiz.extras[name];
      renderWiz();
    }
    function pickIncSauce(name, max) {
      if (max === 1) wiz.includedSauces = [name];
      else if (wiz.includedSauces.length < max) wiz.includedSauces.push(name);
      else { wiz.includedSauces.shift(); wiz.includedSauces.push(name); }
      renderWiz();
    }
    function adjExSauce(name, d) {
      wiz.extraSauces[name] = Math.max(0, Math.min(5, (wiz.extraSauces[name] || 0) + d));
      if (!wiz.extraSauces[name]) delete wiz.extraSauces[name];
      renderWiz();
    }
    function showWizErr(msg, elId) {
      const e = document.getElementById('wiz-error'); e.textContent = msg; e.classList.remove('hidden');
      const g = elId && document.getElementById(elId);
      if (g) { g.classList.remove('err-shake'); void g.offsetWidth; g.classList.add('err-shake'); g.scrollIntoView({ behavior:'smooth', block:'center' }); }
    }

    let appWizAutoTimer = null;
    function appWizScheduleNext(expectedIdx) {
      if (appWizAutoTimer) clearTimeout(appWizAutoTimer);
      appWizAutoTimer = setTimeout(() => {
        appWizAutoTimer = null;
        if (!wiz || wiz.stepIdx !== expectedIdx) return;
        const steps = wizSteps();
        if (wiz.stepIdx < steps.length - 1) { wiz.stepIdx += 1; renderWiz('next'); }
      }, 250);
    }
    function appWizPickSide(id, name, extra) {
      if (!wiz) return;
      wiz.menuSide = { id, name, extra };
      renderWiz();
      appWizScheduleNext(wiz.stepIdx);
    }
    function appWizPickDrink(id) {
      if (!wiz) return;
      wiz.menuDrink = catalog.find(x => x.id === id) || null;
      renderWiz();
      appWizScheduleNext(wiz.stepIdx);
    }
    function wizPrev() { if (appWizAutoTimer) { clearTimeout(appWizAutoTimer); appWizAutoTimer = null; } if (wiz && wiz.stepIdx > 0) { wiz.stepIdx -= 1; renderWiz('prev'); } }
    function wizNext() {
      if (!wiz) return;
      const steps = wizSteps(); const cur = steps[wiz.stepIdx] || steps[0];
      if (cur.k === 'side' && !wiz.menuSide) return showWizErr('Choisissez votre accompagnement.', 'wiz-grp-side');
      if (cur.k === 'drink' && !wiz.menuDrink) return showWizErr('Choisissez votre boisson fraîche.', 'wiz-grp-drink');
      if (cur.k === 'sauces' && wiz.includedSauces.length < 2) return showWizErr('Sélectionnez 2 sauces incluses.', 'wiz-grp-sauces');
      if (wiz.kind === 'side') {
        const req = norm(wiz.prod.name).includes('box') ? 3 : 1;
        if (wiz.includedSauces.length < req) return showWizErr(`Sélectionnez ${req} sauce(s) incluse(s).`, 'wiz-grp-sauces');
      }
      if (cur.k === 'bmains') { const miss = wiz.fMains.findIndex(x => !x); if (miss >= 0) return showWizErr(`Choisissez le plat #${miss+1}.`, `wiz-bm-${miss}`); }
      if (cur.k === 'bdrinks') { const miss = wiz.fDrinks.findIndex(x => !x); if (miss >= 0) return showWizErr(`Choisissez la boisson #${miss+1}.`, `wiz-bd-${miss}`); }

      if (wiz.stepIdx < steps.length - 1) { wiz.stepIdx += 1; renderWiz('next'); return; }

      const p = wiz.prod, price = wizPrice();
      const exList = Object.entries(wiz.extras).map(([k, v]) => v.qty > 1 ? `${k} (x${v.qty})` : k)
        .concat(Object.entries(wiz.extraSauces).map(([k, q]) => q > 1 ? `Sauce ${k} (x${q})` : `Sauce ${k}`));

      const addedByName = tableGuest ? tableGuest.fullName : '';
      const pushCartItem = (obj) => {
        const enriched = { ...obj, addedBy: addedByName };
        if (activeTableNumber && tableGuest) {
          socket.emit('table_cart_add', { table: activeTableNumber, item: enriched, addedBy: addedByName });
        } else {
          cart.push(enriched);
        }
      };

      if (wiz.kind === 'bundle') {
        const bid = 'b_' + Date.now();
        wiz.fMains.forEach((m, i) => pushCartItem({ uid: `${bid}_m${i}`, productId: m.id, name: m.name, price: parseFloat(m.price||0), unitBasePrice: parseFloat(m.price||0), qty: 1, skip_oven: false, bundleId: bid, bundleName: p.name, bundleTargetPrice: price, image: getImg(m), removals: [], extras: [] }));
        if (wiz.fHasSide && wiz.fSide) {
          pushCartItem({ uid: `${bid}_s0`, productId: wiz.fSide.id || 0, name: wiz.fSide.name, price: parseFloat(wiz.fSide.price||3.50), unitBasePrice: parseFloat(wiz.fSide.price||3.50), qty: 1, skip_oven: false, bundleId: bid, bundleName: p.name, bundleTargetPrice: price, image: getImg(wiz.fSide), removals: [], extras: [] });
        }
        wiz.fDrinks.forEach((d, i) => pushCartItem({ uid: `${bid}_d${i}`, productId: d.id, name: d.name, price: parseFloat(d.price||0), unitBasePrice: parseFloat(d.price||0), qty: 1, skip_oven: true, bundleId: bid, bundleName: p.name, bundleTargetPrice: price, image: getImg(d), removals: [], extras: [] }));
      } else {
        const tierLbl = (wiz.kind === 'main' && wiz.isMenu) ? (wiz.menuTier === 'maxi' ? 'Menu Maxi / XL' : 'Menu Normal') : '';
        const customSummary = wiz.kind === 'custom'
          ? Object.entries(wiz.customChoices || {}).map(([k, v]) => `${k}: ${v}`)
              .concat(wiz.selectedVar ? Object.values(wiz.selectedVar.attributes || {}).filter(Boolean) : [])
          : [];
        pushCartItem({
          uid: 'w_' + Date.now(), productId: p.id, variationId: wiz.selectedVar ? wiz.selectedVar.id : 0,
          name: wiz.kind === 'sundae' || wiz.kind === 'milkshake' ? `${p.name} (${wiz.flavor})` : p.name,
          price, unitBasePrice: parseFloat(p.price||0), qty: 1, skip_oven: isSkipOven(p), role: wiz.role, image: getImg(p),
          menuTierLabel: tierLbl, menuSide: wiz.isMenu && wiz.menuSide ? wiz.menuSide.name : '', menuDrink: wiz.isMenu && wiz.menuDrink ? wiz.menuDrink.name : '',
          size: wiz.role === 'pizza' ? (PIZZA_SIZES.find(x => x.id === wiz.sizeId)?.label || '') : '',
          crust: wiz.role === 'pizza' ? (PIZZA_CRUSTS.find(x => x.id === wiz.crustId)?.label || '') : '',
          base: wiz.role === 'pizza' ? (PIZZA_BASES.find(x => x.id === wiz.baseId)?.label || '') : '',
          cooking: wiz.cooking, includedSauce: wiz.includedSauces.length ? wiz.includedSauces.join(', ') : (wiz.role === 'burger' || wiz.role === 'panuozzo' ? wiz.mainSauce : ''),
          flavor: (wiz.kind === 'sundae' || wiz.kind === 'milkshake') ? wiz.flavor : '', chantilly: (wiz.kind === 'sundae' || wiz.kind === 'milkshake') ? wiz.chantilly : '',
          removals: [...wiz.removals], extras: exList.concat(customSummary), note: wiz.note.trim()
        });
      }
      const nextBtn = document.getElementById('wiz-next');
      const img = getImg(p), nm = p.name;
      renderCart();
      flyToCart(nextBtn, img);
      closeWiz();
      showToast(nm + ' ajouté', img);
    }

    let appTipMode = 'none'; // 'none' | '1' | '2' | '5pct'
    let appSplitMode = 'off'; // 'off' | 'equal' | 'items'
    let appSplitPeople = 2;
    let appSplitItems = new Set();

    function computeSummary() {
      const sub = cart.reduce((s, i) => s + i.price * i.qty, 0);
      const byB = {};
      cart.forEach(i => {
        if (!i.bundleId || !i.bundleTargetPrice) return;
        if (!byB[i.bundleId]) byB[i.bundleId] = { name: i.bundleName, target: i.bundleTargetPrice, sum: 0 };
        byB[i.bundleId].sum += i.unitBasePrice * i.qty;
      });
      let disc = 0; const lbls = [];
      Object.values(byB).forEach(b => { if (b.sum > b.target) { disc += (b.sum - b.target); lbls.push(b.name); } });
      if (appPromo.total_discount > 0) { disc += appPromo.total_discount; lbls.push(...(appPromo.labels || [])); }
      if (appLoyalty.can_redeem && appLoyalty.redeem) { disc += appLoyalty.reward_value; lbls.push('Fidélité -' + appLoyalty.reward_value.toFixed(2).replace('.', ',') + ' €'); }
      disc = Math.min(sub, Number(disc.toFixed(2)));
      const afterDisc = Math.max(0, sub - disc);
      let tip = 0;
      if (afterDisc > 0) {
        if (appTipMode === '1') tip = 1;
        else if (appTipMode === '2') tip = 2;
        else if (appTipMode === '5pct') tip = Math.round(afterDisc * 0.05 * 100) / 100;
      }
      return { sub, disc, tip, discLabel: lbls.length ? lbls.join(' + ') : 'Remise', total: Number((afterDisc + tip).toFixed(2)) };
    }

    function setAppTipMode(mode) {
      appTipMode = ['none', '1', '2', '5pct'].includes(mode) ? mode : 'none';
      const wrap = document.getElementById('app-tip-btns');
      if (wrap) {
        wrap.querySelectorAll('[data-app-act="set-tip"]').forEach((b) => {
          const active = b.dataset.val === appTipMode;
          b.className = active
            ? 'py-1.5 rounded-lg bg-[#111827] text-[#FFFFFF] text-xs font-semibold'
            : 'py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] text-[#475569] text-xs font-semibold';
        });
      }
      renderCart();
    }

    function setAppSplitMode(mode) {
      appSplitMode = ['off', 'equal', 'items'].includes(mode) ? mode : 'off';
      if (appSplitMode === 'equal' && tableParticipants.length >= 2) {
        appSplitPeople = Math.min(8, Math.max(2, tableParticipants.length));
      }
      ['off', 'equal', 'items'].forEach((m) => {
        const btn = document.getElementById('app-split-' + m);
        if (!btn) return;
        const active = appSplitMode === m;
        btn.className = active
          ? 'px-2.5 py-1 rounded-lg bg-[#111827] text-[#FFFFFF] text-[11px] font-semibold'
          : 'px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] text-[#475569] text-[11px] font-semibold';
      });
      renderSplitPanel(computeSummary());
    }

    function renderSplitPanel(sum) {
      const panel = document.getElementById('app-split-panel');
      if (!panel) return;
      if (appSplitMode === 'off' || !cart.length) {
        panel.classList.add('hidden');
        panel.innerHTML = '';
        return;
      }
      panel.classList.remove('hidden');
      if (appSplitMode === 'equal') {
        const share = sum.total / Math.max(2, appSplitPeople);
        panel.innerHTML =
          '<div class="flex items-center justify-between gap-2 bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg px-3 py-2">' +
            '<span class="text-xs font-semibold text-[#475569]">Nombre de convives</span>' +
            '<div class="flex items-center gap-2">' +
              '<button type="button" data-app-act="split-people" data-val="-1" class="w-7 h-7 rounded-md bg-[#F1F5F9] font-bold text-xs">-</button>' +
              '<strong class="text-sm w-5 text-center">' + appSplitPeople + '</strong>' +
              '<button type="button" data-app-act="split-people" data-val="1" class="w-7 h-7 rounded-md bg-[#F1F5F9] font-bold text-xs">+</button>' +
            '</div>' +
          '</div>' +
          '<div class="flex items-center justify-between text-xs font-bold text-[#0F172A] px-1">' +
            '<span>Montant par personne</span>' +
            '<span class="text-brand text-sm">' + fmt(share) + '</span>' +
          '</div>';
      } else {
        let selSub = 0;
        const rows = cart.map((item, idx) => {
          const checked = appSplitItems.has(idx);
          const lineTotal = item.price * item.qty;
          if (checked) selSub += lineTotal;
          return '<button type="button" data-app-act="split-toggle-item" data-val="' + idx + '" class="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left text-xs ' +
            (checked ? 'bg-[#FEF2F2] border-brand text-[#0F172A] font-semibold' : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#475569]') + '">' +
            '<span class="truncate">' + (checked ? '✓ ' : '') + esc(item.qty + '× ' + item.name) + '</span>' +
            '<span class="shrink-0 font-bold">' + fmt(lineTotal) + '</span>' +
          '</button>';
        }).join('');
        const ratio = sum.sub > 0 ? Math.min(1, selSub / sum.sub) : 0;
        const myShare = Math.max(0, selSub - (sum.disc * ratio) + (sum.tip * ratio));
        panel.innerHTML =
          '<div class="space-y-1 max-h-36 overflow-y-auto">' + rows + '</div>' +
          '<div class="flex items-center justify-between text-xs font-bold text-[#0F172A] px-1 pt-1">' +
            '<span>Votre sélection</span>' +
            '<span class="text-brand text-sm">' + fmt(myShare) + '</span>' +
          '</div>';
      }
    }

    function changeQty(idx, d) {
      const it = cart[idx]; if (!it) return;
      if (activeTableNumber && tableGuest) {
        if (d < 0 && it.qty <= 1) socket.emit('table_cart_remove', { table: activeTableNumber, uid: it.uid });
        else socket.emit('table_cart_update', { table: activeTableNumber, uid: it.uid, delta: d });
        return;
      }
      if (it.bundleId && d < 0 && it.qty <= 1) cart = cart.filter(x => x.bundleId !== it.bundleId);
      else { it.qty += d; if (it.qty <= 0) cart.splice(idx, 1); }
      renderCart();
    }

    function renderCart() {
      const count = cart.reduce((s, i) => s + i.qty, 0);
      const sum = computeSummary();
      const badge = document.getElementById('nav-cart-badge');
      badge.textContent = count;
      badge.classList.toggle('hidden', count === 0);
      badge.classList.toggle('inline-flex', count > 0);
      updateFloatingCartBar(count, sum.total);
      const totalEl = document.getElementById('app-cart-total');
      if (window.PHMotion) window.PHMotion.animatePrice(totalEl, sum.total, fmt);
      else totalEl.textContent = fmt(sum.total);
      const dLine = document.getElementById('app-discount-line');
      if (sum.disc > 0) { dLine.classList.remove('hidden'); document.getElementById('app-discount-lbl').textContent = sum.discLabel; document.getElementById('app-discount-val').textContent = '-' + fmt(sum.disc); }
      else dLine.classList.add('hidden');
      const tLine = document.getElementById('app-tip-line');
      if (tLine) {
        if (sum.tip > 0) {
          tLine.classList.remove('hidden');
          const tv = document.getElementById('app-tip-val');
          if (tv) tv.textContent = '+' + fmt(sum.tip);
        } else {
          tLine.classList.add('hidden');
        }
      }
      renderSplitPanel(sum);

      const itemsEl = document.getElementById('app-cart-items');
      const upBox = document.getElementById('app-cart-upsell');
      if (!cart.length) {
        itemsEl.innerHTML = '<div class="app-surface bg-[#FFFFFF] rounded-2xl p-6 text-center text-xs text-[#6B7280] font-semibold">Votre panier est vide.</div>';
        upBox.classList.add('hidden');
        return;
      }
      itemsEl.innerHTML = cart.map((i, idx) => `
        <div class="ph-line-enter app-surface bg-[#FFFFFF] border border-[#ECECEF] rounded-2xl p-3.5 flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="font-display font-extrabold text-sm">${esc(i.name)} ${i.menuTierLabel ? `<span class="bg-[#FEF3C7] text-[#92400E] px-2 py-0.5 rounded-full text-[10px] ml-1">${esc(i.menuTierLabel)}</span>` : ''} ${i.bundleName ? `<span class="bg-[#F1F5F9] text-[#334155] px-2 py-0.5 rounded-full text-[10px] ml-1">${esc(i.bundleName)}</span>` : ''}</div>
            ${i.addedBy ? `<div class="mt-0.5"><span class="inline-flex items-center gap-1 bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] px-2 py-0.5 rounded-full text-[10px] font-extrabold">👤 Ajouté par ${esc(i.addedBy)}</span></div>` : ''}
            ${(i.size || i.crust || i.base || i.cooking) ? `<div class="text-[11px] text-[#6B7280] mt-0.5">${esc([i.size, i.crust, i.base, i.cooking ? 'Cuisson ' + i.cooking : ''].filter(Boolean).join(' • '))}</div>` : ''}
            ${(i.menuSide || i.menuDrink) ? `<div class="text-[11px] text-[#475569] pl-2 border-l-2 border-brand mt-1">${i.menuSide ? `<div>↳ ${esc(i.menuSide)}</div>` : ''}${i.menuDrink ? `<div>↳ ${esc(i.menuDrink)}</div>` : ''}${i.includedSauce ? `<div>↳ Sauces : ${esc(i.includedSauce)}</div>` : ''}</div>` : ''}
            ${i.removals && i.removals.length ? `<div class="flex flex-wrap gap-1 mt-1">${i.removals.map(r => `<span class="bg-[#FEF2F2] text-[#B91C1C] px-2 py-0.5 rounded-full text-[10px] font-bold">${esc(r)}</span>`).join('')}</div>` : ''}
            ${i.extras && i.extras.length ? `<div class="flex flex-wrap gap-1 mt-1">${i.extras.map(ex => `<span class="bg-[#ECFDF5] text-[#065F46] px-2 py-0.5 rounded-full text-[10px] font-bold">+ ${esc(ex)}</span>`).join('')}</div>` : ''}
            <div class="text-xs font-extrabold text-brand mt-1.5">${fmt(i.price * i.qty)}</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-app-act="cart-qty" data-idx="${idx}" data-delta="-1" class="app-subsurface w-8 h-8 rounded-lg bg-[#F7F7F8] font-bold">-</button>
            <span class="w-5 text-center text-xs font-extrabold">${i.qty}</span>
            <button type="button" data-app-act="cart-qty" data-idx="${idx}" data-delta="1" class="app-subsurface w-8 h-8 rounded-lg bg-[#F7F7F8] font-bold">+</button>
          </div>
        </div>
      `).join('');

      // Module Upsell Intelligent 1-clic juste avant le paiement
      const hasDrink = cart.some(i => i.menuDrink || i.role === 'drink');
      const hasDessert = cart.some(i => ['dessert','sundae','milkshake'].includes(i.role));
      const hasSauce = cart.some(i => i.role === 'sauce' || i.includedSauce);
      const picks = [];
      const addPick = (slug, lbl) => {
        const p = catalog.find(x => (x.categories||[]).some(c => c.slug === slug) && x.stock_status !== 'outofstock' && !cart.some(ci => ci.productId === x.id) && !norm(x.name).includes('1.25'));
        if (p) picks.push({ p, lbl });
      };
      if (!hasDrink) addPick('boissons', 'Boisson');
      if (!hasDessert) addPick('desserts', 'Dessert');
      if (!hasSauce) addPick('sauces', 'Sauce');
      if (picks.length < 3) addPick('sides-tapas', 'Accomp.');
      if (picks.length) {
        upBox.classList.remove('hidden');
        document.getElementById('app-upsell-rail').innerHTML = picks.slice(0, 4).map(({ p, lbl }) => `
          <div class="app-surface shrink-0 w-36 bg-[#FFFFFF] border border-[#ECECEF] rounded-xl p-2 flex flex-col gap-1.5 shadow-sm">
            <img src="${esc(getImg(p))}" alt="" class="w-full h-16 rounded-lg object-cover">
            <span class="text-[9px] font-extrabold uppercase text-brand">${lbl}</span>
            <div class="text-[11px] font-extrabold line-clamp-2 leading-tight">${esc(p.name)}</div>
            <div class="flex items-center justify-between mt-auto pt-1 gap-1">
              <strong class="text-xs">${fmt(p.price)}</strong>
              <button type="button" data-app-act="add-direct" data-pid="${p.id}" class="px-2.5 py-1 rounded-full bg-brand text-white text-[10px] font-extrabold">+ Ajouter</button>
            </div>
          </div>
        `).join('');
      } else upBox.classList.add('hidden');
    }

    // Enterprise v4.0 State (Service/Slots, Stripe, Promo, Loyalty, Web Push)
    let appService = { prep_time_minutes: 20, orders_paused: false, pause_message: '', slots: [] };
    let appSlotMode = 'ASAP';
    let appPromo = { code: '', total_discount: 0, labels: [] };
    let appLoyalty = { phone: '', points: 0, can_redeem: false, redeem: false, reward_value: 5 };
    let appStripeCfg = { enabled: false, demo_mode: true, publishable_key: '' };
    let appStripeObj = null;
    let appStripeElements = null;
    let appStripeClientSecret = '';

    async function loadAppEnterpriseState() {
      try {
        const sRes = await fetch('/api/service/slots');
        if (sRes.ok) applyAppService(await sRes.json());
      } catch (e) {}
      try {
        const pRes = await fetch('/api/payments/config');
        if (pRes.ok) {
          appStripeCfg = await pRes.json();
          const b = document.getElementById('app-pay-badge');
          const h = document.getElementById('app-pay-hint');
          if (appStripeCfg.enabled && appStripeCfg.publishable_key) {
            if (b) { b.textContent = 'Stripe Sécurisé (CB / Apple Pay / Google Pay)'; b.className = 'px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] text-[10px] font-extrabold'; }
            if (h) h.textContent = 'Paiement crypté Stripe (CB, Apple Pay, Google Pay).';
            loadStripeScript();
          }
        }
      } catch (e) {}
    }

    function loadStripeScript() {
      if (window.Stripe || document.getElementById('ph-stripe-js')) return;
      const s = document.createElement('script');
      s.id = 'ph-stripe-js';
      s.src = 'https://js.stripe.com/v3/';
      document.head.appendChild(s);
    }

    function applyAppService(svc) {
      appService = { ...appService, ...svc };
      const etaTxt = `~${appService.prep_time_minutes || 20} min`;
      const pill = document.getElementById('app-eta-pill');
      const slotEta = document.getElementById('app-slot-eta');
      if (pill) pill.textContent = appService.orders_paused ? 'Fermé' : etaTxt;
      if (slotEta) slotEta.textContent = etaTxt;

      const pauseBanner = document.getElementById('app-pause-banner');
      const pauseMsg = document.getElementById('app-pause-msg');
      const subBtn = document.getElementById('app-submit-order');
      if (pauseBanner) pauseBanner.classList.toggle('hidden', !appService.orders_paused);
      if (pauseMsg && appService.pause_message) pauseMsg.textContent = appService.pause_message;
      if (subBtn) {
        subBtn.disabled = Boolean(appService.orders_paused);
        subBtn.textContent = appService.orders_paused ? 'Commandes en ligne fermées' : 'Valider ma commande';
      }

      const sel = document.getElementById('app-slot-select');
      if (sel && Array.isArray(appService.slots)) {
        sel.innerHTML = appService.slots.filter(x => x.available).map(s => `<option value="${esc(s.label)}">${esc(s.label)}${s.tomorrow ? ' (Prochain service)' : ''} (${s.remaining} places)</option>`).join('');
      }
    }

    function setAppSlotMode(m) {
      appSlotMode = m;
      const b1 = document.getElementById('app-slot-asap'), b2 = document.getElementById('app-slot-later'), sel = document.getElementById('app-slot-select');
      b1.className = m === 'ASAP' ? 'py-2 rounded-xl bg-[#111827] text-[#FFFFFF] font-bold text-xs' : 'app-subsurface py-2 rounded-xl bg-[#F7F7F8] text-[#6B7280] font-bold text-xs';
      b2.className = m === 'LATER' ? 'py-2 rounded-xl bg-[#111827] text-[#FFFFFF] font-bold text-xs' : 'app-subsurface py-2 rounded-xl bg-[#F7F7F8] text-[#6B7280] font-bold text-xs';
      sel.classList.toggle('hidden', m !== 'LATER');
    }

    async function appValidatePromo() {
      const code = (document.getElementById('app-promo-code')?.value || '').trim().toUpperCase();
      const msg = document.getElementById('app-promo-msg');
      const sub = cart.reduce((s, i) => s + i.price * i.qty, 0);
      try {
        const res = await fetch('/api/promos/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, subtotal: sub })
        });
        const data = await res.json();
        msg.classList.remove('hidden');
        if (!res.ok || !data.valid) {
          appPromo = { code: '', total_discount: 0, labels: [] };
          msg.className = 'text-[11px] font-bold text-[#D62828]';
          msg.textContent = data.error || 'Code promo invalide.';
        } else {
          appPromo = { code: data.code || '', total_discount: data.total_discount || 0, labels: data.labels || [] };
          msg.className = 'text-[11px] font-bold text-[#16A34A]';
          msg.textContent = data.labels.length ? '✓ ' + data.labels.join(' • ') : '✓ Aucune remise active pour ce panier.';
        }
        renderCart();
      } catch (e) {}
    }

    async function appCheckLoyalty() {
      const phone = (document.getElementById('app-customer-phone')?.value || '').trim();
      const st = document.getElementById('app-loy-status');
      if (phone.replace(/\D/g, '').length < 8) {
        st.classList.remove('hidden');
        st.innerHTML = '<span class="text-[#D62828]">Saisissez un numéro valide (10 chiffres).</span>';
        return;
      }
      try {
        const res = await fetch('/api/loyalty/' + encodeURIComponent(phone));
        const data = await res.json();
        if (!res.ok) { st.classList.remove('hidden'); st.innerHTML = `<span class="text-[#D62828]">${esc(data.error || 'Erreur')}</span>`; return; }
        appLoyalty = { phone: data.phone, points: data.points, can_redeem: data.can_redeem, redeem: false, reward_value: data.reward_value_eur || 5 };
        st.classList.remove('hidden');
        st.innerHTML = `<span>Solde : <strong>${data.points} pts</strong> ${data.can_redeem ? '🎉' : `(${data.points_missing} pts avant -${data.reward_value_eur}€)`}</span>`
          + (data.can_redeem ? `<button type="button" data-app-act="toggle-loyalty" data-reward="${esc(data.reward_value_eur)}" class="px-2.5 py-1 rounded-lg bg-[#16A34A] text-[#FFFFFF] text-[11px] font-extrabold shrink-0">Utiliser -${data.reward_value_eur}€</button>` : '');
        renderCart();
      } catch (e) {}
    }

    function appB64ToU8(b64) {
      const pad = '='.repeat((4 - b64.length % 4) % 4);
      const raw = window.atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
      const out = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
      return out;
    }

    async function appEnablePushAlert() {
      const btn = document.getElementById('app-push-btn'), msg = document.getElementById('app-push-msg');
      const show = (t, ok) => { msg.textContent = t; msg.className = 'text-center text-[11px] font-bold ' + (ok ? 'text-[#16A34A]' : 'text-[#D62828]'); msg.classList.remove('hidden'); };
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return show('Notifications Push non supportées sur ce navigateur.', false);
      btn.disabled = true;
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') { btn.disabled = false; return show('Permission notification refusée.', false); }
        const k = await (await fetch('/api/push/vapid-public-key')).json();
        if (!k.enabled || !k.publicKey) { btn.disabled = false; return show('Clé Push non active.', false); }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appB64ToU8(k.publicKey) });
        await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order_id: Number(trackedOrderId) || 0, subscription: sub }) });
        btn.textContent = '✓ Alerte activée pour #' + (trackedOrderId || '');
        btn.className = 'w-full py-3 rounded-xl bg-[#16A34A] text-[#FFFFFF] font-display text-xs font-extrabold';
        show('Vous serez prévenu dès que votre commande sera prête !', true);
      } catch (e) { btn.disabled = false; show('Erreur activation Push.', false); }
    }

    async function submitMobileOrder() {
      const errEl = document.getElementById('app-cart-error'); errEl.classList.add('hidden');
      if (appService.orders_paused) { errEl.textContent = appService.pause_message || 'Les commandes en ligne sont actuellement fermées.'; errEl.classList.remove('hidden'); return; }
      if (!cart.length) { errEl.textContent = 'Ajoutez au moins un article avant de valider.'; errEl.classList.remove('hidden'); return; }
      const cname = document.getElementById('app-customer-name').value.trim();
      if (!cname) { errEl.textContent = 'Merci d\'indiquer votre prénom pour le retrait au comptoir.'; errEl.classList.remove('hidden'); return; }
      const cphone = (document.getElementById('app-customer-phone')?.value || '').trim();
      const cemail = (document.getElementById('app-customer-email')?.value || '').trim();
      const scheduledSlot = appSlotMode === 'LATER' ? (document.getElementById('app-slot-select')?.value || '') : '';
      const btn = document.getElementById('app-submit-order'); btn.disabled = true; btn.textContent = 'Validation en cours...';
      const sum = computeSummary();

      const useStripeOnline = appStripeCfg.enabled && appStripeCfg.publishable_key && window.Stripe && (!activeTableNumber || tablePayMode === 'online');
      let stripePaymentIntentId = '';
      if (useStripeOnline) {
        try {
          if (!appStripeElements) {
            const intentRes = await fetch('/api/payments/create-intent', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                line_items: cart.map(i => ({ product_id: i.productId, quantity: i.qty, price: i.price })),
                promo_code: appPromo.code,
                loyalty_phone: cphone,
                loyalty_redeem: Boolean(appLoyalty.can_redeem && appLoyalty.redeem)
              })
            });
            const intentData = await intentRes.json();
            if (intentData.mode === 'stripe' && intentData.client_secret) {
              appStripeObj = window.Stripe(appStripeCfg.publishable_key);
              appStripeClientSecret = intentData.client_secret;
              appStripeElements = appStripeObj.elements({ clientSecret: appStripeClientSecret, locale: 'fr' });
              const peEl = document.getElementById('app-stripe-element');
              const exEl = document.getElementById('app-stripe-express');
              peEl.classList.remove('hidden'); exEl.classList.remove('hidden');
              appStripeElements.create('expressCheckout').mount('#app-stripe-express');
              appStripeElements.create('payment').mount('#app-stripe-element');
              btn.disabled = false;
              btn.textContent = 'Confirmer le paiement ' + fmt(sum.total);
              return;
            }
          } else {
            const { error, paymentIntent } = await appStripeObj.confirmPayment({ elements: appStripeElements, redirect: 'if_required' });
            if (error) {
              errEl.textContent = error.message || 'Paiement refusé.'; errEl.classList.remove('hidden');
              btn.disabled = false; btn.textContent = 'Confirmer le paiement ' + fmt(sum.total);
              return;
            }
            if (paymentIntent) stripePaymentIntentId = paymentIntent.id;
          }
        } catch (se) {
          errEl.textContent = 'Erreur Stripe : ' + se.message; errEl.classList.remove('hidden');
          btn.disabled = false; btn.textContent = 'Valider ma commande';
          return;
        }
      }

      const tableGuestSet = new Set();
      tableParticipants.forEach(p => { if (p && p.fullName) tableGuestSet.add(p.fullName); });
      cart.forEach(i => { if (i && i.addedBy) tableGuestSet.add(i.addedBy); });
      if (tableGuest && tableGuest.fullName) tableGuestSet.add(tableGuest.fullName);
      const tableGuestsList = Array.from(tableGuestSet);

      const safeTableSlug = String(activeTableNumber || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      const cleanEmailVal = String(cemail || '').trim();
      const safeBillingEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmailVal)
        ? cleanEmailVal
        : (safeTableSlug ? `table-${safeTableSlug}@pizzahub.local` : 'client@pizzahub.local');

      const payload = {
        payment_method: stripePaymentIntentId ? 'stripe' : (activeTableNumber ? (tablePayMode === 'online' ? 'stripe' : 'table_counter') : 'cod'),
        payment_method_title: stripePaymentIntentId
          ? 'Stripe (CB / Apple Pay / Google Pay)'
          : (activeTableNumber ? (tablePayMode === 'online' ? `Table ${activeTableNumber} (Paiement en ligne)` : `Table ${activeTableNumber} (À régler au comptoir)`) : 'App Mobile (Mode Démo / Comptoir)'),
        set_paid: Boolean(stripePaymentIntentId),
        stripe_payment_intent_id: stripePaymentIntentId,
        table_number: activeTableNumber || '',
        table_guests: activeTableNumber ? tableGuestsList : [],
        scheduled_slot: scheduledSlot,
        promo_code: appPromo.code || '',
        loyalty_phone: cphone,
        loyalty_redeem: Boolean(appLoyalty.can_redeem && appLoyalty.redeem),
        status: 'processing',
        customer_note: [
          document.getElementById('app-customer-note').value.trim() || (activeTableNumber ? `Commande à table QR — Table ${activeTableNumber}` : 'Commande App Mobile PWA'),
          sum.tip > 0 ? `Pourboire équipe : +${fmt(sum.tip)}` : '',
          appSplitMode === 'equal' ? `Addition partagée (${appSplitPeople} parts)` : (appSplitMode === 'items' && appSplitItems.size ? 'Addition partagée par plat' : '')
        ].filter(Boolean).join(' | '),
        tip_amount: sum.tip || 0,
        billing: {
          first_name: String(activeTableNumber && tableGuestsList.length ? tableGuestsList.join(', ') : (cname || 'Client')).trim(),
          last_name: activeTableNumber ? `[TABLE ${activeTableNumber}]` : `[${orderType}]`,
          phone: String(cphone || '').trim(),
          email: safeBillingEmail
        },
        line_items: cart.map(i => {
          const meta = [];
          if (i.skip_oven) meta.push({ key: '_skip_oven', value: '1' });
          if (i.addedBy) meta.push({ key: 'Convive', value: String(i.addedBy).trim() });
          if (activeTableNumber) meta.push({ key: 'Table', value: `Table ${activeTableNumber}` });
          if (i.menuTierLabel) meta.push({ key: 'Menu', value: String(i.menuTierLabel) });
          if (i.size) meta.push({ key: 'Format', value: String(i.size) });
          if (i.crust) meta.push({ key: 'Pâte', value: String(i.crust) });
          if (i.base) meta.push({ key: 'Base', value: String(i.base) });
          if (i.cooking) meta.push({ key: 'Cuisson', value: String(i.cooking) });
          if (i.menuSide) meta.push({ key: 'Accompagnement', value: String(i.menuSide) });
          if (i.menuDrink) meta.push({ key: 'Boisson', value: String(i.menuDrink) });
          if (i.includedSauce) meta.push({ key: 'Sauces incluses', value: String(i.includedSauce) });
          if (i.flavor) meta.push({ key: 'Parfum', value: String(i.flavor) });
          if (i.chantilly) meta.push({ key: 'Chantilly', value: String(i.chantilly) });
          if (i.removals && i.removals.length) meta.push({ key: 'Retraits', value: i.removals.map(String).join(', ') });
          if (i.extras && i.extras.length) meta.push({ key: 'Extras', value: i.extras.map(String).join(', ') });
          if (i.note) meta.push({ key: 'Note', value: String(i.note) });
          if (i.bundleName) meta.push({ key: 'Formule', value: String(i.bundleName) });
          const safePid = parseInt(i.productId || i.id, 10) || 0;
          const safeQty = Math.max(1, parseInt(i.qty, 10) || 1);
          const safePrice = Number(i.price) || 0;
          return {
            product_id: safePid, name: i.menuTierLabel ? `${i.name} (${i.menuTierLabel})` : String(i.name || 'Article'),
            quantity: safeQty, price: safePrice, subtotal: (safePrice * safeQty).toFixed(2), total: (safePrice * safeQty).toFixed(2),
            skip_oven: Boolean(i.skip_oven), added_by: String(i.addedBy || ''), menu_tier: String(i.menuTierLabel || ''), menu_side: String(i.menuSide || ''), menu_drink: String(i.menuDrink || ''),
            size: String(i.size || ''), crust: String(i.crust || ''), base: String(i.base || ''), cooking: String(i.cooking || ''),
            included_sauce: String(i.includedSauce || ''), removals: Array.isArray(i.removals) ? i.removals : [], extras: Array.isArray(i.extras) ? i.extras : [], note: String(i.note || ''),
            bundle_name: String(i.bundleName || i.menuTierLabel || ''), meta_data: meta
          };
        })
      };
      if (sum.disc > 0) payload.fee_lines = [{ name: sum.discLabel, total: (-sum.disc).toFixed(2) }];

      try {
        const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        const created = await res.json();
        if (!res.ok) throw new Error(created.error || ('HTTP ' + res.status));
        if (window.PHMerchandising && cart.length) {
          const firstLbl = cart[0].menuTierLabel ? `${cart[0].name} (${cart[0].menuTierLabel})` : cart[0].name;
          const extraCnt = cart.reduce((s, i) => s + i.qty, 0) - 1;
          window.PHMerchandising.saveLastOrder(window.PH_TENANT_ID, {
            order_id: created.id,
            total: sum.total,
            summary: extraCnt > 0 ? `${firstLbl} + ${extraCnt} autre(s)` : firstLbl,
            items: JSON.parse(JSON.stringify(cart))
          });
          renderReorderCard();
        }
        if (activeTableNumber) {
          socket.emit('table_order_submit', { table: activeTableNumber, order_id: created.id });
        }
        cart = []; appPromo = { code: '', total_discount: 0, labels: [] }; appLoyalty.redeem = false; appStripeElements = null;
        renderCart();
        trackedOrderId = String(created.id);
        try {
          localStorage.setItem('ph_active_order_id', trackedOrderId);
          localStorage.setItem('ph_last_tracked_order_' + (window.PH_TENANT_ID || 'default'), trackedOrderId);
          localStorage.setItem('ph_last_tracked_order', trackedOrderId);
        } catch (e) {}
        const trackTarget = `/track.html?order=${encodeURIComponent(trackedOrderId)}&tenant=${encodeURIComponent(window.PH_TENANT_ID || 'default')}`;
        window.location.href = trackTarget;
      } catch (e) {
        errEl.textContent = e.message || 'Impossible d\'envoyer la commande. Réessayez.'; errEl.classList.remove('hidden');
      } finally {
        btn.disabled = false; btn.textContent = 'Valider ma commande';
      }
    }

    function trackByInput() {
      const val = document.getElementById('app-track-input').value.trim();
      if (!val) return;
      trackedOrderId = val; localStorage.setItem('ph_active_order_id', val); fetchTrackOrder(val);
    }

    async function fetchTrackOrder(id) {
      const err = document.getElementById('app-track-error'), card = document.getElementById('app-track-card');
      err.classList.add('hidden');
      try {
        const cleanId = String(id || '').replace(/^#/, '').trim();
        const tid = encodeURIComponent(window.PH_TENANT_ID || new URLSearchParams(window.location.search).get('tenant') || 'default');
        const res = await fetch('/api/orders/' + encodeURIComponent(cleanId) + '/track?tenant=' + tid);
        if (!res.ok) throw new Error('Ticket introuvable');
        const data = await res.json();
        card.classList.remove('hidden');
        document.getElementById('app-track-num').textContent = '#' + (data.order_number || data.id);
        const tblPill = document.getElementById('app-track-table-pill');
        if (tblPill) {
          const tNum = data.table_number || activeTableNumber || '';
          if (tNum) {
            tblPill.textContent = '🍽️ Table ' + tNum;
            tblPill.classList.remove('hidden');
          } else {
            tblPill.classList.add('hidden');
          }
        }
        const stg = data.stage || data.kds_stage || 'prep';
        const stepIdx = ({ received: 0, prep: 1, cooking: 1, oven: 1, ready: 2, completed: 2 })[stg] ?? 1;
        const badgeLabels = ['Reçue en cuisine', 'En préparation', stg === 'completed' ? 'Commande servie' : 'Prête !'];
        const badgeEl = document.getElementById('app-track-badge');
        badgeEl.textContent = badgeLabels[stepIdx];
        badgeEl.className = 'inline-block px-3.5 py-1.5 rounded-full text-xs font-extrabold ' + (stepIdx >= 2 ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#FEF2F2] text-brand');
        const etaEl = document.getElementById('app-track-eta');
        if (etaEl) {
          etaEl.textContent = stepIdx >= 2 ? (stg === 'completed' ? 'Bon appétit !' : '🎉 Votre commande est prête') : ('⏱ ~' + (Number(data.eta_minutes) || 6) + ' min estimées');
        }
        const progEl = document.getElementById('app-track-progress');
        if (progEl) {
          progEl.style.width = [25, 62, 100][stepIdx] + '%';
          progEl.className = 'h-full rounded-full transition-all duration-500 ease-out ' + (stepIdx >= 2 ? 'bg-[#16A34A]' : 'bg-brand');
        }
        const stepDefs = [
          { ico: '✓', lbl: 'Reçue' },
          { ico: '👨‍🍳', lbl: 'En préparation' },
          { ico: '🎉', lbl: 'Prête' }
        ];
        document.getElementById('app-track-steps').innerHTML = stepDefs.map((s, i) => {
          const active = i === stepIdx && stg !== 'completed';
          const done = i <= stepIdx;
          return `<div class="py-2.5 px-1.5 rounded-xl flex flex-col items-center gap-1 transition ${done ? (stepIdx >= 2 ? 'bg-[#16A34A] text-white' : 'bg-brand text-white') : 'app-subsurface bg-[#F7F7F8] text-[#6B7280]'} ${active ? 'ph-step-active-pulse' : ''}"><span class="text-sm leading-none">${done && i < stepIdx ? '✓' : s.ico}</span><span>${s.lbl}</span></div>`;
        }).join('');
        const rawItems = Array.isArray(data.items) ? data.items : (Array.isArray(data.line_items) ? data.line_items : []);
        document.getElementById('app-track-items').innerHTML = rawItems.map(li => {
          const details = [li.format, li.crust, li.base, li.cooking, li.menu_side, li.menu_drink, li.included_sauce, ...(Array.isArray(li.extras) ? li.extras : [])].filter(Boolean);
          return `<div class="pb-1.5 border-b border-[#E5E7EB]/60 last:border-0 last:pb-0">
            <div class="flex justify-between gap-2"><span><strong>${li.quantity}x</strong> ${esc(li.name)}</span>${li.total ? `<span class="font-bold shrink-0">${esc(li.total)} €</span>` : ''}</div>
            ${details.length ? `<div class="text-[11px] text-[#64748B] font-semibold mt-0.5">${esc(details.join(' • '))}</div>` : ''}
          </div>`;
        }).join('') || '<div class="text-[#6B7280]">Détail disponible au comptoir.</div>';
      } catch (e) { card.classList.add('hidden'); err.textContent = 'Commande #' + id + ' non trouvée.'; err.classList.remove('hidden'); }
    }

    socket.on('catalog_stock_updated', (p) => {
      if (!p || !p.product_id) return;
      const tid = parseInt(p.product_id, 10);
      catalog = catalog.map(x => parseInt(x.id, 10) === tid ? { ...x, stock_status: p.stock_status } : x);
      renderProducts();
    });
    ['order_stage_updated', 'kds_stage_changed', 'order_ready', 'order_completed'].forEach(evt => {
      socket.on(evt, (p) => { if (trackedOrderId && p && String(p.order_id || p.id) === String(trackedOrderId)) fetchTrackOrder(trackedOrderId); });
    });

    socket.on('service_status_updated', (svc) => { applyAppService(svc); });

    initTableModeIfNeeded();
    loadAppEnterpriseState();
    loadCatalog();
    renderReorderCard();
    renderCart();
  

// === Délégation d'événements CSP stricte (0 attribut HTML on*=) ===
document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-app-form]');
  if (!form) return;
  if (form.dataset.appForm === 'confirm-guest') {
    e.preventDefault();
    confirmTableGuest();
  }
});

document.addEventListener('input', (e) => {
  const inp = e.target.closest('[data-app-input]');
  if (!inp) return;
  if (inp.dataset.appInput === 'wiz-note' && wiz) {
    wiz.note = inp.value;
  }
});

document.addEventListener('click', (e) => {
  const bd = e.target.closest('[data-app-backdrop]');
  if (bd && e.target === bd) {
    const kind = bd.dataset.appBackdrop;
    if (kind === 'guests') closeTableGuestsModal();
    else if (kind === 'wiz') closeWiz();
    else if (kind === 'filter') closeFilterSheet();
    return;
  }
  const el = e.target.closest('[data-app-act]');
  if (!el) return;
  if (el.dataset.stop === '1') e.stopPropagation();
  const act = el.dataset.appAct;
  const val = el.dataset.val || '';
  if (act === 'switch-tab') switchTab(val);
  else if (act === 'close-guests') closeTableGuestsModal();
  else if (act === 'open-guests') openTableGuestsModal();
  else if (act === 'open-filter') openFilterSheet();
  else if (act === 'close-filter') closeFilterSheet();
  else if (act === 'reset-filters') resetAppFilters();
  else if (act === 'set-order-type') setOrderType(val);
  else if (act === 'set-slot-mode') setAppSlotMode(val);
  else if (act === 'validate-promo') appValidatePromo();
  else if (act === 'check-loyalty') appCheckLoyalty();
  else if (act === 'set-tpay-mode') setTablePayMode(val);
  else if (act === 'set-tip') setAppTipMode(val);
  else if (act === 'set-split-mode') setAppSplitMode(val);
  else if (act === 'split-people') {
    appSplitPeople = Math.min(8, Math.max(2, appSplitPeople + Number(val || 0)));
    renderSplitPanel(computeSummary());
  }
  else if (act === 'split-toggle-item') {
    const idx = Number(val);
    if (appSplitItems.has(idx)) appSplitItems.delete(idx);
    else appSplitItems.add(idx);
    renderSplitPanel(computeSummary());
  }
  else if (act === 'submit-order') submitMobileOrder();
  else if (act === 'track-input') trackByInput();
  else if (act === 'enable-push') appEnablePushAlert();
  else if (act === 'close-wiz') closeWiz();
  else if (act === 'wiz-prev') wizPrev();
  else if (act === 'wiz-next') wizNext();
  else if (act === 'pick-cat') { activeCat = val; renderCats(); renderProducts(); }
  else if (act === 'pick-cat-sheet') { activeCat = val; renderCats(); renderProducts(); renderFilterSheet(); }
  else if (act === 'pick-tag') { activeTag = val; renderProducts(); renderFilterSheet(); }
  else if (act === 'pick-sort') { activeSort = val; renderProducts(); renderFilterSheet(); }
  else if (act === 'clear-search-reset') { const s = document.getElementById('app-search'); if (s) s.value = ''; resetAppFilters(); }
  else if (act === 'tap-product') tapProduct(Number(el.dataset.pid), el);
  else if (act === 'wiz-solo') { if (wiz) { wiz.isMenu = false; renderWiz(); } }
  else if (act === 'wiz-menu') { if (wiz) { wiz.isMenu = true; wiz.menuTier = 'normal'; renderWiz(); } }
  else if (act === 'wiz-size') { if (wiz) { wiz.sizeId = val; renderWiz(); } }
  else if (act === 'wiz-base') { if (wiz) { wiz.baseId = val; renderWiz(); } }
  else if (act === 'wiz-removal') { if (wiz) { toggleArr(wiz.removals, val); renderWiz(); } }
  else if (act === 'wiz-adj-ex') adjEx(el.dataset.name || '', Number(el.dataset.price || 0), Number(el.dataset.delta || 0));
  else if (act === 'wiz-cooking') { if (wiz) { wiz.cooking = val; renderWiz(); } }
  else if (act === 'wiz-burger-sauce') { if (wiz) { toggleBurgerSauce(val); renderWiz(); } }
  else if (act === 'wiz-pick-side') appWizPickSide(Number(el.dataset.id), el.dataset.name || '', Number(el.dataset.extra || 0));
  else if (act === 'wiz-pick-drink') appWizPickDrink(Number(el.dataset.id));
  else if (act === 'wiz-inc-sauce') pickIncSauce(el.dataset.name || '', Number(el.dataset.req || 1));
  else if (act === 'wiz-flavor') { if (wiz) { wiz.flavor = val; renderWiz(); } }
  else if (act === 'wiz-chantilly') { if (wiz) { wiz.chantilly = val; renderWiz(); } }
  else if (act === 'wiz-fmain') { if (wiz) { wiz.fMains[Number(el.dataset.idx)] = catalog.find((x) => x.id === Number(el.dataset.pid)); renderWiz(); } }
  else if (act === 'wiz-fside') { if (wiz) { wiz.fSide = catalog.find((x) => x.id === Number(el.dataset.pid)); renderWiz(); } }
  else if (act === 'wiz-fdrink') { if (wiz) { wiz.fDrinks[Number(el.dataset.idx)] = catalog.find((x) => x.id === Number(el.dataset.pid)); renderWiz(); } }
  else if (act === 'wiz-var') { if (wiz && wiz.prod && Array.isArray(wiz.prod.variations)) { wiz.selectedVar = wiz.prod.variations[Number(el.dataset.idx)]; renderWiz(); } }
  else if (act === 'wiz-custom-choice') { if (wiz) { wiz.customChoices[el.dataset.key || ''] = val; renderWiz(); } }
  else if (act === 'cart-qty') changeQty(Number(el.dataset.idx), Number(el.dataset.delta));
  else if (act === 'add-direct') addDirect(catalog.find((x) => x.id === Number(el.dataset.pid)), el);
  else if (act === 'toggle-loyalty') {
    appLoyalty.redeem = !appLoyalty.redeem;
    renderCart();
    const rw = el.dataset.reward || '';
    el.textContent = appLoyalty.redeem ? ('✓ -' + rw + '€ actif') : ('Utiliser -' + rw + '€');
  }
});
