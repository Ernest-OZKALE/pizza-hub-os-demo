(function () {
  const STORAGE_KEY = 'ph_tv_studio_state_v1';
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtPrice = (n) => {
    const val = Number(String(n || '0').replace(',', '.'));
    return (Number.isFinite(val) ? val : 0).toFixed(2).replace('.', ',') + ' €';
  };

  const IMG_POOL = {
    boxSmash: '/demo-images/ph-box-smash.jpg',
    boxChicken: '/demo-images/ph-box-chicken.jpg',
    menuFamille: '/demo-images/ph-menu-famille-pizzas.jpg',
    menuDuo: '/demo-images/ph-menu-duo-pizzas.jpg',
    burgerClassic: '/demo-images/ph-bur-classic-smash.jpg',
    burgerBacon: '/demo-images/ph-bur-double-bacon-boeuf.jpg',
    burgerCrispy: '/demo-images/ph-bur-chicken-crispy.jpg',
    burgerTruffle: '/demo-images/ph-bur-truffle-smash.jpg',
    pizzaMargh: '/demo-images/ph-piz-margherita.jpg',
    pizzaReine: '/demo-images/ph-piz-reine-poulet.jpg',
    pizza4F: '/demo-images/ph-piz-4fromages.jpg',
    pizzaTruffe: '/demo-images/ph-piz-4fromages-truffe.jpg',
    pizzaChevre: '/demo-images/ph-piz-chevre-miel.jpg',
    pizzaOrient: '/demo-images/ph-piz-orientale-merguez.jpg',
    tenders: '/demo-images/ph-side-tenders-x5.jpg',
    fritesCheddar: '/demo-images/ph-side-frites-cheddar.jpg',
    mozza: '/demo-images/ph-side-mozza-sticks-x6.jpg',
    tiramisu: '/demo-images/ph-des-tiramisu.jpg',
    cookie: '/demo-images/ph-des-cookie-pepites.jpg',
    fondant: '/demo-images/ph-des-fondant-chocolat.jpg',
    mousse: '/demo-images/ph-des-mousse-chocolat.jpg'
  };

  const PRESET_PACKS = {
    fastfood: {
      orientation: 'portrait',
      screens: [
        {
          id: 's1',
          name: 'Écran 1 : Boxes',
          template: 'diner-damier',
          title: 'BOXES ET FORMULES',
          subtitle: 'Servi chaud avec frites cheddar et boisson 33 cl',
          accent: '#D91E18',
          checker: true,
          items: [
            { name: 'STARTER BOX', desc: '1 Smash, 4 Tenders, Frites, Boisson', price: '9.90', img: IMG_POOL.boxSmash },
            { name: 'MAINSTREAM BOX', desc: '1 Crispy Chicken, 6 Mozza Sticks, Boisson', price: '10.90', img: IMG_POOL.boxChicken },
            { name: 'FAMILY BOX', desc: '4 Smash Burgers, 12 Tenders, 4 Frites, 1,5 L', price: '34.90', img: IMG_POOL.burgerBacon }
          ]
        },
        {
          id: 's2',
          name: 'Écran 2 : Burgers',
          template: 'red-impact',
          title: 'SMASH BURGERS',
          subtitle: 'Pain brioché toasté minute',
          accent: '#D91E18',
          checker: true,
          items: [
            { name: 'CLASSIC SMASH', desc: 'Double steak, cheddar fondu', price: '8.50', img: IMG_POOL.burgerClassic },
            { name: 'DOUBLE BACON', desc: 'Steak, bacon fumé, sauce maison', price: '9.90', img: IMG_POOL.burgerBacon },
            { name: 'CHICKEN CRISPY', desc: 'Filet pané croustillant, salade', price: '8.90', img: IMG_POOL.burgerCrispy },
            { name: 'TRUFFLE SMASH', desc: 'Crème truffe, oignons confits', price: '11.50', img: IMG_POOL.burgerTruffle },
            { name: 'TENDERS X5', desc: 'Poulet mariné, 2 sauces', price: '6.90', img: IMG_POOL.tenders },
            { name: 'FRITES CHEDDAR', desc: 'Cheddar affiné et oignons frits', price: '4.50', img: IMG_POOL.fritesCheddar }
          ]
        },
        {
          id: 's3',
          name: 'Écran 3 : Desserts',
          template: 'fresh-desserts',
          title: 'DESSERTS',
          subtitle: 'TIRAMISU PISTACHE',
          accent: '#D91E18',
          checker: false,
          items: [
            { name: 'Tiramisu Pistache Maison', desc: 'Mascarpone fouetté, éclats pistache', price: '5.90', img: IMG_POOL.tiramisu },
            { name: 'Cookie Pépites Chaud', desc: 'Chocolat noir 70 %', price: '3.50', img: IMG_POOL.cookie },
            { name: 'Fondant Chocolat', desc: 'Cœur coulant servi tiède', price: '4.90', img: IMG_POOL.fondant },
            { name: 'Mousse Chocolat', desc: 'Recette artisanale', price: '4.50', img: IMG_POOL.mousse },
            { name: 'Milkshake Vanille', desc: 'Chantilly maison', price: '4.90', img: IMG_POOL.tiramisu },
            { name: 'Milkshake Speculoos', desc: 'Coulis caramel beurre salé', price: '5.20', img: IMG_POOL.cookie }
          ]
        }
      ]
    },
    kids_combos: {
      orientation: 'portrait',
      screens: [
        {
          id: 's1',
          name: 'Écran 1 : Menu Enfant',
          template: 'kids-poster',
          title: 'UN GRAND MENU POUR LES PETITS',
          subtitle: 'BURGER / TENDERS / FRITES / COMPOTE / BOISSON',
          accent: '#D91E18',
          checker: true,
          items: [
            { name: 'MENU ENFANT COMPLET', desc: 'Cheeseburger ou 4 Tenders + Frites + Boisson', price: '6.50', img: IMG_POOL.boxChicken }
          ]
        },
        {
          id: 's2',
          name: 'Écran 2 : Iconique',
          template: 'iconique-split',
          title: 'ICONIQUE BURGERS',
          subtitle: 'En menu +2,50 € avec frites et boisson',
          accent: '#D91E18',
          checker: true,
          items: [
            { name: 'CHEESE', desc: 'Steak, cheddar', price: '5.50', img: IMG_POOL.burgerClassic },
            { name: 'CRISPY', desc: 'Poulet pané', price: '6.50', img: IMG_POOL.burgerCrispy },
            { name: 'TRUFFLE', desc: 'Sauce truffe', price: '8.90', img: IMG_POOL.burgerTruffle },
            { name: 'LONG BACON', desc: 'Double bacon, cheddar affiné, frites', price: '7.90', img: IMG_POOL.burgerBacon },
            { name: 'LONG CHICKEN', desc: 'Double filet croustillant, sauce poivre', price: '7.90', img: IMG_POOL.burgerCrispy }
          ]
        },
        {
          id: 's3',
          name: 'Écran 3 : Desserts',
          template: 'fresh-desserts',
          title: 'DESSERTS',
          subtitle: 'GLACE PISTACHE CROUSTILLANTE',
          accent: '#D91E18',
          checker: false,
          items: [
            { name: 'Coupe Pistache Croustillante', desc: 'Glace vanille, praliné pistache', price: '5.90', img: IMG_POOL.tiramisu },
            { name: 'Tiramisu Caramel', desc: 'Biscuit café maison', price: '4.50', img: IMG_POOL.tiramisu },
            { name: 'Fondant Chocolat', desc: 'Cœur chaud', price: '4.90', img: IMG_POOL.fondant },
            { name: 'Cookie Géant', desc: 'Pépites chocolat lait', price: '3.20', img: IMG_POOL.cookie }
          ]
        }
      ]
    },
    pizzeria: {
      orientation: 'portrait',
      screens: [
        {
          id: 's1',
          name: 'Écran 1 : Pizzas',
          template: 'trattoria-farine',
          title: 'PIZZAS AU FEU DE BOIS',
          subtitle: 'Pâte maturée 48 heures, farine italienne',
          accent: '#B91C1C',
          checker: false,
          items: [
            { name: 'MARGHERITA', desc: 'Tomate San Marzano, mozzarella fior di latte, basilic', price: '11.50', img: IMG_POOL.pizzaMargh },
            { name: 'REINE', desc: 'Tomate, mozzarella, jambon blanc, champignons frais', price: '13.50', img: IMG_POOL.pizzaReine },
            { name: '4 FROMAGES TRUFFE', desc: 'Gorgonzola, chèvre, parmesan, crème de truffe', price: '15.90', img: IMG_POOL.pizzaTruffe },
            { name: 'CHÈVRE MIEL', desc: 'Crème fraîche, bûche de chèvre, miel de fleurs', price: '14.50', img: IMG_POOL.pizzaChevre }
          ]
        },
        {
          id: 's2',
          name: 'Écran 2 : Formules',
          template: 'diner-damier',
          title: 'FORMULES PARTAGE',
          subtitle: 'À emporter ou sur place tous les soirs',
          accent: '#B91C1C',
          checker: true,
          items: [
            { name: 'MENU DUO', desc: '2 Pizzas au choix + 2 Boissons 33 cl', price: '26.90', img: IMG_POOL.menuDuo },
            { name: 'MENU FAMILLE', desc: '3 Pizzas + 1 Entrée à partager + 1,5 L', price: '39.90', img: IMG_POOL.menuFamille },
            { name: 'ORIENTALE', desc: 'Merguez artisanale, poivrons grillés, olives', price: '14.50', img: IMG_POOL.pizzaOrient }
          ]
        }
      ]
    },
    bistrot: {
      orientation: 'landscape',
      screens: [
        {
          id: 's1',
          name: 'Écran 1 : Carte',
          template: 'bistrot-colonnes',
          title: 'LA CARTE DU JOUR',
          subtitle: 'Produits frais préparés sur place',
          accent: '#B91C1C',
          checker: false,
          items: [
            { name: 'Margherita Classique', desc: 'Tomate, fior di latte, basilic', price: '11.50', img: IMG_POOL.pizzaMargh },
            { name: '4 Fromages Affinés', desc: 'Mozzarella, chèvre, bleu, emmental', price: '13.90', img: IMG_POOL.pizza4F },
            { name: 'Classic Smash Burger', desc: 'Double steak haché frais, cheddar', price: '12.50', img: IMG_POOL.burgerClassic },
            { name: 'Double Bacon Smash', desc: 'Bacon fumé, oignons caramélisés', price: '14.50', img: IMG_POOL.burgerBacon },
            { name: 'Tenders Maison x5', desc: 'Filet mariné, sauce barbecue', price: '7.50', img: IMG_POOL.tenders },
            { name: 'Mozza Sticks x6', desc: 'Panure dorée, sauce tomate', price: '6.50', img: IMG_POOL.mozza }
          ]
        },
        {
          id: 's2',
          name: 'Écran 2 : Desserts',
          template: 'fresh-desserts',
          title: 'DESSERTS MAISON',
          subtitle: 'TIRAMISU DU CHEF',
          accent: '#15803D',
          checker: false,
          items: [
            { name: 'Tiramisu Artisanal', desc: 'Café arabica, cacao amer', price: '5.50', img: IMG_POOL.tiramisu },
            { name: 'Fondant Chocolat Noir', desc: 'Servi tiède', price: '5.50', img: IMG_POOL.fondant },
            { name: 'Mousse au Chocolat', desc: 'Chocolat 70 %', price: '4.90', img: IMG_POOL.mousse },
            { name: 'Cookie Pépites', desc: 'Sorti du four', price: '3.50', img: IMG_POOL.cookie }
          ]
        }
      ]
    }
  };

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  let state = null;
  let selectedIdx = 0;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.screens) && parsed.screens.length > 0) {
          return parsed;
        }
      }
    } catch (_) {}
    return clone(PRESET_PACKS.fastfood);
  }

  function saveState(label) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      const el = document.getElementById('tv-autosave-status');
      if (el) el.textContent = label || 'Sauvegarde automatique active';
    } catch (_) {}
  }

  function renderScreenCard(scr, idx) {
    const isSel = idx === selectedIdx;
    const isPortrait = state.orientation !== 'landscape';
    const sizeCls = isPortrait ? 'tv-screen-portrait' : 'tv-screen-landscape';
    const items = Array.isArray(scr.items) ? scr.items : [];
    const checkerHtml = scr.checker ? '<div class="tv-checker w-full shrink-0"></div>' : '';
    const checkerInvHtml = scr.checker ? '<div class="tv-checker-inv w-full shrink-0"></div>' : '';

    let inner = '';

    if (scr.template === 'red-impact') {
      inner = `
        <div class="h-full flex flex-col text-white" style="background: ${esc(scr.accent)};">
          ${checkerInvHtml}
          <div class="px-5 pt-4 pb-2">
            <div class="font-poster text-4xl font-extrabold uppercase tracking-tight leading-none">${esc(scr.title)}</div>
            <div class="text-xs font-medium text-white/85 mt-1">${esc(scr.subtitle)}</div>
          </div>
          <div class="p-4 pt-2 grid ${isPortrait ? 'grid-cols-2' : 'grid-cols-3'} gap-3 flex-1 content-start">
            ${items.slice(0, 6).map((it) => `
              <div class="rounded-xl bg-black/15 p-2 flex flex-col justify-between gap-1.5 overflow-hidden">
                <div class="font-poster text-base font-extrabold uppercase leading-tight truncate">${esc(it.name)}</div>
                <div class="relative aspect-[4/3] rounded-lg overflow-hidden bg-white/10">
                  <img src="${esc(it.img || IMG_POOL.burgerClassic)}" alt="${esc(it.name)}" class="w-full h-full object-cover">
                  <span class="tv-price-tag-inv num-slashed whitespace-nowrap font-poster text-sm font-extrabold px-2 py-0.5 rounded-md absolute bottom-1.5 right-1.5">${esc(fmtPrice(it.price))}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (scr.template === 'kids-poster') {
      const hero = items[0] || { name: 'MENU ENFANT', desc: 'Burger, Frites, Boisson', price: '6.50', img: IMG_POOL.boxChicken };
      const words = String(scr.title || 'MENU ENFANT').split(' ');
      const splitAt = Math.max(1, Math.ceil(words.length / 2));
      const topLine = words.slice(0, splitAt).join(' ');
      const bottomLine = words.slice(splitAt).join(' ');
      inner = `
        <div class="h-full flex flex-col justify-between text-white" style="background: ${esc(scr.accent)};">
          ${checkerInvHtml}
          <div class="px-5 pt-4 text-center space-y-1">
            <div class="font-poster text-5xl font-extrabold uppercase leading-[0.94]">${esc(topLine)}</div>
            ${bottomLine ? `<div class="font-poster tv-outline-title text-5xl font-extrabold uppercase leading-[0.94]">${esc(bottomLine)}</div>` : ''}
            <div class="text-xs font-bold uppercase tracking-wide pt-2 text-white/95">${esc(scr.subtitle)}</div>
          </div>
          ${checkerInvHtml}
          <div class="p-5 flex-1 flex flex-col justify-end gap-3">
            <div class="relative rounded-2xl overflow-hidden bg-white p-2 shadow-lg">
              <img src="${esc(hero.img || IMG_POOL.boxChicken)}" alt="${esc(hero.name)}" class="w-full h-48 object-cover rounded-xl">
              <span class="tv-price-tag num-slashed font-poster text-3xl font-extrabold px-3.5 py-1 rounded-lg absolute bottom-4 left-4">${esc(fmtPrice(hero.price))}</span>
            </div>
            <div class="text-center text-xs font-semibold text-white/90">${esc(hero.desc)}</div>
          </div>
        </div>
      `;
    } else if (scr.template === 'iconique-split') {
      const topItems = items.slice(0, 3);
      const bottomItems = items.slice(3, 5);
      inner = `
        <div class="h-full flex flex-col" style="background: ${esc(scr.accent)};">
          ${checkerInvHtml}
          <div class="px-4 pt-3 pb-2 text-center text-white">
            <div class="font-poster text-3xl font-extrabold uppercase leading-none">${esc(scr.title)}</div>
            <div class="text-xs text-white/85 mt-1">${esc(scr.subtitle)}</div>
          </div>
          <div class="px-4 pb-3 grid grid-cols-3 gap-2 text-white">
            ${topItems.map((it) => `
              <div class="text-center space-y-1">
                <div class="aspect-square rounded-xl overflow-hidden bg-white/15">
                  <img src="${esc(it.img || IMG_POOL.burgerClassic)}" alt="${esc(it.name)}" class="w-full h-full object-cover">
                </div>
                <div class="font-poster text-sm font-extrabold uppercase leading-none">${esc(it.name)}</div>
                <div class="num-slashed text-xs font-bold">${esc(fmtPrice(it.price))}</div>
              </div>
            `).join('')}
          </div>
          <div class="m-3 mt-1 rounded-2xl bg-white text-[#291C1A] p-3.5 flex-1 flex flex-col justify-between gap-2.5">
            ${(bottomItems.length ? bottomItems : items.slice(0, 2)).map((it, bi) => `
              <div class="flex items-center gap-3 ${bi === 1 ? 'flex-row-reverse' : ''}">
                <div class="w-28 h-24 rounded-xl overflow-hidden shrink-0 bg-[#F5EEEC]">
                  <img src="${esc(it.img || IMG_POOL.burgerBacon)}" alt="${esc(it.name)}" class="w-full h-full object-cover">
                </div>
                <div class="min-w-0 flex-1">
                  <div class="font-poster text-2xl font-extrabold uppercase leading-none" style="color: ${esc(scr.accent)};">${esc(it.name)}</div>
                  <div class="text-xs text-[#5E4A46] mt-1 leading-snug">${esc(it.desc)}</div>
                  <span class="tv-price-tag num-slashed inline-block mt-1.5 font-poster text-base font-extrabold px-2.5 py-0.5 rounded-md">${esc(fmtPrice(it.price))}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (scr.template === 'fresh-desserts') {
      const star = items[0] || { name: 'Tiramisu Maison', desc: 'Recette du chef', price: '5.90', img: IMG_POOL.tiramisu };
      const rest = items.slice(1);
      inner = `
        <div class="h-full flex flex-col bg-white text-[#291C1A]">
          <div class="px-5 pt-4 pb-2">
            <div class="font-poster text-4xl font-extrabold uppercase leading-none" style="color: ${esc(scr.accent)};">${esc(scr.title)}</div>
          </div>
          <div class="mx-4 rounded-2xl tv-fresh-band p-4 flex items-center justify-between gap-3">
            <div class="min-w-0 space-y-2">
              <div class="font-poster text-2xl font-extrabold uppercase leading-tight text-[#1E3A1E]">${esc(scr.subtitle || star.name)}</div>
              <div class="inline-block bg-white border-2 px-3 py-1 rounded-xl font-poster text-2xl font-extrabold num-slashed" style="border-color: ${esc(scr.accent)}; color: ${esc(scr.accent)};">
                ${esc(fmtPrice(star.price))}
              </div>
            </div>
            <div class="w-28 h-28 rounded-2xl overflow-hidden shrink-0 shadow-md bg-white">
              <img src="${esc(star.img || IMG_POOL.tiramisu)}" alt="${esc(star.name)}" class="w-full h-full object-cover">
            </div>
          </div>
          <div class="p-4 grid grid-cols-2 gap-x-4 gap-y-3 flex-1 content-start">
            ${rest.map((it) => `
              <div class="border-b border-[#E7DDD9] pb-2">
                <div class="flex items-baseline justify-between gap-1.5">
                  <div class="font-poster text-base font-extrabold uppercase leading-tight" style="color: ${esc(scr.accent)};">${esc(it.name)}</div>
                  <div class="num-slashed text-xs font-bold text-[#291C1A] shrink-0">${esc(fmtPrice(it.price))}</div>
                </div>
                <div class="text-[11px] text-[#5E4A46] mt-0.5 leading-snug">${esc(it.desc)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (scr.template === 'trattoria-farine') {
      inner = `
        <div class="h-full flex flex-col bg-[#FCF7F4] text-[#291C1A] p-5">
          <div class="border-b-2 pb-3 mb-4" style="border-color: ${esc(scr.accent)};">
            <div class="font-poster text-4xl font-extrabold uppercase leading-none" style="color: ${esc(scr.accent)};">${esc(scr.title)}</div>
            <div class="text-xs font-medium text-[#5E4A46] mt-1">${esc(scr.subtitle)}</div>
          </div>
          <div class="space-y-3 flex-1">
            ${items.slice(0, 5).map((it) => `
              <div class="flex items-center gap-3 bg-white rounded-xl p-2.5 border border-[#ECE0DA]">
                <div class="w-20 h-16 rounded-lg overflow-hidden shrink-0">
                  <img src="${esc(it.img || IMG_POOL.pizzaMargh)}" alt="${esc(it.name)}" class="w-full h-full object-cover">
                </div>
                <div class="min-w-0 flex-1">
                  <div class="font-poster text-xl font-extrabold uppercase leading-none">${esc(it.name)}</div>
                  <div class="text-xs text-[#5E4A46] mt-0.5 leading-snug">${esc(it.desc)}</div>
                </div>
                <div class="tv-price-tag num-slashed font-poster text-lg font-extrabold px-2.5 py-1 rounded-lg shrink-0">${esc(fmtPrice(it.price))}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (scr.template === 'bistrot-colonnes') {
      inner = `
        <div class="h-full flex flex-col bg-white text-[#291C1A] p-6">
          <div class="flex items-end justify-between gap-4 border-b-2 pb-3 mb-5" style="border-color: ${esc(scr.accent)};">
            <div>
              <div class="font-poster text-4xl font-extrabold uppercase leading-none">${esc(scr.title)}</div>
              <div class="text-xs font-medium text-[#5E4A46] mt-1">${esc(scr.subtitle)}</div>
            </div>
            <div class="text-xs font-semibold uppercase tracking-wide" style="color: ${esc(scr.accent)};">Prix TTC service compris</div>
          </div>
          <div class="grid ${isPortrait ? 'grid-cols-1' : 'grid-cols-2'} gap-x-8 gap-y-4 flex-1 content-start">
            ${items.map((it) => `
              <div class="flex items-start justify-between gap-3 border-b border-[#EFE6E2] pb-2.5">
                <div class="min-w-0">
                  <div class="text-sm font-bold text-[#291C1A]">${esc(it.name)}</div>
                  <div class="text-xs text-[#5E4A46] mt-0.5">${esc(it.desc)}</div>
                </div>
                <div class="num-slashed font-poster text-xl font-extrabold shrink-0" style="color: ${esc(scr.accent)};">${esc(fmtPrice(it.price))}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else {
      // diner-damier (défaut inspiré photo 1)
      const topTwo = items.slice(0, 2);
      const heroBox = items[2] || items[0];
      inner = `
        <div class="h-full flex flex-col bg-white text-[#291C1A]">
          ${checkerHtml}
          <div class="px-4 pt-3 pb-1 text-center">
            <div class="font-poster text-3xl font-extrabold uppercase leading-none" style="color: ${esc(scr.accent)};">${esc(scr.title)}</div>
            <div class="text-[11px] font-medium text-[#5E4A46] mt-0.5">${esc(scr.subtitle)}</div>
          </div>
          <div class="px-4 py-2 grid grid-cols-2 gap-3">
            ${topTwo.map((it) => `
              <div class="space-y-1.5">
                <div class="font-poster text-lg font-extrabold uppercase leading-none" style="color: ${esc(scr.accent)};">${esc(it.name)}</div>
                <div class="relative rounded-xl overflow-hidden aspect-[4/3] bg-[#F5EEEC]">
                  <img src="${esc(it.img || IMG_POOL.boxSmash)}" alt="${esc(it.name)}" class="w-full h-full object-cover">
                  <span class="tv-price-tag num-slashed font-poster text-lg font-extrabold px-2 py-0.5 rounded-md absolute bottom-1.5 right-1.5">${esc(fmtPrice(it.price))}</span>
                </div>
                <div class="text-[10.5px] text-[#5E4A46] leading-tight">${esc(it.desc)}</div>
              </div>
            `).join('')}
          </div>
          ${heroBox ? `
            <div class="px-4 pb-4 pt-2 mt-auto">
              <div class="rounded-2xl bg-[#FCF6F5] border border-[#F0DEDC] p-3 flex items-center gap-3">
                <div class="min-w-0 flex-1 space-y-1.5">
                  <div class="font-poster text-2xl font-extrabold uppercase leading-[0.95]" style="color: ${esc(scr.accent)};">${esc(heroBox.name)}</div>
                  <div class="text-xs text-[#5E4A46] leading-snug">${esc(heroBox.desc)}</div>
                  <span class="tv-price-tag num-slashed whitespace-nowrap inline-block font-poster text-xl font-extrabold px-3 py-0.5 rounded-lg">${esc(fmtPrice(heroBox.price))}</span>
                </div>
                <div class="w-32 h-28 rounded-xl overflow-hidden shrink-0 bg-white">
                  <img src="${esc(heroBox.img || IMG_POOL.menuFamille)}" alt="${esc(heroBox.name)}" class="w-full h-full object-cover">
                </div>
              </div>
            </div>
          ` : ''}
        </div>
      `;
    }

    return `
      <div class="space-y-2 ${isPortrait ? '' : 'w-full'}">
        <div class="flex items-center justify-between gap-2 px-1">
          <span class="text-xs font-semibold text-[#5E4A46]">${esc(scr.name || ('Écran ' + (idx + 1)))}</span>
          <button type="button" data-select-screen="${idx}" class="text-xs font-semibold ${isSel ? 'text-[#C0261D]' : 'text-[#5E4A46] underline'} cursor-pointer">
            ${isSel ? 'En cours d\'édition' : 'Modifier cet écran'}
          </button>
        </div>
        <div data-select-screen="${idx}" style="--tv-accent: ${esc(scr.accent || '#D91E18')};" class="tv-screen-canvas ${sizeCls} ${isSel ? 'is-selected' : ''} cursor-pointer">
          ${inner}
        </div>
      </div>
    `;
  }

  function renderAll() {
    const wall = document.getElementById('tv-wall-container');
    const selector = document.getElementById('tv-screen-selector');
    const itemsBox = document.getElementById('tv-items-editor');
    const scr = state.screens[selectedIdx] || state.screens[0];
    if (!scr) return;

    const btnP = document.getElementById('tv-orient-portrait');
    const btnL = document.getElementById('tv-orient-landscape');
    if (btnP && btnL) {
      const isP = state.orientation !== 'landscape';
      btnP.className = isP ? 'min-h-[36px] px-3 rounded-md bg-white text-[#291C1A] text-xs font-semibold cursor-pointer' : 'min-h-[36px] px-3 rounded-md text-[#6B5753] text-xs font-semibold cursor-pointer';
      btnL.className = !isP ? 'min-h-[36px] px-3 rounded-md bg-white text-[#291C1A] text-xs font-semibold cursor-pointer' : 'min-h-[36px] px-3 rounded-md text-[#6B5753] text-xs font-semibold cursor-pointer';
    }

    if (selector) {
      selector.innerHTML = state.screens.map((s, i) => `
        <button type="button" data-select-screen="${i}" class="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${i === selectedIdx ? 'bg-[#C0261D] text-white' : 'bg-[#F5EEEC] text-[#291C1A]'}">
          Écran ${i + 1}
        </button>
      `).join('');
    }

    const tplEl = document.getElementById('tv-tpl-select');
    const titleEl = document.getElementById('tv-title-input');
    const subEl = document.getElementById('tv-subtitle-input');
    const colorEl = document.getElementById('tv-color-select');
    const chkEl = document.getElementById('tv-checker-toggle');

    if (tplEl) tplEl.value = scr.template;
    if (titleEl && document.activeElement !== titleEl) titleEl.value = scr.title || '';
    if (subEl && document.activeElement !== subEl) subEl.value = scr.subtitle || '';
    if (colorEl) colorEl.value = scr.accent || '#D91E18';
    if (chkEl) chkEl.checked = Boolean(scr.checker);

    if (itemsBox) {
      itemsBox.innerHTML = (scr.items || []).map((it, idx) => `
        <div class="rounded-xl border hairline bg-[#FCF8F7] p-2.5 space-y-2">
          <div class="flex items-center gap-2">
            <input type="text" maxlength="40" data-item-idx="${idx}" data-item-field="name" value="${esc(it.name)}" aria-label="Nom du plat" class="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg border hairline bg-white text-xs font-semibold text-[#291C1A]">
            <input type="text" maxlength="10" data-item-idx="${idx}" data-item-field="price" value="${esc(it.price)}" aria-label="Prix" class="w-20 min-h-[38px] px-2 rounded-lg border hairline bg-white text-xs font-code text-right text-[#291C1A]">
            <button type="button" data-remove-item="${idx}" aria-label="Supprimer ce plat" class="w-9 h-9 rounded-lg btn-quiet text-xs font-bold cursor-pointer">&times;</button>
          </div>
          <input type="text" maxlength="90" data-item-idx="${idx}" data-item-field="desc" value="${esc(it.desc)}" aria-label="Description" placeholder="Ingrédients ou formule..." class="w-full min-h-[36px] px-2.5 rounded-lg border hairline bg-white text-xs text-[#5E4A46]">
        </div>
      `).join('');
    }

    if (wall) {
      wall.innerHTML = state.screens.map((s, i) => renderScreenCard(s, i)).join('');
    }
  }

  state = loadState();
  renderAll();

  document.querySelectorAll('[data-tv-pack]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pack = PRESET_PACKS[btn.dataset.tvPack];
      if (!pack) return;
      state = clone(pack);
      selectedIdx = 0;
      saveState('Pack appliqué et enregistré');
      renderAll();
    });
  });

  document.getElementById('tv-orient-portrait')?.addEventListener('click', () => {
    state.orientation = 'portrait';
    saveState();
    renderAll();
  });
  document.getElementById('tv-orient-landscape')?.addEventListener('click', () => {
    state.orientation = 'landscape';
    saveState();
    renderAll();
  });

  document.getElementById('tv-tpl-select')?.addEventListener('change', (e) => {
    state.screens[selectedIdx].template = e.target.value;
    saveState();
    renderAll();
  });
  document.getElementById('tv-title-input')?.addEventListener('input', (e) => {
    state.screens[selectedIdx].title = e.target.value;
    saveState();
    renderAll();
  });
  document.getElementById('tv-subtitle-input')?.addEventListener('input', (e) => {
    state.screens[selectedIdx].subtitle = e.target.value;
    saveState();
    renderAll();
  });
  document.getElementById('tv-color-select')?.addEventListener('change', (e) => {
    state.screens[selectedIdx].accent = e.target.value;
    saveState();
    renderAll();
  });
  document.getElementById('tv-checker-toggle')?.addEventListener('change', (e) => {
    state.screens[selectedIdx].checker = e.target.checked;
    saveState();
    renderAll();
  });

  document.getElementById('tv-add-item-btn')?.addEventListener('click', () => {
    const scr = state.screens[selectedIdx];
    scr.items.push({ name: 'NOUVELLE OFFRE', desc: 'Composition au choix', price: '11.90', img: IMG_POOL.pizzaMargh });
    saveState();
    renderAll();
  });

  document.getElementById('tv-randomize-btn')?.addEventListener('click', () => {
    const templates = ['diner-damier', 'red-impact', 'kids-poster', 'iconique-split', 'fresh-desserts', 'trattoria-farine', 'bistrot-colonnes'];
    const accents = ['#D91E18', '#B91C1C', '#C2410C', '#15803D', '#7C2D12'];
    const cur = state.screens[selectedIdx];
    const nextIdx = (templates.indexOf(cur.template) + 1) % templates.length;
    cur.template = templates[nextIdx];
    cur.accent = accents[nextIdx % accents.length];
    saveState('Nouveau style proposé');
    renderAll();
  });

  document.getElementById('tv-reset-btn')?.addEventListener('click', () => {
    state = clone(PRESET_PACKS.fastfood);
    selectedIdx = 0;
    saveState('Studio réinitialisé');
    renderAll();
  });

  document.getElementById('tv-present-btn')?.addEventListener('click', () => {
    document.body.classList.add('is-present-mode');
  });
  document.getElementById('tv-exit-present')?.addEventListener('click', () => {
    document.body.classList.remove('is-present-mode');
  });

  document.addEventListener('click', (e) => {
    const sel = e.target.closest('[data-select-screen]');
    if (sel) {
      selectedIdx = Number(sel.dataset.selectScreen) || 0;
      renderAll();
      return;
    }
    const rem = e.target.closest('[data-remove-item]');
    if (rem) {
      const i = Number(rem.dataset.removeItem);
      const scr = state.screens[selectedIdx];
      if (scr && scr.items.length > 1) {
        scr.items.splice(i, 1);
        saveState();
        renderAll();
      }
    }
  });

  document.getElementById('tv-items-editor')?.addEventListener('input', (e) => {
    const inp = e.target.closest('[data-item-idx]');
    if (!inp) return;
    const i = Number(inp.dataset.itemIdx);
    const field = inp.dataset.itemField;
    const item = state.screens[selectedIdx]?.items?.[i];
    if (item && field) {
      item[field] = inp.value;
      saveState();
      const wall = document.getElementById('tv-wall-container');
      if (wall) wall.innerHTML = state.screens.map((s, idx) => renderScreenCard(s, idx)).join('');
    }
  });

  window.addEventListener('pagehide', () => saveState('Sauvegardé'));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveState('Sauvegardé');
  });
})();
