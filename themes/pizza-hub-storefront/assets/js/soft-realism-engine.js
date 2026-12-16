/**
 * Pizza Hub Storefront v7.0.0 — 3D Soft Realism Motion Engine
 * Strict non-overlapping roles for all 5 libraries:
 *   1. Theatre.js (@theatre/core) -> Scroll-scrubbed 70% travel / 30% hold storytelling timeline
 *   2. Anime.js                   -> Letter-by-letter Hero reveal, SVG stroke-dashoffset, numeric cart counters
 *   3. Motion                     -> Spring sliding category indicator pill, tactile press, spring drawer motion
 *   4. Lottie (window.lottie)     -> Subtle Hero steam curl, empty cart & order confirmation micro-animations
 *   5. AutoAnimate                -> Dynamic cart items list, filtered grids & selected extras chips
 */

import Theatre from 'https://cdn.jsdelivr.net/npm/@theatre/core@0.7.2/+esm';
import anime from 'https://cdn.jsdelivr.net/npm/animejs@3.2.2/lib/anime.es.js';
import { animate as motionAnimate } from 'https://cdn.jsdelivr.net/npm/motion@11.15.0/+esm';
import autoAnimate from 'https://cdn.jsdelivr.net/npm/@formkit/auto-animate@0.8.2/+esm';

const { getProject, types } = Theatre || {};
const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const LIBS_STATUS = {
    theatre: Boolean(getProject && types),
    anime: typeof anime === 'function',
    motion: typeof motionAnimate === 'function',
    autoAnimate: typeof autoAnimate === 'function',
    lottie: Boolean(window.lottie && typeof window.lottie.loadAnimation === 'function'),
};
window.__PH_SOFT3D_LIBS__ = LIBS_STATUS;

/* ============================================================================
   INLINE LOTTIE ANIMATION PAYLOADS (zero broken external JSON requests)
   ============================================================================ */
function makeSteamLottieData() {
    return {
        v: '5.9.0',
        fr: 30,
        ip: 0,
        op: 90,
        w: 160,
        h: 120,
        nm: 'WarmSteam',
        ddd: 0,
        assets: [],
        layers: [0, 1, 2].map((idx) => ({
            ddd: 0,
            ind: idx + 1,
            ty: 4,
            nm: 'Curl' + idx,
            sr: 1,
            ks: {
                o: {
                    a: 1,
                    k: [
                        { t: idx * 10, s: [0], e: [45] },
                        { t: 35 + idx * 10, s: [45], e: [0] },
                        { t: 85, s: [0] },
                    ],
                },
                r: { a: 0, k: 0 },
                p: {
                    a: 1,
                    k: [
                        { t: idx * 8, s: [54 + idx * 26, 98, 0], e: [58 + idx * 24, 24, 0] },
                        { t: 88, s: [58 + idx * 24, 24, 0] },
                    ],
                },
                a: { a: 0, k: [0, 0, 0] },
                s: { a: 0, k: [100, 100, 100] },
            },
            shapes: [
                {
                    ty: 'sh',
                    ks: {
                        a: 0,
                        k: {
                            i: [[0, 0], [-9, 10], [9, 10]],
                            o: [[9, -10], [-9, -10], [0, 0]],
                            v: [[0, 26], [-6, 0], [4, -26]],
                            c: false,
                        },
                    },
                },
                {
                    ty: 'st',
                    c: { a: 0, k: [0.52, 0.48, 0.44, 1] },
                    o: { a: 0, k: 60 },
                    w: { a: 0, k: 2.2 },
                    lc: 2,
                    lj: 2,
                },
            ],
            ip: 0,
            op: 90,
            st: 0,
        })),
    };
}

