/**
 * PIZZA HUB OS — MOTEUR DE MERCHANDISING & CLASSEMENT INTELLIGENT (merchandising-engine.js)
 * Partagé par Borne (kiosk.html), App Mobile (app.html), Caisse POS (pos.html) et Site WordPress (4 skins).
 * - Ordre strict et immuable des 9 catégories (Menus & Box #1 -> Sauces Maison #9)
 * - Contexte horaire automatique (Midi 11h00-14h30 / Soir 18h00-23h30)
 * - Tri par popularité réelle (sales_count Multi-Tenant) + badges N°1 DES VENTES / POPULAIRE
 * - Filtre anti-parasite (exclut sauces & produits < 2,50 € de la vue d'accueil)
 * - Persistance locale « Commander à nouveau en 1 clic » isolée par tenant_id
 */
(function (global) {
  'use strict';

  const STRICT_CATEGORY_ORDER = [
    { slug: 'menus-box',       label: 'Menus & Box',              short: 'Menus & Box',   icon: '🎁' },
    { slug: 'pizzas',          label: 'Pizzas',                   short: 'Pizzas',        icon: '🍕' },
    { slug: 'burgers-smash',   label: 'Burgers Smash',            short: 'Burgers Smash', icon: '🍔' },
    { slug: 'sides-entrees',   label: 'Sides & Entrées',          short: 'Sides & Entrées',icon: '🍟' },
    { slug: 'desserts',        label: 'Desserts',                 short: 'Desserts',      icon: '🍨' },
    { slug: 'boissons',        label: 'Boissons',                 short: 'Boissons',      icon: '🥤' }
  ];

  const CAT_RANK_MAP = {};
  STRICT_CATEGORY_ORDER.forEach(function (c, idx) { CAT_RANK_MAP[c.slug] = idx; });

  function norm(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function getCategorySlugs(prod) {
    if (!prod) return [];
    if (Array.isArray(prod.categories)) {
      return prod.categories.map(function (c) {
        return typeof c === 'string' ? norm(c) : norm(c && (c.slug || c.name || ''));
      }).filter(Boolean);
    }
    if (prod.filter_group) return [norm(prod.filter_group)];
    return [];
  }

  function getPrimaryCategorySlug(prod) {
    const slugs = getCategorySlugs(prod);
    for (let i = 0; i < STRICT_CATEGORY_ORDER.length; i++) {
      if (slugs.indexOf(STRICT_CATEGORY_ORDER[i].slug) !== -1) {
        return STRICT_CATEGORY_ORDER[i].slug;
      }
    }
    if (slugs.indexOf('formules') !== -1) return 'menus-box';
    if (slugs.indexOf('sides-tapas') !== -1 || slugs.indexOf('entrees-sides') !== -1 || slugs.indexOf('accompagnements') !== -1) return 'sides-entrees';
    const n = norm(prod && prod.name);
    if (n.indexOf('menu ') !== -1 || n.indexOf('box ') !== -1) return 'menus-box';
    if (n.indexOf('burger') !== -1 || n.indexOf('smash') !== -1) return 'burgers-smash';
    if (n.indexOf('frite') !== -1 || n.indexOf('tender') !== -1 || n.indexOf('mozzarella') !== -1 || n.indexOf('onion') !== -1) return 'sides-entrees';
    if (n.indexOf('tiramisu') !== -1 || n.indexOf('fondant') !== -1 || n.indexOf('cookie') !== -1 || n.indexOf('mousse') !== -1) return 'desserts';
    if (n.indexOf('coca') !== -1 || n.indexOf('oasis') !== -1 || n.indexOf('ice tea') !== -1 || n.indexOf('eau ') !== -1) return 'boissons';
    return 'pizzas';
  }

  function getCategoryRank(prod) {
    const slug = getPrimaryCategorySlug(prod);
    return CAT_RANK_MAP[slug] !== undefined ? CAT_RANK_MAP[slug] : 50;
  }

  function getPrice(prod) {
    return parseFloat((prod && (prod.price ?? prod.regular_price)) || 0) || 0;
  }

  function getSalesCount(prod) {
    return Math.max(0, Number((prod && prod.sales_count) || 0) || 0);
  }

  /**
   * Filtre anti-parasite : exclut les sauces et petits produits unitaires < 2,50 €
   * de la vue d'accueil et des recommandations principales.
   */
  function isNoiseProduct(prod) {
    if (!prod) return true;
    const cat = getPrimaryCategorySlug(prod);
    if (cat === 'sauces') return true;
    const price = getPrice(prod);
    if (price > 0 && price < 2.50) return true;
    const n = norm(prod.name);
    if (n.startsWith('sauce ') || n.indexOf('pot de sauce') !== -1) return true;
    return false;
  }

  /**
   * Contexte horaire automatique :
   * - Midi (11h00 - 14h30) : Menu Midi Express, Menu Solo, Panuozzos
   * - Soir (18h00 - 23h30) : Menu Duo, Menu Famille XXL, Box Partage, Signatures
   */
  function getMealContext(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const mins = d.getHours() * 60 + d.getMinutes();
    if (mins >= 11 * 60 && mins <= 14 * 60 + 30) {
      return {
        key: 'lunch',
        badge: '☀️ Spécial Midi',
        title: 'Nos Incontournables du Midi',
        subtitle: 'Menus Express, Solo & Panuozzos chauds prêts en quelques minutes'
      };
    }
    if (mins >= 18 * 60 && mins <= 23 * 60 + 30) {
      return {
        key: 'dinner',
        badge: '🌙 Sélection Soirée',
        title: 'Nos Incontournables du Soir',
        subtitle: 'Menus Duo, Famille XXL, Box à partager & Signatures au four 450°C'
      };
    }
    return {
      key: 'allday',
      badge: '🔥 Best-Sellers',
      title: 'Nos Incontournables',
      subtitle: 'Nos Menus & créations signatures les plus commandés'
    };
  }

  function computeContextBoost(prod, ctxKey) {
    const n = norm((prod && prod.name) || '');
    const cat = getPrimaryCategorySlug(prod);
    let score = 0;

    if (ctxKey === 'lunch') {
      if (n.indexOf('midi') !== -1 || n.indexOf('express') !== -1) score += 120;
      if (n.indexOf('solo') !== -1) score += 95;
      if (cat === 'panuozzos-wraps') score += 75;
      if (cat === 'menus-box' && n.indexOf('famille') === -1 && n.indexOf('duo') === -1) score += 60;
      if (cat === 'burgers-smash') score += 40;
      if (cat === 'pizzas') score += 35;
    } else if (ctxKey === 'dinner') {
      if (n.indexOf('duo') !== -1) score += 120;
      if (n.indexOf('famille') !== -1 || n.indexOf('xxl') !== -1) score += 115;
      if (n.indexOf('box') !== -1 || n.indexOf('partage') !== -1) score += 100;
      if (cat === 'menus-box') score += 70;
      if (n.indexOf('truffe') !== -1 || n.indexOf('burrata') !== -1 || n.indexOf('double smash') !== -1 || n.indexOf('signature') !== -1) score += 65;
      if (cat === 'pizzas' || cat === 'burgers-smash') score += 45;
    } else {
      if (cat === 'menus-box') score += 90;
      if (cat === 'pizzas' || cat === 'burgers-smash') score += 55;
      if (n.indexOf('signature') !== -1 || n.indexOf('double smash') !== -1 || n.indexOf('margherita') !== -1 || n.indexOf('truffe') !== -1) score += 45;
    }

    if (prod && prod.featured) score += 25;
    return score;
  }

  /**
   * Trie une liste de produits par popularité réelle (sales_count), disponibilité et pertinence.
   */
  function sortProductsByPopularity(list, opts) {
    const options = opts || {};
    const ctxKey = options.contextKey || getMealContext().key;
    const preserveCatOrder = Boolean(options.preserveCategoryOrder);

    return (Array.isArray(list) ? list.slice() : []).sort(function (a, b) {
      const oosA = a && a.stock_status === 'outofstock' ? 1 : 0;
      const oosB = b && b.stock_status === 'outofstock' ? 1 : 0;
      if (oosA !== oosB) return oosA - oosB;

      if (preserveCatOrder) {
        const rA = getCategoryRank(a);
        const rB = getCategoryRank(b);
        if (rA !== rB) return rA - rB;
      }

      const sA = getSalesCount(a);
      const sB = getSalesCount(b);
      if (sA !== sB) return sB - sA;

      const cA = computeContextBoost(a, ctxKey);
      const cB = computeContextBoost(b, ctxKey);
      if (cA !== cB) return cB - cA;

      return getPrice(b) - getPrice(a);
    });
  }

  /**
   * Construit la vue d'accueil intelligente « Nos Incontournables » :
   * - Exclut automatiquement sauces & produits < 2,50 €
   * - Adapte la mise en avant au contexte horaire (Midi vs Soir) + ventes réelles
   */
  function getFeaturedHomeProducts(catalog, limit, dateObj) {
    const max = Math.max(4, Number(limit || 12));
    const ctx = getMealContext(dateObj);
    const eligible = (Array.isArray(catalog) ? catalog : []).filter(function (p) {
      if (!p || isNoiseProduct(p)) return false;
      const cat = getPrimaryCategorySlug(p);
      // En vue d'accueil, privilégie les produits à forte conversion (pas les canettes seules en tête)
      if (cat === 'boissons' && getPrice(p) < 3.5) return false;
      return true;
    });

    const scored = eligible.map(function (p) {
      const sales = getSalesCount(p);
      const cat = getPrimaryCategorySlug(p);
      const oosPenalty = p.stock_status === 'outofstock' ? -10000 : 0;
      const catWeight = cat === 'menus-box' ? 50 : (cat === 'pizzas' || cat === 'burgers-smash' ? 35 : (cat === 'panuozzos-wraps' ? 25 : 10));
      const score = oosPenalty + (sales * 30) + computeContextBoost(p, ctx.key) + catWeight;
      return { prod: p, score: score };
    });

    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, max).map(function (x) { return x.prod; });
  }

  /**
   * Top 12 « Favoris / Rush » pour la Caisse POS style Zelty / Square.
   */
  function getPosRushFavorites(catalog, limit) {
    const max = Math.max(6, Number(limit || 12));
    const eligible = (Array.isArray(catalog) ? catalog : []).filter(function (p) {
      return p && !isNoiseProduct(p);
    });
    const ctx = getMealContext();
    const sorted = eligible.slice().sort(function (a, b) {
      const oosA = a.stock_status === 'outofstock' ? 1 : 0;
      const oosB = b.stock_status === 'outofstock' ? 1 : 0;
      if (oosA !== oosB) return oosA - oosB;
      const sA = getSalesCount(a);
      const sB = getSalesCount(b);
      if (sA !== sB) return sB - sA;
      return computeContextBoost(b, ctx.key) - computeContextBoost(a, ctx.key);
    });
    return sorted.slice(0, max);
  }

  /**
   * Calcule les badges automatiques N°1 DES VENTES / POPULAIRE par catégorie.
   */
  function computePopularityBadges(catalog) {
    const badges = Object.create(null);
    const byCat = Object.create(null);
    (Array.isArray(catalog) ? catalog : []).forEach(function (p) {
      if (!p || !p.id || p.stock_status === 'outofstock' || isNoiseProduct(p)) return;
      const cat = getPrimaryCategorySlug(p);
      if (!byCat[cat]) byCat[cat] = [];
      byCat[cat].push(p);
    });

    const ctxKey = getMealContext().key;
    Object.keys(byCat).forEach(function (cat) {
      const sorted = sortProductsByPopularity(byCat[cat], { contextKey: ctxKey });
      if (sorted[0]) {
        const s0 = getSalesCount(sorted[0]);
        badges[String(sorted[0].id)] = s0 > 0 ? 'N°1 DES VENTES' : (cat === 'menus-box' ? 'N°1 DES VENTES' : 'POPULAIRE');
      }
      if (sorted[1] && (getSalesCount(sorted[1]) > 0 || sorted[1].featured)) {
        badges[String(sorted[1].id)] = 'POPULAIRE';
      }
      if (sorted[2] && getSalesCount(sorted[2]) >= 2) {
        badges[String(sorted[2].id)] = 'POPULAIRE';
      }
    });
    return badges;
  }

  /**
   * « Commander à nouveau » en 1 clic — Stockage isolé par tenant_id dans localStorage.
   */
  function getLastOrderKey(tenantId) {
    const tid = String(tenantId || global.PH_TENANT_ID || 'default').replace(/[^a-z0-9_-]/gi, '') || 'default';
    return 'ph_last_order_v1_' + tid;
  }

  function saveLastOrder(tenantId, orderPayload) {
    try {
      if (!orderPayload || !Array.isArray(orderPayload.items) || orderPayload.items.length === 0) return;
      const record = {
        saved_at: new Date().toISOString(),
        order_id: orderPayload.order_id || '',
        total: Number(orderPayload.total || 0),
        summary: String(orderPayload.summary || ''),
        items: orderPayload.items
      };
      global.localStorage.setItem(getLastOrderKey(tenantId), JSON.stringify(record));
    } catch (e) {}
  }

  function getLastOrder(tenantId) {
    try {
      const raw = global.localStorage.getItem(getLastOrderKey(tenantId));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function clearLastOrder(tenantId) {
    try { global.localStorage.removeItem(getLastOrderKey(tenantId)); } catch (e) {}
  }

  global.PHMerchandising = {
    STRICT_CATEGORY_ORDER: STRICT_CATEGORY_ORDER,
    getCategorySlugs: getCategorySlugs,
    getPrimaryCategorySlug: getPrimaryCategorySlug,
    getCategoryRank: getCategoryRank,
    isNoiseProduct: isNoiseProduct,
    getMealContext: getMealContext,
    sortProductsByPopularity: sortProductsByPopularity,
    getFeaturedHomeProducts: getFeaturedHomeProducts,
    getPosRushFavorites: getPosRushFavorites,
    computePopularityBadges: computePopularityBadges,
    saveLastOrder: saveLastOrder,
    getLastOrder: getLastOrder,
    clearLastOrder: clearLastOrder
  };
})(window);
