<?php
/**
 * Visite guidée interactive de première utilisation — Pizza Hub OS.
 * Découpe nette (spotlight sans flou) positionnée dynamiquement sur chaque élément du menu.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

add_action( 'wp_ajax_pizza_hub_complete_tour', 'pizza_hub_ajax_complete_tour' );
function pizza_hub_ajax_complete_tour() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    $uid = get_current_user_id();
    if ( $uid > 0 ) {
        update_user_meta( $uid, 'pizza_hub_welcome_tour_done', '1' );
    }
    wp_send_json_success( array( 'saved' => true ) );
}

function pizza_hub_render_welcome_tour_overlay( $ajax_nonce ) {
    $uid       = get_current_user_id();
    $tour_done = ( $uid > 0 ) ? ( '1' === (string) get_user_meta( $uid, 'pizza_hub_welcome_tour_done', true ) ) : false;

    $steps = array(
        array(
            'target' => '',
            'title'  => 'Bienvenue dans Pizza Hub OS',
            'body'   => 'En une minute, cette visite vous montre l\'emplacement de chaque outil : votre carte, vos ruptures, votre borne tactile, votre caisse POS, votre site vitrine et votre clôture du soir. Vous pouvez relancer cette visite à tout moment depuis la barre haute.',
            'tip'    => 'Tout est pensé pour fonctionner au quotidien sans jamais avoir à fouiller dans les menus techniques de WordPress.',
            'url'    => '',
            'cta'    => '',
        ),
        array(
            'target' => 'dashboard',
            'title'  => 'Tableau de bord : votre poste de pilotage',
            'body'   => 'C\'est votre écran d\'accueil chaque matin. Il affiche la mise en route en 5 points, la santé de vos équipements, votre chiffre d\'affaires du jour et les 3 modes de service en un clic (Calme, Coup de Feu Midi, Mode Rush).',
            'tip'    => 'Lorsque la salle se remplit, activez le Mode Rush en un clic pour allonger automatiquement le délai affiché aux clients.',
            'url'    => admin_url( 'admin.php?page=pizza-hub-os&tab=dashboard' ),
            'cta'    => 'Aller au Tableau de bord',
        ),
        array(
            'target' => 'apps',
            'title'  => 'Mes Écrans : Borne, Caisse POS, Cuisine KDS et TV',
            'body'   => 'Retrouvez ici tous les liens directs pour lancer vos terminaux sur PC, tablette ou télévision : Borne tactile, Caisse POS, Cuisine KDS 2.0, Écran Retrait, TV Menu Board 4K et Écran Livreur, ainsi que le générateur de chevalets QR Tables A4.',
            'tip'    => 'Sur une tablette, scannez le QR code affiché sur la carte de l\'écran pour l\'ouvrir sans recopier d\'adresse.',
            'url'    => admin_url( 'admin.php?page=pizza-hub-os&tab=apps' ),
            'cta'    => 'Ouvrir Mes Écrans',
        ),
        array(
            'target' => 'menu_editor',
            'title'  => 'Éditeur Rapide Carte : prix, photos, horaires et upsell',
            'body'   => 'Ajoutez un plat avec sa photo sans ouvrir WooCommerce, modifiez vos prix et Best-Sellers dans un tableau unique, chargez un pack métier prêt à l\'emploi (CSV), programmez vos catégories par tranche horaire (Dayparting) et choisissez vos suggestions avant paiement.',
            'tip'    => 'Chaque enregistrement se synchronise automatiquement sur le site vitrine, la borne tactile et la caisse.',
            'url'    => admin_url( 'admin.php?page=pizza-hub-os&tab=menu_editor' ),
            'cta'    => 'Ouvrir Ma Carte',
        ),
        array(
            'target' => 'mode86',
            'title'  => 'Ruptures de stock : couper un plat en plein rush',
            'body'   => 'Un ingrédient ou un dessert vient de tomber à zéro ? Basculez son interrupteur ici : le plat est masqué en moins de 2 secondes sur la borne tactile, le site web et la caisse POS.',
            'tip'    => 'En fin de soirée, le bouton « Tout remettre en stock » réactive toute votre carte pour le lendemain.',
            'url'    => admin_url( 'admin.php?page=pizza-hub-os&tab=mode86' ),
            'cta'    => 'Ouvrir Ruptures de stock',
        ),
        array(
            'target' => 'studio_kiosk',
            'title'  => 'Studio Borne & Design de votre Site Vitrine',
            'body'   => 'Dans Studio Borne, choisissez parmi 10 architectures professionnelles pour votre borne tactile avec aperçu en direct. Dans Design & Modules et Mon Site Web, personnalisez votre logo, vos couleurs, vos textes d\'accueil et votre ambiance vitrine.',
            'tip'    => 'Depuis votre site vitrine connecté en administrateur, une barre flottante en bas à gauche vous ramène en un clic dans ces réglages.',
            'url'    => admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=kiosk' ),
            'cta'    => 'Ouvrir le Studio Borne',
        ),
        array(
            'target' => 'adv_btn',
            'title'  => 'Clôture de caisse & Outils avancés',
            'body'   => 'Le bouton « Tous les outils avancés » déplie les modules de gestion complète : Clôture guidée en 2 minutes (comptage tiroir espèces et export Z CSV), Fidélité clients, Codes Promos, Fiches Recettes & Stocks, Livreurs et Site Vitrine.',
            'tip'    => 'Vous pouvez aussi utiliser la barre de recherche juste au-dessus pour retrouver instantanément n\'importe quel outil.',
            'url'    => admin_url( 'admin.php?page=pizza-hub-os&tab=cash' ),
            'cta'    => 'Voir la Clôture de caisse',
        ),
        array(
            'target' => 'training',
            'title'  => 'Réglages, Diagnostic & Formation Équipe (A à Z)',
            'body'   => 'Dans Réglages, lancez le diagnostic complet en un clic pour vérifier votre licence, vos pages /commander/ et votre carte. Enfin, l\'onglet Formation Équipe regroupe tous les cours interactifs, fiches mémos imprimables et quiz pour former vos caissiers et cuisiniers de A à Z.',
            'tip'    => 'Vous êtes prêt. Cliquez sur Terminer pour commencer à utiliser Pizza Hub OS.',
            'url'    => admin_url( 'admin.php?page=pizza-hub-os&tab=training' ),
            'cta'    => 'Ouvrir la Formation',
        ),
    );
    ?>
    <style>
        #ph-tour-scrim {
            position: fixed;
            inset: 0;
            background: rgba(28, 25, 23, 0.34);
            z-index: 100040;
            display: none;
        }
        #ph-tour-scrim.is-open { display: block; }

        #ph-tour-ring {
            position: fixed;
            z-index: 100045;
            display: none;
            pointer-events: none;
            border-radius: 12px;
            background: transparent;
            border: 2.5px solid #1C1917;
            box-shadow: 0 0 0 4px #FFFFFF, 0 0 0 9999px rgba(28, 25, 23, 0.34);
            transition: top 220ms cubic-bezier(0.22, 1, 0.36, 1),
                        left 220ms cubic-bezier(0.22, 1, 0.36, 1),
                        width 220ms cubic-bezier(0.22, 1, 0.36, 1),
                        height 220ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        #ph-tour-ring.is-open { display: block; }

        #ph-tour-card {
            position: fixed;
            z-index: 100055;
            display: none;
            width: 440px;
            max-width: calc(100vw - 28px);
            background: #FFFFFF;
            border: 1px solid rgba(28, 25, 23, 0.14);
            border-radius: 16px;
            box-shadow: 0 20px 50px rgba(28, 25, 23, 0.22);
            padding: 20px 22px;
            font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
            color: #1C1917;
            transition: top 220ms cubic-bezier(0.22, 1, 0.36, 1),
                        left 220ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        #ph-tour-card.is-open { display: block; }
        .ph-tour-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
        .ph-tour-step-lbl { font-size: 12px; font-weight: 700; color: #57534E; font-variant-numeric: tabular-nums; }
        .ph-tour-bar { height: 5px; background: #ECECEF; border-radius: 99px; overflow: hidden; margin-bottom: 14px; }
        .ph-tour-bar-fill { height: 100%; background: #1C1917; width: 12%; transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1); }
        .ph-tour-title { margin: 0 0 8px; font-size: 18px; font-weight: 800; letter-spacing: -0.02em; color: #1C1917; line-height: 1.25; }
        .ph-tour-body { margin: 0 0 10px; font-size: 13px; color: #44403C; line-height: 1.55; }
        .ph-tour-tip { padding: 9px 12px; border-radius: 10px; background: #F7F7F8; border: 1px solid rgba(28, 25, 23, 0.08); font-size: 12px; color: #57534E; margin-bottom: 16px; line-height: 1.45; }
        .ph-tour-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding-top: 12px; border-top: 1px solid rgba(28, 25, 23, 0.08); }
    </style>

    <div id="ph-tour-scrim" aria-hidden="true"></div>
    <div id="ph-tour-ring" aria-hidden="true"></div>
    <div id="ph-tour-card" role="dialog" aria-modal="true" aria-labelledby="ph-tour-title">
        <div class="ph-tour-top">
            <span id="ph-tour-step-lbl" class="ph-tour-step-lbl">Étape 1 sur 8</span>
            <button type="button" id="ph-tour-skip" class="ph-btn" style="padding:5px 10px;font-size:11.5px;background:#F4F4F5;color:#57534E;">Passer la visite</button>
        </div>
        <div class="ph-tour-bar"><div id="ph-tour-bar-fill" class="ph-tour-bar-fill"></div></div>
        <h2 id="ph-tour-title" class="ph-tour-title"></h2>
        <p id="ph-tour-body" class="ph-tour-body"></p>
        <div id="ph-tour-tip" class="ph-tour-tip"></div>
        <div class="ph-tour-foot">
            <div style="display:flex;gap:8px;align-items:center;">
                <button type="button" id="ph-tour-prev" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);">Précédent</button>
                <a id="ph-tour-go" href="#" class="ph-btn" style="display:none;background:#FFFFFF;color:#1C1917;border-color:rgba(28,25,23,0.18);text-decoration:none;">Ouvrir</a>
            </div>
            <button type="button" id="ph-tour-next" class="ph-btn" style="background:#1C1917;color:#FFFFFF;padding:9px 18px;">Suivant</button>
        </div>
    </div>

    <script>
    (function(){
        const STEPS = <?php echo wp_json_encode( $steps ); ?>;
        const ALREADY_DONE = <?php echo $tour_done ? 'true' : 'false'; ?>;
        const AJAX_URL = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
        const NONCE = "<?php echo esc_js( $ajax_nonce ); ?>";

        const scrim = document.getElementById('ph-tour-scrim');
        const ring = document.getElementById('ph-tour-ring');
        const card = document.getElementById('ph-tour-card');
        const lbl = document.getElementById('ph-tour-step-lbl');
        const fill = document.getElementById('ph-tour-bar-fill');
        const titleEl = document.getElementById('ph-tour-title');
        const bodyEl = document.getElementById('ph-tour-body');
        const tipEl = document.getElementById('ph-tour-tip');
        const prevBtn = document.getElementById('ph-tour-prev');
        const nextBtn = document.getElementById('ph-tour-next');
        const skipBtn = document.getElementById('ph-tour-skip');
        const goLink = document.getElementById('ph-tour-go');
        const launchBtn = document.getElementById('ph-tour-launch-btn');
        if (!card || !ring || !scrim) return;

        let idx = 0;
        let isOpen = false;

        function findTargetEl(key) {
            if (!key) return null;
            if (key === 'adv_btn') return document.getElementById('ph-sb-toggle-adv');
            if (key === 'studio_kiosk') return document.querySelector('.ph-sb-link[href*="subtab=kiosk"]');
            return document.querySelector('.ph-sb-link[href*="tab=' + key + '"]');
        }

        function positionPopover() {
            if (!isOpen) return;
            const st = STEPS[idx] || STEPS[0];
            const tEl = findTargetEl(st.target);
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const cardW = Math.min(440, vw - 28);
            const cardH = card.offsetHeight || 290;

            if (tEl && tEl.offsetParent !== null) {
                const r = tEl.getBoundingClientRect();
                const pad = 4;
                // Découpe nette : le ring porte l'ombre autour, donc on masque le scrim plein écran
                scrim.classList.remove('is-open');
                ring.classList.add('is-open');
                ring.style.top = Math.max(4, r.top - pad) + 'px';
                ring.style.left = Math.max(4, r.left - pad) + 'px';
                ring.style.width = (r.width + pad * 2) + 'px';
                ring.style.height = (r.height + pad * 2) + 'px';

                // Place la carte juste à droite de la barre latérale (sans jamais recouvrir l'élément)
                let left = r.right + 20;
                let top = r.top - 16;
                if (left + cardW > vw - 16) {
                    left = Math.max(14, Math.round((vw - cardW) / 2));
                    top = Math.min(vh - cardH - 16, r.bottom + 18);
                }
                top = Math.max(46, Math.min(vh - cardH - 16, top));
                card.style.left = left + 'px';
                card.style.top = top + 'px';
            } else {
                // Étape d'accueil sans cible précise : centré proprement, sans aucun flou
                ring.classList.remove('is-open');
                scrim.classList.add('is-open');
                card.style.left = Math.max(14, Math.round((vw - cardW) / 2)) + 'px';
                card.style.top = Math.max(46, Math.round((vh - cardH) / 2)) + 'px';
            }
        }

        function renderStep() {
            const st = STEPS[idx] || STEPS[0];
            lbl.textContent = 'Étape ' + (idx + 1) + ' sur ' + STEPS.length;
            fill.style.width = Math.round(((idx + 1) / STEPS.length) * 100) + '%';
            titleEl.textContent = st.title;
            bodyEl.textContent = st.body;
            tipEl.textContent = st.tip;
            prevBtn.style.visibility = idx === 0 ? 'hidden' : 'visible';
            nextBtn.textContent = idx === STEPS.length - 1 ? 'Terminer la visite' : 'Suivant';
            if (st.url) {
                goLink.style.display = 'inline-flex';
                goLink.href = st.url;
                goLink.textContent = st.cta || 'Ouvrir';
            } else {
                goLink.style.display = 'none';
            }
            const tEl = findTargetEl(st.target);
            if (tEl) {
                try { tEl.scrollIntoView({ block: 'nearest', behavior: 'instant' }); } catch (_) {}
            }
            requestAnimationFrame(positionPopover);
        }

        function markCompleted() {
            try { localStorage.setItem('ph_welcome_tour_done_v1', '1'); } catch (_) {}
            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({ action: 'pizza_hub_complete_tour', nonce: NONCE })
            }).catch(() => {});
        }

        function openTour() {
            idx = 0;
            isOpen = true;
            card.classList.add('is-open');
            renderStep();
        }

        function closeTour() {
            isOpen = false;
            card.classList.remove('is-open');
            ring.classList.remove('is-open');
            scrim.classList.remove('is-open');
            markCompleted();
        }

        prevBtn.addEventListener('click', () => { if (idx > 0) { idx--; renderStep(); } });
        nextBtn.addEventListener('click', () => {
            if (idx < STEPS.length - 1) { idx++; renderStep(); }
            else closeTour();
        });
        skipBtn.addEventListener('click', closeTour);
        scrim.addEventListener('click', closeTour);
        goLink.addEventListener('click', markCompleted);
        if (launchBtn) launchBtn.addEventListener('click', openTour);
        window.addEventListener('resize', positionPopover);
        window.addEventListener('scroll', positionPopover, true);
        document.addEventListener('keydown', (e) => {
            if (isOpen && e.key === 'Escape') closeTour();
        });
        window.phStartWelcomeTour = openTour;

        let localDone = false;
        try { localDone = localStorage.getItem('ph_welcome_tour_done_v1') === '1'; } catch (_) {}
        if (!ALREADY_DONE && !localDone) {
            setTimeout(openTour, 350);
        }
    })();
    </script>
    <?php
}