function makeEmptyBagLottieData() {
    return {
        v: '5.9.0',
        fr: 30,
        ip: 0,
        op: 90,
        w: 120,
        h: 120,
        nm: 'EmptyBag',
        ddd: 0,
        assets: [],
        layers: [
            {
                ddd: 0,
                ind: 1,
                ty: 4,
                nm: 'Bag',
                sr: 1,
                ks: {
                    o: { a: 0, k: 100 },
                    r: {
                        a: 1,
                        k: [
                            { t: 0, s: [-3], e: [3] },
                            { t: 45, s: [3], e: [-3] },
                            { t: 90, s: [-3] },
                        ],
                    },
                    p: {
                        a: 1,
                        k: [
                            { t: 0, s: [60, 64, 0], e: [60, 58, 0] },
                            { t: 45, s: [60, 58, 0], e: [60, 64, 0] },
                            { t: 90, s: [60, 64, 0] },
                        ],
                    },
                    a: { a: 0, k: [0, 0, 0] },
                    s: { a: 0, k: [100, 100, 100] },
                },
                shapes: [
                    {
                        ty: 'rc',
                        p: { a: 0, k: [0, 6] },
                        s: { a: 0, k: [48, 44] },
                        r: { a: 0, k: 10 },
                    },
                    {
                        ty: 'st',
                        c: { a: 0, k: [0.22, 0.21, 0.19, 1] },
                        o: { a: 0, k: 85 },
                        w: { a: 0, k: 2.5 },
                        lc: 2,
                        lj: 2,
                    },
                    {
                        ty: 'sh',
                        ks: {
                            a: 0,
                            k: {
                                i: [[0, 0], [0, -14], [0, 0]],
                                o: [[0, -14], [0, 0], [0, 0]],
                                v: [[-12, -16], [0, -28], [12, -16]],
                                c: false,
                            },
                        },
                    },
                ],
                ip: 0,
                op: 90,
                st: 0,
            },
        ],
    };
}

function mountLottie(container, data, loop = true) {
    if (!container || !window.lottie || container.dataset.lottieMounted === '1') return null;
    container.dataset.lottieMounted = '1';
    try {
        return window.lottie.loadAnimation({
            container,
            renderer: 'svg',
            loop: prefersReduced ? false : loop,
            autoplay: !prefersReduced,
            animationData: data,
        });
    } catch (e) {
        return null;
    }
}

/* ============================================================================
   1. ANIME.JS — HERO LETTER-BY-LETTER REVEAL & SVG STROKE DRAW & PRICE COUNTER
   ============================================================================ */
function runHeroLetterReveal() {
    const titleEl = document.getElementById('hero-title-layer');
    if (!titleEl) return;
    if (!titleEl.dataset.splitDone) {
        const raw = (titleEl.textContent || '').trim();
        titleEl.innerHTML = '';
        for (const ch of raw) {
            const span = document.createElement('span');
            span.className = 'hero-char';
            span.textContent = ch === ' ' ? '\u00A0' : ch;
            titleEl.appendChild(span);
        }
        titleEl.dataset.splitDone = '1';
    }
    const chars = titleEl.querySelectorAll('.hero-char');
    if (!chars.length || prefersReduced || typeof anime !== 'function') return;

    anime.remove(chars);
    anime({
        targets: chars,
        translateY: [38, 0],
        opacity: [0, 1],
        duration: 780,
        delay: anime.stagger(34, { start: 80 }),
        easing: 'easeOutExpo',
    });
}

function animateCategorySvgDraw(tabBtn) {
    if (!tabBtn || prefersReduced || typeof anime !== 'function') return;
    const paths = tabBtn.querySelectorAll('svg path, svg circle, svg rect, svg line');
    if (!paths.length) return;
    anime.remove(paths);
    anime({
        targets: paths,
        strokeDashoffset: [anime.setDashoffset, 0],
        easing: 'easeOutCubic',
        duration: 460,
        delay: anime.stagger(40),
    });
}

