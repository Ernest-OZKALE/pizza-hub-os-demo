/**
 * PIZZA HUB OS — GLOBAL GPU 60FPS MOTION ENGINE (motion-system.js)
 * API unifiée : window.PHMotion
 *  - flyToCart(sourceEl, targetEl, imageUrl)
 *  - animatePrice(el, nextValue, formatFn)
 *  - bump(el)
 *  - toast(message, options)
 *  - renderSkeletonGrid(container, count, variant)
 *  - pulseReady(el)
 *  - prefersReducedMotion()
 */
(function (global) {
  'use strict';

  const priceStore = new WeakMap();

  function prefersReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function bump(el, cls) {
    if (!el || prefersReducedMotion()) return;
    const c = cls || 'ph-spring-bump';
    el.classList.remove(c);
    void el.offsetWidth;
    el.classList.add(c);
  }

  /**
   * Animation Fly-to-Cart GPU (arc parabolique translate3d + spring bump à l'arrivée)
   */
  function flyToCart(sourceEl, targetEl, imageUrl) {
    if (prefersReducedMotion() || !targetEl) {
      bump(targetEl);
      return;
    }
    const tRect = targetEl.getBoundingClientRect();
    if (tRect.width === 0 && tRect.height === 0) {
      bump(targetEl);
      return;
    }
    const sRect = (sourceEl && sourceEl.getBoundingClientRect && sourceEl.getBoundingClientRect().width > 0)
      ? sourceEl.getBoundingClientRect()
      : { left: global.innerWidth / 2 - 28, top: global.innerHeight / 2 - 28, width: 56, height: 56 };

    const size = 56;
    const startX = sRect.left + sRect.width / 2 - size / 2;
    const startY = sRect.top + sRect.height / 2 - size / 2;
    const endX = tRect.left + tRect.width / 2 - size / 2;
    const endY = tRect.top + tRect.height / 2 - size / 2;
    const midX = (startX + endX) / 2;
    const midY = Math.min(startY, endY) - 96;

    const dot = document.createElement('div');
    dot.className = 'ph-motion-fly-dot';
    dot.style.left = startX + 'px';
    dot.style.top = startY + 'px';
    if (imageUrl) {
      dot.innerHTML = '<img src="' + esc(imageUrl) + '" alt="" />';
    }
    document.body.appendChild(dot);

    const duration = 520;
    const startTime = performance.now();

    function frame(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const inv = 1 - ease;
      const x = inv * inv * startX + 2 * inv * ease * midX + ease * ease * endX;
      const y = inv * inv * startY + 2 * inv * ease * midY + ease * ease * endY;
      const scale = 1 - 0.68 * ease;
      const opacity = t > 0.84 ? Math.max(0, 1 - (t - 0.84) / 0.16) : 1;
      dot.style.transform = 'translate3d(' + (x - startX) + 'px, ' + (y - startY) + 'px, 0) scale(' + scale + ')';
      dot.style.opacity = String(opacity);
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        dot.remove();
        bump(targetEl);
      }
    }
    requestAnimationFrame(frame);
  }

  /**
   * Compteur de prix animé (requestAnimationFrame + léger rebond visuel)
   */
  function animatePrice(el, nextValue, formatFn) {
    if (!el) return;
    const target = Number(nextValue) || 0;
    const fmt = typeof formatFn === 'function'
      ? formatFn
      : function (v) { return Number(v).toFixed(2).replace('.', ',') + ' €'; };

    const state = priceStore.get(el) || { current: target, raf: 0 };
    if (state.raf) cancelAnimationFrame(state.raf);

    const from = Number(state.current);
    if (prefersReducedMotion() || Math.abs(target - from) < 0.005) {
      el.textContent = fmt(target);
      priceStore.set(el, { current: target, raf: 0 });
      return;
    }

    bump(el, 'ph-price-pop');
    const duration = 300;
    const startTime = performance.now();

    function step(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = from + (target - from) * eased;
      el.textContent = fmt(val);
      if (t < 1) {
        state.raf = requestAnimationFrame(step);
        state.current = val;
        priceStore.set(el, state);
      } else {
        el.textContent = fmt(target);
        priceStore.set(el, { current: target, raf: 0 });
      }
    }
    state.raf = requestAnimationFrame(step);
    priceStore.set(el, state);
  }

  /**
   * Toast non-bloquant avec barre de progression GPU (scaleX)
   */
  function getToastHost() {
    let host = document.getElementById('ph-motion-toast-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'ph-motion-toast-host';
      host.className = 'ph-motion-toast-host';
      host.setAttribute('role', 'status');
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    return host;
  }

  function toast(message, opts) {
    const o = opts || {};
    const duration = Math.max(1400, Number(o.duration || 2600));
    const host = getToastHost();

    // Limiter à 2 toasts empilés maximum pour rester propre
    while (host.children.length >= 2) {
      host.firstElementChild.remove();
    }

    const el = document.createElement('div');
    el.className = 'ph-motion-toast ' + (o.type === 'error' ? 'is-error' : 'is-success');

    const iconHtml = o.image
      ? '<img class="ph-motion-toast-thumb" src="' + esc(o.image) + '" alt="" />'
      : '<span style="width:26px;height:26px;border-radius:999px;background:' + (o.type === 'error' ? '#EF4444' : '#16A34A') + ';color:#FFF;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;font-weight:900;font-size:13px;">' + (o.type === 'error' ? '!' : '✓') + '</span>';

    const actionHtml = (o.actionLabel && typeof o.onAction === 'function')
      ? '<button type="button" data-ph-toast-act style="margin-left:auto;padding:6px 12px;border-radius:999px;border:none;background:var(--brand-primary,#D62828);color:#FFF;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;">' + esc(o.actionLabel) + '</button>'
      : '';

    el.innerHTML = iconHtml
      + '<span style="flex:1;min-width:0;line-height:1.3;">' + esc(message) + '</span>'
      + actionHtml
      + '<span class="ph-motion-toast-progress" style="animation:ph-toast-bar ' + duration + 'ms linear forwards;"></span>';

    if (o.actionLabel && typeof o.onAction === 'function') {
      const btn = el.querySelector('[data-ph-toast-act]');
      if (btn) {
        btn.addEventListener('click', function () {
          o.onAction();
          el.remove();
        });
      }
    }

    host.appendChild(el);
    requestAnimationFrame(function () {
      el.classList.add('is-open');
    });

    setTimeout(function () {
      el.classList.remove('is-open');
      setTimeout(function () { if (el.parentNode) el.remove(); }, 260);
    }, duration);
  }

  /**
   * Skeleton loaders (grid cartes ou liste mobile)
   */
  function renderSkeletonGrid(container, count, variant) {
    if (!container) return;
    const n = Math.max(1, Number(count || 8));
    let html = '';
    for (let i = 0; i < n; i++) {
      if (variant === 'row') {
        html += '<div class="ph-skel-card" style="flex-direction:row;align-items:center;">'
          + '<div class="ph-skeleton" style="width:78px;height:78px;border-radius:14px;flex-shrink:0;"></div>'
          + '<div style="flex:1;display:flex;flex-direction:column;gap:8px;">'
          + '<div class="ph-skeleton" style="height:16px;width:68%;"></div>'
          + '<div class="ph-skeleton" style="height:12px;width:92%;"></div>'
          + '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">'
          + '<div class="ph-skeleton" style="height:18px;width:62px;"></div>'
          + '<div class="ph-skeleton" style="height:30px;width:82px;border-radius:10px;"></div>'
          + '</div></div></div>';
      } else {
        html += '<div class="ph-skel-card">'
          + '<div class="ph-skeleton" style="width:100%;aspect-ratio:4/3;border-radius:14px;"></div>'
          + '<div class="ph-skeleton" style="height:18px;width:74%;"></div>'
          + '<div class="ph-skeleton" style="height:12px;width:92%;"></div>'
          + '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">'
          + '<div class="ph-skeleton" style="height:22px;width:66px;"></div>'
          + '<div class="ph-skeleton" style="height:38px;width:96px;border-radius:12px;"></div>'
          + '</div></div>';
      }
    }
    container.innerHTML = html;
  }

  function pulseReady(el) {
    bump(el, 'ph-ready-flash-card');
  }

  /**
   * Progressive GPU Skeleton Shimmer sur les images produit (tous thèmes / apps)
   */
  function initProgressiveImages(root) {
    const scope = root || document;
    const imgs = scope.querySelectorAll('img[loading="lazy"], .ph-card-media img, .fu-card-media img, .te-dish-media img, .da-card-media img, .ea-card-media img');
    imgs.forEach(function (img) {
      const box = img.parentElement;
      if (!box || box.dataset.phProgInit) return;
      box.dataset.phProgInit = '1';
      if (img.complete && img.naturalWidth > 0) {
        box.classList.add('ph-media-ready');
        return;
      }
      box.classList.add('ph-media-loading');
      const done = function () {
        box.classList.remove('ph-media-loading');
        box.classList.add('ph-media-ready');
      };
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    });
  }

  function ensureAmicroStyles() {
    if (document.getElementById('ph-amicro-motion-css')) return;
    const style = document.createElement('style');
    style.id = 'ph-amicro-motion-css';
    style.textContent = [
      '.ph-pill-track{position:relative;isolation:isolate;}',
      '.ph-sliding-pill{position:absolute;top:0;left:0;z-index:0;pointer-events:none;border-radius:10px;background:var(--ph-pill-bg,#1C1917);box-shadow:0 2px 8px rgba(15,23,42,0.10);transition:transform 280ms cubic-bezier(0.22,1,0.36,1),width 280ms cubic-bezier(0.22,1,0.36,1),height 280ms cubic-bezier(0.22,1,0.36,1),opacity 180ms ease;will-change:transform,width;}',
      '.ph-pill-track > [data-pill-tab]{position:relative;z-index:1;transition:color 200ms ease;}',
      '@keyframes ph-spin-ring{to{transform:rotate(360deg);}}',
      '@keyframes ph-draw-stroke{from{stroke-dashoffset:28;}to{stroke-dashoffset:0;}}',
      '@keyframes ph-spring-in{0%{opacity:0;transform:translate3d(0,10px,0) scale(0.97);}100%{opacity:1;transform:translate3d(0,0,0) scale(1);}}',
      '.ph-morph-spinner{display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:999px;animation:ph-spin-ring 620ms linear infinite;vertical-align:-2px;margin-right:6px;}',
      '.ph-svg-check path{stroke-dasharray:28;stroke-dashoffset:28;animation:ph-draw-stroke 320ms cubic-bezier(0.22,1,0.36,1) forwards;}',
      '.ph-spring-reveal{animation:ph-spring-in 380ms cubic-bezier(0.22,1,0.36,1) both;}',
      '.ph-star-svg{display:inline-block;transform-origin:center;animation:ph-spring-in 360ms cubic-bezier(0.22,1,0.36,1) both;}',
      '@media (prefers-reduced-motion: reduce){.ph-sliding-pill,.ph-spring-reveal,.ph-star-svg,.ph-svg-check path{transition:none!important;animation:none!important;stroke-dashoffset:0!important;}}'
    ].join('');
    document.head.appendChild(style);
  }

  /**
   * Onglets à pilule glissante fluide (style Amicro layoutId, 0 dépendance React)
   */
  function syncSlidingPill(container, activeEl, pillColor) {
    if (!container || !activeEl) return;
    ensureAmicroStyles();
    container.classList.add('ph-pill-track');
    let pill = container.querySelector(':scope > .ph-sliding-pill');
    if (!pill) {
      pill = document.createElement('span');
      pill.className = 'ph-sliding-pill';
      pill.setAttribute('aria-hidden', 'true');
      container.insertBefore(pill, container.firstChild);
    }
    if (pillColor) pill.style.setProperty('--ph-pill-bg', pillColor);
    const cRect = container.getBoundingClientRect();
    const aRect = activeEl.getBoundingClientRect();
    if (!cRect.width || !aRect.width) return;
    const x = aRect.left - cRect.left + container.scrollLeft;
    const y = aRect.top - cRect.top + container.scrollTop;
    const br = global.getComputedStyle(activeEl).borderRadius;
    if (br) pill.style.borderRadius = br;
    pill.style.width = aRect.width + 'px';
    pill.style.height = aRect.height + 'px';
    pill.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    pill.style.opacity = '1';
  }

  /**
   * Bouton d'action à morphing d'état ('idle' | 'loading' | 'success' | 'error')
   */
  function morphButtonState(btn, state, label) {
    if (!btn) return;
    ensureAmicroStyles();
    if (!btn.dataset.phOrigHtml) {
      btn.dataset.phOrigHtml = btn.innerHTML;
    }
    if (state === 'loading') {
      btn.disabled = true;
      btn.innerHTML = '<span class="ph-morph-spinner" aria-hidden="true"></span><span>' + esc(label || 'En cours...') + '</span>';
    } else if (state === 'success') {
      btn.disabled = false;
      btn.innerHTML = '<svg class="ph-svg-check" width="16" height="16" viewBox="0 0 20 20" fill="none" style="display:inline-block;vertical-align:-3px;margin-right:6px;"><path d="M4 10.5L8.2 14.5L16 6.5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>' + esc(label || 'Validé') + '</span>';
      bump(btn);
    } else if (state === 'error') {
      btn.disabled = false;
      btn.textContent = label || 'Réessayer';
    } else {
      btn.disabled = false;
      if (label) btn.textContent = label;
      else if (btn.dataset.phOrigHtml) btn.innerHTML = btn.dataset.phOrigHtml;
    }
  }

  function revealSpringCard(el) {
    if (!el) return;
    ensureAmicroStyles();
    el.classList.remove('ph-spring-reveal');
    void el.offsetWidth;
    el.classList.add('ph-spring-reveal');
  }

  function renderAnimatedFiveStars() {
    ensureAmicroStyles();
    let out = '';
    for (let i = 0; i < 5; i++) {
      const delay = i * 55;
      out += '<svg class="ph-star-svg" style="animation-delay:' + delay + 'ms;margin-right:2px;" width="20" height="20" viewBox="0 0 24 24" fill="#F59E0B" aria-hidden="true"><path d="M12 2.4l2.93 5.94 6.56.95-4.74 4.62 1.12 6.53L12 17.36l-5.87 3.08 1.12-6.53L2.51 9.29l6.56-.95L12 2.4z"/></svg>';
    }
    return out;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { ensureAmicroStyles(); initProgressiveImages(document); });
  } else {
    ensureAmicroStyles();
    initProgressiveImages(document);
  }

  global.PHMotion = {
    prefersReducedMotion: prefersReducedMotion,
    bump: bump,
    flyToCart: flyToCart,
    animatePrice: animatePrice,
    toast: toast,
    renderSkeletonGrid: renderSkeletonGrid,
    pulseReady: pulseReady,
    initProgressiveImages: initProgressiveImages,
    syncSlidingPill: syncSlidingPill,
    morphButtonState: morphButtonState,
    revealSpringCard: revealSpringCard,
    renderAnimatedFiveStars: renderAnimatedFiveStars
  };
})(window);
