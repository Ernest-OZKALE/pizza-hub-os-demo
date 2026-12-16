/**
 * Pizza Hub OS — White-Label, Design Studio & Multi-Tenant Client Engine
 * - Lit ?tenant=... (défaut 'default') et détecte le module actif (kiosk, pos, kds, pickup, tv, mobile_app)
 * - Isole Socket.io + appels /api/* et affiche un écran propre sur HTTP 402 (Licence) ou HTTP 403 (MODULE_DISABLED)
 * - Synchronise en temps réel la marque, les 15 thèmes et les Google Fonts
 */
(function (global) {
    'use strict';

    const params = new URLSearchParams(global.location ? global.location.search : '');
    const TENANT_ID = (params.get('tenant') || 'default').trim() || 'default';
    global.PH_TENANT_ID = TENANT_ID;

    function detectAppModule() {
        const p = (global.location && global.location.pathname ? global.location.pathname : '').toLowerCase();
        if (p.includes('pos')) return 'pos';
        if (p.includes('kitchen')) return 'kds';
        if (p.includes('pickup')) return 'pickup';
        if (p.includes('tv')) return 'tv';
        if (p.includes('app')) return 'mobile_app';
        if (p === '/' || p.includes('kiosk') || p.includes('index')) return 'kiosk';
        return '';
    }
    const APP_MODULE = detectAppModule();
    global.PH_APP_MODULE = APP_MODULE;

    const DEFAULT_BRANDING = {
        brand_name: 'Mon Restaurant',
        tagline: 'Fait Minute • Ingrédients Frais • Servi Chaud',
        logo_url: '',
        address: '',
        hours: 'Lun - Dim : 11h30 - 14h30 • 18h00 - 23h00',
        phone: '',
        theme_preset: 'american-diner',
        bg_color: '#FFF7EB',
        surface_color: '#FFFFFF',
        text_color: '#141414',
        muted_color: '#5C4D42',
        border_color: 'rgba(20,20,20,0.12)',
        primary_color: '#D61C1C',
        secondary_color: '#141414',
        heading_font: 'Titan One',
        body_font: 'Plus Jakarta Sans',
        card_radius: 16,
        theme_mode: 'light',
        ticker_text: 'FAIT MINUTE • INGRÉDIENTS FRAIS • SERVI CHAUD',
        logo_emoji: '',
    };

    let currentSettings = { branding: { ...DEFAULT_BRANDING } };
    let loadedFontPair = '';

    function showLicenseBlockedScreen(message, codeLabel, titleText) {
        const badge = codeLabel || 'Accès interrompu • HTTP 402';
        const title = titleText || 'Licence inactive ou expirée';
        const msg = message || 'Cette licence Pizza Hub OS est actuellement suspendue ou expirée.';
        const render = () => {
            if (!document.body) return;
            let el = document.getElementById('ph-license-blocked-overlay');
            if (!el) {
                el = document.createElement('div');
                el.id = 'ph-license-blocked-overlay';
                el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0F0F12;color:#FFFFFF;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:Plus Jakarta Sans,sans-serif;';
                document.body.appendChild(el);
            }
            el.innerHTML = ''
                + '<span id="ph-license-blocked-badge" style="background:#D62828;color:#FFFFFF;padding:6px 14px;border-radius:999px;font-size:12px;font-weight:800;text-transform:uppercase;margin-bottom:16px;"></span>'
                + '<h2 id="ph-license-blocked-title" style="font-family:Outfit,sans-serif;font-size:32px;font-weight:900;margin:0 0 12px 0;"></h2>'
                + '<p id="ph-license-blocked-msg" style="color:#D1D5DB;font-size:15px;max-width:480px;line-height:1.5;margin:0 0 22px 0;"></p>'
                + '<div style="font-size:12px;color:#9CA3AF;background:#18181D;border:1px solid #2A2A35;padding:10px 16px;border-radius:10px;">Tenant : <strong id="ph-license-blocked-tenant" style="color:#FFFFFF;"></strong>'
                + (APP_MODULE ? ' &bull; Module : <strong id="ph-license-blocked-mod" style="color:#FFFFFF;"></strong>' : '')
                + '</div>';
            el.querySelector('#ph-license-blocked-badge').textContent = badge;
            el.querySelector('#ph-license-blocked-title').textContent = title;
            el.querySelector('#ph-license-blocked-msg').textContent = msg;
            el.querySelector('#ph-license-blocked-tenant').textContent = TENANT_ID;
            const modEl = el.querySelector('#ph-license-blocked-mod');
            if (modEl) modEl.textContent = APP_MODULE.toUpperCase();
        };
        if (document.body) render();
        else document.addEventListener('DOMContentLoaded', render, { once: true });
    }

    function hideLicenseBlockedScreen() {
        const el = document.getElementById('ph-license-blocked-overlay');
        if (el) el.remove();
    }

    // Interception automatique fetch() pour ajouter ?tenant=, x-app-module et détecter HTTP 402 / 403
    if (typeof global.fetch === 'function') {
        const nativeFetch = global.fetch.bind(global);
        global.fetch = async function (input, init) {
            let nextInput = input;
            let nextInit = init;
            let isApi = false;

            try {
                const rawUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
                const parsed = new URL(rawUrl, global.location.origin);
                if (parsed.origin === global.location.origin && parsed.pathname.startsWith('/api/')) {
                    isApi = true;
                    if (!parsed.searchParams.has('tenant')) {
                        parsed.searchParams.set('tenant', TENANT_ID);
                    }
                    if (APP_MODULE && !parsed.searchParams.has('module')) {
                        parsed.searchParams.set('module', APP_MODULE);
                    }
                    const finalUrl = parsed.pathname + parsed.search;
                    if (typeof input === 'string') {
                        nextInput = finalUrl;
                    }
                    const headers = new Headers((nextInit && nextInit.headers) || (input && input.headers) || {});
                    if (!headers.has('x-tenant-id')) headers.set('x-tenant-id', TENANT_ID);
                    if (APP_MODULE && !headers.has('x-app-module')) headers.set('x-app-module', APP_MODULE);
                    nextInit = { ...(nextInit || {}), headers };
                }
            } catch (e) {}

            const response = await nativeFetch(nextInput, nextInit);
            if (isApi && response.status === 402) {
                response.clone().json()
                    .then(d => showLicenseBlockedScreen(d && d.error, 'Accès interrompu • HTTP 402', 'Licence inactive ou expirée'))
                    .catch(() => showLicenseBlockedScreen());
            } else if (isApi && response.status === 403) {
                response.clone().json()
                    .then(d => {
                        if (d && (d.code === 'MODULE_DISABLED' || d.module_disabled === true)) {
                            showLicenseBlockedScreen(d.error, 'Module non activé • HTTP 403 MODULE_DISABLED', 'Module désactivé sur cette licence');
                        } else if (d && typeof d.error === 'string' && /r[oô]le insuffisant/i.test(d.error)) {
                            if (typeof document !== 'undefined' && !document.getElementById('ph-role-switch-banner')) {
                                const bar = document.createElement('div');
                                bar.id = 'ph-role-switch-banner';
                                bar.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:99999;max-width:420px;background:#1C1917;color:#FFFFFF;border-radius:14px;padding:14px 16px;box-shadow:0 16px 40px rgba(0,0,0,0.3);font-family:Plus Jakarta Sans,system-ui,sans-serif;font-size:13px;line-height:1.45;';
                                const txt = document.createElement('div');
                                txt.textContent = 'Ce navigateur est connecté avec un autre rôle (ex. KDS ou Livreur). Basculez de session pour utiliser cet écran.';
                                const row = document.createElement('div');
                                row.style.cssText = 'display:flex;gap:8px;margin-top:10px;';
                                const btn = document.createElement('button');
                                btn.type = 'button';
                                btn.textContent = 'Changer de session';
                                btn.style.cssText = 'background:#FFFFFF;color:#1C1917;border:none;border-radius:8px;padding:7px 12px;font-weight:700;font-size:12px;cursor:pointer;';
                                btn.addEventListener('click', () => {
                                    nativeFetch('/api/staff/logout?tenant=' + encodeURIComponent(TENANT_ID), { method: 'POST', credentials: 'include' })
                                        .catch(() => {})
                                        .finally(() => {
                                            try { localStorage.removeItem('ph_staff_session'); localStorage.removeItem('ph_pos_token'); } catch (_e) {}
                                            window.location.reload();
                                        });
                                });
                                const cls = document.createElement('button');
                                cls.type = 'button';
                                cls.textContent = 'Fermer';
                                cls.style.cssText = 'background:rgba(255,255,255,0.14);color:#FFFFFF;border:none;border-radius:8px;padding:7px 12px;font-weight:600;font-size:12px;cursor:pointer;';
                                cls.addEventListener('click', () => bar.remove());
                                row.appendChild(btn);
                                row.appendChild(cls);
                                bar.appendChild(txt);
                                bar.appendChild(row);
                                document.body.appendChild(bar);
                            }
                        }
                    })
                    .catch(() => {});
            }
            return response;
        };
    }

    // Interception automatique Socket.io pour rejoindre la room tenant:<id> avec module
    if (typeof global.io === 'function') {
        const nativeIo = global.io;
        global.io = function (uri, opts) {
            let finalUri = uri;
            let finalOpts = opts;
            if (uri && typeof uri === 'object' && !opts) {
                finalOpts = { ...uri };
                finalUri = undefined;
            }
            finalOpts = finalOpts ? { ...finalOpts } : {};
            finalOpts.query = { ...(finalOpts.query || {}), tenant: TENANT_ID };
            if (APP_MODULE) finalOpts.query.module = APP_MODULE;

            const sock = finalUri !== undefined ? nativeIo(finalUri, finalOpts) : nativeIo(finalOpts);
            sock.on('license_blocked', function (payload) {
                showLicenseBlockedScreen(payload && payload.message, 'Accès interrompu • HTTP 402', 'Licence inactive ou expirée');
            });
            sock.on('module_disabled', function (payload) {
                showLicenseBlockedScreen(
                    payload && payload.message,
                    'Module non activé • HTTP 403 ' + ((payload && payload.code) || 'MODULE_DISABLED'),
                    'Module désactivé sur cette licence'
                );
            });
            sock.on('license_restored', function () {
                hideLicenseBlockedScreen();
                refreshSettings();
            });
            return sock;
        };
        Object.keys(nativeIo).forEach(k => { global.io[k] = nativeIo[k]; });
    }

    function computeInitials(name, fallback) {
        const cleanFallback = fallback ? String(fallback).trim().toUpperCase() : '';
        if (cleanFallback && cleanFallback !== 'NC' && cleanFallback !== 'PH') {
            return cleanFallback.slice(0, 3);
        }
        const words = String(name || 'PH').trim().split(/\s+/).filter(Boolean).slice(0, 2);
        return words.map(w => (w[0] ? w[0].toUpperCase() : '')).join('') || 'PH';
    }

    function ensureGoogleFonts(headingFont, bodyFont) {
        const h = headingFont || DEFAULT_BRANDING.heading_font;
        const b = bodyFont || DEFAULT_BRANDING.body_font;
        const key = h + '|' + b;
        if (loadedFontPair === key) return;
        loadedFontPair = key;

        const families = Array.from(new Set([h, b]))
            .filter(Boolean)
            .map(f => encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;600;700;800;900');

        let link = document.getElementById('ph-whitelabel-font-link');
        if (!link) {
            link = document.createElement('link');
            link.id = 'ph-whitelabel-font-link';
            link.rel = 'stylesheet';
            document.head.appendChild(link);
        }
        link.href = 'https://fonts.googleapis.com/css2?family=' + families.join('&family=') + '&display=swap';
    }

    function applyThemeVariables(branding) {
        const root = document.documentElement;
        // Si le moteur de thèmes V8 (ph-themes-core.css + ph-theme-sync.js) pilote l'écran,
        // ne pas écraser les tokens --ph-* calculés par le thème actif.
        if (root.dataset && root.dataset.phTheme) {
            return;
        }
        const primary = branding.primary_color || DEFAULT_BRANDING.primary_color;
        const secondary = branding.secondary_color || DEFAULT_BRANDING.secondary_color;
        const bg = branding.bg_color || DEFAULT_BRANDING.bg_color;
        const surface = branding.surface_color || DEFAULT_BRANDING.surface_color;
        const text = branding.text_color || DEFAULT_BRANDING.text_color;
        const muted = branding.muted_color || DEFAULT_BRANDING.muted_color;
        const border = branding.border_color || DEFAULT_BRANDING.border_color;
        const hFont = branding.heading_font || DEFAULT_BRANDING.heading_font;
        const bFont = branding.body_font || DEFAULT_BRANDING.body_font;
        const radius = Number.isFinite(Number(branding.card_radius)) ? Number(branding.card_radius) : DEFAULT_BRANDING.card_radius;
        const mode = branding.theme_mode === 'dark' ? 'dark' : 'light';

        root.style.setProperty('--ph-bg', bg);
        root.style.setProperty('--ph-surface', surface);
        root.style.setProperty('--ph-text', text);
        root.style.setProperty('--ph-muted', muted);
        root.style.setProperty('--ph-border', border);
        root.style.setProperty('--ph-primary', primary);
        root.style.setProperty('--brand-primary', primary);
        root.style.setProperty('--ph-secondary', secondary);
        root.style.setProperty('--brand-secondary', secondary);
        root.style.setProperty('--ph-radius', radius + 'px');
        root.style.setProperty('--ph-font-title', "'" + hFont + "', 'Outfit', sans-serif");
        root.style.setProperty('--brand-font', "'" + hFont + "', 'Outfit', sans-serif");
        root.style.setProperty('--ph-font-body', "'" + bFont + "', 'Plus Jakarta Sans', sans-serif");
        root.style.setProperty('--red', primary);
        root.style.setProperty('--accent', primary);
        root.setAttribute('data-theme', mode);

        if (document.body) {
            document.body.setAttribute('data-theme', mode);
            document.body.style.fontFamily = "'" + bFont + "', 'Plus Jakarta Sans', sans-serif";
            if (mode === 'dark' && document.body.dataset.wlSupportsDark === '1') {
                document.body.classList.add('ph-dark-mode');
            } else {
                document.body.classList.remove('ph-dark-mode');
            }
        }

        ensureGoogleFonts(hFont, bFont);
    }

    function applyDomElements(branding) {
        const b = { ...DEFAULT_BRANDING, ...branding };
        const v8Cfg = global.__PH_ACTIVE_THEME_CFG__;
        if (v8Cfg && v8Cfg.brandName && (!branding || !branding.brand_name || /^(Napoli Crust|Mon Restaurant)$/i.test(String(b.brand_name).trim()))) {
            b.brand_name = v8Cfg.brandName;
        }
        if (v8Cfg && v8Cfg.tagline && (!branding || !branding.tagline || /Napoli|Sans Porc/i.test(String(b.tagline)))) {
            b.tagline = v8Cfg.tagline;
        }
        if (v8Cfg && v8Cfg.logoUrl && !b.logo_url) {
            b.logo_url = v8Cfg.logoUrl;
        }
        const initials = computeInitials(b.brand_name, b.logo_emoji);

        document.querySelectorAll('[data-wl-brand-name]').forEach(el => { el.textContent = b.brand_name; });
        document.querySelectorAll('[data-wl-tagline]').forEach(el => { el.textContent = b.tagline; });
        document.querySelectorAll('[data-wl-address]').forEach(el => { el.textContent = b.address; });
        document.querySelectorAll('[data-wl-hours]').forEach(el => { el.textContent = b.hours; });
        document.querySelectorAll('[data-wl-phone]').forEach(el => { el.textContent = b.phone; });
        document.querySelectorAll('[data-wl-ticker]').forEach(el => { el.textContent = b.ticker_text || DEFAULT_BRANDING.ticker_text; });
        document.querySelectorAll('[data-wl-initials]').forEach(el => { el.textContent = initials; });

        document.querySelectorAll('[data-wl-logo]').forEach(el => {
            if (el.tagName === 'IMG') {
                if (b.logo_url) {
                    el.src = b.logo_url; el.alt = b.brand_name; el.style.display = '';
                } else {
                    el.removeAttribute('src'); el.style.display = 'none';
                }
            } else {
                if (b.logo_url) {
                    el.innerHTML = '';
                    const img = document.createElement('img');
                    img.src = b.logo_url; img.alt = b.brand_name;
                    img.style.width = '100%'; img.style.height = '100%'; img.style.objectFit = 'cover'; img.style.borderRadius = 'inherit';
                    el.appendChild(img);
                    el.style.background = '#FFFFFF';
                } else {
                    el.textContent = initials;
                    el.style.background = b.primary_color;
                    el.style.color = '#FFFFFF';
                }
            }
        });

        document.querySelectorAll('[data-wl-logo-fallback]').forEach(el => {
            el.style.display = b.logo_url ? 'none' : '';
        });

        const titleEl = document.querySelector('title[data-wl-title-suffix]');
        if (titleEl) {
            document.title = b.brand_name + (titleEl.getAttribute('data-wl-title-suffix') || '');
        }
    }

    function applyBranding(rawBranding) {
        const merged = { ...DEFAULT_BRANDING, ...(rawBranding || {}) };
        currentSettings.branding = merged;
        global.pizzaHubBranding = merged;
        applyThemeVariables(merged);
        applyDomElements(merged);
        global.dispatchEvent(new CustomEvent('pizza-hub:branding', { detail: merged }));
        return merged;
    }

    async function refreshSettings() {
        try {
            const res = await fetch('/api/settings', { cache: 'no-store' });
            if (!res.ok) return currentSettings;
            const data = await res.json();
            currentSettings = data || {};
            global.pizzaHubSettings = currentSettings;
            if (data && data.branding) {
                applyBranding(data.branding);
            }
            global.dispatchEvent(new CustomEvent('pizza-hub:settings', { detail: currentSettings }));
        } catch (err) {}
        return currentSettings;
    }

    function bindSocket(sock) {
        if (!sock || sock.__wlBound) return;
        sock.__wlBound = true;
        sock.on('branding_updated', function (payload) {
            const b = (payload && payload.data) ? payload.data : payload;
            if (b && typeof b === 'object') {
                applyBranding(b);
            }
            refreshSettings();
        });
        sock.on('settings_updated', function () {
            refreshSettings();
        });
        sock.on('license_blocked', function (payload) {
            showLicenseBlockedScreen(payload && payload.message, 'Accès interrompu • HTTP 402', 'Licence inactive ou expirée');
        });
        sock.on('module_disabled', function (payload) {
            showLicenseBlockedScreen(
                payload && payload.message,
                'Module non activé • HTTP 403 ' + ((payload && payload.code) || 'MODULE_DISABLED'),
                'Module désactivé sur cette licence'
            );
        });
        sock.on('license_restored', function () {
            hideLicenseBlockedScreen();
            refreshSettings();
        });
    }

    function init() {
        applyBranding(DEFAULT_BRANDING);
        refreshSettings();
        setTimeout(function () {
            if (global.__phSocket) {
                bindSocket(global.__phSocket);
            } else if (typeof global.io === 'function') {
                const s = global.io();
                global.__phSocket = s;
                bindSocket(s);
            }
        }, 120);
    }

    global.pizzaHubApplyBranding = applyBranding;
    global.pizzaHubRefreshSettings = refreshSettings;
    global.pizzaHubBindBrandingSocket = bindSocket;
    global.pizzaHubShowLicenseBlocked = showLicenseBlockedScreen;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
