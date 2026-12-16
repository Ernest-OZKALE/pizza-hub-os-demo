<?php
/**
 * Pizza Hub OS v10.1 — Onglet natif « Guides & Prise en main » dans l'extension WordPress.
 * Explication claire bouton par bouton de Contrôle Total & Modules, guides dédiés par application,
 * fiche réflexe imprimable et diagnostic d'installation (licence, serveur, API REST WooCommerce).
 * 100 % Marque Blanche côté restaurateur (zéro lien commercial SaaS).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_render_guides_tab( $node_url, $hardware ) {
    $tenant_id   = sanitize_key( (string) ( $hardware['tenant_id'] ?? 'default' ) ) ?: 'default';
    $license_key = sanitize_text_field( (string) ( $hardware['license_key'] ?? '' ) );
    $base_node   = rtrim( (string) $node_url, '/' );

    $active_app = sanitize_key( (string) ( $_GET['guide_app'] ?? 'general' ) );
    $valid_apps = array( 'general', 'web', 'kiosk', 'pos', 'kds', 'tv_table', 'diagnostic' );
    if ( ! in_array( $active_app, $valid_apps, true ) ) {
        $active_app = 'general';
    }

    $kiosk_url = $base_node ? $base_node . '/kiosk.html?tenant=' . rawurlencode( $tenant_id ) . '&autoprint=1' : '';
    $pos_url   = $base_node ? $base_node . '/pos.html?tenant=' . rawurlencode( $tenant_id ) : '';
    $kds_url   = $base_node ? $base_node . '/kitchen.kds2.html?tenant=' . rawurlencode( $tenant_id ) : '';
    $tv_url    = $base_node ? $base_node . '/tv-menu.html?tenant=' . rawurlencode( $tenant_id ) : '';
    $app_url   = $base_node ? $base_node . '/app.html?tenant=' . rawurlencode( $tenant_id ) . '&table=1' : '';

    $tabs = array(
        'general'    => 'Vue d\'ensemble & Boutons',
        'web'        => 'Site Web & Carte',
        'kiosk'      => 'Borne Tactile',
        'pos'        => 'Caisse POS Pro',
        'kds'        => 'Cuisine KDS',
        'tv_table'   => 'TV 4K & Table QR',
        'diagnostic' => 'Diagnostic Installation',
    );

    // Diagnostic serveur léger (uniquement sur l'onglet diagnostic pour zéro ralentissement ailleurs)
    $diag_health = null;
    $diag_ms     = null;
    $diag_ok     = false;
    if ( 'diagnostic' === $active_app && '' !== $base_node ) {
        $t0   = microtime( true );
        $resp = wp_remote_get( $base_node . '/api/tenant/health?tenant=' . rawurlencode( $tenant_id ), array(
            'headers'   => array(
                'x-license-key' => $license_key,
                'x-tenant-id'   => $tenant_id,
            ),
            'timeout'   => 3,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        ) );
        $diag_ms = (int) round( ( microtime( true ) - $t0 ) * 1000 );
        if ( ! is_wp_error( $resp ) && 200 === wp_remote_retrieve_response_code( $resp ) ) {
            $diag_health = json_decode( wp_remote_retrieve_body( $resp ), true );
            $diag_ok     = is_array( $diag_health );
        }
    }
    ?>
    <style>
        .ph-g-wrap {
            --g-cream: #F7F7F8;
            --g-sand: #F4F4F5;
            --g-surface: #FFFFFF;
            --g-ink: #1C1917;
            --g-secondary: #57534E;
            --g-muted: #78716C;
            --g-border: rgba(28, 25, 23, 0.1);
            --g-accent: #B91C1C;
            --g-ease: cubic-bezier(0.23, 1, 0.32, 1);
            color: var(--g-ink);
            max-width: 1080px;
        }
        .ph-g-nav {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
            margin-bottom: 20px;
        }
        .ph-g-pill {
            display: inline-flex;
            align-items: center;
            padding: 9px 14px;
            border-radius: 10px;
            border: 1px solid var(--g-border);
            background: var(--g-surface);
            color: var(--g-secondary);
            font-weight: 500;
            font-size: 13px;
            text-decoration: none;
            transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease, transform 120ms var(--g-ease);
        }
        .ph-g-pill:hover {
            background: var(--g-sand);
            color: var(--g-ink);
            border-color: rgba(28, 25, 23, 0.2);
        }
        .ph-g-pill:active { transform: scale(0.97); }
        .ph-g-pill.is-active {
            background: var(--g-ink);
            color: #FFFFFF;
            border-color: var(--g-ink);
        }
        .ph-g-card {
            background: var(--g-surface);
            border: 1px solid var(--g-border);
            border-radius: 14px;
            padding: 24px 26px;
            margin-bottom: 18px;
        }
        .ph-g-card h2 {
            margin: 0 0 8px;
            font-size: 20px;
            font-weight: 600;
            letter-spacing: -0.02em;
            color: var(--g-ink);
        }
        .ph-g-card h3 {
            margin: 20px 0 10px;
            font-size: 15px;
            font-weight: 600;
            color: var(--g-ink);
        }
        .ph-g-lead {
            color: var(--g-secondary);
            font-size: 13.5px;
            line-height: 1.6;
            margin: 0 0 16px;
            max-width: 72ch;
        }
        .ph-g-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
            gap: 12px;
            margin-top: 12px;
        }
        .ph-g-box {
            background: var(--g-cream);
            border: 1px solid var(--g-border);
            border-radius: 12px;
            padding: 15px;
            font-size: 13px;
            line-height: 1.55;
            color: var(--g-secondary);
        }
        .ph-g-box strong {
            display: block;
            font-size: 13.5px;
            font-weight: 600;
            margin-bottom: 5px;
            color: var(--g-ink);
        }
        .ph-g-rows {
            border: 1px solid var(--g-border);
            border-radius: 12px;
            overflow: hidden;
            background: var(--g-surface);
        }
        .ph-g-row {
            display: grid;
            grid-template-columns: minmax(210px, 280px) 1fr auto;
            gap: 14px;
            align-items: start;
            padding: 15px 18px;
            border-bottom: 1px solid var(--g-border);
            font-size: 13px;
            line-height: 1.55;
            color: var(--g-secondary);
        }
        .ph-g-row:last-child { border-bottom: none; }
        @media (max-width: 820px) {
            .ph-g-row { grid-template-columns: 1fr; }
        }
        .ph-g-row-title {
            display: flex;
            align-items: center;
            gap: 10px;
            font-weight: 600;
            color: var(--g-ink);
        }
        .ph-g-num {
            width: 24px;
            height: 24px;
            border-radius: 7px;
            background: var(--g-sand);
            color: var(--g-ink);
            font-size: 12px;
            font-weight: 600;
            font-variant-numeric: tabular-nums;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }
        .ph-g-step {
            background: var(--g-cream);
            border: 1px solid var(--g-border);
            border-radius: 12px;
            padding: 14px 16px;
            margin-bottom: 10px;
            font-size: 13px;
            line-height: 1.6;
            color: var(--g-secondary);
        }
        .ph-g-step strong {
            color: var(--g-ink);
            font-weight: 600;
            display: block;
            margin-bottom: 4px;
        }
        .ph-g-urlbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            flex-wrap: wrap;
            background: var(--g-sand);
            border: 1px solid var(--g-border);
            border-radius: 10px;
            padding: 10px 14px;
            margin: 10px 0 16px;
        }
        .ph-g-code {
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 12px;
            color: var(--g-ink);
            word-break: break-all;
        }
        .ph-g-btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 7px 13px;
            border-radius: 8px;
            border: 1px solid rgba(28, 25, 23, 0.18);
            background: var(--g-surface);
            color: var(--g-ink);
            font-size: 12px;
            font-weight: 500;
            text-decoration: none;
            cursor: pointer;
            transition: background-color 150ms ease, transform 120ms var(--g-ease);
        }
        .ph-g-btn:hover { background: var(--g-cream); color: var(--g-ink); }
        .ph-g-btn:active { transform: scale(0.97); }
        .ph-g-btn-ink {
            background: var(--g-ink);
            color: #FFFFFF;
            border-color: var(--g-ink);
        }
        .ph-g-btn-ink:hover { background: #292524; color: #FFFFFF; }
        .ph-g-status {
            display: inline-flex;
            align-items: center;
            padding: 3px 9px;
            border-radius: 999px;
            font-size: 11.5px;
            font-weight: 500;
            font-variant-numeric: tabular-nums;
        }
        .ph-g-ok { background: #ECFDF5; color: #065F46; border: 1px solid #A7F3D0; }
        .ph-g-warn { background: #FFFBEB; color: #92400E; border: 1px solid #FDE68A; }
        .ph-g-err { background: #FEF2F2; color: #991B1B; border: 1px solid #FECACA; }
        @media print {
            #adminmenumain, #wpadminbar, .ph-g-nav, .ph-g-no-print, .notice { display: none !important; }
            #wpcontent { margin-left: 0 !important; padding: 0 !important; }
            .ph-g-card { border: 1px solid #D6D3D1; box-shadow: none; }
        }
    </style>

    <div class="ph-g-wrap">
        <nav class="ph-g-nav" aria-label="Guides par application">
            <?php foreach ( $tabs as $slug => $label ) : ?>
                <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=guides&guide_app=' . $slug ) ); ?>" class="ph-g-pill <?php echo ( $active_app === $slug ) ? 'is-active' : ''; ?>">
                    <?php echo esc_html( $label ); ?>
                </a>
            <?php endforeach; ?>
        </nav>

        <?php if ( 'general' === $active_app ) : ?>
            <div class="ph-g-card">
                <h2>Comprendre les boutons de votre extension</h2>
                <p class="ph-g-lead">
                    Dans <strong>Contrôle Total &amp; Modules</strong>, chaque réglage est un interrupteur marche / arrêt réparti sur 6 onglets. Un clic sur <em>Enregistrer</em> applique immédiatement vos choix sur le site, la borne, la caisse, la cuisine et la TV 4K.
                </p>

                <div class="ph-g-rows">
                    <div class="ph-g-row">
                        <div class="ph-g-row-title"><span class="ph-g-num">1</span>Identité, Thème &amp; Polices</div>
                        <div>Choisissez l'une des <strong>10 ambiances marque blanche</strong>, importez votre logo et vos photos, puis réglez la police et la graisse des titres avec aperçu direct.</div>
                        <div><a class="ph-g-btn" href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=identity' ) ); ?>">Ouvrir</a></div>
                    </div>
                    <div class="ph-g-row">
                        <div class="ph-g-row-title"><span class="ph-g-num">2</span>Site Web &amp; Commande</div>
                        <div>Activez ou coupez librement <strong>Sur place</strong>, <strong>À emporter</strong> et <strong>Livraison</strong>, les avis clients, l'histoire du restaurant, les codes promo, les allergènes et le téléphone obligatoire.</div>
                        <div><a class="ph-g-btn" href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=web' ) ); ?>">Ouvrir</a></div>
                    </div>
                    <div class="ph-g-row">
                        <div class="ph-g-row-title"><span class="ph-g-num">3</span>Borne Tactile</div>
                        <div>Autorisez le <strong>Paiement au comptoir</strong>, laissez <em>Envoyer en cuisine avant paiement</em> désactivé (flux sécurisé anti-impayé), et réglez les suggestions boissons/desserts et la veille.</div>
                        <div><a class="ph-g-btn" href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=kiosk' ) ); ?>">Ouvrir</a></div>
                    </div>
                    <div class="ph-g-row">
                        <div class="ph-g-row-title"><span class="ph-g-num">4</span>Caisse POS Pro</div>
                        <div>Masquez les boutons dont vous n'avez pas besoin : Tables &amp; Plan, Partage d'addition, Mise en attente, Remises, Offerts, Tickets Restaurant (25 €), Tiroir-caisse, Code PIN équipier (optionnel) et Clôture de caisse.</div>
                        <div><a class="ph-g-btn" href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=pos' ) ); ?>">Ouvrir</a></div>
                    </div>
                    <div class="ph-g-row">
                        <div class="ph-g-row-title"><span class="ph-g-num">5</span>Cuisine KDS &amp; Suivi</div>
                        <div>Activez les alertes sonores, la priorité Rush, la mise en pause, l'annulation tracée depuis la cuisine et vos temps d'alerte retard (ex. 8 min et 15 min).</div>
                        <div><a class="ph-g-btn" href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=kds' ) ); ?>">Ouvrir</a></div>
                    </div>
                    <div class="ph-g-row">
                        <div class="ph-g-row-title"><span class="ph-g-num">6</span>TV &amp; App Table QR</div>
                        <div>Réglez le temps d'affichage des diapositives sur votre écran 4K (12 secondes par défaut) et le panier partagé pour les commandes à table.</div>
                        <div><a class="ph-g-btn" href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=tv_table' ) ); ?>">Ouvrir</a></div>
                    </div>
                </div>

                <h3>Parcours d'une commande au quotidien</h3>
                <div class="ph-g-grid">
                    <div class="ph-g-box">
                        <strong>Prise de commande</strong>
                        Le client commande sur votre site (<code>/commander/</code>), la borne en salle ou par QR code à table.
                    </div>
                    <div class="ph-g-box">
                        <strong>Validation en caisse</strong>
                        Les paiements en ligne partent directement en cuisine ; les commandes borne « au comptoir » attendent dans l'onglet <em>À encaisser</em> du POS.
                    </div>
                    <div class="ph-g-box">
                        <strong>Préparation cuisine KDS</strong>
                        Les tickets avancent de gauche à droite : <em>Garniture</em>, <em>Au four</em>, puis <em>Prêt</em>. Un clic Ruptures de stock retire un plat épuisé partout.
                    </div>
                    <div class="ph-g-box">
                        <strong>Suivi client &amp; Clôture de caisse</strong>
                        Le client suit son numéro sur <code>/suivi-commande/</code>. Le soir, la Clôture de caisse chaînée SHA-256 et l'Export FEC sont prêts en un clic.
                    </div>
                </div>
            </div>

        <?php elseif ( 'web' === $active_app ) : ?>
            <div class="ph-g-card">
                <h2>Guide Site Web et Carte WordPress</h2>
                <p class="ph-g-lead">Votre site vitrine et votre page de commande restent synchronisés avec vos produits WooCommerce.</p>
                <div class="ph-g-step"><strong>Les trois pages publiques de votre établissement</strong>Votre accueil (<code>/</code>) met en avant votre identité et 4 à 8 plats phares. La carte complète et le panier se trouvent sur <code>/commander/</code>. Le suivi de préparation en direct s'affiche sur <code>/suivi-commande/</code>.</div>
                <div class="ph-g-step"><strong>Modifier vos plats, prix, suppléments et allergènes</strong>Toutes vos modifications effectuées dans <em>Produits WooCommerce</em> (prix, photos, descriptions, 14 allergènes réglementaires) se répercutent automatiquement sur votre site, la borne, la table QR et la TV 4K.</div>
                <div class="ph-g-step"><strong>Changer d'ambiance ou de police à tout moment</strong>Depuis <em>Contrôle Total &amp; Modules / Identité, Thème &amp; Polices</em>, testez les 10 palettes dans l'aperçu en direct puis cliquez sur Enregistrer.</div>
                <div class="ph-g-step"><strong>Pause temporaire en cas de rush</strong>Si vous devez suspendre temporairement la commande en ligne sans bloquer la salle, utilisez le bouton <em>Pause Web</em> dans la caisse POS ou l'interrupteur dans <em>Site Web &amp; Commande</em>.</div>
            </div>

        <?php elseif ( 'kiosk' === $active_app ) : ?>
            <div class="ph-g-card">
                <h2>Guide Borne Tactile</h2>
                <p class="ph-g-lead">Parcours autonome pensé pour augmenter le panier moyen tout en sécurisant l'encaissement.</p>
                <?php if ( $kiosk_url ) : ?>
                    <div class="ph-g-urlbar">
                        <span class="ph-g-code" id="ph-url-kiosk"><?php echo esc_html( $kiosk_url ); ?></span>
                        <div style="display:flex;gap:8px;">
                            <button type="button" class="ph-g-btn" onclick="phCopyGuideUrl('ph-url-kiosk', this)">Copier l'URL</button>
                            <a href="<?php echo esc_url( $kiosk_url ); ?>" target="_blank" rel="noopener" class="ph-g-btn ph-g-btn-ink">Ouvrir la borne</a>
                        </div>
                    </div>
                <?php endif; ?>
                <div class="ph-g-step"><strong>Lancement plein écran sur la borne</strong>Ouvrez Chrome ou Edge en mode kiosque avec l'argument <code>--kiosk "<?php echo esc_html( $kiosk_url ?: 'https://votre-serveur/kiosk.html' ); ?>"</code>. L'écran de veille, le mode accessibilité PMR et la remise à zéro après 90 secondes d'inactivité sont actifs automatiquement.</div>
                <div class="ph-g-step"><strong>Flux sécurisé « Payer au comptoir »</strong>Lorsqu'un client règle au comptoir, la commande attend dans l'onglet <em>À encaisser</em> de la caisse POS. Rien ne part en cuisine avant votre validation du paiement.</div>
                <div class="ph-g-step"><strong>Imprimante thermique 80mm</strong>Installez le pont local <code>pizza-hub-print-bridge.zip</code> sur le poste de la borne pour imprimer directement les tickets sur <code>http://localhost:9100/print</code> sans fenêtre navigateur.</div>
                <div class="ph-g-step"><strong>Personnaliser les options de la borne</strong>Rendez-vous dans <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=kiosk' ) ); ?>">Contrôle Total / Borne Tactile</a> pour ajuster les suggestions boissons/desserts, la demande de prénom ou bipper et le message d'accueil.</div>
            </div>

        <?php elseif ( 'pos' === $active_app ) : ?>
            <div class="ph-g-card">
                <h2>Guide Caisse POS Pro, Clôture de caisse et Export FEC</h2>
                <p class="ph-g-lead">Encaissement rapide multi-moyens, continuité hors-ligne et conformité comptable française.</p>
                <?php if ( $pos_url ) : ?>
                    <div class="ph-g-urlbar">
                        <span class="ph-g-code" id="ph-url-pos"><?php echo esc_html( $pos_url ); ?></span>
                        <div style="display:flex;gap:8px;">
                            <button type="button" class="ph-g-btn" onclick="phCopyGuideUrl('ph-url-pos', this)">Copier l'URL</button>
                            <a href="<?php echo esc_url( $pos_url ); ?>" target="_blank" rel="noopener" class="ph-g-btn ph-g-btn-ink">Ouvrir la caisse</a>
                        </div>
                    </div>
                <?php endif; ?>
                <div class="ph-g-step"><strong>Encaisser les commandes borne et comptoir</strong>Ouvrez l'onglet <em>À encaisser</em> pour valider les commandes borne en un clic (CB, Espèces, Tickets Restaurant avec règle 0,00 € rendu monnaie, Chèque, Avoir ou Paiement Mixte).</div>
                <div class="ph-g-step"><strong>Mettre en attente, modifier ou annuler une commande</strong>Garez un ticket avec <em>Attente</em> pour servir le client suivant. Depuis <em>Historique</em>, vous pouvez modifier une commande déjà partie en cuisine ou l'annuler avec motif tracé dans le rapport Z.</div>
                <div class="ph-g-step"><strong>Mode Hors-Ligne automatique</strong>En cas de coupure Internet, un bandeau ambre prévient la caisse. Continuez d'encaisser normalement : vos tickets sont mémorisés localement et resynchronisés sans doublon dès le retour du réseau.</div>
                <div class="ph-g-step"><strong>Clôture de caisse officielle, vérification SHA-256 et Export FEC</strong>Chaque soir dans <em>Caisse & Clôture</em> : comptez votre fond par coupures, cliquez sur <em>Valider la Clôture de caisse</em>, vérifiez le chaînage avec <em>Vérifier SHA-256</em> puis téléchargez l'<em>Export FEC</em> (18 colonnes DGFIP, TVA 5,5 % / 10 % / 20 %) et l'<em>Attestation TVA</em>.</div>
                <div class="ph-g-step"><strong>Code PIN équipier optionnel</strong>Activez ou désactivez librement le verrouillage PIN dans <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=pos' ) ); ?>">Contrôle Total / Caisse POS Pro</a>.</div>
            </div>

        <?php elseif ( 'kds' === $active_app ) : ?>
            <div class="ph-g-card">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                    <div>
                        <h2>Guide Écran Cuisine KDS</h2>
                        <p class="ph-g-lead">Suivi visuel en trois colonnes et fiche réflexe imprimable à afficher près du passe.</p>
                    </div>
                    <button type="button" class="ph-g-btn ph-g-no-print" onclick="window.print()">Imprimer la fiche réflexe</button>
                </div>
                <?php if ( $kds_url ) : ?>
                    <div class="ph-g-urlbar ph-g-no-print">
                        <span class="ph-g-code" id="ph-url-kds"><?php echo esc_html( $kds_url ); ?></span>
                        <div style="display:flex;gap:8px;">
                            <button type="button" class="ph-g-btn" onclick="phCopyGuideUrl('ph-url-kds', this)">Copier l'URL</button>
                            <a href="<?php echo esc_url( $kds_url ); ?>" target="_blank" rel="noopener" class="ph-g-btn ph-g-btn-ink">Ouvrir le KDS</a>
                        </div>
                    </div>
                <?php endif; ?>
                <div class="ph-g-grid" style="margin-bottom:16px;">
                    <div class="ph-g-box">
                        <strong>Colonne 1 — Garniture</strong>
                        Nouvelles commandes payées. Touchez <em>Au four</em> dès que le plat passe en cuisson.
                    </div>
                    <div class="ph-g-box">
                        <strong>Colonne 2 — Four</strong>
                        Commandes en cuisson. Touchez <em>Prêt au comptoir</em> à la sortie du four.
                    </div>
                    <div class="ph-g-box">
                        <strong>Colonne 3 — Prêt</strong>
                        Prêt à servir ou à remettre. Touchez <em>Remise au client</em> pour archiver le bon.
                    </div>
                </div>
                <div class="ph-g-step"><strong>Priorité Rush, Pause et Fiches Recettes</strong>Utilisez <em>Rush</em> pour faire remonter un bon prioritaire, <em>Pause</em> pour temporiser une table, ou touchez un produit pour afficher sa fiche recette et ses grammages.</div>
                <div class="ph-g-step"><strong>Annulation cuisine et Ruptures de stock en un geste</strong>En cas de rupture d'ingrédient, touchez <em>Annuler</em> sur le ticket, sélectionnez le motif et laissez cochés les plats à passer en <strong>Ruptures de stock</strong> : la caisse est avertie en direct et le plat disparaît aussitôt du site et de la borne.</div>
            </div>

        <?php elseif ( 'tv_table' === $active_app ) : ?>
            <div class="ph-g-card">
                <h2>Guide TV Menu Board 4K et Commande à Table QR</h2>
                <p class="ph-g-lead">Votre carte mise en valeur sur écran comptoir et le panier partagé directement sur table.</p>
                <?php if ( $tv_url ) : ?>
                    <div class="ph-g-urlbar">
                        <span class="ph-g-code" id="ph-url-tv"><?php echo esc_html( $tv_url ); ?></span>
                        <div style="display:flex;gap:8px;">
                            <button type="button" class="ph-g-btn" onclick="phCopyGuideUrl('ph-url-tv', this)">Copier URL TV</button>
                            <a href="<?php echo esc_url( $tv_url ); ?>" target="_blank" rel="noopener" class="ph-g-btn ph-g-btn-ink">Ouvrir TV 4K</a>
                        </div>
                    </div>
                <?php endif; ?>
                <?php if ( $app_url ) : ?>
                    <div class="ph-g-urlbar">
                        <span class="ph-g-code" id="ph-url-app"><?php echo esc_html( $app_url ); ?></span>
                        <div style="display:flex;gap:8px;">
                            <button type="button" class="ph-g-btn" onclick="phCopyGuideUrl('ph-url-app', this)">Copier URL Table</button>
                            <a href="<?php echo esc_url( $app_url ); ?>" target="_blank" rel="noopener" class="ph-g-btn">Ouvrir Table 1</a>
                        </div>
                    </div>
                <?php endif; ?>
                <div class="ph-g-step"><strong>Affichage plein écran TV 4K</strong>Ouvrez l'URL TV en plein écran (<code>F11</code>) sur votre Smart TV ou box HDMI. Les tarifs, visuels et ruptures Ruptures de stock se mettent à jour automatiquement. La durée de rotation des diapositives se règle dans <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=tv_table' ) ); ?>">Contrôle Total / TV &amp; App Table QR</a>.</div>
                <div class="ph-g-step"><strong>Imprimer vos QR Codes de table</strong>Rendez-vous dans l'onglet <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=tables' ) ); ?>">Tables &amp; QR Codes</a> pour générer les chevalets numérotés. Plusieurs convives à la même table partagent le même panier en temps réel.</div>
            </div>

        <?php elseif ( 'diagnostic' === $active_app ) : ?>
            <?php
            $has_commander = (bool) get_page_by_path( 'commander' );
            $has_suivi     = (bool) get_page_by_path( 'suivi-commande' );
            $theme_obj     = wp_get_theme();
            $wc_active     = class_exists( 'WooCommerce' );
            $wc_err        = ( is_array( $diag_health ) && ! empty( $diag_health['wc_sync_error'] ) ) ? $diag_health['wc_sync_error'] : null;
            ?>
            <div class="ph-g-card">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
                    <div>
                        <h2>Diagnostic d'installation et synchronisation</h2>
                        <p class="ph-g-lead" style="margin-bottom:0;">Contrôle instantané des prérequis techniques lors de la mise en service de l'établissement.</p>
                    </div>
                    <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=guides&guide_app=diagnostic' ) ); ?>" class="ph-g-btn">Relancer le contrôle</a>
                </div>

                <div class="ph-g-rows">
                    <div class="ph-g-row">
                        <div class="ph-g-row-title">Clé de licence &amp; Tenant ID</div>
                        <div>
                            Identifiant : <code><?php echo esc_html( $tenant_id ); ?></code>
                            <?php if ( '' !== $license_key ) : ?>
                                &middot; Clé renseignée (<code><?php echo esc_html( substr( $license_key, 0, 7 ) . '••••' ); ?></code>)
                            <?php else : ?>
                                &middot; Aucune clé saisie dans <em>Réglages</em>.
                            <?php endif; ?>
                        </div>
                        <div>
                            <span class="ph-g-status <?php echo '' !== $license_key ? 'ph-g-ok' : 'ph-g-err'; ?>">
                                <?php echo '' !== $license_key ? 'Configurée' : 'Manquante'; ?>
                            </span>
                        </div>
                    </div>

                    <div class="ph-g-row">
                        <div class="ph-g-row-title">Serveur temps réel</div>
                        <div>
                            <?php if ( '' === $base_node ) : ?>
                                Adresse serveur non renseignée dans <em>Réglages</em>.
                            <?php elseif ( $diag_ok ) : ?>
                                Connecté à <code><?php echo esc_html( $base_node ); ?></code> (latence <?php echo esc_html( (string) $diag_ms ); ?> ms).
                            <?php else : ?>
                                Impossible de joindre <code><?php echo esc_html( $base_node ); ?></code> ou clé de licence non reconnue.
                            <?php endif; ?>
                        </div>
                        <div>
                            <span class="ph-g-status <?php echo $diag_ok ? 'ph-g-ok' : 'ph-g-err'; ?>">
                                <?php echo $diag_ok ? 'En ligne' : 'Hors ligne'; ?>
                            </span>
                        </div>
                    </div>

                    <div class="ph-g-row">
                        <div class="ph-g-row-title">API REST WooCommerce</div>
                        <div>
                            <?php if ( ! $wc_active ) : ?>
                                L'extension WooCommerce n'est pas active sur ce site.
                            <?php elseif ( is_array( $wc_err ) ) : ?>
                                Erreur HTTP <?php echo esc_html( (string) ( $wc_err['code'] ?? '401' ) ); ?> détectée : vérifiez dans <strong>WooCommerce / Réglages / Avancé / API REST</strong> que la clé possède les permissions <strong>Lecture / Écriture</strong>.
                            <?php else : ?>
                                WooCommerce actif et aucune erreur d'autorisation <code>401</code> remontée.
                            <?php endif; ?>
                        </div>
                        <div>
                            <span class="ph-g-status <?php echo ( $wc_active && ! is_array( $wc_err ) ) ? 'ph-g-ok' : 'ph-g-err'; ?>">
                                <?php echo ( $wc_active && ! is_array( $wc_err ) ) ? 'Synchronisé' : 'À vérifier'; ?>
                            </span>
                        </div>
                    </div>

                    <div class="ph-g-row">
                        <div class="ph-g-row-title">Thème &amp; Pages vitrine</div>
                        <div>
                            Thème actif : <strong><?php echo esc_html( $theme_obj->get( 'Name' ) ); ?></strong> (v<?php echo esc_html( $theme_obj->get( 'Version' ) ); ?>)
                            &middot; <code>/commander/</code> : <?php echo $has_commander ? 'OK' : 'Absente'; ?>
                            &middot; <code>/suivi-commande/</code> : <?php echo $has_suivi ? 'OK' : 'Absente'; ?>
                        </div>
                        <div>
                            <span class="ph-g-status <?php echo ( $has_commander && $has_suivi ) ? 'ph-g-ok' : 'ph-g-warn'; ?>">
                                <?php echo ( $has_commander && $has_suivi ) ? 'Prêt' : 'Incomplet'; ?>
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        <?php endif; ?>
    </div>

    <script>
        function phCopyGuideUrl(elId, btn) {
            var el = document.getElementById(elId);
            if (!el) return;
            var txt = (el.textContent || '').trim();
            var done = function () {
                if (!btn) return;
                var prev = btn.textContent;
                btn.textContent = 'Copié';
                setTimeout(function () { btn.textContent = prev; }, 1400);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(txt).then(done).catch(done);
            } else {
                done();
            }
        }
    </script>
    <?php
}