function attachCartTotalCounterAnimation() {
    if (prefersReduced || typeof anime !== 'function') return;
    const totals = document.querySelectorAll('.js-ph-cart-total');
    totals.forEach((el) => {
        let lastVal = parseFloat((el.textContent || '0').replace(',', '.').replace(/[^0-9.]/g, '')) || 0;
        let internalWrite = false;
        const obs = new MutationObserver(() => {
            if (internalWrite) return;
            const nextVal = parseFloat((el.textContent || '0').replace(',', '.').replace(/[^0-9.]/g, '')) || 0;
            if (Math.abs(nextVal - lastVal) < 0.005) return;
            const obj = { v: lastVal };
            lastVal = nextVal;
            anime({
                targets: obj,
                v: nextVal,
                duration: 340,
                easing: 'easeOutCubic',
                update() {
                    internalWrite = true;
                    el.textContent = obj.v.toFixed(2).replace('.', ',') + ' €';
                    internalWrite = false;
                },
            });
        });
        obs.observe(el, { childList: true, characterData: true, subtree: true });
    });
}

/* ============================================================================
   2. VITRINE HOTSPOT ZOOM (scale 5.5, 1.2s) & 400ms CROSSFADE TO ATELIER
   ============================================================================ */
let isAtelierOpen = false;
let isTransitioning = false;

