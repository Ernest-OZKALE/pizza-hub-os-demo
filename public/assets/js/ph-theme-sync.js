/**
 * Pizza Hub OS v8.0.0 — Synchronisation Live des 10 Thèmes Multi-Écrans
 * Charge GET /api/tenant/theme?tenant=<id> au démarrage de kiosk.html, app.html et tv-menu.html
 * et propage les tokens ph-themes-core.css + surcharges marque blanche en temps réel.
 */
(function () {
    'use strict';

    const params = new URLSearchParams(window.location.search);
    const tenantId = (params.get('tenant') || 'default').trim() || 'default';
    const previewTheme = (params.get('theme') || '').trim();

    function applyTenantThemeConfig(cfg) {
        if (!cfg || typeof cfg !== 'object') return;
        const root = document.documentElement;
        const themeId = previewTheme || cfg.themeId || 'american-diner';
        root.dataset.phTheme = themeId;
        root.dataset.phRibbon = cfg.showCheckeredRibbon === false ? '0' : '1';
        root.dataset.phPattern = cfg.showFoodPattern === false ? '0' : '1';

        if (!previewTheme) {
            if (cfg.primaryColorOverride) {
                root.style.setProperty('--ph-primary', cfg.primaryColorOverride);
                root.style.setProperty('--brand-primary', cfg.primaryColorOverride);
            }
            if (cfg.secondaryColorOverride) {
                root.style.setProperty('--ph-secondary', cfg.secondaryColorOverride);
                root.style.setProperty('--brand-secondary', cfg.secondaryColorOverride);
            }
            if (cfg.accentColorOverride) {
                root.style.setProperty('--ph-accent', cfg.accentColorOverride);
            }
        }

        // Propage les tokens calculés vers les variables legacy (--brand-primary, --brand-font, etc.)
        requestAnimationFrame(() => {
            const cs = getComputedStyle(root);
            const primary = cs.getPropertyValue('--ph-primary').trim();
            const secondary = cs.getPropertyValue('--ph-secondary').trim();
            const fontDisp = cs.getPropertyValue('--ph-font-display').trim();
            const fontBody = cs.getPropertyValue('--ph-font-body').trim();
            const bg = cs.getPropertyValue('--ph-bg').trim();
            const text = cs.getPropertyValue('--ph-text').trim();

            if (primary) {
                root.style.setProperty('--brand-primary', primary);
                root.style.setProperty('--red', primary);
            }
            if (secondary) root.style.setProperty('--brand-secondary', secondary);
            if (fontDisp) root.style.setProperty('--brand-font', fontDisp);
            if (fontBody) root.style.setProperty('--ph-body-resolved', fontBody);
            if (bg) root.style.setProperty('--bg-main', bg);
            if (text) root.style.setProperty('--ink', text);
        });

        // Marque Blanche dynamique (zéro nom d'exemple codé en dur — exécuté aussi après DOMContentLoaded & whitelabel.js)
        const syncDomBranding = () => {
            if (cfg.brandName) {
                document.querySelectorAll('[data-wl-brand-name]').forEach((el) => {
                    el.textContent = cfg.brandName;
                });
                const titleEl = document.querySelector('title[data-wl-title-suffix]');
                if (titleEl) {
                    document.title = cfg.brandName + (titleEl.getAttribute('data-wl-title-suffix') || '');
                }
            }
            if (cfg.tagline) {
                document.querySelectorAll('[data-wl-tagline]').forEach((el) => {
                    el.textContent = cfg.tagline;
                });
            }
            if (cfg.logoUrl) {
                document.querySelectorAll('[data-wl-logo]').forEach((el) => {
                    if (el.tagName === 'IMG') {
                        el.src = cfg.logoUrl;
                        el.style.display = '';
                    } else {
                        el.innerHTML = '';
                        const img = document.createElement('img');
                        img.src = cfg.logoUrl;
                        img.alt = cfg.brandName || 'Logo';
                        img.style.cssText = 'width:100%;height:100%;object-fit:contain;';
                        el.appendChild(img);
                    }
                });
            } else if (cfg.brandName) {
                const initials = cfg.brandName.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || 'PH';
                document.querySelectorAll('[data-wl-logo]').forEach((el) => {
                    if (el.tagName !== 'IMG') el.textContent = initials;
                });
                document.querySelectorAll('[data-wl-initials]').forEach((el) => {
                    el.textContent = initials;
                });
            }
        };

        window.__PH_ACTIVE_THEME_CFG__ = cfg;
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', syncDomBranding, { once: true });
        } else {
            syncDomBranding();
        }
        window.addEventListener('pizza-hub:branding', syncDomBranding);
        window.addEventListener('pizza-hub:settings', syncDomBranding);
        setTimeout(syncDomBranding, 350);
        setTimeout(syncDomBranding, 1000);
    }

    function loadDynamicGoogleFonts(fonts) {
        const clean = Array.from(new Set((fonts || []).map((f) => String(f || '').replace(/[^A-Za-z0-9 \-]/g, '').trim()).filter(Boolean)));
        if (!clean.length) return;
        const href = 'https://fonts.googleapis.com/css2?' + clean.map((f) => 'family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;500;600;700;800;900').join('&') + '&display=swap';
        let link = document.getElementById('ph-v9-dynamic-fonts');
        if (!link) {
            link = document.createElement('link');
            link.id = 'ph-v9-dynamic-fonts';
            link.rel = 'stylesheet';
            document.head.appendChild(link);
        }
        if (link.href !== href) link.href = href;
    }

    function applyTenantModularConfig(modCfg) {
        if (!modCfg || typeof modCfg !== 'object') return;
        window.__PH_TENANT_CONFIG__ = modCfg;
        const root = document.documentElement;
        const d = modCfg.design || {};
        if (d.themeId && !previewTheme) {
            root.dataset.phTheme = d.themeId;
        }
        if (d.fontDisplay) {
            const safeDf = String(d.fontDisplay).replace(/[^A-Za-z0-9 \-]/g, '').trim();
            if (safeDf) {
                root.style.setProperty('--ph-font-display', "'" + safeDf + "', sans-serif");
                root.style.setProperty('--brand-font', "'" + safeDf + "', sans-serif");
            }
        }
        if (d.fontDisplayWeight) {
            root.style.setProperty('--ph-font-display-weight', String(parseInt(d.fontDisplayWeight, 10) || 700));
        }
        if (d.fontBody) {
            const safeBf = String(d.fontBody).replace(/[^A-Za-z0-9 \-]/g, '').trim();
            if (safeBf) {
                root.style.setProperty('--ph-font-body', "'" + safeBf + "', sans-serif");
            }
        }
        if (d.fontScale) {
            root.dataset.phFontScale = d.fontScale;
            const scaleMap = { compact: '0.94', standard: '1', large: '1.1' };
            root.style.setProperty('--ph-font-scale', scaleMap[d.fontScale] || '1');
        }
        if (!previewTheme) {
            if (d.primaryColorOverride) {
                root.style.setProperty('--ph-primary', d.primaryColorOverride);
                root.style.setProperty('--brand-primary', d.primaryColorOverride);
            }
            if (d.secondaryColorOverride) {
                root.style.setProperty('--ph-secondary', d.secondaryColorOverride);
                root.style.setProperty('--brand-secondary', d.secondaryColorOverride);
            }
            if (d.bgColorOverride) {
                root.style.setProperty('--ph-bg', d.bgColorOverride);
                root.style.setProperty('--bg-main', d.bgColorOverride);
            }
        }
        loadDynamicGoogleFonts([d.fontDisplay, d.fontBody]);
        if (d.brandName || d.tagline || d.logoUrl) {
            applyTenantThemeConfig({
                ...(window.__PH_ACTIVE_THEME_CFG__ || {}),
                themeId: d.themeId || window.__PH_ACTIVE_THEME_CFG__?.themeId,
                brandName: d.brandName || window.__PH_ACTIVE_THEME_CFG__?.brandName,
                tagline: d.tagline || window.__PH_ACTIVE_THEME_CFG__?.tagline,
                logoUrl: d.logoUrl !== undefined ? d.logoUrl : window.__PH_ACTIVE_THEME_CFG__?.logoUrl
            });
        }
        window.dispatchEvent(new CustomEvent('pizza-hub:config', { detail: modCfg }));
    }

    window.phApplyTenantTheme = applyTenantThemeConfig;
    window.phApplyTenantConfig = applyTenantModularConfig;

    // Application immédiate du thème en paramètre URL si fourni
    if (previewTheme) {
        document.documentElement.dataset.phTheme = previewTheme;
    }

    fetch('/api/tenant/theme?tenant=' + encodeURIComponent(tenantId))
        .then((r) => (r.ok ? r.json() : null))
        .then((cfg) => {
            if (cfg) applyTenantThemeConfig(cfg);
        })
        .catch(() => {
            if (!document.documentElement.dataset.phTheme) {
                document.documentElement.dataset.phTheme = previewTheme || 'american-diner';
            }
        });

    fetch('/api/tenant/config?tenant=' + encodeURIComponent(tenantId))
        .then((r) => (r.ok ? r.json() : null))
        .then((modCfg) => {
            if (modCfg) applyTenantModularConfig(modCfg);
        })
        .catch(() => {});

    // Synchro Socket.io live sur config:updated
    setTimeout(() => {
        if (window.__phSocket && typeof window.__phSocket.on === 'function') {
            window.__phSocket.on('config:updated', (modCfg) => applyTenantModularConfig(modCfg));
            window.__phSocket.on('theme_updated', (thCfg) => applyTenantThemeConfig(thCfg));
        }
    }, 800);
})();
