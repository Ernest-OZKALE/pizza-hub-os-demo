/**
 * Pizza Hub OS — Éditeur Visuel Complet (UX Builder)
 * - Split-Screen temps réel avec Iframe Desktop / Tablette / Mobile
 * - Synchronisation bidirectionnelle avec l'extension (modular_config + branding + Node)
 * - Bibliothèque de 16 UX Blocks restauration (Drag & Drop, duplication, visibilité PC/Mobile, styles locaux)
 * - 18 Google Fonts (site + par bloc), tailles bornées anti-casse, garde-fou contraste WCAG
 * - Barre d'annonce, Header & Footer complets, Historique des sauvegardes (Snapshots) & Restauration 1 clic
 */
(function () {
    'use strict';

    const BOOT = window.PH_VB_BOOT || {};
    const ORIGIN = window.location.origin;

    const app = {
        pageKey: BOOT.pageKey || 'front',
        site: {},
        globals: {},
        blocks: [],
        registry: {},
        templates: [],
        pages: [],
        themes: [],
        wcCategories: [],
        displayFonts: {},
        bodyFonts: {},
        snapshots: [],
        selectedBlockId: null,
        insertAfterIndex: null,
        libMode: 'blocks',
        libQuery: '',
        popover: { open: false, target: null, tab: 'element' },
        undoStack: [],
        redoStack: [],
        renderTimers: {},
        demoTargetCb: null
    };

    const iframe = document.getElementById('vb-preview-iframe');
    const frameShell = document.getElementById('vb-frame-shell');
    const pageSelect = document.getElementById('vb-page-select');
    const undoBtn = document.getElementById('vb-undo-btn');
    const redoBtn = document.getElementById('vb-redo-btn');

    function esc(s) {
        return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (m) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[m]));
    }

    function toast(msg, ok) {
        const el = document.getElementById('vb-toast');
        if (!el) return;
        el.textContent = msg;
        el.style.background = ok === false ? '#991B1B' : '#1C1917';
        el.classList.add('is-show');
        clearTimeout(el._t);
        el._t = setTimeout(() => el.classList.remove('is-show'), 3400);
    }

    function api(path, method, body) {
        const opts = {
            method: method || 'GET',
            headers: { 'X-WP-Nonce': BOOT.restNonce || '' }
        };
        if (body !== undefined) {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(body);
        }
        return fetch(BOOT.restBase + path, opts).then((r) => r.json());
    }

    function postPreview(payload) {
        if (iframe && iframe.contentWindow) {
            iframe.contentWindow.postMessage(payload, ORIGIN);
        }
    }

    function pushGlobal() {
        postPreview({ type: 'VB_APPLY_GLOBAL', site: app.site, globals: app.globals });
    }

    function ensureGlobalsShape() {
        app.globals = app.globals || {};
        app.globals.announcement = app.globals.announcement || {};
        app.globals.header = app.globals.header || {};
        app.globals.footer = app.globals.footer || {};
        app.globals.typography = app.globals.typography || {};
        app.globals.style = app.globals.style || {};
        app.globals.commander = app.globals.commander || {};
    }

    // =========================================================================
    // GARDE-FOU CONTRASTE WCAG 2.1 (anti-texte illisible)
    // =========================================================================
    function hexToRgb(hex) {
        const clean = String(hex || '').replace('#', '').trim();
        if (clean.length === 3) {
            return [
                parseInt(clean[0] + clean[0], 16),
                parseInt(clean[1] + clean[1], 16),
                parseInt(clean[2] + clean[2], 16)
            ];
        }
        if (clean.length !== 6) return null;
        const n = parseInt(clean, 16);
        if (Number.isNaN(n)) return null;
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }

    function relLuminance(rgb) {
        const [r, g, b] = rgb.map((v) => {
            const c = v / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    function contrastRatio(hex1, hex2) {
        const c1 = hexToRgb(hex1);
        const c2 = hexToRgb(hex2);
        if (!c1 || !c2) return null;
        const l1 = relLuminance(c1);
        const l2 = relLuminance(c2);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    function bestTextColorForBg(bgHex) {
        const rDark = contrastRatio(bgHex, '#141416') || 1;
        const rLight = contrastRatio(bgHex, '#FFFFFF') || 1;
        return rLight >= rDark ? '#FFFFFF' : '#141416';
    }

    function renderContrastBox(containerId, bgHex, textHex, onFix) {
        const box = document.getElementById(containerId);
        if (!box) return;
        if (!bgHex || !textHex) {
            box.innerHTML = '';
            return;
        }
        const ratio = contrastRatio(bgHex, textHex);
        if (!ratio) {
            box.innerHTML = '';
            return;
        }
        const ok = ratio >= 4.5;
        const rStr = ratio.toFixed(1) + ':1';
        box.innerHTML =
            '<div class="vb-contrast-box ' + (ok ? 'is-ok' : 'is-warn') + '">' +
            '<span>' + (ok ? 'Contraste lisible (' + rStr + ')' : 'Contraste faible (' + rStr + ')') + '</span>' +
            (!ok ? '<button type="button" class="vb-mini-btn" data-fix-contrast="1">Rendre lisible</button>' : '') +
            '</div>';
        const fixBtn = box.querySelector('[data-fix-contrast]');
        if (fixBtn && typeof onFix === 'function') {
            fixBtn.addEventListener('click', () => onFix(bestTextColorForBg(bgHex)));
        }
    }

    // =========================================================================
    // HELPER SLIDER BORNÉ ANTI-CASSE + RESET AUTO
    // =========================================================================
    function rangeFieldHtml(id, label, val, min, max, fallbackNum, unit) {
        const u = unit || 'px';
        const hasVal = val !== '' && val !== undefined && val !== null;
        const curNum = hasVal ? Number(val) : fallbackNum;
        return '<div class="vb-field">' +
            '<div class="vb-range-head">' +
            '<label class="vb-label" for="' + esc(id) + '">' + esc(label) + '</label>' +
            '<div class="vb-range-meta">' +
            '<span class="vb-range-val" id="' + esc(id) + '-val">' + (hasVal ? (curNum + ' ' + u) : 'Auto') + '</span>' +
            '<button type="button" class="vb-mini-btn" id="' + esc(id) + '-clr" title="Remettre sur la valeur du thème">Auto</button>' +
            '</div></div>' +
            '<input type="range" class="vb-range" id="' + esc(id) + '" min="' + min + '" max="' + max + '" value="' + curNum + '" />' +
            '</div>';
    }

    function bindRangeField(id, unit, onSet, onClear) {
        const u = unit || 'px';
        const rng = document.getElementById(id);
        const lbl = document.getElementById(id + '-val');
        const clr = document.getElementById(id + '-clr');
        rng?.addEventListener('input', () => {
            const v = Number(rng.value);
            if (lbl) lbl.textContent = v + ' ' + u;
            onSet(v);
        });
        clr?.addEventListener('click', () => {
            if (lbl) lbl.textContent = 'Auto';
            onClear();
        });
    }

    // =========================================================================
    // HELPER ÉDITEUR DE LISTE DE LIENS (AVEC ORDRE HAUT / BAS)
    // =========================================================================
    function renderLinksEditorHtml(listId, links, addBtnId) {
        const arr = Array.isArray(links) ? links : [];
        return '<div id="' + esc(listId) + '">' + arr.map((l, i) =>
            '<div class="vb-link-row-ord" data-i="' + i + '">' +
            '<input type="text" class="vb-input vb-lk-lbl" placeholder="Libellé" value="' + esc(l.label) + '" />' +
            '<input type="text" class="vb-input vb-lk-url" placeholder="/commander/" value="' + esc(l.url) + '" />' +
            '<div class="vb-link-row-acts">' +
            '<button type="button" class="vb-mini-btn vb-lk-up" title="Monter">Haut</button>' +
            '<button type="button" class="vb-mini-btn vb-lk-dn" title="Descendre">Bas</button>' +
            '<button type="button" class="vb-mini-btn danger vb-lk-del" title="Supprimer">&times;</button>' +
            '</div></div>'
        ).join('') + '</div>' +
        '<button type="button" id="' + esc(addBtnId) + '" class="vb-btn vb-btn-sm" style="margin-top:4px;">+ Ajouter un lien</button>';
    }

    function bindLinksEditor(listId, addBtnId, getArr, setArr, rerenderCb) {
        const wrap = document.getElementById(listId);
        if (!wrap) return;
        const readRows = () => Array.from(wrap.querySelectorAll('.vb-link-row-ord')).map((r) => ({
            label: r.querySelector('.vb-lk-lbl').value.trim(),
            url: r.querySelector('.vb-lk-url').value.trim() || '#'
        })).filter((l) => l.label);

        wrap.querySelectorAll('input').forEach((inp) => {
            inp.addEventListener('input', () => {
                setArr(readRows());
                pushGlobal();
            });
        });
        wrap.querySelectorAll('.vb-lk-up').forEach((btn) => {
            btn.addEventListener('click', () => {
                const i = Number(btn.closest('.vb-link-row-ord').dataset.i);
                const arr = (getArr() || []).slice();
                if (i <= 0) return;
                pushUndo();
                [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
                setArr(arr);
                rerenderCb();
                pushGlobal();
            });
        });
        wrap.querySelectorAll('.vb-lk-dn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const i = Number(btn.closest('.vb-link-row-ord').dataset.i);
                const arr = (getArr() || []).slice();
                if (i < 0 || i >= arr.length - 1) return;
                pushUndo();
                [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
                setArr(arr);
                rerenderCb();
                pushGlobal();
            });
        });
        wrap.querySelectorAll('.vb-lk-del').forEach((btn) => {
            btn.addEventListener('click', () => {
                const i = Number(btn.closest('.vb-link-row-ord').dataset.i);
                const arr = (getArr() || []).slice();
                pushUndo();
                arr.splice(i, 1);
                setArr(arr);
                rerenderCb();
                pushGlobal();
            });
        });
        document.getElementById(addBtnId)?.addEventListener('click', () => {
            const arr = (getArr() || []).slice();
            pushUndo();
            arr.push({ label: 'Nouveau lien', url: '/commander/' });
            setArr(arr);
            rerenderCb();
            pushGlobal();
        });
    }

    // --- Pile Undo / Redo ---
    function snapshot() {
        return JSON.stringify({ site: app.site, globals: app.globals, blocks: app.blocks });
    }
    function pushUndo() {
        app.undoStack.push(snapshot());
        if (app.undoStack.length > 50) app.undoStack.shift();
        app.redoStack = [];
        syncUndoButtons();
    }
    function syncUndoButtons() {
        if (undoBtn) undoBtn.disabled = app.undoStack.length === 0;
        if (redoBtn) redoBtn.disabled = app.redoStack.length === 0;
    }
    function applySnapshot(jsonStr) {
        try {
            const snap = JSON.parse(jsonStr);
            app.site = snap.site || {};
            app.globals = snap.globals || {};
            ensureGlobalsShape();
            app.blocks = snap.blocks || [];
            closePopover();
            renderAllPanels();
            pushGlobal();
            api('/save-draft', 'POST', {
                pageKey: app.pageKey,
                site: app.site,
                globals: app.globals,
                blocks: app.blocks
            }).then(() => reloadIframe()).catch(() => reloadIframe());
        } catch (_e) {}
    }

    // --- Chargement Iframe Preview ---
    function getActivePageMeta() {
        return app.pages.find((p) => String(p.key) === String(app.pageKey)) || { key: 'front', url: BOOT.homeUrl, blocksMode: true };
    }
    function reloadIframe() {
        const meta = getActivePageMeta();
        const u = new URL(meta.url, ORIGIN);
        u.searchParams.set('ph_vb_preview', '1');
        u.searchParams.set('ph_vb_nonce', BOOT.previewNonce || '');
        u.searchParams.set('_t', String(Date.now()));
        if (iframe) iframe.src = u.toString();
    }

    // --- Médiathèque WP + 30 Photos Métier ---
    function pickMediaImage(cb) {
        if (window.wp && wp.media) {
            const frame = wp.media({ title: 'Choisir une image', multiple: false, library: { type: 'image' } });
            frame.on('select', () => {
                const att = frame.state().get('selection').first()?.toJSON();
                if (att && att.url) cb(att.url);
            });
            frame.open();
        } else {
            toast('Médiathèque WordPress indisponible.', false);
        }
    }

    function openDemoPhotoModal(cb) {
        app.demoTargetCb = cb;
        const bg = document.getElementById('vb-demo-bg');
        const body = document.getElementById('vb-demo-body');
        const photos = Array.isArray(BOOT.demoPhotos) ? BOOT.demoPhotos : [];
        if (!photos.length) {
            toast('Aucun visuel métier inclus.', false);
            return;
        }
        body.innerHTML = '<div class="vb-demo-grid">' + photos.map((p) =>
            '<button type="button" class="vb-demo-card" data-url="' + esc(p.url) + '"><img src="' + esc(p.url) + '" alt="" loading="lazy" /><span>' + esc(p.label) + '</span></button>'
        ).join('') + '</div>';
        body.querySelectorAll('.vb-demo-card').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (app.demoTargetCb) app.demoTargetCb(btn.dataset.url);
                bg.classList.remove('is-open');
            });
        });
        bg.classList.add('is-open');
    }

    // --- Navigation onglets ---
    function switchTab(name) {
        document.querySelectorAll('.vb-tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === name));
        document.querySelectorAll('.vb-pane').forEach((p) => p.classList.toggle('is-active', p.id === 'vb-pane-' + name));
    }
    document.querySelectorAll('.vb-tab').forEach((t) => t.addEventListener('click', () => switchTab(t.dataset.tab)));

    // --- Switch Responsive ---
    document.querySelectorAll('.vb-dev-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.vb-dev-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
            frameShell.className = 'vb-frame-shell is-' + btn.dataset.device;
        });
    });

    // --- Rendu serveur chirurgical d'un UX Block ---
    function syncBlockToIframe(blk, mode, insertIdx) {
        clearTimeout(app.renderTimers[blk.id]);
        app.renderTimers[blk.id] = setTimeout(() => {
            api('/render-block', 'POST', { block: blk }).then((res) => {
                if (res && res.html) {
                    if (mode === 'insert') {
                        postPreview({ type: 'VB_INSERT_BLOCK', blockId: blk.id, html: res.html, index: insertIdx });
                    } else {
                        postPreview({ type: 'VB_REPLACE_BLOCK', blockId: blk.id, html: res.html });
                    }
                }
            });
        }, mode === 'insert' ? 0 : 160);
    }

    // --- Opérations sur les UX Blocks ---
    function moveBlock(bid, delta) {
        const idx = app.blocks.findIndex((b) => b.id === bid);
        const nxt = idx + delta;
        if (idx < 0 || nxt < 0 || nxt >= app.blocks.length) return;
        pushUndo();
        const [item] = app.blocks.splice(idx, 1);
        app.blocks.splice(nxt, 0, item);
        renderBlocksPane();
        postPreview({ type: 'VB_REORDER_BLOCKS', ids: app.blocks.map((b) => b.id) });
    }

    function duplicateBlock(bid) {
        const idx = app.blocks.findIndex((b) => b.id === bid);
        if (idx < 0) return;
        pushUndo();
        const copy = JSON.parse(JSON.stringify(app.blocks[idx]));
        copy.id = 'blk_' + Math.random().toString(36).slice(2, 10);
        app.blocks.splice(idx + 1, 0, copy);
        app.selectedBlockId = copy.id;
        renderBlocksPane();
        syncBlockToIframe(copy, 'insert', idx + 1);
        toast('Bloc dupliqué.');
    }

    function toggleBlockVisible(bid) {
        const blk = app.blocks.find((b) => b.id === bid);
        if (!blk) return;
        pushUndo();
        blk.visible = !blk.visible;
        renderBlocksPane();
        syncBlockToIframe(blk, 'replace');
    }

    function deleteBlock(bid) {
        const idx = app.blocks.findIndex((b) => b.id === bid);
        if (idx < 0) return;
        pushUndo();
        app.blocks.splice(idx, 1);
        if (app.selectedBlockId === bid) app.selectedBlockId = null;
        renderBlocksPane();
        postPreview({ type: 'VB_REMOVE_BLOCK', blockId: bid });
        toast('Bloc retiré (cliquez sur Annuler pour revenir).');
    }

    function defaultBlockStyle() {
        return {
            bg: '', bg2: '', text: '', accent: '',
            title_font: '', title_size: '', body_size: '',
            padding_y: 'normal', padding_top: '', padding_bottom: '',
            border_style: 'none', align: 'left',
            hide_desktop: false, hide_mobile: false
        };
    }

    function addBlockOfType(type, insertIdx) {
        const spec = app.registry[type];
        if (!spec) return;
        pushUndo();
        const blk = {
            id: 'blk_' + Math.random().toString(36).slice(2, 10),
            type,
            visible: true,
            content: JSON.parse(JSON.stringify(spec.defaults || {})),
            style: defaultBlockStyle()
        };
        const targetIndex = (typeof insertIdx === 'number' && insertIdx >= 0 && insertIdx <= app.blocks.length) ? insertIdx : app.blocks.length;
        app.blocks.splice(targetIndex, 0, blk);
        app.selectedBlockId = blk.id;
        renderBlocksPane();
        syncBlockToIframe(blk, 'insert', targetIndex);
        toast('Bloc « ' + spec.label + ' » ajouté.');
    }

    // --- Modale Bibliothèque : 26 UX Blocks (filtrables) + 5 Modèles de Pages ---
    function applyPageTemplate(tpl, appendMode) {
        if (!tpl || !Array.isArray(tpl.blocks)) return;
        const msg = appendMode
            ? 'Ajouter les sections du modèle « ' + tpl.name + ' » sous votre page actuelle ?'
            : 'Remplacer la mise en page actuelle par le modèle « ' + tpl.name + ' » ? (Vous pourrez revenir en arrière avec Annuler.)';
        if (!confirm(msg)) return;
        pushUndo();
        const cloned = tpl.blocks.map((b) => {
            const copy = JSON.parse(JSON.stringify(b));
            copy.id = 'blk_' + Math.random().toString(36).slice(2, 10);
            copy.style = Object.assign(defaultBlockStyle(), copy.style || {});
            return copy;
        });
        app.blocks = appendMode ? app.blocks.concat(cloned) : cloned;
        app.selectedBlockId = null;
        renderBlocksPane();
        api('/save-draft', 'POST', {
            pageKey: app.pageKey,
            site: app.site,
            globals: app.globals,
            blocks: app.blocks
        }).then(() => {
            reloadIframe();
            toast('Modèle « ' + tpl.name + ' » appliqué en brouillon. Cliquez sur Publier pour le mettre en ligne.');
        });
    }

    function renderLibraryBody() {
        const bg = document.getElementById('vb-library-bg');
        const body = document.getElementById('vb-library-body');
        if (!body) return;

        document.querySelectorAll('#vb-lib-tabs .vb-lib-tab').forEach((t) => {
            t.classList.toggle('is-active', t.dataset.libMode === app.libMode);
        });

        if (app.libMode === 'templates') {
            const tpls = Array.isArray(app.templates) ? app.templates : [];
            body.innerHTML = tpls.length
                ? '<div class="vb-tpl-grid">' + tpls.map((tpl) =>
                    '<div class="vb-tpl-card">' +
                    '<div><h4>' + esc(tpl.name) + '</h4><div class="vb-tpl-meta">' + (tpl.blocks?.length || 0) + ' sections prêtes à l\'emploi</div></div>' +
                    '<p>' + esc(tpl.description) + '</p>' +
                    '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                    '<button type="button" class="vb-btn vb-btn-sm vb-btn-primary vb-tpl-apply" data-tid="' + esc(tpl.id) + '">Appliquer ce modèle</button>' +
                    '<button type="button" class="vb-btn vb-btn-sm vb-tpl-append" data-tid="' + esc(tpl.id) + '">Ajouter en dessous</button>' +
                    '</div></div>'
                ).join('') + '</div>'
                : '<p style="color:#57534E;">Aucun modèle de page disponible.</p>';

            body.querySelectorAll('.vb-tpl-apply').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const tpl = app.templates.find((x) => x.id === btn.dataset.tid);
                    bg.classList.remove('is-open');
                    applyPageTemplate(tpl, false);
                });
            });
            body.querySelectorAll('.vb-tpl-append').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const tpl = app.templates.find((x) => x.id === btn.dataset.tid);
                    bg.classList.remove('is-open');
                    applyPageTemplate(tpl, true);
                });
            });
            return;
        }

        const q = (app.libQuery || '').trim().toLowerCase();
        const byCat = {};
        Object.values(app.registry).forEach((spec) => {
            if (q && !(spec.label + ' ' + spec.description + ' ' + (spec.category || '')).toLowerCase().includes(q)) return;
            const c = spec.category || 'Autres';
            if (!byCat[c]) byCat[c] = [];
            byCat[c].push(spec);
        });

        const catsHtml = Object.keys(byCat).length
            ? Object.keys(byCat).map((cat) =>
                '<h3 style="margin:0 0 8px;font-size:13.5px;font-weight:800;color:#1C1917;">' + esc(cat) + '</h3>' +
                '<div class="vb-lib-grid">' + byCat[cat].map((spec) =>
                    '<button type="button" class="vb-lib-card" data-type="' + esc(spec.type) + '"><strong>' + esc(spec.label) + '</strong><span>' + esc(spec.description) + '</span></button>'
                ).join('') + '</div>'
            ).join('')
            : '<p style="color:#57534E;text-align:center;padding:24px 0;">Aucun bloc ne correspond à votre recherche.</p>';

        body.innerHTML =
            '<div style="margin-bottom:14px;"><input type="search" id="vb-lib-search" class="vb-input" placeholder="Filtrer les 26 blocs (ex : formule, avis, vidéo, fidélité, livraison...)" value="' + esc(app.libQuery) + '" /></div>' +
            catsHtml;

        const searchEl = document.getElementById('vb-lib-search');
        if (searchEl) {
            searchEl.addEventListener('input', (e) => {
                app.libQuery = e.target.value;
                const pos = e.target.selectionStart;
                renderLibraryBody();
                const ref = document.getElementById('vb-lib-search');
                if (ref) { ref.focus(); try { ref.setSelectionRange(pos, pos); } catch (_err) {} }
            });
        }
        body.querySelectorAll('.vb-lib-card').forEach((btn) => {
            btn.addEventListener('click', () => {
                addBlockOfType(btn.dataset.type, app.insertAfterIndex);
                bg.classList.remove('is-open');
            });
        });
    }

    function openLibrary(afterIndex, mode) {
        app.insertAfterIndex = typeof afterIndex === 'number' ? afterIndex : null;
        app.libMode = mode || 'blocks';
        app.libQuery = '';
        renderLibraryBody();
        document.getElementById('vb-library-bg')?.classList.add('is-open');
    }

    document.querySelectorAll('#vb-lib-tabs .vb-lib-tab').forEach((t) => {
        t.addEventListener('click', () => {
            app.libMode = t.dataset.libMode || 'blocks';
            renderLibraryBody();
        });
    });

    // =========================================================================
    // ONGLET 1 : BLOCS DE LA PAGE + INSPECTEUR GRANULAIRE DU BLOC
    // =========================================================================
    function renderBlocksPane() {
        const pane = document.getElementById('vb-pane-blocks');
        if (!pane) return;
        const meta = getActivePageMeta();

        if (!meta.blocksMode) {
            pane.innerHTML =
                '<div class="vb-group">' +
                '<div class="vb-group-title">Page e-commerce protégée</div>' +
                '<p style="margin:0 0 10px;font-size:12.5px;color:#57534E;line-height:1.5;">Cette page gère le tunnel de commande WooCommerce. Vous pouvez personnaliser son <strong>Thème</strong>, ses <strong>Couleurs</strong>, ses <strong>Polices &amp; Tailles</strong>, le <strong>Header</strong> et le <strong>Footer</strong> en direct depuis les onglets ci-dessus.</p>' +
                (meta.slug === 'commander' ? (
                    '<div class="vb-field"><label class="vb-label">Titre du bandeau /commander/</label><input type="text" id="vb-cmd-title" class="vb-input" placeholder="La Carte — Nom du restaurant" value="' + esc(app.globals.commander?.title || '') + '" /></div>' +
                    '<div class="vb-field"><label class="vb-label">Sous-titre du bandeau</label><textarea id="vb-cmd-sub" rows="2" class="vb-textarea">' + esc(app.globals.commander?.subtitle || '') + '</textarea></div>'
                ) : '') +
                '</div>';
            document.getElementById('vb-cmd-title')?.addEventListener('input', (e) => {
                app.globals.commander.title = e.target.value;
                pushGlobal();
            });
            document.getElementById('vb-cmd-sub')?.addEventListener('input', (e) => {
                app.globals.commander.subtitle = e.target.value;
                pushGlobal();
            });
            return;
        }

        // Inspecteur complet du bloc sélectionné
        if (app.selectedBlockId) {
            const blk = app.blocks.find((b) => b.id === app.selectedBlockId);
            const spec = blk ? app.registry[blk.type] : null;
            if (blk && spec) {
                blk.style = Object.assign(defaultBlockStyle(), blk.style || {});
                const st = blk.style;

                const fieldsHtml = (spec.fields || []).map((f) => {
                    const val = blk.content[f.key];
                    if (f.type === 'textarea') {
                        return '<div class="vb-field"><label class="vb-label">' + esc(f.label) + '</label><textarea rows="3" class="vb-textarea vb-bf" data-key="' + esc(f.key) + '">' + esc(val || '') + '</textarea></div>';
                    }
                    if (f.type === 'select') {
                        const opts = Object.entries(f.options || {}).map(([k, l]) => '<option value="' + esc(k) + '"' + (String(val) === String(k) ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
                        return '<div class="vb-field"><label class="vb-label">' + esc(f.label) + '</label><select class="vb-select vb-bf" data-key="' + esc(f.key) + '">' + opts + '</select></div>';
                    }
                    if (f.type === 'wc_category') {
                        const opts = '<option value="">Toutes les catégories</option>' + app.wcCategories.map((c) => '<option value="' + esc(c.slug) + '"' + (val === c.slug ? ' selected' : '') + '>' + esc(c.name) + ' (' + c.count + ')</option>').join('');
                        return '<div class="vb-field"><label class="vb-label">' + esc(f.label) + '</label><select class="vb-select vb-bf" data-key="' + esc(f.key) + '">' + opts + '</select></div>';
                    }
                    if (f.type === 'number') {
                        return '<div class="vb-field"><label class="vb-label">' + esc(f.label) + '</label><input type="number" class="vb-input vb-bf" data-key="' + esc(f.key) + '" min="' + (f.min || 1) + '" max="' + (f.max || 600) + '" value="' + esc(val) + '" /></div>';
                    }
                    if (f.type === 'toggle') {
                        return '<label class="vb-toggle-row"><span>' + esc(f.label) + '</span><input type="checkbox" class="vb-bf-chk" data-key="' + esc(f.key) + '"' + (val ? ' checked' : '') + ' /></label>';
                    }
                    if (f.type === 'image') {
                        return '<div class="vb-field"><label class="vb-label">' + esc(f.label) + '</label>' +
                            '<div class="vb-img-field">' +
                            '<div class="vb-img-thumb">' + (val ? '<img src="' + esc(val) + '" alt="" />' : 'Aucune') + '</div>' +
                            '<div style="display:flex;gap:5px;flex-wrap:wrap;flex:1;">' +
                            '<button type="button" class="vb-btn vb-btn-sm vb-bf-pick-img" data-key="' + esc(f.key) + '">Médiathèque</button>' +
                            '<button type="button" class="vb-btn vb-btn-sm vb-bf-demo-img" data-key="' + esc(f.key) + '">Photos métier</button>' +
                            (val ? '<button type="button" class="vb-btn vb-btn-sm vb-btn-danger vb-bf-clear-img" data-key="' + esc(f.key) + '">Retirer</button>' : '') +
                            '</div></div></div>';
                    }
                    return '<div class="vb-field"><label class="vb-label">' + esc(f.label) + '</label><input type="text" class="vb-input vb-bf" data-key="' + esc(f.key) + '" value="' + esc(val || '') + '" /></div>';
                }).join('');

                const localFontOpts = '<option value="">Auto (police du site)</option>' +
                    Object.entries(app.displayFonts).map(([k, l]) => '<option value="' + esc(k) + '"' + (st.title_font === k ? ' selected' : '') + '>' + esc(l) + '</option>').join('');

                pane.innerHTML =
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;">' +
                    '<button type="button" id="vb-back-blocks" class="vb-btn vb-btn-sm">Tous les blocs</button>' +
                    '<div style="display:flex;gap:4px;">' +
                    '<button type="button" id="vb-cur-dup" class="vb-btn vb-btn-sm">Dupliquer</button>' +
                    '<button type="button" id="vb-cur-del" class="vb-btn vb-btn-sm vb-btn-danger">Supprimer</button>' +
                    '</div></div>' +

                    '<details class="vb-acc" open><summary>Contenu : ' + esc(spec.label) + '</summary><div class="vb-acc-body">' +
                    '<label class="vb-toggle-row" style="margin-bottom:8px;border-bottom:1px solid rgba(28,25,23,0.08);padding-bottom:8px;"><span>Bloc visible sur le site</span><input type="checkbox" id="vb-cur-vis"' + (blk.visible ? ' checked' : '') + ' /></label>' +
                    fieldsHtml + '</div></details>' +

                    '<details class="vb-acc"><summary>Couleurs, Fond &amp; Dégradé du bloc</summary><div class="vb-acc-body">' +
                    '<div class="vb-row2" style="margin-bottom:8px;">' +
                    '<div class="vb-field"><label class="vb-label">Couleur de fond</label><div class="vb-color-row"><input type="color" id="vb-st-bg" value="' + esc(st.bg || '#FFFFFF') + '" /><button type="button" class="vb-mini-btn" id="vb-st-bg-clr">Auto</button></div></div>' +
                    '<div class="vb-field"><label class="vb-label">Dégradé 2e couleur</label><div class="vb-color-row"><input type="color" id="vb-st-bg2" value="' + esc(st.bg2 || '#F4F4F5') + '" /><button type="button" class="vb-mini-btn" id="vb-st-bg2-clr">Off</button></div></div></div>' +
                    '<div class="vb-row2">' +
                    '<div class="vb-field"><label class="vb-label">Couleur du texte</label><div class="vb-color-row"><input type="color" id="vb-st-text" value="' + esc(st.text || '#141416') + '" /><button type="button" class="vb-mini-btn" id="vb-st-text-clr">Auto</button></div></div>' +
                    '<div class="vb-field"><label class="vb-label">Couleur bouton/accent</label><div class="vb-color-row"><input type="color" id="vb-st-acc" value="' + esc(st.accent || '#FF4D1C') + '" /><button type="button" class="vb-mini-btn" id="vb-st-acc-clr">Auto</button></div></div></div>' +
                    '<div id="vb-blk-contrast"></div>' +
                    '</div></details>' +

                    '<details class="vb-acc"><summary>Police &amp; Tailles de ce bloc</summary><div class="vb-acc-body">' +
                    '<div class="vb-field"><label class="vb-label">Police locale des titres</label><select id="vb-st-font" class="vb-select">' + localFontOpts + '</select></div>' +
                    rangeFieldHtml('vb-st-tsize', 'Taille du titre du bloc', st.title_size, 20, 72, 34, 'px') +
                    rangeFieldHtml('vb-st-bsize', 'Taille du texte du bloc', st.body_size, 13, 22, 16, 'px') +
                    '</div></details>' +

                    '<details class="vb-acc"><summary>Espacement, Bordure &amp; Appareils</summary><div class="vb-acc-body">' +
                    '<div class="vb-row2" style="margin-bottom:10px;">' +
                    '<div class="vb-field"><label class="vb-label">Espacement prédéfini</label><select id="vb-st-pad" class="vb-select">' +
                    '<option value="compact"' + (st.padding_y === 'compact' ? ' selected' : '') + '>Compact</option>' +
                    '<option value="normal"' + ((st.padding_y || 'normal') === 'normal' ? ' selected' : '') + '>Normal</option>' +
                    '<option value="spacious"' + (st.padding_y === 'spacious' ? ' selected' : '') + '>Aéré</option></select></div>' +
                    '<div class="vb-field"><label class="vb-label">Alignement</label><select id="vb-st-align" class="vb-select">' +
                    '<option value="left"' + ((st.align || 'left') === 'left' ? ' selected' : '') + '>Gauche</option>' +
                    '<option value="center"' + (st.align === 'center' ? ' selected' : '') + '>Centré</option></select></div></div>' +
                    rangeFieldHtml('vb-st-pt', 'Marge haute sur mesure', st.padding_top, 0, 120, 52, 'px') +
                    rangeFieldHtml('vb-st-pb', 'Marge basse sur mesure', st.padding_bottom, 0, 120, 52, 'px') +
                    '<div class="vb-field"><label class="vb-label">Séparation / Relief du bloc</label><select id="vb-st-bdr" class="vb-select">' +
                    '<option value="none"' + ((st.border_style || 'none') === 'none' ? ' selected' : '') + '>Aucune</option>' +
                    '<option value="thin"' + (st.border_style === 'thin' ? ' selected' : '') + '>Filets fins haut &amp; bas</option>' +
                    '<option value="shadow"' + (st.border_style === 'shadow' ? ' selected' : '') + '>Ombre douce</option></select></div>' +
                    '<label class="vb-toggle-row"><span>Masquer sur Ordinateur</span><input type="checkbox" id="vb-st-hd"' + (st.hide_desktop ? ' checked' : '') + ' /></label>' +
                    '<label class="vb-toggle-row"><span>Masquer sur Mobile</span><input type="checkbox" id="vb-st-hm"' + (st.hide_mobile ? ' checked' : '') + ' /></label>' +
                    '<button type="button" id="vb-st-reset" class="vb-btn vb-btn-sm" style="width:100%;margin-top:8px;">Réinitialiser tout le style de ce bloc</button>' +
                    '</div></details>';

                const refreshBlkContrast = () => {
                    const bgCheck = st.bg || '';
                    const txCheck = st.text || (bgCheck ? '#141416' : '');
                    renderContrastBox('vb-blk-contrast', bgCheck, txCheck, (best) => {
                        pushUndo();
                        st.text = best;
                        const inp = document.getElementById('vb-st-text');
                        if (inp) inp.value = best;
                        refreshBlkContrast();
                        syncBlockToIframe(blk, 'replace');
                        toast('Couleur du texte ajustée pour un contraste lisible.');
                    });
                };
                refreshBlkContrast();

                document.getElementById('vb-back-blocks')?.addEventListener('click', () => { app.selectedBlockId = null; renderBlocksPane(); });
                document.getElementById('vb-cur-dup')?.addEventListener('click', () => duplicateBlock(blk.id));
                document.getElementById('vb-cur-del')?.addEventListener('click', () => deleteBlock(blk.id));
                document.getElementById('vb-cur-vis')?.addEventListener('change', () => toggleBlockVisible(blk.id));

                pane.querySelectorAll('.vb-bf').forEach((el) => {
                    el.addEventListener('input', () => {
                        blk.content[el.dataset.key] = el.type === 'number' ? Number(el.value || 1) : el.value;
                        syncBlockToIframe(blk, 'replace');
                    });
                });
                pane.querySelectorAll('.vb-bf-chk').forEach((el) => {
                    el.addEventListener('change', () => {
                        blk.content[el.dataset.key] = el.checked;
                        syncBlockToIframe(blk, 'replace');
                    });
                });
                pane.querySelectorAll('.vb-bf-pick-img').forEach((btn) => {
                    btn.addEventListener('click', () => pickMediaImage((url) => {
                        pushUndo();
                        blk.content[btn.dataset.key] = url;
                        renderBlocksPane();
                        syncBlockToIframe(blk, 'replace');
                    }));
                });
                pane.querySelectorAll('.vb-bf-demo-img').forEach((btn) => {
                    btn.addEventListener('click', () => openDemoPhotoModal((url) => {
                        pushUndo();
                        blk.content[btn.dataset.key] = url;
                        renderBlocksPane();
                        syncBlockToIframe(blk, 'replace');
                    }));
                });
                pane.querySelectorAll('.vb-bf-clear-img').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        pushUndo();
                        blk.content[btn.dataset.key] = '';
                        renderBlocksPane();
                        syncBlockToIframe(blk, 'replace');
                    });
                });

                document.getElementById('vb-st-bg')?.addEventListener('input', (e) => { st.bg = e.target.value; refreshBlkContrast(); syncBlockToIframe(blk, 'replace'); });
                document.getElementById('vb-st-bg-clr')?.addEventListener('click', () => { pushUndo(); st.bg = ''; st.bg2 = ''; refreshBlkContrast(); syncBlockToIframe(blk, 'replace'); toast('Fond remis sur le thème actif.'); });
                document.getElementById('vb-st-bg2')?.addEventListener('input', (e) => { if (!st.bg) st.bg = '#FFFFFF'; st.bg2 = e.target.value; syncBlockToIframe(blk, 'replace'); });
                document.getElementById('vb-st-bg2-clr')?.addEventListener('click', () => { pushUndo(); st.bg2 = ''; syncBlockToIframe(blk, 'replace'); toast('Dégradé retiré.'); });
                document.getElementById('vb-st-text')?.addEventListener('input', (e) => { st.text = e.target.value; refreshBlkContrast(); syncBlockToIframe(blk, 'replace'); });
                document.getElementById('vb-st-text-clr')?.addEventListener('click', () => { pushUndo(); st.text = ''; refreshBlkContrast(); syncBlockToIframe(blk, 'replace'); toast('Couleur du texte remise sur le thème.'); });
                document.getElementById('vb-st-acc')?.addEventListener('input', (e) => { st.accent = e.target.value; syncBlockToIframe(blk, 'replace'); });
                document.getElementById('vb-st-acc-clr')?.addEventListener('click', () => { pushUndo(); st.accent = ''; syncBlockToIframe(blk, 'replace'); toast('Couleur d\'accent remise sur le thème.'); });

                document.getElementById('vb-st-font')?.addEventListener('change', (e) => { pushUndo(); st.title_font = e.target.value; syncBlockToIframe(blk, 'replace'); });
                bindRangeField('vb-st-tsize', 'px', (v) => { st.title_size = String(v); syncBlockToIframe(blk, 'replace'); }, () => { st.title_size = ''; syncBlockToIframe(blk, 'replace'); });
                bindRangeField('vb-st-bsize', 'px', (v) => { st.body_size = String(v); syncBlockToIframe(blk, 'replace'); }, () => { st.body_size = ''; syncBlockToIframe(blk, 'replace'); });
                bindRangeField('vb-st-pt', 'px', (v) => { st.padding_top = String(v); syncBlockToIframe(blk, 'replace'); }, () => { st.padding_top = ''; syncBlockToIframe(blk, 'replace'); });
                bindRangeField('vb-st-pb', 'px', (v) => { st.padding_bottom = String(v); syncBlockToIframe(blk, 'replace'); }, () => { st.padding_bottom = ''; syncBlockToIframe(blk, 'replace'); });

                document.getElementById('vb-st-pad')?.addEventListener('change', (e) => { st.padding_y = e.target.value; syncBlockToIframe(blk, 'replace'); });
                document.getElementById('vb-st-align')?.addEventListener('change', (e) => { st.align = e.target.value; syncBlockToIframe(blk, 'replace'); });
                document.getElementById('vb-st-bdr')?.addEventListener('change', (e) => { st.border_style = e.target.value; syncBlockToIframe(blk, 'replace'); });
                document.getElementById('vb-st-hd')?.addEventListener('change', (e) => { pushUndo(); st.hide_desktop = e.target.checked; syncBlockToIframe(blk, 'replace'); });
                document.getElementById('vb-st-hm')?.addEventListener('change', (e) => { pushUndo(); st.hide_mobile = e.target.checked; syncBlockToIframe(blk, 'replace'); });
                document.getElementById('vb-st-reset')?.addEventListener('click', () => {
                    pushUndo();
                    blk.style = defaultBlockStyle();
                    renderBlocksPane();
                    syncBlockToIframe(blk, 'replace');
                    toast('Style du bloc réinitialisé sur le thème actif.');
                });
                return;
            }
        }

        // Liste ordonnable des UX Blocks de la page
        const listHtml = app.blocks.length ? app.blocks.map((blk, i) => {
            const spec = app.registry[blk.type] || { label: blk.type };
            const sub = blk.content?.title || spec.category || '';
            const tags = (blk.style?.hide_desktop ? '<span class="vb-tag-sm">PC off</span>' : '') +
                         (blk.style?.hide_mobile ? '<span class="vb-tag-sm">Mob off</span>' : '');
            return '<div class="vb-block-item' + (!blk.visible ? ' is-hidden' : '') + '" draggable="true" data-bid="' + esc(blk.id) + '" data-idx="' + i + '">' +
                '<div class="vb-block-meta"><div class="vb-block-name">' + esc(spec.label) + tags + '</div><div class="vb-block-sub">' + esc(sub) + '</div></div>' +
                '<div class="vb-block-btns">' +
                '<button type="button" class="vb-mini-btn" data-act="up" title="Monter">Haut</button>' +
                '<button type="button" class="vb-mini-btn" data-act="down" title="Descendre">Bas</button>' +
                '<button type="button" class="vb-mini-btn" data-act="vis" title="Afficher / Masquer">' + (blk.visible ? 'Vu' : 'Off') + '</button>' +
                '<button type="button" class="vb-mini-btn danger" data-act="del" title="Supprimer">&times;</button>' +
                '</div></div>';
        }).join('') : '<div class="vb-group" style="text-align:center;color:#57534E;">Aucun bloc personnalisé sur cette page. Cliquez ci-dessous pour en ajouter.</div>';

        pane.innerHTML =
            '<div style="display:grid;grid-template-columns:1fr auto;gap:6px;margin-bottom:12px;">' +
            '<button type="button" id="vb-add-block-btn" class="vb-btn vb-btn-primary">+ Ajouter un bloc (26)</button>' +
            '<button type="button" id="vb-open-tpl-btn" class="vb-btn">Modèles (5)</button>' +
            '</div>' +
            '<div class="vb-block-list" id="vb-block-list">' + listHtml + '</div>' +
            '<p style="margin:0;font-size:11.5px;color:#78716C;line-height:1.45;">Survolez, cliquez ou faites un <strong>clic droit</strong> sur n\'importe quel texte, bouton, image, Header ou Footer à droite pour ouvrir la fenêtre dédiée d\'édition complète. Double-cliquez sur un texte pour écrire directement sur la page.</p>';

        document.getElementById('vb-add-block-btn')?.addEventListener('click', () => openLibrary(null, 'blocks'));
        document.getElementById('vb-open-tpl-btn')?.addEventListener('click', () => openLibrary(null, 'templates'));

        let dragIdx = null;
        pane.querySelectorAll('.vb-block-item').forEach((row) => {
            const bid = row.dataset.bid;
            row.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-act]');
                if (btn) {
                    e.stopPropagation();
                    if (btn.dataset.act === 'up') moveBlock(bid, -1);
                    else if (btn.dataset.act === 'down') moveBlock(bid, 1);
                    else if (btn.dataset.act === 'vis') toggleBlockVisible(bid);
                    else if (btn.dataset.act === 'del') deleteBlock(bid);
                    return;
                }
                app.selectedBlockId = bid;
                renderBlocksPane();
                postPreview({ type: 'VB_SELECT_BLOCK', blockId: bid });
            });
            row.addEventListener('dragstart', () => { dragIdx = Number(row.dataset.idx); row.classList.add('is-dragging'); });
            row.addEventListener('dragend', () => { row.classList.remove('is-dragging'); dragIdx = null; });
            row.addEventListener('dragover', (e) => e.preventDefault());
            row.addEventListener('drop', (e) => {
                e.preventDefault();
                const targetIdx = Number(row.dataset.idx);
                if (dragIdx === null || dragIdx === targetIdx) return;
                pushUndo();
                const [moved] = app.blocks.splice(dragIdx, 1);
                app.blocks.splice(targetIdx, 0, moved);
                renderBlocksPane();
                postPreview({ type: 'VB_REORDER_BLOCKS', ids: app.blocks.map((b) => b.id) });
            });
        });
    }

    // =========================================================================
    // ONGLET 2 : THÈME (10 THÈMES), COULEURS, 18 POLICES & TAILLES GRANULAIRES
    // =========================================================================
    function renderThemePane() {
        const pane = document.getElementById('vb-pane-theme');
        if (!pane) return;
        ensureGlobalsShape();
        const s = app.site;
        const tp = app.globals.typography;
        const st = app.globals.style;

        const themesHtml = app.themes.map((t) =>
            '<button type="button" class="vb-theme-card' + (s.themeId === t.id ? ' is-active' : '') + '" data-theme="' + esc(t.id) + '">' +
            '<div class="vb-theme-swatches">' + t.colors.map((c) => '<span class="vb-swatch" style="background:' + esc(c) + ';"></span>').join('') + '</div>' +
            '<div style="font-size:12.5px;font-weight:800;color:#1C1917;">' + esc(t.name) + '</div>' +
            '<div style="font-size:11px;color:#78716C;">' + esc(t.tag) + '</div></button>'
        ).join('');

        const dispOpts = Object.entries(app.displayFonts).map(([k, l]) => '<option value="' + esc(k) + '"' + (s.fontDisplay === k ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
        const bodyOpts = Object.entries(app.bodyFonts).map(([k, l]) => '<option value="' + esc(k) + '"' + (s.fontBody === k ? ' selected' : '') + '>' + esc(l) + '</option>').join('');

        pane.innerHTML =
            '<details class="vb-acc" open><summary>Thème actif (10 thèmes synchronisés)</summary><div class="vb-acc-body">' +
            '<div class="vb-theme-grid">' + themesHtml + '</div></div></details>' +

            '<details class="vb-acc" open><summary>Couleurs du site (facultatif)</summary><div class="vb-acc-body">' +
            '<div class="vb-row2" style="margin-bottom:8px;">' +
            '<div class="vb-field"><label class="vb-label">Couleur principale</label><div class="vb-color-row"><input type="color" id="vb-c-prim" value="' + esc(s.primaryColorOverride || '#D61C1C') + '" /><button type="button" class="vb-mini-btn" id="vb-c-prim-clr">Auto</button></div></div>' +
            '<div class="vb-field"><label class="vb-label">Couleur secondaire</label><div class="vb-color-row"><input type="color" id="vb-c-sec" value="' + esc(s.secondaryColorOverride || '#141416') + '" /><button type="button" class="vb-mini-btn" id="vb-c-sec-clr">Auto</button></div></div></div>' +
            '<div class="vb-row2">' +
            '<div class="vb-field"><label class="vb-label">Couleur d\'accent</label><div class="vb-color-row"><input type="color" id="vb-c-acc" value="' + esc(s.accentColorOverride || '#FFD23F') + '" /><button type="button" class="vb-mini-btn" id="vb-c-acc-clr">Auto</button></div></div>' +
            '<div class="vb-field"><label class="vb-label">Arrière-plan site</label><div class="vb-color-row"><input type="color" id="vb-c-bg" value="' + esc(s.bgColorOverride || '#FFFFFF') + '" /><button type="button" class="vb-mini-btn" id="vb-c-bg-clr">Auto</button></div></div></div>' +
            '<button type="button" id="vb-c-reset-all" class="vb-btn vb-btn-sm" style="width:100%;margin-top:8px;">Remettre les couleurs du thème</button>' +
            '</div></details>' +

            '<details class="vb-acc" open><summary>Polices (18 Google Fonts) &amp; Tailles globales</summary><div class="vb-acc-body">' +
            '<div class="vb-field"><label class="vb-label">Police des titres</label><select id="vb-f-disp" class="vb-select">' + dispOpts + '</select></div>' +
            '<div class="vb-field"><label class="vb-label">Police du texte courant</label><select id="vb-f-body" class="vb-select">' + bodyOpts + '</select></div>' +
            '<div class="vb-row2" style="margin-bottom:10px;">' +
            '<div class="vb-field"><label class="vb-label">Graisse des titres</label><select id="vb-f-weight" class="vb-select">' +
            [500, 600, 700, 800, 900].map((w) => '<option value="' + w + '"' + (Number(s.fontDisplayWeight) === w ? ' selected' : '') + '>' + w + '</option>').join('') + '</select></div>' +
            '<div class="vb-field"><label class="vb-label">Échelle globale</label><select id="vb-f-scale" class="vb-select">' +
            '<option value="compact"' + (s.fontScale === 'compact' ? ' selected' : '') + '>Compacte</option>' +
            '<option value="standard"' + ((s.fontScale || 'standard') === 'standard' ? ' selected' : '') + '>Standard</option>' +
            '<option value="large"' + (s.fontScale === 'large' ? ' selected' : '') + '>Grande</option></select></div></div>' +
            rangeFieldHtml('vb-tp-h1', 'Taille Titre principal (H1 Hero)', tp.h1_size, 28, 76, 54, 'px') +
            rangeFieldHtml('vb-tp-h2', 'Taille Titres de sections (H2)', tp.h2_size, 20, 52, 34, 'px') +
            rangeFieldHtml('vb-tp-h3', 'Taille Titres cartes & colonnes (H3)', tp.h3_size, 15, 32, 20, 'px') +
            rangeFieldHtml('vb-tp-body', 'Taille Texte courant', tp.body_size, 13, 21, 16, 'px') +
            rangeFieldHtml('vb-tp-btn', 'Taille Texte boutons', tp.btn_size, 12, 20, 15, 'px') +
            '<div class="vb-row2" style="margin-top:8px;">' +
            '<div class="vb-field"><label class="vb-label">Casse des titres</label><select id="vb-tp-case" class="vb-select">' +
            '<option value="auto"' + ((tp.heading_case || 'auto') === 'auto' ? ' selected' : '') + '>Auto (thème)</option>' +
            '<option value="none"' + (tp.heading_case === 'none' ? ' selected' : '') + '>Normale (minuscules)</option>' +
            '<option value="uppercase"' + (tp.heading_case === 'uppercase' ? ' selected' : '') + '>MAJUSCULES</option></select></div>' +
            '<div class="vb-field"><label class="vb-label">Espacement lettres</label><select id="vb-tp-track" class="vb-select">' +
            '<option value="tight"' + (tp.letter_spacing === 'tight' ? ' selected' : '') + '>Serré</option>' +
            '<option value="normal"' + ((tp.letter_spacing || 'normal') === 'normal' ? ' selected' : '') + '>Normal</option>' +
            '<option value="wide"' + (tp.letter_spacing === 'wide' ? ' selected' : '') + '>Large</option></select></div></div>' +
            '<div class="vb-field"><label class="vb-label">Interligne du texte</label><select id="vb-tp-lh" class="vb-select">' +
            '<option value="compact"' + (tp.line_height === 'compact' ? ' selected' : '') + '>Compact (1.4)</option>' +
            '<option value="normal"' + ((tp.line_height || 'normal') === 'normal' ? ' selected' : '') + '>Normal (1.55)</option>' +
            '<option value="relaxed"' + (tp.line_height === 'relaxed' ? ' selected' : '') + '>Aéré (1.75)</option></select></div>' +
            '</div></details>' +

            '<details class="vb-acc"><summary>Mise en page, Arrondis &amp; Ombres</summary><div class="vb-acc-body">' +
            rangeFieldHtml('vb-st-cmax', 'Largeur maximale du contenu', st.container_max, 960, 1440, 1220, 'px') +
            rangeFieldHtml('vb-r-card', 'Arrondi des cartes', st.card_radius, 0, 40, 18, 'px') +
            rangeFieldHtml('vb-r-btn', 'Arrondi des boutons', st.btn_radius, 0, 50, 12, 'px') +
            '<div class="vb-field"><label class="vb-label">Ombres des cartes</label><select id="vb-st-shd" class="vb-select">' +
            '<option value="auto"' + ((st.card_shadow || 'auto') === 'auto' ? ' selected' : '') + '>Auto (thème actif)</option>' +
            '<option value="none"' + (st.card_shadow === 'none' ? ' selected' : '') + '>Aucune (plat)</option>' +
            '<option value="soft"' + (st.card_shadow === 'soft' ? ' selected' : '') + '>Douce</option>' +
            '<option value="strong"' + (st.card_shadow === 'strong' ? ' selected' : '') + '>Marquée</option></select></div>' +
            '<label class="vb-toggle-row"><span>Ruban damier / décoratif</span><input type="checkbox" id="vb-t-ribbon"' + (s.showCheckeredRibbon ? ' checked' : '') + ' /></label>' +
            '<label class="vb-toggle-row"><span>Motif culinaire subtil en fond</span><input type="checkbox" id="vb-t-pattern"' + (s.showFoodPattern ? ' checked' : '') + ' /></label>' +
            '<button type="button" id="vb-typo-reset" class="vb-btn vb-btn-sm" style="width:100%;margin-top:8px;">Réinitialiser typo &amp; formes sur le thème</button>' +
            '</div></details>';

        pane.querySelectorAll('.vb-theme-card').forEach((btn) => {
            btn.addEventListener('click', () => {
                pushUndo();
                app.site.themeId = btn.dataset.theme;
                renderThemePane();
                pushGlobal();
            });
        });

        const bindColor = (id, clrId, key) => {
            document.getElementById(id)?.addEventListener('input', (e) => { app.site[key] = e.target.value; pushGlobal(); });
            document.getElementById(clrId)?.addEventListener('click', () => { pushUndo(); app.site[key] = ''; pushGlobal(); toast('Couleur remise sur le thème actif.'); });
        };
        bindColor('vb-c-prim', 'vb-c-prim-clr', 'primaryColorOverride');
        bindColor('vb-c-sec', 'vb-c-sec-clr', 'secondaryColorOverride');
        bindColor('vb-c-acc', 'vb-c-acc-clr', 'accentColorOverride');
        bindColor('vb-c-bg', 'vb-c-bg-clr', 'bgColorOverride');

        document.getElementById('vb-c-reset-all')?.addEventListener('click', () => {
            pushUndo();
            app.site.primaryColorOverride = '';
            app.site.secondaryColorOverride = '';
            app.site.accentColorOverride = '';
            app.site.bgColorOverride = '';
            renderThemePane();
            pushGlobal();
            toast('Palette remise sur les couleurs du thème.');
        });

        document.getElementById('vb-f-disp')?.addEventListener('change', (e) => { pushUndo(); app.site.fontDisplay = e.target.value; pushGlobal(); });
        document.getElementById('vb-f-weight')?.addEventListener('change', (e) => { pushUndo(); app.site.fontDisplayWeight = Number(e.target.value); pushGlobal(); });
        document.getElementById('vb-f-scale')?.addEventListener('change', (e) => { pushUndo(); app.site.fontScale = e.target.value; pushGlobal(); });
        document.getElementById('vb-f-body')?.addEventListener('change', (e) => { pushUndo(); app.site.fontBody = e.target.value; pushGlobal(); });

        bindRangeField('vb-tp-h1', 'px', (v) => { tp.h1_size = String(v); pushGlobal(); }, () => { tp.h1_size = ''; pushGlobal(); });
        bindRangeField('vb-tp-h2', 'px', (v) => { tp.h2_size = String(v); pushGlobal(); }, () => { tp.h2_size = ''; pushGlobal(); });
        bindRangeField('vb-tp-h3', 'px', (v) => { tp.h3_size = String(v); pushGlobal(); }, () => { tp.h3_size = ''; pushGlobal(); });
        bindRangeField('vb-tp-body', 'px', (v) => { tp.body_size = String(v); pushGlobal(); }, () => { tp.body_size = ''; pushGlobal(); });
        bindRangeField('vb-tp-btn', 'px', (v) => { tp.btn_size = String(v); pushGlobal(); }, () => { tp.btn_size = ''; pushGlobal(); });
        document.getElementById('vb-tp-case')?.addEventListener('change', (e) => { tp.heading_case = e.target.value; pushGlobal(); });
        document.getElementById('vb-tp-track')?.addEventListener('change', (e) => { tp.letter_spacing = e.target.value; pushGlobal(); });
        document.getElementById('vb-tp-lh')?.addEventListener('change', (e) => { tp.line_height = e.target.value; pushGlobal(); });

        bindRangeField('vb-st-cmax', 'px', (v) => { st.container_max = String(v); pushGlobal(); }, () => { st.container_max = ''; pushGlobal(); });
        bindRangeField('vb-r-card', 'px', (v) => { st.card_radius = String(v); pushGlobal(); }, () => { st.card_radius = ''; pushGlobal(); });
        bindRangeField('vb-r-btn', 'px', (v) => { st.btn_radius = String(v); pushGlobal(); }, () => { st.btn_radius = ''; pushGlobal(); });
        document.getElementById('vb-st-shd')?.addEventListener('change', (e) => { st.card_shadow = e.target.value; pushGlobal(); });
        document.getElementById('vb-t-ribbon')?.addEventListener('change', (e) => { app.site.showCheckeredRibbon = e.target.checked; pushGlobal(); });
        document.getElementById('vb-t-pattern')?.addEventListener('change', (e) => { app.site.showFoodPattern = e.target.checked; pushGlobal(); });

        document.getElementById('vb-typo-reset')?.addEventListener('click', () => {
            pushUndo();
            app.globals.typography = { h1_size: '', h2_size: '', h3_size: '', body_size: '', btn_size: '', heading_case: 'auto', letter_spacing: 'normal', line_height: 'normal' };
            app.globals.style.container_max = '';
            app.globals.style.card_radius = '';
            app.globals.style.btn_radius = '';
            app.globals.style.card_shadow = 'auto';
            renderThemePane();
            pushGlobal();
            toast('Typographie et formes remises sur le thème.');
        });
    }

    // =========================================================================
    // ONGLET 3 : BARRE D'ANNONCE, IDENTITÉ, HEADER, FOOTER & RÉSEAUX
    // =========================================================================
    function renderChromePane() {
        const pane = document.getElementById('vb-pane-chrome');
        if (!pane) return;
        ensureGlobalsShape();
        const s = app.site;
        const a = app.globals.announcement;
        const h = app.globals.header;
        const f = app.globals.footer;

        pane.innerHTML =
            '<details class="vb-acc"><summary>Barre d\'annonce (tout en haut du site)</summary><div class="vb-acc-body">' +
            '<label class="vb-toggle-row"><span>Afficher la barre d\'annonce</span><input type="checkbox" id="vb-a-on"' + (a.enabled ? ' checked' : '') + ' /></label>' +
            '<div class="vb-field"><label class="vb-label">Message du bandeau</label><input type="text" id="vb-a-txt" class="vb-input" value="' + esc(a.text || '') + '" /></div>' +
            '<div class="vb-row2" style="margin-bottom:8px;">' +
            '<div class="vb-field"><label class="vb-label">Lien (facultatif)</label><input type="text" id="vb-a-llbl" class="vb-input" placeholder="Commander" value="' + esc(a.link_label || '') + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">URL du lien</label><input type="text" id="vb-a-lurl" class="vb-input" value="' + esc(a.link_url || '/commander/') + '" /></div></div>' +
            '<div class="vb-row2" style="margin-bottom:8px;">' +
            '<div class="vb-field"><label class="vb-label">Fond bandeau</label><div class="vb-color-row"><input type="color" id="vb-a-bg" value="' + esc(a.bg_color || '#141416') + '" /></div></div>' +
            '<div class="vb-field"><label class="vb-label">Texte bandeau</label><div class="vb-color-row"><input type="color" id="vb-a-tx" value="' + esc(a.text_color || '#FFFFFF') + '" /></div></div></div>' +
            '<div id="vb-ann-contrast"></div>' +
            rangeFieldHtml('vb-a-fs', 'Taille texte bandeau', a.font_size || 13, 11, 18, 13, 'px') +
            '</div></details>' +

            '<details class="vb-acc" open><summary>Identité &amp; Logo</summary><div class="vb-acc-body">' +
            '<div class="vb-field"><label class="vb-label">Nom du restaurant</label><input type="text" id="vb-brand-name" class="vb-input" value="' + esc(s.brandName) + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Slogan / Accroche</label><input type="text" id="vb-brand-tag" class="vb-input" value="' + esc(s.tagline) + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Logo</label><div class="vb-img-field">' +
            '<div class="vb-img-thumb">' + (s.logoUrl ? '<img src="' + esc(s.logoUrl) + '" alt="" />' : 'Aucun') + '</div>' +
            '<button type="button" id="vb-logo-pick" class="vb-btn vb-btn-sm">Choisir logo</button>' +
            (s.logoUrl ? '<button type="button" id="vb-logo-clr" class="vb-btn vb-btn-sm vb-btn-danger">Retirer</button>' : '') +
            '</div></div></div></details>' +

            '<details class="vb-acc" open><summary>Header &amp; Menu de navigation</summary><div class="vb-acc-body">' +
            '<div class="vb-row2" style="margin-bottom:8px;">' +
            '<div class="vb-field"><label class="vb-label">Disposition Header</label><select id="vb-h-layout" class="vb-select">' +
            '<option value="standard"' + ((h.layout || 'standard') === 'standard' ? ' selected' : '') + '>Standard (Logo / Menu / CTA)</option>' +
            '<option value="left"' + (h.layout === 'left' ? ' selected' : '') + '>Aligné à gauche</option>' +
            '<option value="centered"' + (h.layout === 'centered' ? ' selected' : '') + '>Logo centré</option></select></div>' +
            '<div class="vb-field"><label class="vb-label">Style bordure / fond</label><select id="vb-h-shd" class="vb-select">' +
            '<option value="border"' + ((h.shadow || 'border') === 'border' ? ' selected' : '') + '>Filet fin</option>' +
            '<option value="soft"' + (h.shadow === 'soft' ? ' selected' : '') + '>Ombre douce</option>' +
            '<option value="glass"' + (h.shadow === 'glass' ? ' selected' : '') + '>Verre translucide</option>' +
            '<option value="none"' + (h.shadow === 'none' ? ' selected' : '') + '>Sans bordure</option></select></div></div>' +
            rangeFieldHtml('vb-h-height', 'Hauteur du Header', h.height, 56, 110, 74, 'px') +
            rangeFieldHtml('vb-h-logoh', 'Hauteur du Logo', h.logo_height, 24, 72, 40, 'px') +
            rangeFieldHtml('vb-h-bsize', 'Taille nom d\'enseigne', h.brand_size, 16, 36, 22, 'px') +
            rangeFieldHtml('vb-h-nsize', 'Taille liens du menu', h.nav_size, 12, 19, 15, 'px') +
            '<label class="vb-toggle-row"><span>Afficher le logo</span><input type="checkbox" id="vb-h-logo"' + (h.show_logo !== false ? ' checked' : '') + ' /></label>' +
            '<label class="vb-toggle-row"><span>Afficher le nom d\'enseigne</span><input type="checkbox" id="vb-h-brand"' + (h.show_brand !== false ? ' checked' : '') + ' /></label>' +
            '<label class="vb-toggle-row"><span>Bouton CTA « Commander »</span><input type="checkbox" id="vb-h-cta"' + (h.show_cta !== false ? ' checked' : '') + ' /></label>' +
            '<div class="vb-row2" style="margin-bottom:8px;">' +
            '<div class="vb-field"><label class="vb-label">Texte CTA</label><input type="text" id="vb-h-cta-lbl" class="vb-input" value="' + esc(h.cta_label || 'Commander') + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Lien CTA</label><input type="text" id="vb-h-cta-url" class="vb-input" value="' + esc(h.cta_url || '/commander/') + '" /></div></div>' +
            '<div class="vb-row2" style="margin-bottom:8px;">' +
            '<div class="vb-field"><label class="vb-label">Fond CTA</label><div class="vb-color-row"><input type="color" id="vb-h-ctabg" value="' + esc(h.cta_bg || '#FF4D1C') + '" /><button type="button" class="vb-mini-btn" id="vb-h-ctabg-clr">Auto</button></div></div>' +
            '<div class="vb-field"><label class="vb-label">Texte CTA</label><div class="vb-color-row"><input type="color" id="vb-h-ctatx" value="' + esc(h.cta_text || '#FFFFFF') + '" /><button type="button" class="vb-mini-btn" id="vb-h-ctatx-clr">Auto</button></div></div></div>' +
            '<label class="vb-toggle-row"><span>Bouton Panier en direct</span><input type="checkbox" id="vb-h-cart"' + (h.show_cart !== false ? ' checked' : '') + ' /></label>' +
            '<label class="vb-toggle-row"><span>Header fixe au scroll (sticky)</span><input type="checkbox" id="vb-h-sticky"' + (h.sticky !== false ? ' checked' : '') + ' /></label>' +
            '<div class="vb-row2" style="margin:8px 0;">' +
            '<div class="vb-field"><label class="vb-label">Fond Header</label><div class="vb-color-row"><input type="color" id="vb-h-bg" value="' + esc(h.bg_color || '#FFFFFF') + '" /><button type="button" class="vb-mini-btn" id="vb-h-bg-clr">Auto</button></div></div>' +
            '<div class="vb-field"><label class="vb-label">Texte Header</label><div class="vb-color-row"><input type="color" id="vb-h-tx" value="' + esc(h.text_color || '#141416') + '" /><button type="button" class="vb-mini-btn" id="vb-h-tx-clr">Auto</button></div></div></div>' +
            '<div id="vb-hdr-contrast"></div>' +
            '<div class="vb-label" style="margin-top:10px;">Liens du menu principal</div>' +
            renderLinksEditorHtml('vb-nav-links-list', h.nav_links, 'vb-nav-add') +
            '</div></details>' +

            '<details class="vb-acc"><summary>Footer (Pied de page &amp; Colonnes)</summary><div class="vb-acc-body">' +
            '<label class="vb-toggle-row"><span>Afficher le Footer</span><input type="checkbox" id="vb-f-vis"' + (f.visible !== false ? ' checked' : '') + ' /></label>' +
            '<label class="vb-toggle-row"><span>Nom géant en bas de page</span><input type="checkbox" id="vb-f-giant"' + (f.show_giant_brand !== false ? ' checked' : '') + ' /></label>' +
            '<label class="vb-toggle-row"><span>Afficher les liens réseaux sociaux</span><input type="checkbox" id="vb-f-soc"' + (f.show_socials !== false ? ' checked' : '') + ' /></label>' +
            '<div class="vb-row2" style="margin:8px 0;">' +
            '<div class="vb-field"><label class="vb-label">Fond Footer</label><div class="vb-color-row"><input type="color" id="vb-f-bg" value="' + esc(f.bg_color || '#141416') + '" /><button type="button" class="vb-mini-btn" id="vb-f-bg-clr">Auto</button></div></div>' +
            '<div class="vb-field"><label class="vb-label">Texte Footer</label><div class="vb-color-row"><input type="color" id="vb-f-tx" value="' + esc(f.text_color || '#FFFFFF') + '" /><button type="button" class="vb-mini-btn" id="vb-f-tx-clr">Auto</button></div></div></div>' +
            '<div id="vb-ftr-contrast"></div>' +
            '<div class="vb-field" style="margin-top:10px;"><label class="vb-label">Titre Colonne 1</label><input type="text" id="vb-f-c1t" class="vb-input" value="' + esc(f.col1_title || 'La Carte') + '" /></div>' +
            renderLinksEditorHtml('vb-f-c1-list', f.col1_links, 'vb-f-c1-add') +
            '<div class="vb-field" style="margin-top:12px;"><label class="vb-label">Titre Colonne 2</label><input type="text" id="vb-f-c2t" class="vb-input" value="' + esc(f.col2_title || 'Infos & Légal') + '" /></div>' +
            renderLinksEditorHtml('vb-f-c2-list', f.col2_links, 'vb-f-c2-add') +
            '<div class="vb-field" style="margin-top:12px;"><label class="vb-label">Titre Colonne 3 (Coordonnées)</label><input type="text" id="vb-f-c3t" class="vb-input" value="' + esc(f.col3_title || 'Nous trouver') + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Copyright personnalisé (vide = auto)</label><input type="text" id="vb-f-cpy" class="vb-input" placeholder="© 2026 Mon Restaurant" value="' + esc(f.copyright_text || '') + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Mention droite bas de page</label><input type="text" id="vb-f-bot" class="vb-input" value="' + esc(f.bottom_right || '') + '" /></div>' +
            '</div></details>' +

            '<details class="vb-acc"><summary>Coordonnées, Google &amp; Réseaux sociaux</summary><div class="vb-acc-body">' +
            '<div class="vb-field"><label class="vb-label">Adresse</label><input type="text" id="vb-addr" class="vb-input" value="' + esc(s.address) + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Horaires d\'ouverture</label><input type="text" id="vb-hours" class="vb-input" value="' + esc(s.hours) + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Téléphone</label><input type="text" id="vb-phone" class="vb-input" value="' + esc(s.phone) + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Lien Google Maps</label><input type="url" id="vb-maps" class="vb-input" placeholder="https://maps.google.com/..." value="' + esc(s.mapsUrl || '') + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Lien Google Avis</label><input type="url" id="vb-grev" class="vb-input" placeholder="https://g.page/..." value="' + esc(s.googleReviewUrl) + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Instagram</label><input type="url" id="vb-ig" class="vb-input" placeholder="https://instagram.com/..." value="' + esc(s.instagram || '') + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">TikTok</label><input type="url" id="vb-tt" class="vb-input" placeholder="https://tiktok.com/@..." value="' + esc(s.tiktok || '') + '" /></div>' +
            '<div class="vb-field"><label class="vb-label">Facebook</label><input type="url" id="vb-fb" class="vb-input" placeholder="https://facebook.com/..." value="' + esc(s.facebook || '') + '" /></div>' +
            '</div></details>';

        // Barre d'annonce + garde-fou contraste
        const refreshAnnContrast = () => {
            renderContrastBox('vb-ann-contrast', a.bg_color || '#141416', a.text_color || '#FFFFFF', (best) => {
                a.text_color = best;
                const el = document.getElementById('vb-a-tx');
                if (el) el.value = best;
                refreshAnnContrast();
                pushGlobal();
            });
        };
        refreshAnnContrast();
        document.getElementById('vb-a-on')?.addEventListener('change', (e) => { pushUndo(); a.enabled = e.target.checked; pushGlobal(); });
        document.getElementById('vb-a-txt')?.addEventListener('input', (e) => { a.text = e.target.value; pushGlobal(); });
        document.getElementById('vb-a-llbl')?.addEventListener('input', (e) => { a.link_label = e.target.value; pushGlobal(); });
        document.getElementById('vb-a-lurl')?.addEventListener('input', (e) => { a.link_url = e.target.value; pushGlobal(); });
        document.getElementById('vb-a-bg')?.addEventListener('input', (e) => { a.bg_color = e.target.value; refreshAnnContrast(); pushGlobal(); });
        document.getElementById('vb-a-tx')?.addEventListener('input', (e) => { a.text_color = e.target.value; refreshAnnContrast(); pushGlobal(); });
        bindRangeField('vb-a-fs', 'px', (v) => { a.font_size = v; pushGlobal(); }, () => { a.font_size = 13; pushGlobal(); });

        // Identité
        document.getElementById('vb-brand-name')?.addEventListener('input', (e) => { app.site.brandName = e.target.value; pushGlobal(); });
        document.getElementById('vb-brand-tag')?.addEventListener('input', (e) => { app.site.tagline = e.target.value; pushGlobal(); });
        document.getElementById('vb-logo-pick')?.addEventListener('click', () => pickMediaImage((url) => { pushUndo(); app.site.logoUrl = url; renderChromePane(); pushGlobal(); }));
        document.getElementById('vb-logo-clr')?.addEventListener('click', () => { pushUndo(); app.site.logoUrl = ''; renderChromePane(); pushGlobal(); });

        // Header
        const refreshHdrContrast = () => {
            renderContrastBox('vb-hdr-contrast', h.bg_color || '', h.text_color || (h.bg_color ? '#141416' : ''), (best) => {
                h.text_color = best;
                const el = document.getElementById('vb-h-tx');
                if (el) el.value = best;
                refreshHdrContrast();
                pushGlobal();
            });
        };
        refreshHdrContrast();
        document.getElementById('vb-h-layout')?.addEventListener('change', (e) => { pushUndo(); h.layout = e.target.value; pushGlobal(); });
        document.getElementById('vb-h-shd')?.addEventListener('change', (e) => { pushUndo(); h.shadow = e.target.value; pushGlobal(); });
        bindRangeField('vb-h-height', 'px', (v) => { h.height = String(v); pushGlobal(); }, () => { h.height = ''; pushGlobal(); });
        bindRangeField('vb-h-logoh', 'px', (v) => { h.logo_height = String(v); pushGlobal(); }, () => { h.logo_height = ''; pushGlobal(); });
        bindRangeField('vb-h-bsize', 'px', (v) => { h.brand_size = String(v); pushGlobal(); }, () => { h.brand_size = ''; pushGlobal(); });
        bindRangeField('vb-h-nsize', 'px', (v) => { h.nav_size = String(v); pushGlobal(); }, () => { h.nav_size = ''; pushGlobal(); });

        document.getElementById('vb-h-logo')?.addEventListener('change', (e) => { h.show_logo = e.target.checked; pushGlobal(); });
        document.getElementById('vb-h-brand')?.addEventListener('change', (e) => { h.show_brand = e.target.checked; pushGlobal(); });
        document.getElementById('vb-h-cta')?.addEventListener('change', (e) => { h.show_cta = e.target.checked; pushGlobal(); });
        document.getElementById('vb-h-cta-lbl')?.addEventListener('input', (e) => { h.cta_label = e.target.value; pushGlobal(); });
        document.getElementById('vb-h-cta-url')?.addEventListener('input', (e) => { h.cta_url = e.target.value; });
        document.getElementById('vb-h-ctabg')?.addEventListener('input', (e) => { h.cta_bg = e.target.value; pushGlobal(); });
        document.getElementById('vb-h-ctabg-clr')?.addEventListener('click', () => { h.cta_bg = ''; pushGlobal(); });
        document.getElementById('vb-h-ctatx')?.addEventListener('input', (e) => { h.cta_text = e.target.value; pushGlobal(); });
        document.getElementById('vb-h-ctatx-clr')?.addEventListener('click', () => { h.cta_text = ''; pushGlobal(); });
        document.getElementById('vb-h-cart')?.addEventListener('change', (e) => { h.show_cart = e.target.checked; pushGlobal(); });
        document.getElementById('vb-h-sticky')?.addEventListener('change', (e) => { h.sticky = e.target.checked; pushGlobal(); });
        document.getElementById('vb-h-bg')?.addEventListener('input', (e) => { h.bg_color = e.target.value; refreshHdrContrast(); pushGlobal(); });
        document.getElementById('vb-h-bg-clr')?.addEventListener('click', () => { h.bg_color = ''; refreshHdrContrast(); pushGlobal(); });
        document.getElementById('vb-h-tx')?.addEventListener('input', (e) => { h.text_color = e.target.value; refreshHdrContrast(); pushGlobal(); });
        document.getElementById('vb-h-tx-clr')?.addEventListener('click', () => { h.text_color = ''; refreshHdrContrast(); pushGlobal(); });

        bindLinksEditor('vb-nav-links-list', 'vb-nav-add', () => h.nav_links, (arr) => { h.nav_links = arr; }, renderChromePane);

        // Footer
        const refreshFtrContrast = () => {
            renderContrastBox('vb-ftr-contrast', f.bg_color || '', f.text_color || (f.bg_color ? '#FFFFFF' : ''), (best) => {
                f.text_color = best;
                const el = document.getElementById('vb-f-tx');
                if (el) el.value = best;
                refreshFtrContrast();
                pushGlobal();
            });
        };
        refreshFtrContrast();
        document.getElementById('vb-f-vis')?.addEventListener('change', (e) => { f.visible = e.target.checked; pushGlobal(); });
        document.getElementById('vb-f-giant')?.addEventListener('change', (e) => { f.show_giant_brand = e.target.checked; pushGlobal(); });
        document.getElementById('vb-f-soc')?.addEventListener('change', (e) => { f.show_socials = e.target.checked; pushGlobal(); });
        document.getElementById('vb-f-bg')?.addEventListener('input', (e) => { f.bg_color = e.target.value; refreshFtrContrast(); pushGlobal(); });
        document.getElementById('vb-f-bg-clr')?.addEventListener('click', () => { f.bg_color = ''; refreshFtrContrast(); pushGlobal(); });
        document.getElementById('vb-f-tx')?.addEventListener('input', (e) => { f.text_color = e.target.value; refreshFtrContrast(); pushGlobal(); });
        document.getElementById('vb-f-tx-clr')?.addEventListener('click', () => { f.text_color = ''; refreshFtrContrast(); pushGlobal(); });
        document.getElementById('vb-f-c1t')?.addEventListener('input', (e) => { f.col1_title = e.target.value; pushGlobal(); });
        document.getElementById('vb-f-c2t')?.addEventListener('input', (e) => { f.col2_title = e.target.value; pushGlobal(); });
        document.getElementById('vb-f-c3t')?.addEventListener('input', (e) => { f.col3_title = e.target.value; pushGlobal(); });
        document.getElementById('vb-f-cpy')?.addEventListener('input', (e) => { f.copyright_text = e.target.value; pushGlobal(); });
        document.getElementById('vb-f-bot')?.addEventListener('input', (e) => { f.bottom_right = e.target.value; pushGlobal(); });

        bindLinksEditor('vb-f-c1-list', 'vb-f-c1-add', () => f.col1_links, (arr) => { f.col1_links = arr; }, renderChromePane);
        bindLinksEditor('vb-f-c2-list', 'vb-f-c2-add', () => f.col2_links, (arr) => { f.col2_links = arr; }, renderChromePane);

        // Coordonnées & Réseaux
        document.getElementById('vb-addr')?.addEventListener('input', (e) => { app.site.address = e.target.value; pushGlobal(); });
        document.getElementById('vb-hours')?.addEventListener('input', (e) => { app.site.hours = e.target.value; pushGlobal(); });
        document.getElementById('vb-phone')?.addEventListener('input', (e) => { app.site.phone = e.target.value; pushGlobal(); });
        document.getElementById('vb-maps')?.addEventListener('input', (e) => { app.site.mapsUrl = e.target.value; });
        document.getElementById('vb-grev')?.addEventListener('input', (e) => { app.site.googleReviewUrl = e.target.value; });
        document.getElementById('vb-ig')?.addEventListener('input', (e) => { app.site.instagram = e.target.value; pushGlobal(); });
        document.getElementById('vb-tt')?.addEventListener('input', (e) => { app.site.tiktok = e.target.value; pushGlobal(); });
        document.getElementById('vb-fb')?.addEventListener('input', (e) => { app.site.facebook = e.target.value; pushGlobal(); });
    }

    // =========================================================================
    // ONGLET 4 : HISTORIQUE DES SAUVEGARDES, RESTAURATION & CSS AVANCÉ
    // =========================================================================
    function renderPagePane() {
        const pane = document.getElementById('vb-pane-page');
        if (!pane) return;
        ensureGlobalsShape();
        const meta = getActivePageMeta();

        const snapsHtml = app.snapshots.length
            ? '<div class="vb-snap-list">' + app.snapshots.map((sn) =>
                '<div class="vb-snap-row">' +
                '<div class="vb-snap-meta"><div class="vb-snap-lbl">' + esc(sn.label) + '</div>' +
                '<div class="vb-snap-sub">' + esc(sn.at) + ' (' + (sn.count || 0) + ' blocs)</div></div>' +
                '<button type="button" class="vb-btn vb-btn-sm vb-snap-restore" data-sid="' + esc(sn.id) + '">Restaurer</button>' +
                '</div>'
            ).join('') + '</div>'
            : '<p style="margin:8px 0 0;font-size:12px;color:#78716C;">Un point de restauration est enregistré automatiquement à chaque publication.</p>';

        pane.innerHTML =
            '<div class="vb-group"><div class="vb-group-title">Points de restauration (Historique)</div>' +
            '<p style="margin:0 0 8px;font-size:12px;color:#57534E;line-height:1.45;">Revenez en arrière à tout moment. Les 10 dernières sauvegardes sont conservées automatiquement.</p>' +
            '<div style="display:flex;gap:6px;">' +
            '<input type="text" id="vb-snap-name" class="vb-input" placeholder="Nom (ex. Avant promo été)" />' +
            '<button type="button" id="vb-snap-create" class="vb-btn vb-btn-sm vb-btn-primary">Sauvegarder</button>' +
            '</div>' + snapsHtml + '</div>' +

            '<div class="vb-group"><div class="vb-group-title">Réinitialisations sécurisées</div>' +
            '<p style="margin:0 0 10px;font-size:12px;color:#57534E;line-height:1.45;">Page active : <strong>' + esc(meta.label || 'Accueil') + '</strong>. Vos produits WooCommerce et commandes ne sont jamais supprimés.</p>' +
            '<div style="display:flex;flex-direction:column;gap:8px;">' +
            '<button type="button" id="vb-reset-page-btn" class="vb-btn">Réinitialiser les blocs de cette page</button>' +
            '<button type="button" id="vb-reset-design-btn" class="vb-btn vb-btn-danger">Réinitialiser tout le design au thème d\'origine</button>' +
            '<a href="' + esc(BOOT.adminUrl || '#') + '" class="vb-btn vb-btn-ghost" target="_blank" rel="noopener">Ouvrir le Back-office Pizza Hub OS</a>' +
            '</div></div>' +

            '<div class="vb-group"><div class="vb-group-title">CSS personnalisé (facultatif)</div>' +
            '<textarea id="vb-custom-css" rows="6" class="vb-textarea" style="font-family:ui-monospace,Consolas,monospace;font-size:11.5px;" placeholder="/* Surcharge CSS avancée */">' + esc(app.globals.style?.custom_css || '') + '</textarea></div>';

        document.getElementById('vb-snap-create')?.addEventListener('click', function () {
            const inp = document.getElementById('vb-snap-name');
            const label = inp ? inp.value.trim() : '';
            this.disabled = true;
            api('/snapshot-create', 'POST', {
                pageKey: app.pageKey,
                site: app.site,
                globals: app.globals,
                blocks: app.blocks,
                label
            }).then((res) => {
                this.disabled = false;
                if (res && res.ok) {
                    app.snapshots = res.snapshots || [];
                    renderPagePane();
                    toast('Point de restauration enregistré.');
                } else {
                    toast('Impossible de créer la sauvegarde.', false);
                }
            }).catch(() => { this.disabled = false; toast('Erreur réseau.', false); });
        });

        pane.querySelectorAll('.vb-snap-restore').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (!confirm('Charger ce point de restauration dans l\'éditeur ? (Vous pourrez ensuite Publier ou Annuler)')) return;
                api('/snapshot-restore', 'POST', { snapshotId: btn.dataset.sid }).then((res) => {
                    if (res && res.ok && res.snap) {
                        pushUndo();
                        app.site = res.snap.site || app.site;
                        app.globals = res.snap.globals || app.globals;
                        ensureGlobalsShape();
                        if (Array.isArray(res.snap.blocks) && res.snap.blocks.length) {
                            app.blocks = res.snap.blocks;
                        }
                        app.selectedBlockId = null;
                        renderAllPanels();
                        pushGlobal();
                        reloadIframe();
                        toast('Sauvegarde restaurée en brouillon. Cliquez sur Publier pour la mettre en ligne.');
                    } else {
                        toast('Point de restauration introuvable.', false);
                    }
                });
            });
        });

        document.getElementById('vb-reset-page-btn')?.addEventListener('click', () => {
            if (!confirm('Réinitialiser les blocs personnalisés de cette page vers la mise en page d\'origine ?')) return;
            pushUndo();
            api('/reset-page', 'POST', { pageKey: app.pageKey }).then((res) => {
                if (res && res.ok) {
                    app.blocks = res.blocks || [];
                    app.selectedBlockId = null;
                    renderBlocksPane();
                    reloadIframe();
                    toast('Blocs réinitialisés sur le modèle d\'origine.');
                }
            });
        });

        document.getElementById('vb-reset-design-btn')?.addEventListener('click', () => {
            if (!confirm('Remettre toutes les couleurs, polices, tailles, Header et Footer sur les réglages propres du thème d\'origine ? Vos produits WooCommerce restent intacts.')) return;
            api('/reset-design', 'POST', {}).then((res) => {
                if (res && res.ok) {
                    toast('Design réinitialisé sur les valeurs propres du thème.');
                    loadPageState(app.pageKey);
                }
            });
        });

        document.getElementById('vb-custom-css')?.addEventListener('input', (e) => {
            app.globals.style.custom_css = e.target.value;
            pushGlobal();
        });
    }

    function renderAllPanels() {
        renderBlocksPane();
        renderThemePane();
        renderChromePane();
        renderPagePane();
    }

    // --- Événements Topbar (Undo, Redo, Brouillon, Publier, Changement de page) ---
    function triggerUndo() {
        if (!app.undoStack.length) return;
        app.redoStack.push(snapshot());
        applySnapshot(app.undoStack.pop());
        syncUndoButtons();
        toast('Modification annulée.');
    }
    function triggerRedo() {
        if (!app.redoStack.length) return;
        app.undoStack.push(snapshot());
        applySnapshot(app.redoStack.pop());
        syncUndoButtons();
        toast('Modification rétablie.');
    }

    undoBtn?.addEventListener('click', triggerUndo);
    redoBtn?.addEventListener('click', triggerRedo);

    document.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            if (e.shiftKey) triggerRedo();
            else triggerUndo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
            e.preventDefault();
            triggerRedo();
        }
    });

    document.getElementById('vb-draft-btn')?.addEventListener('click', function () {
        this.disabled = true;
        this.textContent = 'Enregistrement...';
        api('/save-draft', 'POST', {
            pageKey: app.pageKey,
            site: app.site,
            globals: app.globals,
            blocks: app.blocks
        }).then((res) => {
            this.disabled = false;
            this.textContent = 'Enregistrer brouillon';
            if (res && res.ok) toast('Brouillon enregistré à ' + (res.data?.saved_at || '') + '.');
            else toast('Erreur lors de l\'enregistrement du brouillon.', false);
        }).catch(() => {
            this.disabled = false;
            this.textContent = 'Enregistrer brouillon';
            toast('Erreur réseau.', false);
        });
    });

    document.getElementById('vb-publish-btn')?.addEventListener('click', function () {
        this.disabled = true;
        this.textContent = 'Publication...';
        const meta = getActivePageMeta();
        api('/publish', 'POST', {
            pageKey: app.pageKey,
            site: app.site,
            globals: app.globals,
            blocks: app.blocks,
            saveLayout: !!meta.blocksMode
        }).then((res) => {
            this.disabled = false;
            this.textContent = 'Publier';
            if (res && res.ok) {
                if (res.data && Array.isArray(res.data.snapshots)) {
                    app.snapshots = res.data.snapshots;
                    renderPagePane();
                }
                toast('Site publié, synchronisé et point de restauration enregistré.');
                reloadIframe();
            } else {
                toast('Erreur lors de la publication.', false);
            }
        }).catch(() => {
            this.disabled = false;
            this.textContent = 'Publier';
            toast('Erreur réseau.', false);
        });
    });

    pageSelect?.addEventListener('change', () => loadPageState(pageSelect.value));

    document.getElementById('vb-library-close')?.addEventListener('click', () => document.getElementById('vb-library-bg')?.classList.remove('is-open'));
    document.getElementById('vb-demo-close')?.addEventListener('click', () => document.getElementById('vb-demo-bg')?.classList.remove('is-open'));

    // =========================================================================
    // INSPECTEUR FLOTTANT A À Z (SURVOL / CLIC DROIT / CLIC DIRECT SUR LE CANVAS)
    // =========================================================================
    const popoverEl = document.getElementById('ph-vb-popover');
    const popTitleEl = document.getElementById('vb-pop-title');
    const popSubEl = document.getElementById('vb-pop-sub');
    const popBodyEl = document.getElementById('vb-pop-body');
    const popHandleEl = document.getElementById('vb-pop-drag-handle');

    function closePopover() {
        app.popover.open = false;
        app.popover.target = null;
        popoverEl?.classList.remove('is-open');
    }

    document.getElementById('vb-pop-close')?.addEventListener('click', closePopover);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && app.popover.open) closePopover();
    });

    // Déplacement libre (Drag) de l'inspecteur flottant par sa barre de titre
    (function initPopoverDrag() {
        if (!popHandleEl || !popoverEl) return;
        let dragging = false, offX = 0, offY = 0;
        popHandleEl.addEventListener('mousedown', (e) => {
            if (e.target.closest('button')) return;
            dragging = true;
            const r = popoverEl.getBoundingClientRect();
            offX = e.clientX - r.left;
            offY = e.clientY - r.top;
            e.preventDefault();
        });
        window.addEventListener('mousemove', (e) => {
            if (!dragging) return;
            const x = Math.max(8, Math.min(window.innerWidth - popoverEl.offsetWidth - 8, e.clientX - offX));
            const y = Math.max(60, Math.min(window.innerHeight - 60, e.clientY - offY));
            popoverEl.style.left = x + 'px';
            popoverEl.style.top = y + 'px';
        });
        window.addEventListener('mouseup', () => { dragging = false; });
    })();

    document.querySelectorAll('#vb-pop-tabs .vb-pop-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
            app.popover.tab = btn.dataset.ptab || 'element';
            renderPopoverBody();
        });
    });

    function positionPopoverNearTarget(target) {
        if (!popoverEl || !iframe) return;
        const ifr = iframe.getBoundingClientRect();
        const popW = 348;
        const popH = Math.min(540, window.innerHeight - 84);
        let anchorX = ifr.left + (target.pointer ? target.pointer.x : (target.rect ? target.rect.right : 40)) + 14;
        let anchorY = ifr.top + (target.pointer ? target.pointer.y : (target.rect ? target.rect.top : 40)) - 12;

        if (anchorX + popW > window.innerWidth - 12) {
            anchorX = ifr.left + (target.pointer ? target.pointer.x : (target.rect ? target.rect.left : 380)) - popW - 14;
        }
        anchorX = Math.max(12, Math.min(window.innerWidth - popW - 12, anchorX));
        anchorY = Math.max(64, Math.min(window.innerHeight - popH - 12, anchorY));
        popoverEl.style.left = Math.round(anchorX) + 'px';
        popoverEl.style.top = Math.round(anchorY) + 'px';
    }

    function openPopover(target) {
        if (!popoverEl || !target) return;
        app.popover.open = true;
        app.popover.target = target;
        app.popover.tab = 'element';

        if (target.blockId) {
            app.selectedBlockId = target.blockId;
            switchTab('blocks');
            renderBlocksPane();
        } else if (['announcement', 'header', 'header_brand', 'header_nav', 'header_cta', 'header_cart', 'footer', 'footer_col1', 'footer_col2', 'footer_bottom'].includes(target.kind)) {
            switchTab('chrome');
        } else if (target.kind === 'global_typo') {
            switchTab('theme');
        }

        if (popTitleEl) popTitleEl.textContent = target.fieldLabel || target.blockLabel || 'Modifier';
        if (popSubEl) popSubEl.textContent = target.blockLabel ? ('Section : ' + target.blockLabel) : 'Modification directe en temps réel';

        renderPopoverBody();
        popoverEl.classList.add('is-open');
        positionPopoverNearTarget(target);
    }

    function renderPopoverBody() {
        const t = app.popover.target;
        if (!t || !popBodyEl) return;
        ensureGlobalsShape();

        document.querySelectorAll('#vb-pop-tabs .vb-pop-tab').forEach((b) => {
            b.classList.toggle('is-active', b.dataset.ptab === app.popover.tab);
        });

        const blk = t.blockId ? app.blocks.find((b) => b.id === t.blockId) : null;
        if (blk) blk.style = Object.assign(defaultBlockStyle(), blk.style || {});
        const spec = blk ? app.registry[blk.type] : null;

        // ---------------------------------------------------------------------
        // TAB 1 : ÉLÉMENT (Contenu exact de l'élément survolé / cliqué)
        // ---------------------------------------------------------------------
        if (app.popover.tab === 'element') {
            if (blk && t.kind === 'field') {
                const key = t.fieldKey;
                const val = blk.content[key] !== undefined ? blk.content[key] : '';
                if (t.fieldType === 'image') {
                    const hasPos = spec && (spec.fields || []).some((f) => f.key === 'image_pos');
                    popBodyEl.innerHTML =
                        '<div class="vb-field"><label class="vb-label">' + esc(t.fieldLabel) + '</label>' +
                        '<div class="vb-img-field" style="margin-bottom:10px;">' +
                        '<div class="vb-img-thumb" style="width:64px;height:64px;">' + (val ? '<img src="' + esc(val) + '" alt="" />' : 'Aucune') + '</div>' +
                        '<div style="display:flex;flex-direction:column;gap:6px;flex:1;">' +
                        '<button type="button" id="vb-pop-img-wp" class="vb-btn vb-btn-sm vb-btn-primary">Médiathèque WordPress</button>' +
                        '<button type="button" id="vb-pop-img-demo" class="vb-btn vb-btn-sm">30 Photos métier incluses</button>' +
                        (val ? '<button type="button" id="vb-pop-img-clr" class="vb-btn vb-btn-sm vb-btn-danger">Retirer cette image</button>' : '') +
                        '</div></div></div>' +
                        (hasPos ? (
                            '<div class="vb-field"><label class="vb-label">Position de l\'image</label><select id="vb-pop-img-pos" class="vb-select">' +
                            '<option value="left"' + ((blk.content.image_pos || 'left') === 'left' ? ' selected' : '') + '>Image à gauche</option>' +
                            '<option value="right"' + (blk.content.image_pos === 'right' ? ' selected' : '') + '>Image à droite</option></select></div>'
                        ) : '') +
                        '<div class="vb-field"><label class="vb-label">URL directe (facultatif)</label><input type="url" id="vb-pop-img-url" class="vb-input" value="' + esc(val) + '" placeholder="https://..." /></div>';

                    document.getElementById('vb-pop-img-wp')?.addEventListener('click', () => pickMediaImage((url) => {
                        pushUndo(); blk.content[key] = url;
                        renderBlocksPane(); renderPopoverBody();
                        syncBlockToIframe(blk, 'replace');
                    }));
                    document.getElementById('vb-pop-img-demo')?.addEventListener('click', () => openDemoPhotoModal((url) => {
                        pushUndo(); blk.content[key] = url;
                        renderBlocksPane(); renderPopoverBody();
                        syncBlockToIframe(blk, 'replace');
                    }));
                    document.getElementById('vb-pop-img-clr')?.addEventListener('click', () => {
                        pushUndo(); blk.content[key] = '';
                        renderBlocksPane(); renderPopoverBody();
                        syncBlockToIframe(blk, 'replace');
                    });
                    document.getElementById('vb-pop-img-url')?.addEventListener('input', (e) => {
                        blk.content[key] = e.target.value.trim();
                        syncBlockToIframe(blk, 'replace');
                    });
                    document.getElementById('vb-pop-img-pos')?.addEventListener('change', (e) => {
                        pushUndo(); blk.content.image_pos = e.target.value;
                        renderBlocksPane(); syncBlockToIframe(blk, 'replace');
                    });
                    return;
                }

                if (t.fieldType === 'button') {
                    const urlKey = t.urlField || '';
                    const urlVal = urlKey ? (blk.content[urlKey] || '') : '';
                    popBodyEl.innerHTML =
                        '<div class="vb-field"><label class="vb-label">Texte du bouton</label><input type="text" id="vb-pop-txt" class="vb-input" value="' + esc(val) + '" /></div>' +
                        (urlKey ? (
                            '<div class="vb-field"><label class="vb-label">Lien de destination</label><input type="text" id="vb-pop-url" class="vb-input" value="' + esc(urlVal) + '" placeholder="/commander/" />' +
                            '<div class="vb-pop-quick-urls">' +
                            '<button type="button" class="vb-mini-btn vb-qurl" data-u="/commander/">/commander/</button>' +
                            '<button type="button" class="vb-mini-btn vb-qurl" data-u="/suivi-commande/">/suivi-commande/</button>' +
                            '<button type="button" class="vb-mini-btn vb-qurl" data-u="#best-sellers">#best-sellers</button>' +
                            '<button type="button" class="vb-mini-btn vb-qurl" data-u="#infos-acces">#infos-acces</button>' +
                            '</div></div>'
                        ) : '') +
                        '<div class="vb-field"><label class="vb-label">Couleur du bouton (bloc)</label><div class="vb-color-row"><input type="color" id="vb-pop-btn-acc" value="' + esc(blk.style.accent || '#FF4D1C') + '" /><button type="button" class="vb-mini-btn" id="vb-pop-btn-acc-clr">Auto thème</button></div></div>' +
                        rangeFieldHtml('vb-pop-btn-rad', 'Arrondi boutons du site', app.globals.style.btn_radius, 0, 50, 12, 'px') +
                        rangeFieldHtml('vb-pop-btn-fs', 'Taille texte boutons', app.globals.typography.btn_size, 12, 20, 15, 'px');

                    document.getElementById('vb-pop-txt')?.addEventListener('input', (e) => {
                        blk.content[key] = e.target.value;
                        postPreview({ type: 'VB_PATCH_FIELD', blockId: blk.id, fieldKey: key, value: e.target.value, fieldType: 'button' });
                        syncBlockToIframe(blk, 'replace');
                    });
                    document.getElementById('vb-pop-url')?.addEventListener('input', (e) => {
                        blk.content[urlKey] = e.target.value;
                        syncBlockToIframe(blk, 'replace');
                    });
                    popBodyEl.querySelectorAll('.vb-qurl').forEach((b) => {
                        b.addEventListener('click', () => {
                            blk.content[urlKey] = b.dataset.u;
                            const inp = document.getElementById('vb-pop-url');
                            if (inp) inp.value = b.dataset.u;
                            syncBlockToIframe(blk, 'replace');
                        });
                    });
                    document.getElementById('vb-pop-btn-acc')?.addEventListener('input', (e) => {
                        blk.style.accent = e.target.value;
                        postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style });
                    });
                    document.getElementById('vb-pop-btn-acc-clr')?.addEventListener('click', () => {
                        blk.style.accent = '';
                        postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style });
                    });
                    bindRangeField('vb-pop-btn-rad', 'px', (v) => { app.globals.style.btn_radius = String(v); pushGlobal(); }, () => { app.globals.style.btn_radius = ''; pushGlobal(); });
                    bindRangeField('vb-pop-btn-fs', 'px', (v) => { app.globals.typography.btn_size = String(v); pushGlobal(); }, () => { app.globals.typography.btn_size = ''; pushGlobal(); });
                    return;
                }

                // Champ Titre ou Texte
                const isTitle = t.fieldType === 'title';
                const localFontOpts = '<option value="">Auto (police du site)</option>' +
                    Object.entries(app.displayFonts).map(([k, l]) => '<option value="' + esc(k) + '"' + (blk.style.title_font === k ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
                popBodyEl.innerHTML =
                    '<div class="vb-field"><label class="vb-label">' + esc(t.fieldLabel) + '</label>' +
                    '<textarea id="vb-pop-txt" rows="' + (isTitle ? '2' : '4') + '" class="vb-textarea">' + esc(val) + '</textarea></div>' +
                    (isTitle ? (
                        '<div class="vb-field"><label class="vb-label">Police de ce titre (18 polices)</label><select id="vb-pop-lfont" class="vb-select">' + localFontOpts + '</select></div>' +
                        rangeFieldHtml('vb-pop-tsize', 'Taille du titre', blk.style.title_size, 20, 72, 34, 'px')
                    ) : rangeFieldHtml('vb-pop-bsize', 'Taille du texte', blk.style.body_size, 13, 22, 16, 'px')) +
                    '<div class="vb-row2" style="margin-top:6px;">' +
                    '<div class="vb-field"><label class="vb-label">Couleur du texte</label><div class="vb-color-row"><input type="color" id="vb-pop-txc" value="' + esc(blk.style.text || '#141416') + '" /><button type="button" class="vb-mini-btn" id="vb-pop-txc-clr">Auto</button></div></div>' +
                    '<div class="vb-field"><label class="vb-label">Alignement</label><select id="vb-pop-aln" class="vb-select">' +
                    '<option value="left"' + ((blk.style.align || 'left') === 'left' ? ' selected' : '') + '>Gauche</option>' +
                    '<option value="center"' + (blk.style.align === 'center' ? ' selected' : '') + '>Centré</option></select></div></div>' +
                    '<div id="vb-pop-contrast"></div>';

                const refPopContrast = () => {
                    renderContrastBox('vb-pop-contrast', blk.style.bg || '', blk.style.text || (blk.style.bg ? '#141416' : ''), (best) => {
                        blk.style.text = best;
                        const inp = document.getElementById('vb-pop-txc');
                        if (inp) inp.value = best;
                        refPopContrast();
                        postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style });
                    });
                };
                refPopContrast();

                document.getElementById('vb-pop-txt')?.addEventListener('input', (e) => {
                    blk.content[key] = e.target.value;
                    postPreview({ type: 'VB_PATCH_FIELD', blockId: blk.id, fieldKey: key, value: e.target.value, fieldType: t.fieldType });
                    // Synchroniser le champ dans la barre latérale si ouvert
                    const sideInp = document.querySelector('#vb-pane-blocks .vb-bf[data-key="' + key + '"]');
                    if (sideInp) sideInp.value = e.target.value;
                });
                document.getElementById('vb-pop-lfont')?.addEventListener('change', (e) => {
                    pushUndo(); blk.style.title_font = e.target.value;
                    postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style });
                });
                bindRangeField('vb-pop-tsize', 'px', (v) => { blk.style.title_size = String(v); postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style }); }, () => { blk.style.title_size = ''; postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style }); });
                bindRangeField('vb-pop-bsize', 'px', (v) => { blk.style.body_size = String(v); postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style }); }, () => { blk.style.body_size = ''; postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style }); });
                document.getElementById('vb-pop-txc')?.addEventListener('input', (e) => { blk.style.text = e.target.value; refPopContrast(); postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style }); });
                document.getElementById('vb-pop-txc-clr')?.addEventListener('click', () => { blk.style.text = ''; refPopContrast(); postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style }); });
                document.getElementById('vb-pop-aln')?.addEventListener('change', (e) => { blk.style.align = e.target.value; postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: blk.style }); });
                return;
            }

            if (blk && t.kind === 'wc_card') {
                const catOpts = '<option value="">Toutes les catégories</option>' + app.wcCategories.map((c) => '<option value="' + esc(c.slug) + '"' + (blk.content.category_slug === c.slug ? ' selected' : '') + '>' + esc(c.name) + ' (' + c.count + ')</option>').join('');
                popBodyEl.innerHTML =
                    '<p style="margin:0 0 10px;font-size:12px;color:#57534E;line-height:1.45;">Ces cartes produits sont reliées en direct à votre carte WooCommerce (prix, promos, variantes et panier).</p>' +
                    '<div class="vb-field"><label class="vb-label">Source des produits</label><select id="vb-pwc-src" class="vb-select">' +
                    [['bestsellers', 'Best-Sellers'], ['category', 'Une catégorie précise'], ['daily_special', 'Plats du jour'], ['formulas', 'Formules / Menus'], ['on_sale', 'Promotions'], ['all', 'Tous les plats']]
                        .map(([k, l]) => '<option value="' + k + '"' + (blk.content.source === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
                    '<div class="vb-field"><label class="vb-label">Catégorie WooCommerce</label><select id="vb-pwc-cat" class="vb-select">' + catOpts + '</select></div>' +
                    '<div class="vb-row2">' +
                    '<div class="vb-field"><label class="vb-label">Colonnes</label><select id="vb-pwc-col" class="vb-select">' +
                    ['2', '3', '4'].map((c) => '<option value="' + c + '"' + (String(blk.content.columns || 3) === c ? ' selected' : '') + '>' + c + ' colonnes</option>').join('') + '</select></div>' +
                    '<div class="vb-field"><label class="vb-label">Nombre max</label><input type="number" id="vb-pwc-lim" class="vb-input" min="2" max="24" value="' + esc(blk.content.limit || 6) + '" /></div></div>' +
                    '<div class="vb-field"><label class="vb-label">Présentation</label><select id="vb-pwc-lay" class="vb-select">' +
                    '<option value="grid"' + ((blk.content.layout || 'grid') === 'grid' ? ' selected' : '') + '>Grille visuelle</option>' +
                    '<option value="list"' + (blk.content.layout === 'list' ? ' selected' : '') + '>Liste horizontale</option></select></div>' +
                    '<a href="' + esc((BOOT.adminUrl || '').replace('pizza-hub-settings', 'pizza-hub-menu-studio')) + '" target="_blank" rel="noopener" class="vb-btn vb-btn-sm" style="width:100%;margin-top:6px;">Modifier les plats dans Studio Carte</a>';

                document.getElementById('vb-pwc-src')?.addEventListener('change', (e) => { blk.content.source = e.target.value; syncBlockToIframe(blk, 'replace'); renderBlocksPane(); });
                document.getElementById('vb-pwc-cat')?.addEventListener('change', (e) => { blk.content.category_slug = e.target.value; syncBlockToIframe(blk, 'replace'); renderBlocksPane(); });
                document.getElementById('vb-pwc-col')?.addEventListener('change', (e) => { blk.content.columns = Number(e.target.value); syncBlockToIframe(blk, 'replace'); renderBlocksPane(); });
                document.getElementById('vb-pwc-lim')?.addEventListener('input', (e) => { blk.content.limit = Number(e.target.value || 6); syncBlockToIframe(blk, 'replace'); renderBlocksPane(); });
                document.getElementById('vb-pwc-lay')?.addEventListener('change', (e) => { blk.content.layout = e.target.value; syncBlockToIframe(blk, 'replace'); renderBlocksPane(); });
                return;
            }

            if (blk && t.kind === 'block') {
                const topFields = (spec?.fields || []).slice(0, 5);
                popBodyEl.innerHTML = topFields.map((f) => {
                    const v = blk.content[f.key] !== undefined ? blk.content[f.key] : '';
                    if (f.type === 'image') {
                        return '<div class="vb-field"><label class="vb-label">' + esc(f.label) + '</label><div style="display:flex;gap:5px;"><button type="button" class="vb-btn vb-btn-sm vb-pblk-wp" data-k="' + esc(f.key) + '">Médiathèque</button><button type="button" class="vb-btn vb-btn-sm vb-pblk-demo" data-k="' + esc(f.key) + '">Photos métier</button></div></div>';
                    }
                    if (f.type === 'select') {
                        const opts = Object.entries(f.options || {}).map(([k, l]) => '<option value="' + esc(k) + '"' + (String(v) === String(k) ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
                        return '<div class="vb-field"><label class="vb-label">' + esc(f.label) + '</label><select class="vb-select vb-pblk-f" data-k="' + esc(f.key) + '">' + opts + '</select></div>';
                    }
                    if (f.type === 'textarea') {
                        return '<div class="vb-field"><label class="vb-label">' + esc(f.label) + '</label><textarea rows="2" class="vb-textarea vb-pblk-f" data-k="' + esc(f.key) + '">' + esc(v) + '</textarea></div>';
                    }
                    return '<div class="vb-field"><label class="vb-label">' + esc(f.label) + '</label><input type="' + (f.type === 'number' ? 'number' : 'text') + '" class="vb-input vb-pblk-f" data-k="' + esc(f.key) + '" value="' + esc(v) + '" /></div>';
                }).join('') +
                '<p style="margin:6px 0 0;font-size:11px;color:#78716C;">Cliquez sur l\'onglet <strong>Style &amp; Police</strong> ou <strong>Section &amp; Actions</strong> ci-dessus pour changer couleurs, polices, tailles et marges.</p>';

                popBodyEl.querySelectorAll('.vb-pblk-f').forEach((el) => {
                    el.addEventListener('input', () => {
                        blk.content[el.dataset.k] = el.type === 'number' ? Number(el.value || 1) : el.value;
                        syncBlockToIframe(blk, 'replace');
                    });
                });
                popBodyEl.querySelectorAll('.vb-pblk-wp').forEach((b) => b.addEventListener('click', () => pickMediaImage((url) => { pushUndo(); blk.content[b.dataset.k] = url; syncBlockToIframe(blk, 'replace'); renderBlocksPane(); })));
                popBodyEl.querySelectorAll('.vb-pblk-demo').forEach((b) => b.addEventListener('click', () => openDemoPhotoModal((url) => { pushUndo(); blk.content[b.dataset.k] = url; syncBlockToIframe(blk, 'replace'); renderBlocksPane(); })));
                return;
            }

            // Barre d'annonce
            if (t.kind === 'announcement') {
                const a = app.globals.announcement;
                popBodyEl.innerHTML =
                    '<label class="vb-toggle-row"><span>Barre d\'annonce active</span><input type="checkbox" id="vb-pa-on"' + (a.enabled ? ' checked' : '') + ' /></label>' +
                    '<div class="vb-field"><label class="vb-label">Message</label><input type="text" id="vb-pa-txt" class="vb-input" value="' + esc(a.text || '') + '" /></div>' +
                    '<div class="vb-row2">' +
                    '<div class="vb-field"><label class="vb-label">Texte lien</label><input type="text" id="vb-pa-ll" class="vb-input" value="' + esc(a.link_label || '') + '" /></div>' +
                    '<div class="vb-field"><label class="vb-label">URL lien</label><input type="text" id="vb-pa-lu" class="vb-input" value="' + esc(a.link_url || '/commander/') + '" /></div></div>' +
                    '<div class="vb-row2">' +
                    '<div class="vb-field"><label class="vb-label">Fond</label><div class="vb-color-row"><input type="color" id="vb-pa-bg" value="' + esc(a.bg_color || '#141416') + '" /></div></div>' +
                    '<div class="vb-field"><label class="vb-label">Texte</label><div class="vb-color-row"><input type="color" id="vb-pa-tx" value="' + esc(a.text_color || '#FFFFFF') + '" /></div></div></div>' +
                    '<div id="vb-pa-contrast"></div>' +
                    rangeFieldHtml('vb-pa-fs', 'Taille texte', a.font_size || 13, 11, 18, 13, 'px');

                const refC = () => renderContrastBox('vb-pa-contrast', a.bg_color || '#141416', a.text_color || '#FFFFFF', (best) => { a.text_color = best; document.getElementById('vb-pa-tx').value = best; refC(); pushGlobal(); });
                refC();
                document.getElementById('vb-pa-on')?.addEventListener('change', (e) => { a.enabled = e.target.checked; pushGlobal(); renderChromePane(); });
                document.getElementById('vb-pa-txt')?.addEventListener('input', (e) => { a.text = e.target.value; pushGlobal(); });
                document.getElementById('vb-pa-ll')?.addEventListener('input', (e) => { a.link_label = e.target.value; pushGlobal(); });
                document.getElementById('vb-pa-lu')?.addEventListener('input', (e) => { a.link_url = e.target.value; pushGlobal(); });
                document.getElementById('vb-pa-bg')?.addEventListener('input', (e) => { a.bg_color = e.target.value; refC(); pushGlobal(); });
                document.getElementById('vb-pa-tx')?.addEventListener('input', (e) => { a.text_color = e.target.value; refC(); pushGlobal(); });
                bindRangeField('vb-pa-fs', 'px', (v) => { a.font_size = v; pushGlobal(); }, () => { a.font_size = 13; pushGlobal(); });
                return;
            }

            // Header (Logo / Nav / CTA / Global)
            if (t.kind.indexOf('header') === 0) {
                const h = app.globals.header;
                popBodyEl.innerHTML =
                    '<div class="vb-field"><label class="vb-label">Nom du restaurant</label><input type="text" id="vb-ph-name" class="vb-input" value="' + esc(app.site.brandName || '') + '" /></div>' +
                    '<div class="vb-field"><div style="display:flex;gap:6px;"><button type="button" id="vb-ph-logo" class="vb-btn vb-btn-sm">Changer le logo</button>' +
                    (app.site.logoUrl ? '<button type="button" id="vb-ph-logo-clr" class="vb-btn vb-btn-sm vb-btn-danger">Retirer logo</button>' : '') + '</div></div>' +
                    '<div class="vb-row2">' +
                    '<div class="vb-field"><label class="vb-label">Disposition</label><select id="vb-ph-lay" class="vb-select">' +
                    '<option value="standard"' + ((h.layout || 'standard') === 'standard' ? ' selected' : '') + '>Standard</option>' +
                    '<option value="left"' + (h.layout === 'left' ? ' selected' : '') + '>À gauche</option>' +
                    '<option value="centered"' + (h.layout === 'centered' ? ' selected' : '') + '>Logo centré</option></select></div>' +
                    '<div class="vb-field"><label class="vb-label">Bordure / Verre</label><select id="vb-ph-shd" class="vb-select">' +
                    '<option value="border"' + ((h.shadow || 'border') === 'border' ? ' selected' : '') + '>Filet fin</option>' +
                    '<option value="soft"' + (h.shadow === 'soft' ? ' selected' : '') + '>Ombre douce</option>' +
                    '<option value="glass"' + (h.shadow === 'glass' ? ' selected' : '') + '>Verre</option>' +
                    '<option value="none"' + (h.shadow === 'none' ? ' selected' : '') + '>Aucune</option></select></div></div>' +
                    rangeFieldHtml('vb-ph-h', 'Hauteur Header', h.height, 56, 110, 74, 'px') +
                    rangeFieldHtml('vb-ph-lh', 'Hauteur Logo', h.logo_height, 24, 72, 40, 'px') +
                    rangeFieldHtml('vb-ph-ns', 'Taille liens menu', h.nav_size, 12, 19, 15, 'px') +
                    '<div class="vb-row2">' +
                    '<div class="vb-field"><label class="vb-label">Texte CTA</label><input type="text" id="vb-ph-cta" class="vb-input" value="' + esc(h.cta_label || 'Commander') + '" /></div>' +
                    '<div class="vb-field"><label class="vb-label">Fond CTA</label><div class="vb-color-row"><input type="color" id="vb-ph-ctabg" value="' + esc(h.cta_bg || '#FF4D1C') + '" /><button type="button" class="vb-mini-btn" id="vb-ph-ctabg-clr">Auto</button></div></div></div>' +
                    '<div class="vb-row2">' +
                    '<div class="vb-field"><label class="vb-label">Fond Header</label><div class="vb-color-row"><input type="color" id="vb-ph-bg" value="' + esc(h.bg_color || '#FFFFFF') + '" /><button type="button" class="vb-mini-btn" id="vb-ph-bg-clr">Auto</button></div></div>' +
                    '<div class="vb-field"><label class="vb-label">Texte Header</label><div class="vb-color-row"><input type="color" id="vb-ph-tx" value="' + esc(h.text_color || '#141416') + '" /><button type="button" class="vb-mini-btn" id="vb-ph-tx-clr">Auto</button></div></div></div>' +
                    '<div id="vb-ph-contrast"></div>';

                const refC = () => renderContrastBox('vb-ph-contrast', h.bg_color || '', h.text_color || (h.bg_color ? '#141416' : ''), (best) => { h.text_color = best; document.getElementById('vb-ph-tx').value = best; refC(); pushGlobal(); });
                refC();
                document.getElementById('vb-ph-name')?.addEventListener('input', (e) => { app.site.brandName = e.target.value; pushGlobal(); });
                document.getElementById('vb-ph-logo')?.addEventListener('click', () => pickMediaImage((url) => { pushUndo(); app.site.logoUrl = url; pushGlobal(); renderChromePane(); renderPopoverBody(); }));
                document.getElementById('vb-ph-logo-clr')?.addEventListener('click', () => { pushUndo(); app.site.logoUrl = ''; pushGlobal(); renderChromePane(); renderPopoverBody(); });
                document.getElementById('vb-ph-lay')?.addEventListener('change', (e) => { h.layout = e.target.value; pushGlobal(); renderChromePane(); });
                document.getElementById('vb-ph-shd')?.addEventListener('change', (e) => { h.shadow = e.target.value; pushGlobal(); renderChromePane(); });
                bindRangeField('vb-ph-h', 'px', (v) => { h.height = String(v); pushGlobal(); }, () => { h.height = ''; pushGlobal(); });
                bindRangeField('vb-ph-lh', 'px', (v) => { h.logo_height = String(v); pushGlobal(); }, () => { h.logo_height = ''; pushGlobal(); });
                bindRangeField('vb-ph-ns', 'px', (v) => { h.nav_size = String(v); pushGlobal(); }, () => { h.nav_size = ''; pushGlobal(); });
                document.getElementById('vb-ph-cta')?.addEventListener('input', (e) => { h.cta_label = e.target.value; pushGlobal(); });
                document.getElementById('vb-ph-ctabg')?.addEventListener('input', (e) => { h.cta_bg = e.target.value; pushGlobal(); });
                document.getElementById('vb-ph-ctabg-clr')?.addEventListener('click', () => { h.cta_bg = ''; pushGlobal(); });
                document.getElementById('vb-ph-bg')?.addEventListener('input', (e) => { h.bg_color = e.target.value; refC(); pushGlobal(); });
                document.getElementById('vb-ph-bg-clr')?.addEventListener('click', () => { h.bg_color = ''; refC(); pushGlobal(); });
                document.getElementById('vb-ph-tx')?.addEventListener('input', (e) => { h.text_color = e.target.value; refC(); pushGlobal(); });
                document.getElementById('vb-ph-tx-clr')?.addEventListener('click', () => { h.text_color = ''; refC(); pushGlobal(); });
                return;
            }

            // Footer
            if (t.kind.indexOf('footer') === 0) {
                const f = app.globals.footer;
                popBodyEl.innerHTML =
                    '<label class="vb-toggle-row"><span>Afficher le Footer</span><input type="checkbox" id="vb-pf-vis"' + (f.visible !== false ? ' checked' : '') + ' /></label>' +
                    '<label class="vb-toggle-row"><span>Nom géant bas de page</span><input type="checkbox" id="vb-pf-giant"' + (f.show_giant_brand !== false ? ' checked' : '') + ' /></label>' +
                    '<div class="vb-row2">' +
                    '<div class="vb-field"><label class="vb-label">Fond Footer</label><div class="vb-color-row"><input type="color" id="vb-pf-bg" value="' + esc(f.bg_color || '#141416') + '" /><button type="button" class="vb-mini-btn" id="vb-pf-bg-clr">Auto</button></div></div>' +
                    '<div class="vb-field"><label class="vb-label">Texte Footer</label><div class="vb-color-row"><input type="color" id="vb-pf-tx" value="' + esc(f.text_color || '#FFFFFF') + '" /><button type="button" class="vb-mini-btn" id="vb-pf-tx-clr">Auto</button></div></div></div>' +
                    '<div id="vb-pf-contrast"></div>' +
                    '<div class="vb-field"><label class="vb-label">Titre Colonne 1</label><input type="text" id="vb-pf-c1" class="vb-input" value="' + esc(f.col1_title || 'La Carte') + '" /></div>' +
                    '<div class="vb-field"><label class="vb-label">Titre Colonne 2</label><input type="text" id="vb-pf-c2" class="vb-input" value="' + esc(f.col2_title || 'Infos & Légal') + '" /></div>' +
                    '<div class="vb-field"><label class="vb-label">Copyright personnalisé</label><input type="text" id="vb-pf-cpy" class="vb-input" value="' + esc(f.copyright_text || '') + '" /></div>' +
                    '<div class="vb-field"><label class="vb-label">Mention droite</label><input type="text" id="vb-pf-bot" class="vb-input" value="' + esc(f.bottom_right || '') + '" /></div>';

                const refC = () => renderContrastBox('vb-pf-contrast', f.bg_color || '', f.text_color || (f.bg_color ? '#FFFFFF' : ''), (best) => { f.text_color = best; document.getElementById('vb-pf-tx').value = best; refC(); pushGlobal(); });
                refC();
                document.getElementById('vb-pf-vis')?.addEventListener('change', (e) => { f.visible = e.target.checked; pushGlobal(); renderChromePane(); });
                document.getElementById('vb-pf-giant')?.addEventListener('change', (e) => { f.show_giant_brand = e.target.checked; pushGlobal(); renderChromePane(); });
                document.getElementById('vb-pf-bg')?.addEventListener('input', (e) => { f.bg_color = e.target.value; refC(); pushGlobal(); });
                document.getElementById('vb-pf-bg-clr')?.addEventListener('click', () => { f.bg_color = ''; refC(); pushGlobal(); });
                document.getElementById('vb-pf-tx')?.addEventListener('input', (e) => { f.text_color = e.target.value; refC(); pushGlobal(); });
                document.getElementById('vb-pf-tx-clr')?.addEventListener('click', () => { f.text_color = ''; refC(); pushGlobal(); });
                document.getElementById('vb-pf-c1')?.addEventListener('input', (e) => { f.col1_title = e.target.value; pushGlobal(); });
                document.getElementById('vb-pf-c2')?.addEventListener('input', (e) => { f.col2_title = e.target.value; pushGlobal(); });
                document.getElementById('vb-pf-cpy')?.addEventListener('input', (e) => { f.copyright_text = e.target.value; pushGlobal(); });
                document.getElementById('vb-pf-bot')?.addEventListener('input', (e) => { f.bottom_right = e.target.value; pushGlobal(); });
                return;
            }

            // Fallback global (ex. page /commander/)
            app.popover.tab = 'style';
            document.querySelectorAll('#vb-pop-tabs .vb-pop-tab').forEach((b) => {
                b.classList.toggle('is-active', b.dataset.ptab === 'style');
            });
        }

        // ---------------------------------------------------------------------
        // TAB 2 : STYLE & POLICE (du bloc ou du site global)
        // ---------------------------------------------------------------------
        if (app.popover.tab === 'style') {
            if (blk) {
                const st = blk.style;
                const fOpts = '<option value="">Auto (police du site)</option>' +
                    Object.entries(app.displayFonts).map(([k, l]) => '<option value="' + esc(k) + '"' + (st.title_font === k ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
                popBodyEl.innerHTML =
                    '<div class="vb-row2" style="margin-bottom:8px;">' +
                    '<div class="vb-field"><label class="vb-label">Couleur fond</label><div class="vb-color-row"><input type="color" id="vb-ps-bg" value="' + esc(st.bg || '#FFFFFF') + '" /><button type="button" class="vb-mini-btn" id="vb-ps-bg-clr">Auto</button></div></div>' +
                    '<div class="vb-field"><label class="vb-label">Dégradé 2e coul.</label><div class="vb-color-row"><input type="color" id="vb-ps-bg2" value="' + esc(st.bg2 || '#F4F4F5') + '" /><button type="button" class="vb-mini-btn" id="vb-ps-bg2-clr">Off</button></div></div></div>' +
                    '<div class="vb-row2" style="margin-bottom:8px;">' +
                    '<div class="vb-field"><label class="vb-label">Couleur texte</label><div class="vb-color-row"><input type="color" id="vb-ps-tx" value="' + esc(st.text || '#141416') + '" /><button type="button" class="vb-mini-btn" id="vb-ps-tx-clr">Auto</button></div></div>' +
                    '<div class="vb-field"><label class="vb-label">Accent / Bouton</label><div class="vb-color-row"><input type="color" id="vb-ps-ac" value="' + esc(st.accent || '#FF4D1C') + '" /><button type="button" class="vb-mini-btn" id="vb-ps-ac-clr">Auto</button></div></div></div>' +
                    '<div id="vb-ps-contrast"></div>' +
                    '<div class="vb-field" style="margin-top:8px;"><label class="vb-label">Police locale des titres (18 polices)</label><select id="vb-ps-font" class="vb-select">' + fOpts + '</select></div>' +
                    rangeFieldHtml('vb-ps-ts', 'Taille titre du bloc', st.title_size, 20, 72, 34, 'px') +
                    rangeFieldHtml('vb-ps-bs', 'Taille texte du bloc', st.body_size, 13, 22, 16, 'px') +
                    '<div class="vb-field"><label class="vb-label">Alignement</label><select id="vb-ps-aln" class="vb-select">' +
                    '<option value="left"' + ((st.align || 'left') === 'left' ? ' selected' : '') + '>Gauche</option>' +
                    '<option value="center"' + (st.align === 'center' ? ' selected' : '') + '>Centré</option></select></div>';

                const applySt = () => postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: st });
                const refC = () => renderContrastBox('vb-ps-contrast', st.bg || '', st.text || (st.bg ? '#141416' : ''), (best) => { st.text = best; document.getElementById('vb-ps-tx').value = best; refC(); applySt(); });
                refC();
                document.getElementById('vb-ps-bg')?.addEventListener('input', (e) => { st.bg = e.target.value; refC(); applySt(); });
                document.getElementById('vb-ps-bg-clr')?.addEventListener('click', () => { st.bg = ''; st.bg2 = ''; refC(); applySt(); });
                document.getElementById('vb-ps-bg2')?.addEventListener('input', (e) => { if (!st.bg) st.bg = '#FFFFFF'; st.bg2 = e.target.value; applySt(); });
                document.getElementById('vb-ps-bg2-clr')?.addEventListener('click', () => { st.bg2 = ''; applySt(); });
                document.getElementById('vb-ps-tx')?.addEventListener('input', (e) => { st.text = e.target.value; refC(); applySt(); });
                document.getElementById('vb-ps-tx-clr')?.addEventListener('click', () => { st.text = ''; refC(); applySt(); });
                document.getElementById('vb-ps-ac')?.addEventListener('input', (e) => { st.accent = e.target.value; applySt(); });
                document.getElementById('vb-ps-ac-clr')?.addEventListener('click', () => { st.accent = ''; applySt(); });
                document.getElementById('vb-ps-font')?.addEventListener('change', (e) => { st.title_font = e.target.value; applySt(); });
                bindRangeField('vb-ps-ts', 'px', (v) => { st.title_size = String(v); applySt(); }, () => { st.title_size = ''; applySt(); });
                bindRangeField('vb-ps-bs', 'px', (v) => { st.body_size = String(v); applySt(); }, () => { st.body_size = ''; applySt(); });
                document.getElementById('vb-ps-aln')?.addEventListener('change', (e) => { st.align = e.target.value; applySt(); });
                return;
            }

            // Style & Typographie globale du site
            const tp = app.globals.typography;
            const st = app.globals.style;
            const dispOpts = Object.entries(app.displayFonts).map(([k, l]) => '<option value="' + esc(k) + '"' + (app.site.fontDisplay === k ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
            const bodyOpts = Object.entries(app.bodyFonts).map(([k, l]) => '<option value="' + esc(k) + '"' + (app.site.fontBody === k ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
            popBodyEl.innerHTML =
                '<div class="vb-field"><label class="vb-label">Police titres du site (18 polices)</label><select id="vb-pg-fd" class="vb-select">' + dispOpts + '</select></div>' +
                '<div class="vb-field"><label class="vb-label">Police texte du site</label><select id="vb-pg-fb" class="vb-select">' + bodyOpts + '</select></div>' +
                rangeFieldHtml('vb-pg-h1', 'Taille H1 Hero', tp.h1_size, 28, 76, 54, 'px') +
                rangeFieldHtml('vb-pg-h2', 'Taille H2 Sections', tp.h2_size, 20, 52, 34, 'px') +
                rangeFieldHtml('vb-pg-bd', 'Taille Texte courant', tp.body_size, 13, 21, 16, 'px') +
                rangeFieldHtml('vb-pg-rc', 'Arrondi des cartes', st.card_radius, 0, 40, 18, 'px') +
                rangeFieldHtml('vb-pg-rb', 'Arrondi des boutons', st.btn_radius, 0, 50, 12, 'px');

            document.getElementById('vb-pg-fd')?.addEventListener('change', (e) => { app.site.fontDisplay = e.target.value; pushGlobal(); renderThemePane(); });
            document.getElementById('vb-pg-fb')?.addEventListener('change', (e) => { app.site.fontBody = e.target.value; pushGlobal(); renderThemePane(); });
            bindRangeField('vb-pg-h1', 'px', (v) => { tp.h1_size = String(v); pushGlobal(); }, () => { tp.h1_size = ''; pushGlobal(); });
            bindRangeField('vb-pg-h2', 'px', (v) => { tp.h2_size = String(v); pushGlobal(); }, () => { tp.h2_size = ''; pushGlobal(); });
            bindRangeField('vb-pg-bd', 'px', (v) => { tp.body_size = String(v); pushGlobal(); }, () => { tp.body_size = ''; pushGlobal(); });
            bindRangeField('vb-pg-rc', 'px', (v) => { st.card_radius = String(v); pushGlobal(); }, () => { st.card_radius = ''; pushGlobal(); });
            bindRangeField('vb-pg-rb', 'px', (v) => { st.btn_radius = String(v); pushGlobal(); }, () => { st.btn_radius = ''; pushGlobal(); });
            return;
        }

        // ---------------------------------------------------------------------
        // TAB 3 : SECTION & ACTIONS (Marges, Appareils, Ordre, Dupliquer, Reset)
        // ---------------------------------------------------------------------
        if (blk) {
            const st = blk.style;
            const idx = app.blocks.findIndex((b) => b.id === blk.id);
            popBodyEl.innerHTML =
                rangeFieldHtml('vb-pa-pt', 'Marge haute (px)', st.padding_top, 0, 120, 52, 'px') +
                rangeFieldHtml('vb-pa-pb', 'Marge basse (px)', st.padding_bottom, 0, 120, 52, 'px') +
                '<div class="vb-field"><label class="vb-label">Bordure / Relief</label><select id="vb-pa-bdr" class="vb-select">' +
                '<option value="none"' + ((st.border_style || 'none') === 'none' ? ' selected' : '') + '>Aucune</option>' +
                '<option value="thin"' + (st.border_style === 'thin' ? ' selected' : '') + '>Filets fins</option>' +
                '<option value="shadow"' + (st.border_style === 'shadow' ? ' selected' : '') + '>Ombre douce</option></select></div>' +
                '<label class="vb-toggle-row"><span>Visible sur le site</span><input type="checkbox" id="vb-pa-vis"' + (blk.visible ? ' checked' : '') + ' /></label>' +
                '<label class="vb-toggle-row"><span>Masquer sur Ordinateur</span><input type="checkbox" id="vb-pa-hd"' + (st.hide_desktop ? ' checked' : '') + ' /></label>' +
                '<label class="vb-toggle-row"><span>Masquer sur Mobile</span><input type="checkbox" id="vb-pa-hm"' + (st.hide_mobile ? ' checked' : '') + ' /></label>' +
                '<div class="vb-pop-actions">' +
                '<button type="button" id="vb-pa-up" class="vb-btn vb-btn-sm">Monter</button>' +
                '<button type="button" id="vb-pa-dn" class="vb-btn vb-btn-sm">Descendre</button>' +
                '<button type="button" id="vb-pa-dup" class="vb-btn vb-btn-sm">Dupliquer</button>' +
                '<button type="button" id="vb-pa-add" class="vb-btn vb-btn-sm vb-btn-primary">+ Bloc après</button>' +
                '<button type="button" id="vb-pa-rst" class="vb-btn vb-btn-sm">Style Auto</button>' +
                '<button type="button" id="vb-pa-del" class="vb-btn vb-btn-sm vb-btn-danger">Supprimer</button>' +
                '</div>';

            const applySt = () => postPreview({ type: 'VB_PATCH_BLOCK_STYLE', blockId: blk.id, style: st });
            bindRangeField('vb-pa-pt', 'px', (v) => { st.padding_top = String(v); applySt(); }, () => { st.padding_top = ''; applySt(); });
            bindRangeField('vb-pa-pb', 'px', (v) => { st.padding_bottom = String(v); applySt(); }, () => { st.padding_bottom = ''; applySt(); });
            document.getElementById('vb-pa-bdr')?.addEventListener('change', (e) => { st.border_style = e.target.value; applySt(); });
            document.getElementById('vb-pa-vis')?.addEventListener('change', () => toggleBlockVisible(blk.id));
            document.getElementById('vb-pa-hd')?.addEventListener('change', (e) => { st.hide_desktop = e.target.checked; applySt(); renderBlocksPane(); });
            document.getElementById('vb-pa-hm')?.addEventListener('change', (e) => { st.hide_mobile = e.target.checked; applySt(); renderBlocksPane(); });
            document.getElementById('vb-pa-up')?.addEventListener('click', () => moveBlock(blk.id, -1));
            document.getElementById('vb-pa-dn')?.addEventListener('click', () => moveBlock(blk.id, 1));
            document.getElementById('vb-pa-dup')?.addEventListener('click', () => { duplicateBlock(blk.id); closePopover(); });
            document.getElementById('vb-pa-add')?.addEventListener('click', () => { closePopover(); openLibrary(idx >= 0 ? idx + 1 : null, 'blocks'); });
            document.getElementById('vb-pa-rst')?.addEventListener('click', () => {
                pushUndo();
                blk.style = defaultBlockStyle();
                applySt();
                renderBlocksPane();
                renderPopoverBody();
                toast('Style du bloc remis sur le thème actif.');
            });
            document.getElementById('vb-pa-del')?.addEventListener('click', () => { deleteBlock(blk.id); closePopover(); });
        } else {
            popBodyEl.innerHTML =
                '<div style="display:flex;flex-direction:column;gap:8px;">' +
                '<button type="button" id="vb-px-chrome" class="vb-btn">Ouvrir tous les réglages Header &amp; Footer</button>' +
                '<button type="button" id="vb-px-theme" class="vb-btn">Ouvrir Thèmes, Couleurs &amp; Polices</button>' +
                '<button type="button" id="vb-px-hist" class="vb-btn">Ouvrir Historique &amp; Restauration</button>' +
                '<button type="button" id="vb-px-undo" class="vb-btn vb-btn-ghost">Annuler la dernière modification</button>' +
                '</div>';
            document.getElementById('vb-px-chrome')?.addEventListener('click', () => { switchTab('chrome'); closePopover(); });
            document.getElementById('vb-px-theme')?.addEventListener('click', () => { switchTab('theme'); closePopover(); });
            document.getElementById('vb-px-hist')?.addEventListener('click', () => { switchTab('page'); closePopover(); });
            document.getElementById('vb-px-undo')?.addEventListener('click', () => { triggerUndo(); closePopover(); });
        }
    }

    // Messages reçus depuis l'iframe (survol, clic droit, édition inline, actions rapides)
    window.addEventListener('message', (e) => {
        if (e.origin !== ORIGIN || !e.data || typeof e.data !== 'object') return;
        const msg = e.data;
        if (msg.type === 'VB_PREVIEW_READY') {
            pushGlobal();
        } else if (msg.type === 'VB_CLOSE_POPOVER') {
            closePopover();
        } else if (msg.type === 'VB_OPEN_POPOVER' && msg.target) {
            openPopover(msg.target);
        } else if (msg.type === 'VB_INLINE_TEXT_UPDATE' && msg.blockId && msg.fieldKey) {
            const blk = app.blocks.find((b) => b.id === msg.blockId);
            if (blk) {
                blk.content[msg.fieldKey] = msg.value;
                const sideInp = document.querySelector('#vb-pane-blocks .vb-bf[data-key="' + msg.fieldKey + '"]');
                if (sideInp) sideInp.value = msg.value;
                if (app.popover.open && app.popover.target?.fieldKey === msg.fieldKey) {
                    const popInp = document.getElementById('vb-pop-txt');
                    if (popInp && document.activeElement !== popInp) popInp.value = msg.value;
                }
            }
        } else if (msg.type === 'VB_SELECT_FROM_CANVAS') {
            if (msg.target === 'block' && msg.blockId) {
                app.selectedBlockId = msg.blockId;
                switchTab('blocks');
                renderBlocksPane();
            } else if (msg.target === 'chrome') {
                switchTab('chrome');
            }
        } else if (msg.type === 'VB_CANVAS_ACTION') {
            if (msg.action === 'up') moveBlock(msg.blockId, -1);
            else if (msg.action === 'down') moveBlock(msg.blockId, 1);
            else if (msg.action === 'dup') duplicateBlock(msg.blockId);
            else if (msg.action === 'del') { deleteBlock(msg.blockId); closePopover(); }
            else if (msg.action === 'add-after') {
                const idx = app.blocks.findIndex((b) => b.id === msg.blockId);
                openLibrary(idx >= 0 ? idx + 1 : null, 'blocks');
            }
        }
    });

    // --- Initialisation ---
    function loadPageState(pageKey) {
        app.pageKey = pageKey;
        app.selectedBlockId = null;
        closePopover();
        api('/state?page=' + encodeURIComponent(pageKey), 'GET').then((res) => {
            if (!res || !res.state) {
                toast('Impossible de charger l\'état de l\'éditeur.', false);
                return;
            }
            app.site = res.state.site || {};
            app.globals = res.state.globals || {};
            ensureGlobalsShape();
            app.blocks = res.state.blocks || [];
            app.registry = res.registry || {};
            app.templates = res.templates || [];
            app.pages = res.pages || [];
            app.themes = res.themes || [];
            app.wcCategories = res.wcCategories || [];
            app.displayFonts = res.displayFonts || {};
            app.bodyFonts = res.bodyFonts || {};
            app.snapshots = res.snapshots || [];
            app.undoStack = [];
            app.redoStack = [];
            syncUndoButtons();

            if (pageSelect) {
                pageSelect.innerHTML = app.pages.map((p) =>
                    '<option value="' + esc(p.key) + '"' + (String(p.key) === String(app.pageKey) ? ' selected' : '') + '>' + esc(p.label) + '</option>'
                ).join('');
            }
            renderAllPanels();
            reloadIframe();
        });
    }

    loadPageState(app.pageKey);
})();