function enterAtelier(options = {}) {
    const { jumpToCarte = false, originEl = null } = options;
    const vitrine = document.getElementById('vitrine-shell');
    const camera = document.getElementById('hero-camera');
    const atelier = document.getElementById('atelier-view');
    if (!vitrine || !atelier || isTransitioning) return;

    if (isAtelierOpen) {
        if (jumpToCarte) {
            const target = document.getElementById('carte-explorer') || document.getElementById('catalog-container');
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
    }

    isTransitioning = true;

    const finishOpen = () => {
        vitrine.classList.add('is-hidden');
        document.body.classList.remove('sr-vitrine-locked');
        atelier.classList.add('is-visible');
        isAtelierOpen = true;
        isTransitioning = false;

        if (camera) {
            camera.classList.remove('is-zooming');
            camera.style.transformOrigin = '50% 50%';
        }

        if (jumpToCarte) {
            requestAnimationFrame(() => {
                const target = document.getElementById('carte-explorer') || document.getElementById('catalog-container');
                if (target) target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
                syncCategorySpringPill(false);
            });
        } else {
            window.scrollTo({ top: 0, behavior: 'instant' });
            requestAnimationFrame(() => {
                syncCategorySpringPill(false);
                updateStoryFromScroll();
            });
        }
    };

    if (prefersReduced || jumpToCarte || !camera) {
        finishOpen();
        return;
    }

    // Compute hotspot exact transform-origin relative to #hero-camera
    const anchor = originEl || document.getElementById('hero-hotspot');
    if (anchor) {
        const camRect = camera.getBoundingClientRect();
        const dotRect = anchor.getBoundingClientRect();
        const ox = ((dotRect.left + dotRect.width / 2 - camRect.left) / Math.max(1, camRect.width)) * 100;
        const oy = ((dotRect.top + dotRect.height / 2 - camRect.top) / Math.max(1, camRect.height)) * 100;
        camera.style.transformOrigin = `${ox.toFixed(2)}% ${oy.toFixed(2)}%`;
    } else {
        camera.style.transformOrigin = '50% 54%';
    }

    camera.classList.add('is-zooming');

    // Crossfade begins cleanly as camera completes its 1.2s dive
    window.setTimeout(() => {
        atelier.classList.add('is-visible');
        vitrine.classList.add('is-hidden');
    }, 820);

    window.setTimeout(finishOpen, 1240);
}

function backToVitrine() {
    const vitrine = document.getElementById('vitrine-shell');
    const atelier = document.getElementById('atelier-view');
    const camera = document.getElementById('hero-camera');
    if (!vitrine || !atelier || isTransitioning) return;

    isTransitioning = true;
    isAtelierOpen = false;
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (camera) {
        camera.classList.remove('is-zooming');
        camera.style.transformOrigin = '50% 50%';
    }
    atelier.classList.remove('is-visible');
    vitrine.classList.remove('is-hidden');
    document.body.classList.add('sr-vitrine-locked');

    window.setTimeout(() => {
        isTransitioning = false;
        runHeroLetterReveal();
    }, 420);
}

/* ============================================================================
   3. THEATRE.JS — 4-CHAPTER SCROLL STORYTELLING (70% TRAVEL / 30% HOLD)
   ============================================================================ */
let storySequence = null;
let storySheetObj = null;
let storyInView = true;
let storyRafPending = false;
const STORY_CHAPTERS = 4;

function buildTheatreTimelineState() {
    const tracks = {};
    const dishXKeys = [];
    const dishYKeys = [];
    const dishScaleKeys = [];
    const dishRotKeys = [];
    const holdKeys = [];

    for (let i = 0; i < STORY_CHAPTERS; i++) {
        const tStart = i;
        const tTravelEnd = Number((i + 0.7).toFixed(3));
        const tHoldEnd = Number((i + 0.999).toFixed(3));

        // 70% travel: energetic lateral sweep + slight scale rise + rotation settle
        dishXKeys.push(
            { id: `x_${i}_0`, position: tStart, connectedRight: true, handles: [0.3, 0, 0.22, 1], value: i % 2 === 0 ? -42 : 42 },
            { id: `x_${i}_1`, position: tTravelEnd, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 0 },
            { id: `x_${i}_2`, position: tHoldEnd, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 0 }
        );
        dishYKeys.push(
            { id: `y_${i}_0`, position: tStart, connectedRight: true, handles: [0.3, 0, 0.22, 1], value: 36 },
            { id: `y_${i}_1`, position: tTravelEnd, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 0 },
            { id: `y_${i}_2`, position: tHoldEnd, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: -4 }
        );
        dishScaleKeys.push(
            { id: `s_${i}_0`, position: tStart, connectedRight: true, handles: [0.3, 0, 0.22, 1], value: 0.86 },
            { id: `s_${i}_1`, position: tTravelEnd, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 1.03 },
            { id: `s_${i}_2`, position: tHoldEnd, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 1.0 }
        );
        dishRotKeys.push(
            { id: `r_${i}_0`, position: tStart, connectedRight: true, handles: [0.3, 0, 0.22, 1], value: i % 2 === 0 ? -5.5 : 5.5 },
            { id: `r_${i}_1`, position: tTravelEnd, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 0 },
            { id: `r_${i}_2`, position: tHoldEnd, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 0 }
        );
        holdKeys.push(
            { id: `h_${i}_0`, position: tStart, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 0 },
            { id: `h_${i}_1`, position: Number((i + 0.68).toFixed(3)), connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 0 },
            { id: `h_${i}_2`, position: tTravelEnd, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 1 },
            { id: `h_${i}_3`, position: tHoldEnd, connectedRight: true, handles: [0.5, 0.5, 0.5, 0.5], value: 1 }
        );
    }

    tracks['["x"]'] = { type: 'BasicKeyframedTrack', __debugName: 'Stage:x', keyframes: dishXKeys };
    tracks['["y"]'] = { type: 'BasicKeyframedTrack', __debugName: 'Stage:y', keyframes: dishYKeys };
    tracks['["scale"]'] = { type: 'BasicKeyframedTrack', __debugName: 'Stage:scale', keyframes: dishScaleKeys };
    tracks['["rot"]'] = { type: 'BasicKeyframedTrack', __debugName: 'Stage:rot', keyframes: dishRotKeys };
    tracks['["hold"]'] = { type: 'BasicKeyframedTrack', __debugName: 'Stage:hold', keyframes: holdKeys };

    return {
        sheetsById: {
            StoryScene: {
                staticOverrides: { byObject: {} },
                sequence: {
                    subUnitsPerUnit: 30,
                    length: STORY_CHAPTERS,
                    type: 'PositionalSequence',
                    tracksByObject: {
                        Stage: {
                            trackIdByPropPath: {
                                '["x"]': 't_x',
                                '["y"]': 't_y',
                                '["scale"]': 't_scale',
                                '["rot"]': 't_rot',
                                '["hold"]': 't_hold',
                            },
                            trackData: {
                                t_x: tracks['["x"]'],
                                t_y: tracks['["y"]'],
                                t_scale: tracks['["scale"]'],
                                t_rot: tracks['["rot"]'],
                                t_hold: tracks['["hold"]'],
                            },
                        },
                    },
                },
            },
        },
        definitionVersion: '0.4.0',
        revisionHistory: ['ph-soft-3d-v700'],
    };
}

function initTheatreStory() {
    const track = document.getElementById('story-track');
    if (!track) return;

    if (LIBS_STATUS.theatre) {
        try {
            const project = getProject('PizzaHubSoft3D', { state: buildTheatreTimelineState() });
            const sheet = project.sheet('StoryScene');
            storySequence = sheet.sequence;
            storySheetObj = sheet.object('Stage', {
                x: types.number(0, { range: [-80, 80] }),
                y: types.number(0, { range: [-80, 80] }),
                scale: types.number(1, { range: [0.5, 1.5] }),
                rot: types.number(0, { range: [-15, 15] }),
                hold: types.number(1, { range: [0, 1] }),
            });
            storySheetObj.onValuesChange((vals) => {
                applyStoryVisuals(vals);
            });
        } catch (err) {
            storySequence = null;
        }
    }

    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(
            (entries) => {
                storyInView = entries.some((e) => e.isIntersecting);
            },
            { rootMargin: '120px 0px 120px 0px' }
        );
        io.observe(track);
    }

    // Chapter rail buttons jump directly to the chapter's 30% hold sweet spot (i + 0.84)
    document.querySelectorAll('.story-rail-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.chapter || 0);
            jumpToChapter(idx);
        });
    });

    window.addEventListener('scroll', onScrollStory, { passive: true });
    updateStoryFromScroll();
}

