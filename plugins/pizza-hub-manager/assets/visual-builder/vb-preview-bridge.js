/**
 * Pizza Hub OS — Visual Builder : Bridge interactif dans l'iframe Live Preview (`?ph_vb_preview=1`).
 * - Survol intelligent sur n'importe quel élément (titre, texte, bouton, image, header, barre d'annonce, footer, bloc)
 *   avec cadre précis + pastille « Modifier » et « Éditer texte ».
 * - Clic droit (contextmenu) ou clic sur n'importe quel élément -> ouvre l'Inspecteur Flottant A à Z
 *   directement à côté de l'élément dans la fenêtre parente.
 * - Double-clic sur tout texte/titre/bouton -> édition directe `contenteditable` sur la page.
 * - Patchs DOM 0 ms pour textes, images, styles locaux de blocs, 18 Google Fonts et réglages globaux.
 */
(function () {
    'use strict';

    const ORIGIN = window.location.origin;
    let selectedBlockId = null;
    let hoveredTarget = null;
    let activeEditableEl = null;
    let hideHoverTimer = null;
    const loadedFonts = {};

    function postParent(payload) {
        if (window.parent && window.parent !== window) {
            window.parent.postMessage(payload, ORIGIN);
        }
    }

    function escHtml(s) {
        return String(s === undefined || s === null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function ensureGoogleFont(fontName) {
        const clean = String(fontName || '').replace(/[^A-Za-z0-9 ]/g, '').trim();
        if (!clean || loadedFonts[clean]) return;
        loadedFonts[clean] = true;
        const id = 'ph-vb-gf-' + clean.toLowerCase().replace(/\s+/g, '-');
        if (document.getElementById(id)) return;
        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(clean) + ':wght@400;500;600;700;800;900&display=swap';
        document.head.appendChild(link);
    }

    function scanBlockFonts(node) {
        if (!node || !node.getAttribute) return;
        const st = node.getAttribute('style') || '';
        const m = st.match(/--ph-font-display:\s*'([^']+)'/);
        if (m && m[1]) ensureGoogleFont(m[1]);
    }

    // Overlays de survol & mini-barre flottante
    const hoverBox = document.createElement('div');
    hoverBox.id = 'ph-vb-hover-box';
    document.body.appendChild(hoverBox);

    const hoverPill = document.createElement('div');
    hoverPill.id = 'ph-vb-hover-pill';
    document.body.appendChild(hoverPill);

    const floatBar = document.createElement('div');
    floatBar.id = 'ph-vb-float-bar';
    document.body.appendChild(floatBar);

    /**
     * Identifie l'élément éditable le plus précis sous le curseur.
     */
    function resolveTarget(raw) {
        if (!raw || !raw.closest) return null;
        if (raw.closest('#ph-vb-float-bar, #ph-vb-hover-pill, #ph-vb-hover-box')) return null;

        // 1. Champ annoté précis (titre, texte, bouton, image) dans un UX Block
        const fld = raw.closest('[data-vb-field]');
        if (fld) {
            const blk = fld.closest('[data-vb-block-id]');
            if (blk) {
                return {
                    el: fld,
                    kind: 'field',
                    blockId: blk.getAttribute('data-vb-block-id'),
                    blockType: blk.getAttribute('data-vb-block-type') || '',
                    blockLabel: blk.getAttribute('data-vb-block-label') || 'Bloc',
                    fieldKey: fld.getAttribute('data-vb-field'),
                    fieldType: fld.getAttribute('data-vb-ftype') || 'text',
                    fieldLabel: fld.getAttribute('data-vb-flabel') || 'Élément',
                    urlField: fld.getAttribute('data-vb-url-field') || ''
                };
            }
        }

        // 2. Barre d'annonce
        const ann = raw.closest('#ph-vb-announcement');
        if (ann) {
            return { el: ann, kind: 'announcement', fieldLabel: 'Barre d\'annonce' };
        }

        // 3. Sous-zones précises du Header
        const hdr = raw.closest('#site-header');
        if (hdr) {
            const brand = raw.closest('.v8-brand');
            if (brand) return { el: brand, kind: 'header_brand', fieldLabel: 'Logo & Nom d\'enseigne' };
            const nav = raw.closest('.v8-nav');
            if (nav) return { el: nav, kind: 'header_nav', fieldLabel: 'Menu de navigation' };
            const cta = raw.closest('.v8-header-cta-order');
            if (cta) return { el: cta, kind: 'header_cta', fieldLabel: 'Bouton CTA Header' };
            const cart = raw.closest('#ph-cart-trigger-btn');
            if (cart) return { el: cart, kind: 'header_cart', fieldLabel: 'Bouton Panier' };
            return { el: hdr, kind: 'header', fieldLabel: 'Header & Navigation' };
        }

        // 4. Sous-zones précises du Footer
        const ftr = raw.closest('footer.v8-footer');
        if (ftr) {
            const c1 = raw.closest('[data-vb-ftr-col1-title], [data-vb-ftr-col1-links]');
            if (c1) return { el: c1, kind: 'footer_col1', fieldLabel: 'Footer — Colonne 1' };
            const c2 = raw.closest('[data-vb-ftr-col2-title], [data-vb-ftr-col2-links]');
            if (c2) return { el: c2, kind: 'footer_col2', fieldLabel: 'Footer — Colonne 2' };
            const bot = raw.closest('.v8-footer-bottom');
            if (bot) return { el: bot, kind: 'footer_bottom', fieldLabel: 'Footer — Copyright & Bas' };
            return { el: ftr, kind: 'footer', fieldLabel: 'Footer complet' };
        }

        // 5. Carte produit WooCommerce dans un bloc
        const wcCard = raw.closest('.prod-card, .v8-card');
        if (wcCard) {
            const blk = wcCard.closest('[data-vb-block-id]');
            if (blk) {
                return {
                    el: wcCard,
                    kind: 'wc_card',
                    blockId: blk.getAttribute('data-vb-block-id'),
                    blockType: blk.getAttribute('data-vb-block-type') || '',
                    blockLabel: blk.getAttribute('data-vb-block-label') || 'Produits WooCommerce',
                    fieldLabel: 'Carte produit WooCommerce'
                };
            }
        }

        // 6. Bloc UX complet
        const blk = raw.closest('[data-vb-block-id]');
        if (blk) {
            return {
                el: blk,
                kind: 'block',
                blockId: blk.getAttribute('data-vb-block-id'),
                blockType: blk.getAttribute('data-vb-block-type') || '',
                blockLabel: blk.getAttribute('data-vb-block-label') || 'Bloc',
                fieldLabel: blk.getAttribute('data-vb-block-label') || 'Section'
            };
        }

        // 7. Page protégée (ex. /commander/) -> édition globale typo/couleurs/commander
        const mainEl = raw.closest('main h1, main h2, main h3, main p, main button, main a, main section');
        if (mainEl) {
            return { el: mainEl, kind: 'global_typo', fieldLabel: 'Style & Typographie du site' };
        }

        return null;
    }

    function getTargetPayload(t, clientX, clientY) {
        const r = t.el.getBoundingClientRect();
        return {
            kind: t.kind,
            blockId: t.blockId || null,
            blockType: t.blockType || '',
            blockLabel: t.blockLabel || '',
            fieldKey: t.fieldKey || '',
            fieldType: t.fieldType || '',
            fieldLabel: t.fieldLabel || 'Modifier',
            urlField: t.urlField || '',
            rect: { top: r.top, left: r.left, width: r.width, height: r.height, right: r.right, bottom: r.bottom },
            pointer: (typeof clientX === 'number' && typeof clientY === 'number') ? { x: clientX, y: clientY } : null
        };
    }

    function hideHover() {
        hoverBox.style.display = 'none';
        hoverPill.style.display = 'none';
        hoveredTarget = null;
    }

    function showHoverFor(t) {
        if (!t || !t.el || activeEditableEl) return;
        hoveredTarget = t;
        const r = t.el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) {
            hideHover();
            return;
        }
        hoverBox.style.top = Math.max(0, r.top) + 'px';
        hoverBox.style.left = Math.max(0, r.left) + 'px';
        hoverBox.style.width = Math.min(window.innerWidth, r.width) + 'px';
        hoverBox.style.height = Math.min(window.innerHeight, r.height) + 'px';
        hoverBox.style.display = 'block';

        const canInline = t.kind === 'field' && (t.fieldType === 'title' || t.fieldType === 'text' || t.fieldType === 'button');
        hoverPill.innerHTML =
            '<span>' + escHtml(t.fieldLabel || 'Élément') + '</span>' +
            '<button type="button" data-hp="edit">Modifier</button>' +
            (canInline ? '<button type="button" class="sec" data-hp="inline">Écrire</button>' : '');

        const pillTop = r.top >= 34 ? (r.top - 30) : Math.min(window.innerHeight - 34, r.top + 6);
        const pillLeft = Math.max(6, Math.min(window.innerWidth - 230, r.left));
        hoverPill.style.top = pillTop + 'px';
        hoverPill.style.left = pillLeft + 'px';
        hoverPill.style.display = 'flex';

        hoverPill.querySelector('[data-hp="edit"]')?.addEventListener('click', (ev) => {
            ev.stopPropagation();
            ev.preventDefault();
            openPopoverForTarget(t, ev.clientX, ev.clientY);
        });
        hoverPill.querySelector('[data-hp="inline"]')?.addEventListener('click', (ev) => {
            ev.stopPropagation();
            ev.preventDefault();
            startInlineEdit(t);
        });
    }

    function openPopoverForTarget(t, cx, cy) {
        if (!t) return;
        const blkEl = t.blockId ? document.querySelector('[data-vb-block-id="' + t.blockId + '"]') : t.el;
        if (blkEl) selectTarget(blkEl, false);
        postParent({ type: 'VB_OPEN_POPOVER', target: getTargetPayload(t, cx, cy) });
    }

    // --- Édition directe inline (`contenteditable`) sur la page ---
    function stopInlineEdit() {
        if (!activeEditableEl) return;
        const el = activeEditableEl;
        activeEditableEl = null;
        el.removeAttribute('contenteditable');
        el.removeAttribute('spellcheck');
    }

    function startInlineEdit(t) {
        if (!t || t.kind !== 'field' || !t.el) return;
        if (t.fieldType !== 'title' && t.fieldType !== 'text' && t.fieldType !== 'button') return;
        stopInlineEdit();
        hideHover();
        postParent({ type: 'VB_CLOSE_POPOVER' });
        const el = t.el;
        activeEditableEl = el;
        el.setAttribute('contenteditable', 'true');
        el.setAttribute('spellcheck', 'true');
        el.focus();

        // Placer le curseur à la fin du texte
        try {
            const range = document.createRange();
            range.selectNodeContents(el);
            range.collapse(false);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        } catch (_e) {}

        const onInput = () => {
            let val = (el.innerText || el.textContent || '').replace(/^\s*[✓«]\s*/, '').replace(/\s*»\s*$/, '').trim();
            postParent({
                type: 'VB_INLINE_TEXT_UPDATE',
                blockId: t.blockId,
                fieldKey: t.fieldKey,
                value: val
            });
        };
        const onKey = (ev) => {
            if (ev.key === 'Escape') {
                ev.preventDefault();
                el.blur();
            } else if (ev.key === 'Enter' && t.fieldType !== 'text') {
                ev.preventDefault();
                el.blur();
            }
        };
        const onBlur = () => {
            el.removeEventListener('input', onInput);
            el.removeEventListener('keydown', onKey);
            el.removeEventListener('blur', onBlur);
            stopInlineEdit();
        };
        el.addEventListener('input', onInput);
        el.addEventListener('keydown', onKey);
        el.addEventListener('blur', onBlur);
    }

    // --- Survol global intelligent ---
    document.addEventListener('mousemove', (e) => {
        if (activeEditableEl) return;
        if (e.target && e.target.closest && e.target.closest('#ph-vb-hover-pill, #ph-vb-float-bar')) {
            clearTimeout(hideHoverTimer);
            return;
        }
        const t = resolveTarget(e.target);
        if (t) {
            clearTimeout(hideHoverTimer);
            if (!hoveredTarget || hoveredTarget.el !== t.el) {
                showHoverFor(t);
            }
        } else {
            clearTimeout(hideHoverTimer);
            hideHoverTimer = setTimeout(hideHover, 220);
        }
    }, { passive: true });

    document.addEventListener('mouseleave', () => {
        clearTimeout(hideHoverTimer);
        hideHoverTimer = setTimeout(hideHover, 220);
    });

    hoverPill.addEventListener('mouseenter', () => clearTimeout(hideHoverTimer));

    // --- Clic droit (contextmenu) partout sur le site -> Inspecteur Flottant A à Z ---
    document.addEventListener('contextmenu', (e) => {
        const t = resolveTarget(e.target);
        if (!t) return;
        e.preventDefault();
        e.stopPropagation();
        openPopoverForTarget(t, e.clientX, e.clientY);
    }, true);

    // --- Double-clic sur tout texte/titre/bouton -> édition directe ---
    document.addEventListener('dblclick', (e) => {
        const t = resolveTarget(e.target);
        if (t && t.kind === 'field' && (t.fieldType === 'title' || t.fieldType === 'text' || t.fieldType === 'button')) {
            e.preventDefault();
            e.stopPropagation();
            startInlineEdit(t);
        }
    }, true);

    function positionFloatBar(el) {
        if (!el) {
            floatBar.style.display = 'none';
            return;
        }
        const rect = el.getBoundingClientRect();
        const top = Math.max(8, Math.min(window.innerHeight - 48, rect.top + 8));
        const left = Math.max(10, Math.min(window.innerWidth - 360, rect.right - 340));
        floatBar.style.top = top + 'px';
        floatBar.style.left = Math.max(10, left) + 'px';
        floatBar.style.display = 'flex';
    }

    function selectTarget(el, notifyParent) {
        document.querySelectorAll('.ph-vb-selected').forEach((n) => n.classList.remove('ph-vb-selected'));
        if (!el) {
            selectedBlockId = null;
            floatBar.style.display = 'none';
            return;
        }
        el.classList.add('ph-vb-selected');
        const bid = el.getAttribute('data-vb-block-id');
        if (bid) {
            selectedBlockId = bid;
            const label = el.getAttribute('data-vb-block-label') || 'Bloc';
            floatBar.innerHTML =
                '<span style="padding:0 6px;">' + escHtml(label) + '</span>' +
                '<button type="button" data-act="up">Haut</button>' +
                '<button type="button" data-act="down">Bas</button>' +
                '<button type="button" data-act="dup">Dupliquer</button>' +
                '<button type="button" data-act="add-after">+ Bloc</button>' +
                '<button type="button" data-act="del" class="danger">Suppr.</button>';
            floatBar.querySelectorAll('button').forEach((btn) => {
                btn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    postParent({ type: 'VB_CANVAS_ACTION', action: btn.dataset.act, blockId: bid });
                });
            });
            positionFloatBar(el);
            if (notifyParent) postParent({ type: 'VB_SELECT_FROM_CANVAS', target: 'block', blockId: bid });
        } else if (el.id === 'ph-vb-announcement' || el.id === 'site-header' || el.matches('footer.v8-footer')) {
            selectedBlockId = el.id || '__footer__';
            const lbl = el.id === 'ph-vb-announcement' ? 'Barre d\'annonce' : (el.id === 'site-header' ? 'Header & Navigation' : 'Footer');
            floatBar.innerHTML = '<span style="padding:0 6px;">' + lbl + '</span><button type="button" data-act="edit-chrome">Personnaliser</button>';
            floatBar.querySelector('button').addEventListener('click', (ev) => {
                ev.stopPropagation();
                postParent({ type: 'VB_SELECT_FROM_CANVAS', target: 'chrome' });
            });
            positionFloatBar(el);
            if (notifyParent) postParent({ type: 'VB_SELECT_FROM_CANVAS', target: 'chrome' });
        }
    }

    // --- Clic direct sur n'importe quel élément -> Sélection + Inspecteur Flottant ---
    document.addEventListener('click', (e) => {
        if (e.target.closest('#ph-vb-float-bar, #ph-vb-hover-pill')) return;
        if (activeEditableEl && activeEditableEl.contains(e.target)) return;
        // Laisser fonctionner le panier / tiroir WooCommerce si l'admin clique dessus
        if (e.target.closest('.v8-card-add-btn, .ph-drawer-backdrop, .ph-drawer-panel')) return;

        const t = resolveTarget(e.target);
        if (t) {
            e.preventDefault();
            openPopoverForTarget(t, e.clientX, e.clientY);
        }
    }, true);

    window.addEventListener('scroll', () => {
        const cur = document.querySelector('.ph-vb-selected');
        if (cur) positionFloatBar(cur);
        hideHover();
    }, { passive: true });

    // --- Application 0 ms d'un style local de bloc sans round-trip serveur ---
    function patchBlockStyleDom(blockId, st) {
        const el = document.querySelector('[data-vb-block-id="' + blockId + '"]');
        if (!el || !st) return;
        const css = [];
        if (st.bg && st.bg2) css.push('background:linear-gradient(135deg,' + st.bg + ' 0%,' + st.bg2 + ' 100%)');
        else if (st.bg) css.push('--vb-blk-bg:' + st.bg + ';background-color:' + st.bg);
        if (st.text) css.push('--vb-blk-text:' + st.text + ';--ph-text:' + st.text + ';color:' + st.text);
        if (st.accent) css.push('--ph-primary:' + st.accent + ';--brand-primary:' + st.accent);
        if (st.title_font) {
            ensureGoogleFont(st.title_font);
            css.push("--ph-font-display:'" + st.title_font + "',sans-serif");
        }
        if (st.title_size !== '' && st.title_size !== undefined) css.push('--vb-blk-title-size:' + parseInt(st.title_size, 10) + 'px');
        if (st.body_size !== '' && st.body_size !== undefined) css.push('--vb-blk-body-size:' + parseInt(st.body_size, 10) + 'px');
        if (st.padding_top !== '' && st.padding_top !== undefined) css.push('--vb-blk-pt:' + parseInt(st.padding_top, 10) + 'px');
        if (st.padding_bottom !== '' && st.padding_bottom !== undefined) css.push('--vb-blk-pb:' + parseInt(st.padding_bottom, 10) + 'px');

        el.setAttribute('style', css.join(';'));
        el.classList.remove('ph-vb-pad-compact', 'ph-vb-pad-normal', 'ph-vb-pad-spacious');
        el.classList.add('ph-vb-pad-' + (st.padding_y || 'normal'));
        el.classList.remove('ph-vb-align-left', 'ph-vb-align-center');
        el.classList.add('ph-vb-align-' + (st.align || 'left'));
        el.classList.remove('ph-vb-bdr-none', 'ph-vb-bdr-thin', 'ph-vb-bdr-shadow');
        el.classList.add('ph-vb-bdr-' + (st.border_style || 'none'));
        el.classList.toggle('ph-vb-hide-desktop', !!st.hide_desktop);
        el.classList.toggle('ph-vb-hide-mobile', !!st.hide_mobile);
    }

    // --- Application 0 ms d'un champ texte/bouton dans un bloc ---
    function patchFieldDom(blockId, fieldKey, value, fieldType) {
        const blk = document.querySelector('[data-vb-block-id="' + blockId + '"]');
        if (!blk) return;
        const nodes = blk.querySelectorAll('[data-vb-field="' + fieldKey + '"]');
        nodes.forEach((n) => {
            if (fieldType === 'image') {
                if (n.tagName === 'IMG' && value) n.src = value;
            } else if (fieldKey.indexOf('reassurance_') === 0) {
                n.textContent = '✓ ' + value;
            } else if (fieldKey.indexOf('review_') === 0 && fieldKey.slice(-2) === '_t') {
                n.textContent = '« ' + value + ' »';
            } else {
                n.textContent = value;
            }
        });
    }

    // --- Application 0 ms de tous les réglages globaux ---
    function applyGlobals(site, globals) {
        const html = document.documentElement;
        const body = document.body;
        const setVar = (prop, val) => {
            if (val) {
                html.style.setProperty(prop, val);
                if (body) body.style.setProperty(prop, val);
            } else {
                html.style.removeProperty(prop);
                if (body) body.style.removeProperty(prop);
            }
        };
        if (site) {
            if (site.themeId) {
                html.setAttribute('data-ph-theme', site.themeId);
                html.setAttribute('data-palette', site.themeId);
                if (body) body.setAttribute('data-ph-theme', site.themeId);
            }
            html.setAttribute('data-ph-ribbon', site.showCheckeredRibbon ? '1' : '0');
            html.setAttribute('data-ph-pattern', site.showFoodPattern ? '1' : '0');
            html.setAttribute('data-ph-font-scale', site.fontScale || 'standard');

            if (site.fontDisplay) {
                ensureGoogleFont(site.fontDisplay);
                setVar('--ph-font-display', "'" + site.fontDisplay + "', sans-serif");
            }
            if (site.fontDisplayWeight) {
                setVar('--ph-font-display-weight', String(site.fontDisplayWeight));
            }
            if (site.fontBody) {
                ensureGoogleFont(site.fontBody);
                setVar('--ph-font-body', "'" + site.fontBody + "', sans-serif");
            }

            setVar('--ph-primary', site.primaryColorOverride);
            setVar('--brand-primary', site.primaryColorOverride);
            setVar('--ph-secondary', site.secondaryColorOverride);
            setVar('--ph-accent', site.accentColorOverride);
            setVar('--ph-bg', site.bgColorOverride);

            const brandLink = document.querySelector('#site-header .v8-brand');
            if (brandLink && site.brandName) {
                const parts = site.brandName.trim().split(/\s+/);
                const w1 = parts[0] || site.brandName;
                const w2 = parts.slice(1).join(' ');
                const showLogo = !globals || !globals.header || globals.header.show_logo !== false;
                const showBrand = !globals || !globals.header || globals.header.show_brand !== false;
                let h = '';
                if (showLogo && site.logoUrl) h += '<img src="' + escHtml(site.logoUrl) + '" alt="" />';
                if (showBrand) h += '<span>' + escHtml(w1) + (w2 ? ' <span class="v8-brand-accent">' + escHtml(w2) + '</span>' : '') + '</span>';
                brandLink.innerHTML = h;
            }
        }

        if (globals) {
            let liveCss = '';

            // 1. Barre d'annonce
            const ann = globals.announcement || {};
            const annEl = document.getElementById('ph-vb-announcement');
            if (annEl) {
                annEl.style.display = ann.enabled ? 'flex' : 'none';
                annEl.style.background = ann.bg_color || '#141416';
                annEl.style.color = ann.text_color || '#FFFFFF';
                annEl.style.fontSize = (parseInt(ann.font_size, 10) || 13) + 'px';
                const annTxt = document.getElementById('ph-vb-ann-text');
                if (annTxt) annTxt.textContent = ann.text || '';
                const annLink = document.getElementById('ph-vb-ann-link');
                if (annLink) {
                    if (ann.link_label) {
                        annLink.style.display = '';
                        annLink.textContent = ann.link_label;
                        annLink.setAttribute('href', ann.link_url || '/commander/');
                    } else {
                        annLink.style.display = 'none';
                    }
                }
            }

            // 2. Mise en page, rayons & ombres
            const st = globals.style || {};
            if (st.container_max !== '' && st.container_max !== undefined) {
                liveCss += '.v8-container,.ph-container{max-width:' + parseInt(st.container_max, 10) + 'px !important;}';
            }
            if (st.card_radius !== '' && st.card_radius !== undefined) {
                liveCss += 'html,body{--ph-radius-card:' + parseInt(st.card_radius, 10) + 'px !important;}';
            }
            if (st.btn_radius !== '' && st.btn_radius !== undefined) {
                liveCss += 'html,body{--ph-radius-btn:' + parseInt(st.btn_radius, 10) + 'px !important;}';
            }
            if (st.card_shadow === 'none') {
                liveCss += 'html,body{--ph-shadow-card:none !important;}';
            } else if (st.card_shadow === 'soft') {
                liveCss += 'html,body{--ph-shadow-card:0 4px 16px rgba(15,23,42,0.07) !important;}';
            } else if (st.card_shadow === 'strong') {
                liveCss += 'html,body{--ph-shadow-card:0 12px 32px rgba(15,23,42,0.16) !important;}';
            }

            // 3. Typographie granulaire
            const tp = globals.typography || {};
            if (tp.h1_size !== '' && tp.h1_size !== undefined) {
                liveCss += '.v8-hero-title{font-size:clamp(28px,5vw,' + parseInt(tp.h1_size, 10) + 'px) !important;}';
            }
            if (tp.h2_size !== '' && tp.h2_size !== undefined) {
                liveCss += '.v8-section-title,.ph-vb-promo-title,.ph-vb-cta-title{font-size:' + parseInt(tp.h2_size, 10) + 'px !important;}';
            }
            if (tp.h3_size !== '' && tp.h3_size !== undefined) {
                liveCss += '.prod-title,.v8-info-col h3,.v8-footer h3,.v8-card-title,.ph-vb-formula-name,.ph-vb-zone-card h3,.ph-vb-step-card h3,.ph-vb-team-name{font-size:' + parseInt(tp.h3_size, 10) + 'px !important;}';
            }
            if (tp.body_size !== '' && tp.body_size !== undefined) {
                liveCss += 'body{font-size:' + parseInt(tp.body_size, 10) + 'px !important;}';
            }
            if (tp.btn_size !== '' && tp.btn_size !== undefined) {
                liveCss += '.v8-btn-cta,.v8-btn-outline,.v8-header-cta-order{font-size:' + parseInt(tp.btn_size, 10) + 'px !important;}';
            }
            if (tp.heading_case === 'uppercase') {
                liveCss += '.v8-hero-title,.v8-section-title,.ph-vb-promo-title,.ph-vb-cta-title{text-transform:uppercase !important;}';
            } else if (tp.heading_case === 'none') {
                liveCss += '.v8-hero-title,.v8-section-title,.ph-vb-promo-title,.ph-vb-cta-title{text-transform:none !important;}';
            }
            if (tp.letter_spacing === 'tight') {
                liveCss += '.v8-hero-title,.v8-section-title{letter-spacing:-0.03em !important;}';
            } else if (tp.letter_spacing === 'wide') {
                liveCss += '.v8-hero-title,.v8-section-title{letter-spacing:0.04em !important;}';
            }
            if (tp.line_height === 'compact') {
                liveCss += 'body{line-height:1.4 !important;}';
            } else if (tp.line_height === 'relaxed') {
                liveCss += 'body{line-height:1.75 !important;}';
            }

            // 4. Header
            const hdr = globals.header || {};
            const hdrEl = document.getElementById('site-header');
            if (hdrEl) {
                hdrEl.classList.remove('ph-vb-hdr-standard', 'ph-vb-hdr-left', 'ph-vb-hdr-centered');
                hdrEl.classList.add('ph-vb-hdr-' + (hdr.layout || 'standard'));
            }
            if (hdr.height !== '' && hdr.height !== undefined) {
                const hh = parseInt(hdr.height, 10);
                liveCss += '#site-header.v8-header,#site-header .v8-header-inner{height:' + hh + 'px !important;min-height:' + hh + 'px !important;}';
            }
            if (hdr.logo_height !== '' && hdr.logo_height !== undefined) liveCss += '#site-header .v8-brand img{height:' + parseInt(hdr.logo_height, 10) + 'px !important;width:auto !important;}';
            if (hdr.brand_size !== '' && hdr.brand_size !== undefined) liveCss += '#site-header .v8-brand{font-size:' + parseInt(hdr.brand_size, 10) + 'px !important;}';
            if (hdr.nav_size !== '' && hdr.nav_size !== undefined) liveCss += '#site-header .v8-nav a{font-size:' + parseInt(hdr.nav_size, 10) + 'px !important;}';
            if (hdr.shadow === 'soft') liveCss += '#site-header.v8-header{box-shadow:0 6px 24px rgba(15,23,42,0.08) !important;border-bottom:none !important;}';
            else if (hdr.shadow === 'glass') liveCss += '#site-header.v8-header{backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);background:rgba(255,255,255,0.84) !important;}';
            else if (hdr.shadow === 'none') liveCss += '#site-header.v8-header{border-bottom:none !important;box-shadow:none !important;}';
            if (hdr.bg_color) liveCss += '#site-header.v8-header{background:' + hdr.bg_color + ' !important;}';
            if (hdr.text_color) liveCss += '#site-header.v8-header,#site-header.v8-header a,#site-header.v8-header .v8-brand{color:' + hdr.text_color + ' !important;}';
            if (hdr.cta_bg) liveCss += '#site-header .v8-header-cta-order{background:' + hdr.cta_bg + ' !important;}';
            if (hdr.cta_text) liveCss += '#site-header .v8-header-cta-order{color:' + hdr.cta_text + ' !important;}';
            if (hdr.sticky === false) liveCss += '#site-header.v8-header{position:relative !important;}';

            const ctaEl = document.querySelector('#site-header .v8-header-cta-order');
            if (ctaEl) {
                ctaEl.style.display = hdr.show_cta === false ? 'none' : 'inline-flex';
                if (hdr.cta_label) ctaEl.textContent = hdr.cta_label;
            }
            const cartEl = document.getElementById('ph-cart-trigger-btn');
            if (cartEl) cartEl.style.display = hdr.show_cart === false ? 'none' : '';

            const navEl = document.querySelector('#site-header .v8-nav');
            if (navEl && Array.isArray(hdr.nav_links)) {
                navEl.innerHTML = hdr.nav_links.map((l) => '<a href="' + escHtml(l.url || '#') + '">' + escHtml(l.label || '') + '</a>').join('');
            }

            // 5. Footer
            const ftr = globals.footer || {};
            const ftrEl = document.querySelector('footer.v8-footer');
            if (ftrEl) {
                ftrEl.style.display = ftr.visible === false ? 'none' : '';
                const giant = ftrEl.querySelector('.v8-footer-giant-brand');
                if (giant) {
                    giant.style.display = ftr.show_giant_brand === false ? 'none' : '';
                    if (site && site.brandName) giant.textContent = site.brandName;
                }
                const setTxt = (sel, val) => {
                    const node = ftrEl.querySelector(sel);
                    if (node && val !== undefined && val !== null) node.textContent = val;
                };
                if (site) {
                    if (site.brandName) setTxt('[data-vb-ftr-brand]', site.brandName);
                    if (site.tagline !== undefined) setTxt('[data-vb-ftr-tagline]', site.tagline);
                    if (site.address !== undefined) setTxt('[data-vb-ftr-address]', site.address);
                    if (site.hours !== undefined) setTxt('[data-vb-ftr-hours]', site.hours);
                    if (site.phone !== undefined) setTxt('[data-vb-ftr-phone]', site.phone);
                }
                if (ftr.col1_title) setTxt('[data-vb-ftr-col1-title]', ftr.col1_title);
                if (ftr.col2_title) setTxt('[data-vb-ftr-col2-title]', ftr.col2_title);
                if (ftr.col3_title) setTxt('[data-vb-ftr-col3-title]', ftr.col3_title);

                const c1Ul = ftrEl.querySelector('[data-vb-ftr-col1-links]');
                if (c1Ul && Array.isArray(ftr.col1_links)) {
                    c1Ul.innerHTML = ftr.col1_links.map((l) => '<li><a href="' + escHtml(l.url || '#') + '">' + escHtml(l.label || '') + '</a></li>').join('');
                }
                const c2Ul = ftrEl.querySelector('[data-vb-ftr-col2-links]');
                if (c2Ul && Array.isArray(ftr.col2_links)) {
                    c2Ul.innerHTML = ftr.col2_links.map((l) => '<li><a href="' + escHtml(l.url || '#') + '">' + escHtml(l.label || '') + '</a></li>').join('');
                }

                const socWrap = ftrEl.querySelector('[data-vb-ftr-socials]');
                if (socWrap && site) {
                    const socItems = [
                        ['Instagram', site.instagram],
                        ['TikTok', site.tiktok],
                        ['Facebook', site.facebook]
                    ].filter((pair) => pair[1]);
                    if (ftr.show_socials !== false && socItems.length) {
                        socWrap.style.display = 'flex';
                        socWrap.innerHTML = socItems.map((p) => '<a href="' + escHtml(p[1]) + '" target="_blank" rel="noopener noreferrer" style="font-size:13px;font-weight:700;opacity:0.88;text-decoration:underline;">' + escHtml(p[0]) + '</a>').join('');
                    } else {
                        socWrap.style.display = 'none';
                    }
                }

                const cpyEl = ftrEl.querySelector('[data-vb-ftr-copyright]');
                if (cpyEl) {
                    const bName = (site && site.brandName) ? site.brandName : 'Mon Restaurant';
                    cpyEl.textContent = ftr.copyright_text ? ftr.copyright_text : ('© ' + new Date().getFullYear() + ' ' + bName + ' — Tous droits réservés.');
                }
                if (ftr.bottom_right !== undefined) setTxt('[data-vb-ftr-bottom-right]', ftr.bottom_right);
            }
            if (ftr.bg_color) liveCss += 'footer.v8-footer{background:' + ftr.bg_color + ' !important;}';
            if (ftr.text_color) liveCss += 'footer.v8-footer,footer.v8-footer a,footer.v8-footer h3{color:' + ftr.text_color + ' !important;}';

            // 6. Bandeau /commander/
            const cmd = globals.commander || {};
            const cmdH1 = document.querySelector('.v9-order-hero h1');
            if (cmdH1 && cmd.title) cmdH1.textContent = cmd.title;
            const cmdSub = document.querySelector('.v9-order-hero p');
            if (cmdSub && cmd.subtitle !== undefined) cmdSub.textContent = cmd.subtitle;

            if (st.custom_css) liveCss += '\n' + st.custom_css;

            let styleTag = document.getElementById('ph-vb-live-css');
            if (!styleTag) {
                styleTag = document.createElement('style');
                styleTag.id = 'ph-vb-live-css';
                document.head.appendChild(styleTag);
            }
            styleTag.textContent = liveCss;
        }
    }

    // Réception des messages depuis l'éditeur parent
    window.addEventListener('message', (e) => {
        if (e.origin !== ORIGIN || !e.data || typeof e.data !== 'object') return;
        const msg = e.data;

        if (msg.type === 'VB_APPLY_GLOBAL') {
            applyGlobals(msg.site, msg.globals);
        } else if (msg.type === 'VB_PATCH_FIELD') {
            patchFieldDom(msg.blockId, msg.fieldKey, msg.value, msg.fieldType);
        } else if (msg.type === 'VB_PATCH_BLOCK_STYLE') {
            patchBlockStyleDom(msg.blockId, msg.style);
        } else if (msg.type === 'VB_REPLACE_BLOCK') {
            const cur = document.querySelector('[data-vb-block-id="' + msg.blockId + '"]');
            if (cur && msg.html) {
                const tmp = document.createElement('div');
                tmp.innerHTML = msg.html.trim();
                const fresh = tmp.firstElementChild;
                if (fresh) {
                    scanBlockFonts(fresh);
                    cur.replaceWith(fresh);
                    if (selectedBlockId === msg.blockId) selectTarget(fresh, false);
                }
            }
        } else if (msg.type === 'VB_INSERT_BLOCK') {
            let root = document.getElementById('ph-vb-canvas-root');
            if (!root) {
                const main = document.querySelector('main');
                if (main) {
                    main.innerHTML = '<div id="ph-vb-canvas-root"></div>';
                    root = document.getElementById('ph-vb-canvas-root');
                }
            }
            if (root && msg.html) {
                const tmp = document.createElement('div');
                tmp.innerHTML = msg.html.trim();
                const fresh = tmp.firstElementChild;
                if (fresh) {
                    scanBlockFonts(fresh);
                    const kids = root.querySelectorAll(':scope > [data-vb-block-id]');
                    if (typeof msg.index === 'number' && msg.index < kids.length) {
                        root.insertBefore(fresh, kids[msg.index]);
                    } else {
                        root.appendChild(fresh);
                    }
                    fresh.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    selectTarget(fresh, false);
                }
            }
        } else if (msg.type === 'VB_REORDER_BLOCKS') {
            const root = document.getElementById('ph-vb-canvas-root');
            if (root && Array.isArray(msg.ids)) {
                msg.ids.forEach((id) => {
                    const node = root.querySelector(':scope > [data-vb-block-id="' + id + '"]');
                    if (node) root.appendChild(node);
                });
            }
        } else if (msg.type === 'VB_REMOVE_BLOCK') {
            const node = document.querySelector('[data-vb-block-id="' + msg.blockId + '"]');
            if (node) node.remove();
            if (selectedBlockId === msg.blockId) selectTarget(null, false);
            hideHover();
        } else if (msg.type === 'VB_SELECT_BLOCK') {
            const node = document.querySelector('[data-vb-block-id="' + msg.blockId + '"]');
            if (node) {
                node.scrollIntoView({ behavior: 'smooth', block: 'center' });
                selectTarget(node, false);
            }
        }
    });

    postParent({ type: 'VB_PREVIEW_READY' });
})();
