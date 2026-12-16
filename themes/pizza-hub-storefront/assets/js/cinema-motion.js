/**
 * PIZZA HUB OS v6.2 — CINEMA MOTION ENGINE (Pure Multi-Layer Scroll Parallax, Velocity Marquee, Magnetic CTAs, Card Glare & Reveal)
 * GPU-accelerated (transform, translate & opacity only). Full prefers-reduced-motion support.
 */
(function () {
  'use strict';

  const reducedMotion = Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  /* 1. SCROLL PROGRESS HAIRLINE + MULTI-LAYER PARALLAX (HERO + 4D BAND + CATALOGUE) */
  const progressBar = document.getElementById('ph-scroll-progress');
  const heroCopy = document.querySelector('.bento-main-copy');
  const heroStageEl = document.getElementById('bento-3d-stage');
  const heroOfferCards = document.querySelectorAll('.bento-offer-card');
  const band4d = document.getElementById('cinema-4d-band');
  const stage4d = document.getElementById('cinema-4d-stage');
  const dishWrap4d = document.getElementById('cinema-4d-dish-wrap');
  const watermark4d = document.getElementById('cinema-4d-watermark');
  const callouts4d = document.querySelectorAll('.cinema-callout');
  const marqueeTrack = document.getElementById('ph-kinetic-track');

  let lastScrollY = window.scrollY || window.pageYOffset || 0;
  let scrollVelocity = 0;
  let ptr4dX = 0;
  let ptr4dY = 0;
  let cur4dRotY = 0;
  let cur4dRotX = 0;
  let cur4dLift = 0;
  let marqueeX = 0;
  let marqueeHalfW = 0;
  let rafScrollPending = false;

  function updateScrollMetrics() {
    const sy = window.scrollY || window.pageYOffset || 0;
    const vh = window.innerHeight || 900;
    const docH = Math.max(1, document.documentElement.scrollHeight - vh);
    const p = clamp(sy / docH, 0, 1);

    if (progressBar) {
      progressBar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    }

    const delta = Math.abs(sy - lastScrollY);
    lastScrollY = sy;
    scrollVelocity = Math.min(24, scrollVelocity + delta * 0.25);

    if (reducedMotion) return;

    // A. Parallaxe multi-couches du Hero Bento (0..560px)
    const hp = clamp(sy / 560, 0, 1);
    if (heroCopy) {
      heroCopy.style.setProperty('--hy', (hp * 18).toFixed(1) + 'px');
    }
    if (heroStageEl) {
      heroStageEl.style.setProperty('--hy', (hp * -14).toFixed(1) + 'px');
    }
    if (heroOfferCards.length) {
      heroOfferCards.forEach(function (card, idx) {
        const depth = idx === 0 ? -10 : -20;
        card.style.setProperty('--hy', (hp * depth).toFixed(1) + 'px');
      });
    }

    // B. Parallaxe multi-couches de la Vitrine Éclatée 4D (#cinema-4d-band)
    if (band4d) {
      const rect = band4d.getBoundingClientRect();
      const centerDist = (rect.top + rect.height * 0.5) - vh * 0.5;
      const p4d = clamp(-centerDist / (vh * 0.72 + rect.height * 0.35), -1, 1);
      band4d.style.setProperty('--p4d', p4d.toFixed(4));

      if (watermark4d) {
        watermark4d.style.transform = 'translate3d(' + (p4d * -72).toFixed(1) + 'px, -50%, 0)';
      }

      if (callouts4d.length) {
        callouts4d.forEach(function (card, idx) {
          const factor = idx === 0 ? -24 : (idx === 1 ? 18 : -16);
          card.style.setProperty('--cy', (p4d * factor).toFixed(1) + 'px');
        });
      }
    }

    // C. Parallaxe subtile des en-têtes de sections & photos produits visibles dans le viewport
    document.querySelectorAll('.cat-section-head').forEach(function (head) {
      const r = head.getBoundingClientRect();
      if (r.bottom >= -40 && r.top <= vh + 40) {
        const norm = clamp(((r.top + r.height * 0.5) - vh * 0.5) / (vh * 0.65), -1, 1);
        head.style.setProperty('--sy', (norm * 6).toFixed(1) + 'px');
      }
    });

    document.querySelectorAll('.prod-card').forEach(function (card) {
      if (card.style.display === 'none') return;
      const r = card.getBoundingClientRect();
      if (r.bottom >= -60 && r.top <= vh + 60) {
        const img = card.querySelector('.prod-media img, .ph-card-media img');
        if (img) {
          const norm = clamp(((r.top + r.height * 0.5) - vh * 0.5) / (vh * 0.65), -1, 1);
          img.style.setProperty('--py', (-norm * 9).toFixed(1) + 'px');
        }
      }
    });
  }

  /* 2. VELOCITY-REACTIVE KINETIC MARQUEE + OPTIONAL FALLBACK 4D DISH PARALLAX */
  function measureMarquee() {
    if (!marqueeTrack || !marqueeTrack.firstElementChild) return;
    marqueeHalfW = marqueeTrack.firstElementChild.getBoundingClientRect().width || 0;
  }

  if (marqueeTrack) {
    measureMarquee();
    window.addEventListener('resize', measureMarquee);
  }

  function cinemaFrame() {
    if (!reducedMotion) {
      if (marqueeTrack) {
        if (!marqueeHalfW) measureMarquee();
        if (marqueeHalfW > 10) {
          const speed = 0.72 + scrollVelocity * 0.28;
          marqueeX -= speed;
          if (marqueeX <= -marqueeHalfW) {
            marqueeX += marqueeHalfW;
          }
          marqueeTrack.style.transform = 'translate3d(' + marqueeX.toFixed(2) + 'px, 0, 0)';
        }
      }

      // Applique la rotation 3D CSS sur le wrapper uniquement si le fallback image est actif
      if (dishWrap4d && band4d && stage4d && stage4d.classList.contains('is-fallback')) {
        const p4d = parseFloat(band4d.style.getPropertyValue('--p4d') || '0') || 0;
        const targetRotY = (p4d * 14) + (ptr4dX * 14);
        const targetRotX = (-p4d * 7) + (ptr4dY * -10);
        const targetLift = p4d * -14;

        cur4dRotY += (targetRotY - cur4dRotY) * 0.1;
        cur4dRotX += (targetRotX - cur4dRotX) * 0.1;
        cur4dLift += (targetLift - cur4dLift) * 0.1;

        dishWrap4d.style.transform =
          'perspective(1200px) rotateX(' + cur4dRotX.toFixed(2) + 'deg) rotateY(' +
          cur4dRotY.toFixed(2) + 'deg) translate3d(0, ' + cur4dLift.toFixed(2) + 'px, 0)';
      }
    }

    scrollVelocity *= 0.91;
    if (scrollVelocity < 0.02) scrollVelocity = 0;
    requestAnimationFrame(cinemaFrame);
  }

  if (!reducedMotion) {
    requestAnimationFrame(cinemaFrame);
  }

  window.addEventListener('scroll', function () {
    if (!rafScrollPending) {
      rafScrollPending = true;
      requestAnimationFrame(function () {
        updateScrollMetrics();
        rafScrollPending = false;
      });
    }
  }, { passive: true });
  updateScrollMetrics();

  if (stage4d && !reducedMotion) {
    stage4d.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      const r = stage4d.getBoundingClientRect();
      if (!r.width || !r.height) return;
      ptr4dX = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      ptr4dY = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    });
    stage4d.addEventListener('pointerleave', function () {
      ptr4dX = 0;
      ptr4dY = 0;
    });
  }

  /* 3. MAGNETIC TACTILE CTAS (Desktop Mouse Only, ±4px) */
  function bindMagneticCTAs() {
    if (reducedMotion) return;
    document.querySelectorAll('.bento-cta, .cart-trigger, .cinema-cta').forEach(function (btn) {
      if (btn.dataset.phMag === '1') return;
      btn.dataset.phMag = '1';
      btn.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        const r = btn.getBoundingClientRect();
        const dx = clamp(((e.clientX - r.left) / r.width - 0.5) * 8, -4, 4);
        const dy = clamp(((e.clientY - r.top) / r.height - 0.5) * 8, -4, 4);
        btn.style.transform = 'translate3d(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px, 0)';
      });
      btn.addEventListener('pointerleave', function () {
        btn.style.transform = '';
      });
    });
  }

  /* 4. PRODUCT CARD STAGGERED REVEAL & 3D SPECULAR GLARE */
  let cardRevealObserver = null;

  function ensureCardGlareAndReveal(root) {
    const scope = root || document;
    const cards = scope.querySelectorAll('.prod-card');
    if (!cards.length) return;

    if (reducedMotion || !('IntersectionObserver' in window)) {
      cards.forEach(function (c) { c.classList.add('is-inview'); });
      return;
    }

    if (!cardRevealObserver) {
      cardRevealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            const card = entry.target;
            const colIdx = Number(card.dataset.phColIdx || 0);
            card.style.transitionDelay = (colIdx * 40) + 'ms';
            card.classList.add('is-inview');
            cardRevealObserver.unobserve(card);
            setTimeout(function () {
              card.style.transitionDelay = '';
            }, 420);
          }
        });
      }, { threshold: 0.04, rootMargin: '60px 0px' });
    }

    cards.forEach(function (card, idx) {
      card.dataset.phColIdx = String(idx % 4);
      const rect = card.getBoundingClientRect();
      if (rect.top < (window.innerHeight || 900) + 80) {
        card.classList.add('is-inview');
      } else if (!card.classList.contains('is-inview')) {
        cardRevealObserver.observe(card);
      }

      if (card.dataset.phGlare !== '1') {
        card.dataset.phGlare = '1';
        card.addEventListener('pointermove', function (e) {
          if (e.pointerType !== 'mouse') return;
          const r = card.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const mx = clamp(((e.clientX - r.left) / r.width) * 100, 0, 100);
          const my = clamp(((e.clientY - r.top) / r.height) * 100, 0, 100);
          card.style.setProperty('--mx', mx.toFixed(1) + '%');
          card.style.setProperty('--my', my.toFixed(1) + '%');
        });
      }
    });
  }

  function initCinemaMotion() {
    bindMagneticCTAs();
    ensureCardGlareAndReveal(document);
    updateScrollMetrics();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCinemaMotion);
  } else {
    initCinemaMotion();
  }

  window.PHCinemaMotion = {
    refreshCards: function (root) {
      ensureCardGlareAndReveal(root || document);
      if (root) {
        (root.querySelectorAll('.prod-card') || []).forEach(function (c) {
          c.classList.add('is-inview');
        });
      }
      bindMagneticCTAs();
      updateScrollMetrics();
    },
    forceRevealVisible: function () {
      document.querySelectorAll('.prod-card').forEach(function (c) {
        if (c.style.display !== 'none') {
          c.classList.add('is-inview');
        }
      });
      updateScrollMetrics();
    }
  };
})();