let lastChapterIdx = 0;
let lastLocalProgress = 0.85;

function applyStoryVisuals(vals) {
    const dishes = document.querySelectorAll('.story-dish-item');
    const panels = document.querySelectorAll('.story-panel');
    const railBtns = document.querySelectorAll('.story-rail-btn');
    if (!dishes.length || !panels.length) return;

    const activeIdx = Math.max(0, Math.min(dishes.length - 1, lastChapterIdx));
    // Strict 70% travel / 30% hold rule:
    // Text is visible ONLY in the 30% hold window (or when reduced motion is preferred, or at initial rest t <= 0.04)
    const inHoldPhase = prefersReduced || lastLocalProgress >= 0.7 || (activeIdx === 0 && lastLocalProgress <= 0.03);

    dishes.forEach((dish, i) => {
        if (i === activeIdx) {
            dish.style.opacity = '1';
            dish.style.transform = `translate3d(${vals.x.toFixed(1)}px, ${vals.y.toFixed(1)}px, 0) scale(${vals.scale.toFixed(3)}) rotate(${vals.rot.toFixed(2)}deg)`;
        } else {
            dish.style.opacity = '0';
            dish.style.transform = 'translate3d(0, 26px, 0) scale(0.9)';
        }
    });

    panels.forEach((panel, i) => {
        if (i === activeIdx && inHoldPhase) {
            panel.setAttribute('data-phase', 'hold');
            panel.setAttribute('aria-hidden', 'false');
        } else {
            panel.setAttribute('data-phase', 'travel');
            panel.setAttribute('aria-hidden', 'true');
        }
    });

    railBtns.forEach((btn, i) => {
        btn.classList.toggle('is-active', i === activeIdx);
    });
}

function updateBottomProgressHairline() {
    const fill = document.getElementById('bottom-progress-fill');
    if (!fill) return;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
}

function updateStoryFromScroll() {
    updateBottomProgressHairline();

    const track = document.getElementById('story-track');
    if (!track || !storyInView) return;

    const rect = track.getBoundingClientRect();
    const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
    const scrolled = Math.max(0, Math.min(scrollable, -rect.top));
    const norm = scrolled / scrollable; // 0..1 across all 4 chapters
    const seqPos = Math.min(STORY_CHAPTERS - 0.001, norm * STORY_CHAPTERS);

    lastChapterIdx = Math.floor(seqPos);
    lastLocalProgress = seqPos - lastChapterIdx;

    if (storySequence) {
        storySequence.position = seqPos;
    } else {
        // Mathematical fallback matching exact 70% travel / 30% hold curve
        const travelT = Math.min(1, lastLocalProgress / 0.7);
        const eased = 1 - Math.pow(1 - travelT, 3);
        const dir = lastChapterIdx % 2 === 0 ? -1 : 1;
        applyStoryVisuals({
            x: dir * 42 * (1 - eased),
            y: 36 * (1 - eased),
            scale: 0.86 + 0.14 * eased,
            rot: dir * 5.5 * (1 - eased),
            hold: lastLocalProgress >= 0.7 ? 1 : 0,
        });
    }
}

function onScrollStory() {
    if (storyRafPending) return;
    storyRafPending = true;
    requestAnimationFrame(() => {
        storyRafPending = false;
        updateStoryFromScroll();
    });
}

function jumpToChapter(chapterIndex) {
    const track = document.getElementById('story-track');
    if (!track) return;
    const idx = Math.max(0, Math.min(STORY_CHAPTERS - 1, chapterIndex));
    const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
    const targetNorm = (idx + 0.84) / STORY_CHAPTERS;
    const targetY = track.offsetTop + scrollable * targetNorm;
    window.scrollTo({ top: targetY, behavior: prefersReduced ? 'auto' : 'smooth' });
}

/* ============================================================================
   4. MOTION — SPRING CATEGORY INDICATOR PILL + TACTILE PRESS + DRAWER SPRING
   ============================================================================ */
function syncCategorySpringPill(animateMotion = true) {
    const row = document.querySelector('.carte-tabs-row');
    const pill = document.getElementById('category-spring-pill');
    if (!row || !pill) return;

    const active = row.querySelector('.carte-tab-btn.is-active') || row.querySelector('.carte-tab-btn');
    if (!active) return;

    const left = active.offsetLeft;
    const width = active.offsetWidth;
    if (!width) return;

    if (!animateMotion || prefersReduced || !LIBS_STATUS.motion) {
        pill.style.width = `${width}px`;
        pill.style.transform = `translate3d(${left}px, 0, 0)`;
        return;
    }

    motionAnimate(
        pill,
        { x: left, width: `${width}px` },
        { type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }
    );
}

function hookCategoryTabSpring() {
    const originalSelect = window.phSelectCatTab;
    window.phSelectCatTab = function wrappedSelectCatTab(catSlug, shouldScroll) {
        if (typeof originalSelect === 'function') {
            originalSelect(catSlug, shouldScroll);
        }
        requestAnimationFrame(() => {
            syncCategorySpringPill(true);
            const activeBtn = document.querySelector(`.carte-tabs-row .carte-tab-btn[data-cat="${catSlug}"]`);
            animateCategorySvgDraw(activeBtn);
        });
    };

    window.addEventListener('resize', () => syncCategorySpringPill(false), { passive: true });
    syncCategorySpringPill(false);
}

function attachTactilePressMotion() {
    if (prefersReduced || !LIBS_STATUS.motion) return;
    document.addEventListener('pointerdown', (e) => {
        const btn = e.target.closest('.sr-btn-primary, .sr-btn-ghost, .add-circle-btn, .sr-glass-pill, .menu-combo-cta');
        if (!btn) return;
        motionAnimate(btn, { scale: 0.96 }, { duration: 0.12 });
    });
    document.addEventListener('pointerup', (e) => {
        const btn = e.target.closest('.sr-btn-primary, .sr-btn-ghost, .add-circle-btn, .sr-glass-pill, .menu-combo-cta');
        if (!btn) return;
        motionAnimate(btn, { scale: 1 }, { type: 'spring', stiffness: 520, damping: 24 });
    });
}

function enhanceCartDrawerMotionAndLottie() {
    const cartBackdrop = document.getElementById('ph-cart-backdrop');
    if (!cartBackdrop) return;
    const drawer = cartBackdrop.querySelector('.ph-drawer');
    const itemsContainer = document.getElementById('ph-cart-items');

    // Attach AutoAnimate to cart items list & product grids
    if (LIBS_STATUS.autoAnimate && !prefersReduced) {
        if (itemsContainer) autoAnimate(itemsContainer, { duration: 240, easing: 'ease-out' });
        document.querySelectorAll('.product-grid, .menu-combo-grid, #ph-wiz-body').forEach((grid) => {
            autoAnimate(grid, { duration: 260, easing: 'ease-out' });
        });
    }

    // Spring drawer open animation via Motion + Lottie empty cart slot check
    const obs = new MutationObserver(() => {
        const isOpen = cartBackdrop.classList.contains('open');
        if (isOpen && drawer && LIBS_STATUS.motion && !prefersReduced) {
            motionAnimate(
                drawer,
                { x: ['18%', '0%'] },
                { type: 'spring', stiffness: 360, damping: 32 }
            );
        }
        if (isOpen && itemsContainer) {
            injectEmptyCartLottieIfNeeded(itemsContainer);
        }
    });
    obs.observe(cartBackdrop, { attributes: true, attributeFilter: ['class'] });

    if (itemsContainer) {
        const itemsObs = new MutationObserver(() => injectEmptyCartLottieIfNeeded(itemsContainer));
        itemsObs.observe(itemsContainer, { childList: true });
    }
}

function injectEmptyCartLottieIfNeeded(itemsContainer) {
    if (!itemsContainer || itemsContainer.querySelector('.ph-cart-item')) return;
    if (itemsContainer.querySelector('.sr-lottie-empty-wrap')) return;
    const existingText = (itemsContainer.textContent || '').trim();
    if (!existingText.toLowerCase().includes('vide') && itemsContainer.children.length > 0) return;

    const wrap = document.createElement('div');
    wrap.className = 'sr-lottie-empty-wrap';
    wrap.innerHTML = `<div class="sr-lottie-box" id="sr-lottie-empty-bag"></div>`;
    itemsContainer.prepend(wrap);
    mountLottie(wrap.querySelector('#sr-lottie-empty-bag'), makeEmptyBagLottieData(), true);
}

/* ============================================================================
   BOOT
   ============================================================================ */
function bootSoftRealism() {
    // Wire Vitrine & Atelier buttons
    const hotspot = document.getElementById('hero-hotspot');
    const enterBtn = document.getElementById('hero-enter-btn');
    const directCarteBtns = document.querySelectorAll('[data-sr-direct-carte]');
    const backBtn = document.getElementById('atelier-back-vitrine');

    if (hotspot) {
        hotspot.addEventListener('click', () => enterAtelier({ jumpToCarte: false, originEl: hotspot }));
    }
    if (enterBtn) {
        enterBtn.addEventListener('click', () => enterAtelier({ jumpToCarte: false, originEl: hotspot }));
    }
    directCarteBtns.forEach((btn) => {
        btn.addEventListener('click', () => enterAtelier({ jumpToCarte: true }));
    });
    if (backBtn) {
        backBtn.addEventListener('click', backToVitrine);
    }

    // Mount Hero warm steam Lottie
    mountLottie(document.getElementById('lottie-hero-steam'), makeSteamLottieData(), true);

    // Run Anime.js Hero reveal
    runHeroLetterReveal();

    // Init Theatre.js 4-chapter scroll story
    initTheatreStory();

    // Hook Motion spring category pill & tactile press
    hookCategoryTabSpring();
    attachTactilePressMotion();

    // Enhance Cart Drawer (AutoAnimate + Motion spring + Lottie + Anime.js counter)
    enhanceCartDrawerMotionAndLottie();
    attachCartTotalCounterAnimation();

    // If URL has hash (#carte-explorer, #menu, #cat-...) enter Atelier straight away
    if (window.location.hash && window.location.hash !== '#vitrine') {
        enterAtelier({ jumpToCarte: true });
    }

    window.phSoft3D = {
        enterAtelier,
        backToVitrine,
        jumpToCarte: () => enterAtelier({ jumpToCarte: true }),
        jumpToChapter,
        libs: LIBS_STATUS,
    };
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootSoftRealism);
} else {
    bootSoftRealism();
}
