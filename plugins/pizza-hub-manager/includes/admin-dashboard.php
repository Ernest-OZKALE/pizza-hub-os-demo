<?php
/**
 * Vues opérationnelles Admin WordPress : Live Dashboard, Ruptures de stock, Caisse Z CSV, Réglages Réseau.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_get_live_dashboard_metrics() {
    $metrics = array(
        'today_orders_count'   => 0,
        'today_revenue'        => 0.00,
        'today_avg_basket'     => 0.00,
        'week_orders_count'    => 0,
        'week_revenue'         => 0.00,
        'week_avg_basket'      => 0.00,
        'active_kitchen_count' => 0,
        'top_5_products'       => array(),
        'avg_prep_minutes'     => null,
        'prep_samples'         => 0,
        'recent_orders'        => array(),
    );

    if ( ! function_exists( 'wc_get_orders' ) ) {
        return $metrics;
    }

    $today_start = date( 'Y-m-d 00:00:00' );
    $week_start  = date( 'Y-m-d 00:00:00', strtotime( '-6 days' ) );
    $orders      = wc_get_orders( array(
        'date_created' => '>=' . $week_start,
        'status'       => array( 'processing', 'completed', 'on-hold' ),
        'limit'        => -1,
        'orderby'      => 'date',
        'order'        => 'DESC',
    ) );

    $today_ts       = strtotime( $today_start );
    $product_totals = array();
    $prep_durations = array();

    foreach ( $orders as $order ) {
        $order_total = (float) $order->get_total();
        $created     = $order->get_date_created();
        $created_ts  = $created ? $created->getTimestamp() : 0;

        $metrics['week_orders_count']++;
        $metrics['week_revenue'] += $order_total;

        if ( $created_ts >= $today_ts ) {
            $metrics['today_orders_count']++;
            $metrics['today_revenue'] += $order_total;
        }

        $stage = $order->get_meta( '_kds_stage', true );
        if ( empty( $stage ) ) {
            $stage = ( 'completed' === $order->get_status() ) ? 'completed' : 'prep';
        }
        if ( in_array( $stage, array( 'prep', 'oven' ), true ) && 'completed' !== $order->get_status() ) {
            $metrics['active_kitchen_count']++;
        }

        $items_summary = array();
        foreach ( $order->get_items() as $item ) {
            $name            = $item->get_name();
            $qty             = max( 1, (int) $item->get_quantity() );
            $rev             = (float) $item->get_total() + (float) $item->get_total_tax();
            $items_summary[] = $qty . 'x ' . $name;

            $key = sanitize_title( $name );
            if ( ! isset( $product_totals[ $key ] ) ) {
                $product_totals[ $key ] = array( 'name' => $name, 'qty' => 0, 'revenue' => 0.0 );
            }
            $product_totals[ $key ]['qty']     += $qty;
            $product_totals[ $key ]['revenue'] += $rev;
        }

        if ( count( $metrics['recent_orders'] ) < 8 ) {
            $service_raw = trim( str_replace( array( '[', ']' ), '', (string) $order->get_billing_last_name() ) );
            $metrics['recent_orders'][] = array(
                'id'            => $order->get_id(),
                'time'          => $created ? $created->date_i18n( 'H:i' ) : '--:--',
                'service'       => $service_raw ?: 'Sur place',
                'items_summary' => implode( ', ', $items_summary ) ?: 'Commande',
                'total'         => $order_total,
                'stage'         => $stage,
            );
        }

        $ready_ts = absint( $order->get_meta( '_kds_ready_at', true ) );
        if ( ! $ready_ts && 'completed' === $order->get_status() && $order->get_date_completed() ) {
            $ready_ts = $order->get_date_completed()->getTimestamp();
        }
        if ( $created_ts > 0 && $ready_ts > $created_ts ) {
            $mins = ( $ready_ts - $created_ts ) / 60.0;
            if ( $mins >= 0.5 && $mins <= 120.0 ) {
                $prep_durations[] = $mins;
            }
        }
    }

    if ( $metrics['today_orders_count'] > 0 ) {
        $metrics['today_avg_basket'] = $metrics['today_revenue'] / $metrics['today_orders_count'];
    }
    if ( $metrics['week_orders_count'] > 0 ) {
        $metrics['week_avg_basket'] = $metrics['week_revenue'] / $metrics['week_orders_count'];
    }

    usort( $product_totals, function( $a, $b ) {
        return ( $a['qty'] === $b['qty'] ) ? ( $b['revenue'] <=> $a['revenue'] ) : ( $b['qty'] <=> $a['qty'] );
    } );
    $metrics['top_5_products'] = array_slice( $product_totals, 0, 5 );

    if ( ! empty( $prep_durations ) ) {
        $metrics['prep_samples']     = count( $prep_durations );
        $metrics['avg_prep_minutes'] = round( array_sum( $prep_durations ) / count( $prep_durations ), 1 );
    }

    return $metrics;
}

function pizza_hub_render_dashboard_tab( $ajax_nonce, $store_status, $node_url ) {
    $branding_chk = get_option( 'pizza_hub_branding', array() );
    $hw_chk       = get_option( 'pizza_hub_hardware', array() );
    $has_identity = ! empty( trim( (string) ( $branding_chk['name'] ?? '' ) ) );
    $prod_count   = function_exists( 'wc_get_products' ) ? count( wc_get_products( array( 'status' => 'publish', 'limit' => 5, 'return' => 'ids' ) ) ) : 0;
    $has_products = $prod_count > 0;
    $has_node     = ! empty( trim( (string) $node_url ) ) && ! empty( trim( (string) ( $hw_chk['license_key'] ?? '' ) ) );
    $has_pages    = (bool) get_page_by_path( 'commander' ) && (bool) get_page_by_path( 'suivi-commande' );
    $cur_theme    = wp_get_theme();
    $has_theme    = ( 'pizza-hub-storefront' === $cur_theme->get_stylesheet() );
    $setup_items  = array(
        array(
            'done' => $has_identity,
            'title' => 'Nom et logo du restaurant',
            'desc' => 'Affichés sur le site web, la borne tactile et les tickets.',
            'url' => admin_url( 'admin.php?page=pizza-hub-os&tab=whitelabel' ),
            'cta' => 'Compléter',
        ),
        array(
            'done' => $has_products,
            'title' => 'Carte et produits publiés',
            'desc' => 'Importez un pack métier prêt à l\'emploi ou saisissez vos plats.',
            'url' => admin_url( 'admin.php?page=pizza-hub-os&tab=menu_editor' ),
            'cta' => 'Créer ma carte',
        ),
        array(
            'done' => $has_node,
            'title' => 'Connexion serveur et clé de licence',
            'desc' => 'Relie WordPress à la borne, la caisse POS et la cuisine KDS.',
            'url' => admin_url( 'admin.php?page=pizza-hub-os&tab=settings' ),
            'cta' => 'Connecter',
        ),
        array(
            'done' => $has_pages,
            'title' => 'Pages de commande et suivi en ligne',
            'desc' => 'Pages /commander/ et /suivi-commande/ prêtes pour vos clients.',
            'action' => 'repair_pages',
            'cta' => 'Créer automatiquement',
        ),
        array(
            'done' => $has_theme,
            'title' => 'Thème vitrine Pizza Hub Storefront',
            'desc' => $has_theme ? 'Activé et prêt à personnaliser parmi 10 ambiances.' : 'Activez le thème Pizza Hub Storefront dans Apparence > Thèmes.',
            'url' => $has_theme ? admin_url( 'admin.php?page=pizza-hub-os&tab=whitelabel' ) : admin_url( 'themes.php' ),
            'cta' => $has_theme ? 'Choisir l\'ambiance' : 'Ouvrir Thèmes',
        ),
    );
    $setup_done = count( array_filter( $setup_items, function ( $x ) { return ! empty( $x['done'] ); } ) );
    $setup_total = count( $setup_items );
    $m         = pizza_hub_get_live_dashboard_metrics();
    $z_csv_url = admin_url( 'admin-ajax.php?action=pizza_hub_export_z_csv&date=' . date( 'Y-m-d' ) . '&nonce=' . $ajax_nonce );
    $dash_hw   = get_option( 'pizza_hub_hardware', array() );
    $dash_svc  = get_option( 'pizza_hub_service', array() );
    $dash_mod  = function_exists( 'pizza_hub_get_modular_config' ) ? ( pizza_hub_get_modular_config()['modules'] ?? array() ) : array();
    $kiosk_on  = ! isset( $dash_mod['enableKiosk'] ) || ! empty( $dash_mod['enableKiosk'] );
    $printer_ip = trim( (string) ( $dash_hw['printer_ip'] ?? '' ) );
    $oos_count = 0;
    if ( function_exists( 'wc_get_products' ) ) {
        $oos_ids   = wc_get_products( array( 'status' => 'publish', 'stock_status' => 'outofstock', 'limit' => 200, 'return' => 'ids' ) );
        $oos_count = is_array( $oos_ids ) ? count( $oos_ids ) : 0;
    }
    $active_mode = (string) ( $dash_svc['active_mode'] ?? 'calm' );
    ?>
    <style>
        .ph-health-strip { display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:12px; margin-bottom:18px; }
        .ph-health-item { background:#FFFFFF; border:1px solid rgba(28,25,23,0.09); border-radius:12px; padding:13px 15px; display:flex; align-items:center; justify-content:space-between; gap:10px; }
        .ph-health-lbl { font-size:11.5px; font-weight:600; color:#57534E; }
        .ph-health-val { font-size:13.5px; font-weight:700; color:#1C1917; margin-top:2px; }
        .ph-health-dot { width:9px; height:9px; border-radius:999px; flex-shrink:0; }
        .ph-intent-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:12px; margin-bottom:20px; }
        .ph-intent-card { display:flex; flex-direction:column; justify-content:space-between; gap:6px; background:#FFFFFF; border:1px solid rgba(28,25,23,0.10); border-radius:14px; padding:16px 18px; text-decoration:none; color:#1C1917; transition:border-color 150ms ease, transform 150ms ease; }
        .ph-intent-card:hover { border-color:#1C1917; transform:translateY(-2px); color:#1C1917; }
        .ph-intent-title { font-size:14.5px; font-weight:700; color:#1C1917; }
        .ph-intent-sub { font-size:12px; color:#57534E; line-height:1.4; }
        .ph-mode-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px; margin-top:12px; }
        .ph-mode-btn { text-align:left; padding:13px 15px; border-radius:12px; border:1.5px solid rgba(28,25,23,0.12); background:#F7F7F8; color:#1C1917; cursor:pointer; transition:border-color 150ms ease, background-color 150ms ease; }
        .ph-mode-btn:hover { background:#FFFFFF; border-color:#1C1917; }
        .ph-mode-btn.is-active { background:#1C1917; color:#FFFFFF; border-color:#1C1917; }
        .ph-mode-btn.is-active .ph-mode-sub { color:rgba(255,255,255,0.78); }
        .ph-mode-name { font-size:13.5px; font-weight:700; }
        .ph-mode-sub { font-size:11.5px; color:#57534E; margin-top:3px; }
    </style>

    <!-- 4. BANDEAU SANTÉ MATÉRIEL & SERVICE -->
    <div class="ph-health-strip">
        <div class="ph-health-item">
            <div>
                <div class="ph-health-lbl">Serveur temps réel</div>
                <div id="ph-health-node-val" class="ph-health-val"><?php echo $node_url ? 'Connecté' : 'Non configuré'; ?></div>
            </div>
            <span class="ph-health-dot" style="background:<?php echo $node_url ? '#16A34A' : '#D97706'; ?>;"></span>
        </div>
        <div class="ph-health-item">
            <div>
                <div class="ph-health-lbl">Imprimante 80mm</div>
                <div class="ph-health-val"><?php echo $printer_ip ? esc_html( $printer_ip ) : 'Non renseignée'; ?></div>
            </div>
            <span class="ph-health-dot" style="background:<?php echo $printer_ip ? '#16A34A' : '#D97706'; ?>;"></span>
        </div>
        <div class="ph-health-item">
            <div>
                <div class="ph-health-lbl">Borne tactile</div>
                <div class="ph-health-val"><?php echo $kiosk_on ? 'Active en salle' : 'Désactivée'; ?></div>
            </div>
            <span class="ph-health-dot" style="background:<?php echo $kiosk_on ? '#16A34A' : '#94A3B8'; ?>;"></span>
        </div>
        <div class="ph-health-item">
            <div>
                <div class="ph-health-lbl">Plats en rupture</div>
                <div class="ph-health-val" id="ph-health-oos-val" style="color:<?php echo $oos_count > 0 ? '#B91C1C' : '#065F46'; ?>;">
                    <?php echo $oos_count > 0 ? (int) $oos_count . ' plat(s) coupé(s)' : 'Toute la carte dispo'; ?>
                </div>
            </div>
            <?php if ( $oos_count > 0 ) : ?>
                <button type="button" id="ph-dash-restore-oos" class="ph-btn" style="padding:6px 10px;font-size:11.5px;background:#FEF2F2;color:#991B1B;border-color:#FECACA;">Tout réactiver</button>
            <?php else : ?>
                <span class="ph-health-dot" style="background:#16A34A;"></span>
            <?php endif; ?>
        </div>
    </div>

    <!-- ASSISTANT DE MISE EN ROUTE 5 MIN -->
    <div class="ph-card" style="margin-bottom:18px;padding:16px 18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="flex:1;min-width:220px;">
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <strong style="font-size:14.5px;color:#1C1917;">Mise en route de votre restaurant</strong>
                    <span style="font-size:12px;font-weight:700;padding:3px 9px;border-radius:7px;background:<?php echo $setup_done === $setup_total ? '#ECFDF5' : '#FFFBEB'; ?>;color:<?php echo $setup_done === $setup_total ? '#065F46' : '#92400E'; ?>;">
                        <?php echo (int) $setup_done . ' / ' . (int) $setup_total; ?> prêts
                    </span>
                </div>
                <div style="height:6px;background:#ECECEF;border-radius:99px;overflow:hidden;margin-top:8px;max-width:360px;">
                    <div style="height:100%;width:<?php echo (int) round( ( $setup_done / max( 1, $setup_total ) ) * 100 ); ?>%;background:<?php echo $setup_done === $setup_total ? '#16A34A' : '#1C1917'; ?>;border-radius:99px;"></div>
                </div>
            </div>
            <button type="button" id="ph-setup-toggle-btn" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);font-size:12px;">
                <?php echo $setup_done === $setup_total ? 'Afficher la vérification' : 'Masquer'; ?>
            </button>
        </div>

        <div id="ph-setup-body" style="margin-top:14px;display:<?php echo $setup_done === $setup_total ? 'none' : 'grid'; ?>;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
            <?php foreach ( $setup_items as $it ) : ?>
                <div style="border:1px solid <?php echo $it['done'] ? '#A7F3D0' : 'rgba(28,25,23,0.1)'; ?>;background:<?php echo $it['done'] ? '#F0FDF4' : '#FFFFFF'; ?>;border-radius:10px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                    <div>
                        <div style="font-size:13px;font-weight:700;color:#1C1917;"><?php echo $it['done'] ? '✓ ' : ''; ?><?php echo esc_html( $it['title'] ); ?></div>
                        <div style="font-size:12px;color:#57534E;margin-top:2px;"><?php echo esc_html( $it['desc'] ); ?></div>
                    </div>
                    <?php if ( ! $it['done'] ) : ?>
                        <?php if ( ! empty( $it['action'] ) && 'repair_pages' === $it['action'] ) : ?>
                            <button type="button" id="ph-repair-pages-btn" class="ph-btn" style="background:#1C1917;color:#FFFFFF;font-size:11.5px;white-space:nowrap;"><?php echo esc_html( $it['cta'] ); ?></button>
                        <?php else : ?>
                            <a href="<?php echo esc_url( $it['url'] ); ?>" class="ph-btn" style="background:#1C1917;color:#FFFFFF;font-size:11.5px;white-space:nowrap;text-decoration:none;"><?php echo esc_html( $it['cta'] ); ?></a>
                        <?php endif; ?>
                    <?php else : ?>
                        <span style="font-size:11.5px;font-weight:700;color:#065F46;white-space:nowrap;">Prêt</span>
                    <?php endif; ?>
                </div>
            <?php endforeach; ?>
        </div>
        <div id="ph-repair-pages-fb" style="display:none;margin-top:10px;padding:9px 12px;border-radius:9px;font-size:12.5px;font-weight:600;"></div>
    </div>

    <!-- 1. QUE VOULEZ-VOUS FAIRE ? -->
    <?php
    $dash_tid_quick  = sanitize_key( (string) ( $hw_chk['tenant_id'] ?? 'default' ) ) ?: 'default';
    $paper_menu_link = rtrim( $node_url ?: 'https://pizza.nodecore.dev', '/' ) . '/opening-checklist.html?tab=menu-print&tenant=' . rawurlencode( $dash_tid_quick ) . '&return_url=' . rawurlencode( admin_url( 'admin.php?page=pizza-hub-os' ) );
    ?>
    <div style="margin-bottom:18px;">
        <div style="font-size:13px;font-weight:700;color:#57534E;margin-bottom:10px;">Que voulez-vous faire ?</div>
        <div class="ph-intent-grid">
            <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=menu_editor' ) ); ?>" class="ph-intent-card">
                <div class="ph-intent-title">Modifier ma carte ou ajouter un plat</div>
                <div class="ph-intent-sub">Ajoutez un plat avec photo, changez vos prix, packs CSV, horaires auto et upsell.</div>
            </a>
            <a href="<?php echo esc_url( $paper_menu_link ); ?>" target="_blank" rel="noopener" class="ph-intent-card">
                <div class="ph-intent-title">Créer mon Menu Papier A4 (Studio Canva)</div>
                <div class="ph-intent-sub">14 designs, édition directe sur la feuille, formules et export PDF haute définition.</div>
            </a>
            <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=mode86' ) ); ?>" class="ph-intent-card">
                <div class="ph-intent-title">Couper un plat en rupture</div>
                <div class="ph-intent-sub">Désactivez un produit épuisé sur la borne, le site et la caisse en 1 geste.</div>
            </a>
            <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=kiosk' ) ); ?>" class="ph-intent-card">
                <div class="ph-intent-title">Changer le design de ma borne</div>
                <div class="ph-intent-sub">Choisissez parmi les 10 architectures borne avec aperçu en direct.</div>
            </a>
            <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=whitelabel' ) ); ?>" class="ph-intent-card">
                <div class="ph-intent-title">Personnaliser mon site vitrine</div>
                <div class="ph-intent-sub">Changez votre ambiance (10 thèmes), logo, couleurs, horaires et adresse.</div>
            </a>
            <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=apps#ph-multi-screens' ) ); ?>" class="ph-intent-card">
                <div class="ph-intent-title">Ajouter / Gérer mes Bornes, TV, KDS &amp; Caisses</div>
                <div class="ph-intent-sub">Créez, modifiez ou dupliquez vos écrans physiques avec leur lien et QR code dédiés.</div>
            </a>
            <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=tv_table' ) ); ?>" class="ph-intent-card">
                <div class="ph-intent-title">Imprimer mes chevalets QR Tables (A4)</div>
                <div class="ph-intent-sub">Générez une planche A4 de QR codes numérotés prête à découper.</div>
            </a>
            <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=cash' ) ); ?>" class="ph-intent-card">
                <div class="ph-intent-title">Faire ma clôture de caisse (2 min)</div>
                <div class="ph-intent-sub">Comptez le tiroir espèces, réactivez vos ruptures et exportez le Z CSV.</div>
            </a>
            <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=training' ) ); ?>" class="ph-intent-card">
                <div class="ph-intent-title">Former mon équipe de A à Z</div>
                <div class="ph-intent-sub">Parcours guidés POS, KDS, Borne &amp; Carte avec quiz et fiches mémos.</div>
            </a>
            <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=settings' ) ); ?>" class="ph-intent-card">
                <div class="ph-intent-title">Régler licence, imprimante, TPE &amp; Stripe</div>
                <div class="ph-intent-sub">Configurez votre matériel et lancez le diagnostic complet en 1 clic.</div>
            </a>
            <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=recommended_plugins' ) ); ?>" class="ph-intent-card">
                <div class="ph-intent-title">Extensions, SEO Local &amp; Photos</div>
                <div class="ph-intent-sub">Installez Stripe CB, FluentSMTP, Rank Math, RGPD &amp; Sauvegarde en 1 clic et optimisez vos photos.</div>
            </a>
        </div>
    </div>

    <!-- 5. MODES DE SERVICE 1-CLIC -->
    <div class="ph-card" style="margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:2px;">Modes de Service (1 clic)</h2>
                <p style="margin:0;font-size:12.5px;color:#57534E;">Adaptez instantanément le délai affiché, la capacité par créneau et les suggestions de la borne.</p>
            </div>
            <span id="ph-mode-fb" style="font-size:12px;font-weight:600;color:#065F46;"></span>
        </div>
        <div class="ph-mode-grid">
            <button type="button" class="ph-mode-btn <?php echo 'calm' === $active_mode ? 'is-active' : ''; ?>" data-ph-mode="calm">
                <div class="ph-mode-name">Service Calme</div>
                <div class="ph-mode-sub">Délai 12 min, 10 cmd/créneau, suggestions activées</div>
            </button>
            <button type="button" class="ph-mode-btn <?php echo 'lunch' === $active_mode ? 'is-active' : ''; ?>" data-ph-mode="lunch">
                <div class="ph-mode-name">Service Midi</div>
                <div class="ph-mode-sub">Délai 15 min, 8 cmd/créneau, bandeau Formule Midi actif</div>
            </button>
            <button type="button" class="ph-mode-btn <?php echo 'rush' === $active_mode ? 'is-active' : ''; ?>" data-ph-mode="rush">
                <div class="ph-mode-name">Rush Soir / Week-end</div>
                <div class="ph-mode-sub">Délai 28 min, 4 cmd/créneau, borne allégée (sans upsell)</div>
            </button>
        </div>
    </div>

    <div class="ph-kpi-grid">
        <div class="ph-stat-card">
            <span class="ph-label">CA du Jour</span>
            <div class="ph-stat-num" style="color: #16A34A;"><?php echo number_format( $m['today_revenue'], 2, ',', ' ' ); ?> &euro;</div>
            <span style="font-size: 12px; color: #6B7280; font-weight: 600;">Semaine (7j) : <?php echo number_format( $m['week_revenue'], 2, ',', ' ' ); ?> &euro;</span>
        </div>
        <div class="ph-stat-card">
            <span class="ph-label">Commandes du Jour</span>
            <div class="ph-stat-num"><?php echo esc_html( $m['today_orders_count'] ); ?></div>
            <span style="font-size: 12px; color: #6B7280; font-weight: 600;">En cuisine : <?php echo esc_html( $m['active_kitchen_count'] ); ?> • 7j : <?php echo esc_html( $m['week_orders_count'] ); ?></span>
        </div>
        <div class="ph-stat-card">
            <span class="ph-label">Panier Moyen</span>
            <div class="ph-stat-num" style="color: #D62828;"><?php echo number_format( $m['today_avg_basket'], 2, ',', ' ' ); ?> &euro;</div>
            <span style="font-size: 12px; color: #6B7280; font-weight: 600;">Moyenne 7j : <?php echo number_format( $m['week_avg_basket'], 2, ',', ' ' ); ?> &euro;</span>
        </div>
        <div class="ph-stat-card">
            <span class="ph-label">Temps Prépa Moyen</span>
            <div class="ph-stat-num">
                <?php echo ( null !== $m['avg_prep_minutes'] ) ? esc_html( number_format( $m['avg_prep_minutes'], 1, ',', ' ' ) ) . ' min' : 'N/A'; ?>
            </div>
            <span style="font-size: 12px; color: #6B7280; font-weight: 600;">Création à Prêt (<?php echo esc_html( $m['prep_samples'] ); ?> mesures)</span>
        </div>
    </div>

    <div class="ph-two-cols">
        <div class="ph-card" style="margin-bottom: 0;">
            <h2 class="ph-card-title">État Système &amp; Actions Express</h2>
            <div style="background: #F7F7F8; border-radius: 12px; padding: 14px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <div style="font-size: 11px; font-weight: 700; color: #6B7280; text-transform: uppercase;">Serveur Temps Réel (<?php echo esc_html( $node_url ); ?>)</div>
                    <div id="ph-node-status-text" style="font-weight: 800; font-size: 14px; margin-top: 2px;">Vérification...</div>
                </div>
                <button type="button" onclick="phTestNode()" class="ph-btn" style="background: #FFFFFF; color: #1A1A1A; border: 1px solid #E5E7EB; padding: 8px 14px;">Tester</button>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 10px;">
                <a href="<?php echo esc_url( $z_csv_url ); ?>" class="ph-btn" style="background: #1A1A1A; color: #FFFFFF;">
                    Exporter Z CSV du Jour
                </a>
                <a href="?page=pizza-hub-os&tab=mode86" class="ph-btn" style="background: #F7F7F8; color: #1A1A1A; border: 1px solid #E5E7EB;">
                    Gérer les ruptures de stock
                </a>
            </div>
        </div>

        <div class="ph-card" style="margin-bottom: 0;">
            <?php
            $dash_hw     = get_option( 'pizza_hub_hardware', array() );
            $dash_tenant = sanitize_key( $dash_hw['tenant_id'] ?? 'default' ) ?: 'default';
            $dash_q      = '?tenant=' . rawurlencode( $dash_tenant );
            ?>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
                <h2 class="ph-card-title" style="margin:0;">Lancement Rapide Écrans Restaurant</h2>
                <span style="font-family:monospace;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;">?tenant=<?php echo esc_html( $dash_tenant ); ?></span>
            </div>
            <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px;">
                <a href="<?php echo esc_url( $node_url . '/kitchen.kds2.html' . $dash_q ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background: #D62828; color: #FFFFFF;">KDS Cuisine</a>
                <a href="<?php echo esc_url( $node_url . '/pos.html' . $dash_q ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background: #1A1A1A; color: #FFFFFF;">Caisse POS</a>
                <a href="<?php echo esc_url( $node_url . '/kiosk.html' . $dash_q ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background: #F7F7F8; color: #1A1A1A;">Borne Kiosk</a>
                <a href="<?php echo esc_url( $node_url . '/pickup.kds2.html' . $dash_q ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background: #FEF3C7; color: #92400E;">Écran Retrait</a>
                <a href="<?php echo esc_url( $node_url . '/tv-menu.html' . $dash_q ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background: #F3E8FF; color: #6D28D9;">Écran TV Menu</a>
                <a href="<?php echo esc_url( $node_url . '/app.html' . $dash_q ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background: #EFF6FF; color: #1D4ED8;">App Mobile / Table</a>
                <a href="?page=pizza-hub-os&tab=apps" class="ph-btn" style="grid-column: 1 / -1; background: #FEF2F2; color: #D62828;">Ouvrir le Centre d'Applications &amp; QR Codes</a>
            </div>
        </div>
    </div>

    <div class="ph-card" style="border-left:4px solid #16A34A;">
        <?php
        $svc = get_option( 'pizza_hub_service', array(
            'prep_time_minutes' => 20,
            'orders_paused'     => 0,
            'pause_message'     => 'Les commandes en ligne sont momentanément fermées.',
            'slot_capacity'     => 6,
            'lunch_start'       => '11:30',
            'lunch_end'         => '14:30',
            'dinner_start'      => '18:00',
            'dinner_end'        => '23:00',
        ) );
        $prep_min  = max( 5, (int) ( $svc['prep_time_minutes'] ?? 20 ) );
        $is_paused = ! empty( $svc['orders_paused'] );
        ?>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;">Commandes en ligne (Ouvert / Fermé) &amp; Temps d'Attente</h2>
                <p style="margin:0;color:#6B7280;font-size:13px;">
                    Temps affiché aux clients : <strong id="ph-svc-prep-val" style="color:#D62828;font-size:16px;">~<?php echo esc_html( $prep_min ); ?> min</strong>
                    • Commandes en ligne : <strong id="ph-svc-pause-lbl" style="color:<?php echo $is_paused ? '#D62828' : '#16A34A'; ?>;"><?php echo $is_paused ? 'FERMÉ' : 'OUVERT'; ?></strong>
                </p>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                <button type="button" onclick="phSvcDelta(-5)" class="ph-btn" style="background:#F3F4F6;color:#1A1A1A;border:1px solid #D1D5DB;">-5 min</button>
                <button type="button" onclick="phSvcDelta(10)" class="ph-btn" style="background:#1A1A1A;color:#FFFFFF;">+10 min</button>
                <div style="display:inline-flex;background:#F3F4F6;border:1px solid #D1D5DB;border-radius:10px;padding:3px;gap:3px;">
                    <button type="button" id="ph-svc-open-btn" onclick="phSvcSetOpen(true)" class="ph-btn" style="padding:7px 14px;border-radius:8px;background:<?php echo ! $is_paused ? '#16A34A' : 'transparent'; ?>;color:<?php echo ! $is_paused ? '#FFFFFF' : '#4B5563'; ?>;">
                        Ouvert
                    </button>
                    <button type="button" id="ph-svc-close-btn" onclick="phSvcSetOpen(false)" class="ph-btn" style="padding:7px 14px;border-radius:8px;background:<?php echo $is_paused ? '#D62828' : 'transparent'; ?>;color:<?php echo $is_paused ? '#FFFFFF' : '#4B5563'; ?>;">
                        Fermé
                    </button>
                </div>
            </div>
        </div>
        <div style="margin-top:14px;padding-top:14px;border-top:1px solid #ECECEF;display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;">
            <div>
                <label class="ph-label">Max cmd / créneau 15 min</label>
                <input type="number" id="ph-svc-cap" min="1" max="50" class="ph-input" style="max-width:110px;" value="<?php echo esc_attr( (int) ( $svc['slot_capacity'] ?? 6 ) ); ?>">
            </div>
            <div>
                <label class="ph-label">Midi</label>
                <div style="display:flex;gap:4px;align-items:center;">
                    <input type="time" id="ph-svc-ls" class="ph-input" style="max-width:105px;" value="<?php echo esc_attr( $svc['lunch_start'] ?? '11:30' ); ?>">
                    <span>–</span>
                    <input type="time" id="ph-svc-le" class="ph-input" style="max-width:105px;" value="<?php echo esc_attr( $svc['lunch_end'] ?? '14:30' ); ?>">
                </div>
            </div>
            <div>
                <label class="ph-label">Soir</label>
                <div style="display:flex;gap:4px;align-items:center;">
                    <input type="time" id="ph-svc-ds" class="ph-input" style="max-width:105px;" value="<?php echo esc_attr( $svc['dinner_start'] ?? '18:00' ); ?>">
                    <span>–</span>
                    <input type="time" id="ph-svc-de" class="ph-input" style="max-width:105px;" value="<?php echo esc_attr( $svc['dinner_end'] ?? '23:00' ); ?>">
                </div>
            </div>
            <div style="flex:1;min-width:200px;">
                <label class="ph-label">Message si commandes fermées</label>
                <input type="text" id="ph-svc-msg" class="ph-input" style="max-width:100%;" value="<?php echo esc_attr( $svc['pause_message'] ?? '' ); ?>">
            </div>
            <button type="button" onclick="phSvcSaveConfig()" class="ph-btn" style="background:#1A1A1A;color:#FFFFFF;">Appliquer créneaux</button>
        </div>
        <div id="ph-svc-fb" style="display:none;margin-top:10px;font-size:12px;font-weight:700;"></div>
    </div>

    <script>
    (function() {
        const AJAX_URL = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
        const NONCE    = "<?php echo esc_js( $ajax_nonce ); ?>";
        let curPaused  = <?php echo $is_paused ? 'true' : 'false'; ?>;

        function postSvc(params) {
            const fb = document.getElementById('ph-svc-fb');
            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams(Object.assign({ action: 'pizza_hub_update_service_status', nonce: NONCE }, params))
            }).then(r => r.json()).then(res => {
                if (res.success) {
                    const d = res.data;
                    curPaused = !!d.orders_paused;
                    document.getElementById('ph-svc-prep-val').textContent = '~' + d.prep_time_minutes + ' min';
                    const lbl = document.getElementById('ph-svc-pause-lbl');
                    lbl.textContent = curPaused ? 'FERMÉ' : 'OUVERT';
                    lbl.style.color = curPaused ? '#D62828' : '#16A34A';
                    const openBtn = document.getElementById('ph-svc-open-btn');
                    const closeBtn = document.getElementById('ph-svc-close-btn');
                    if (openBtn && closeBtn) {
                        openBtn.style.background = !curPaused ? '#16A34A' : 'transparent';
                        openBtn.style.color = !curPaused ? '#FFFFFF' : '#4B5563';
                        closeBtn.style.background = curPaused ? '#D62828' : 'transparent';
                        closeBtn.style.color = curPaused ? '#FFFFFF' : '#4B5563';
                    }
                    const topInd = document.getElementById('ph-status-indicator');
                    if (topInd) {
                        topInd.textContent = curPaused ? '● Fermé' : '● Ouvert';
                        topInd.style.color = curPaused ? '#D62828' : '#16A34A';
                    }
                    fb.style.display = 'block';
                    fb.style.color = '#16A34A';
                    fb.textContent = '✓ Synchronisé en direct sur le site, la borne, l\'app mobile et le KDS.';
                }
            }).catch(() => {});
        }
        window.phSvcDelta = (d) => postSvc({ delta_minutes: String(d) });
        window.phSvcSetOpen = (isOpen) => postSvc({ orders_paused: isOpen ? '0' : '1', pause_message: document.getElementById('ph-svc-msg').value });
        window.phSvcSaveConfig = () => postSvc({
            slot_capacity: document.getElementById('ph-svc-cap').value,
            lunch_start: document.getElementById('ph-svc-ls').value,
            lunch_end: document.getElementById('ph-svc-le').value,
            dinner_start: document.getElementById('ph-svc-ds').value,
            dinner_end: document.getElementById('ph-svc-de').value,
            pause_message: document.getElementById('ph-svc-msg').value
        });

        document.querySelectorAll('[data-ph-mode]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.phMode;
                const mFb = document.getElementById('ph-mode-fb');
                fetch(AJAX_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({ action: 'pizza_hub_apply_service_mode', nonce: NONCE, mode: mode })
                }).then(r => r.json()).then(res => {
                    if (res && res.success) {
                        document.querySelectorAll('[data-ph-mode]').forEach((b) => b.classList.toggle('is-active', b === btn));
                        const prepEl = document.getElementById('ph-svc-prep-val');
                        if (prepEl && res.data?.prep_time_minutes) prepEl.textContent = '~' + res.data.prep_time_minutes + ' min';
                        const capEl = document.getElementById('ph-svc-cap');
                        if (capEl && res.data?.slot_capacity) capEl.value = res.data.slot_capacity;
                        if (mFb) mFb.textContent = res.data?.message || 'Mode activé.';
                    }
                }).catch(() => {});
            });
        });

        const restOosBtn = document.getElementById('ph-dash-restore-oos');
        if (restOosBtn) {
            restOosBtn.addEventListener('click', () => {
                restOosBtn.disabled = true;
                fetch(AJAX_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({ action: 'pizza_hub_restore_all_stock', nonce: NONCE })
                }).then(r => r.json()).then(res => {
                    if (res && res.success) {
                        const oosVal = document.getElementById('ph-health-oos-val');
                        if (oosVal) { oosVal.textContent = 'Toute la carte dispo'; oosVal.style.color = '#065F46'; }
                        restOosBtn.remove();
                    } else {
                        restOosBtn.disabled = false;
                    }
                }).catch(() => { restOosBtn.disabled = false; });
            });
        }
        const setupToggle = document.getElementById('ph-setup-toggle-btn');
        const setupBody = document.getElementById('ph-setup-body');
        if (setupToggle && setupBody) {
            setupToggle.addEventListener('click', () => {
                const open = setupBody.style.display === 'none';
                setupBody.style.display = open ? 'grid' : 'none';
                setupToggle.textContent = open ? 'Masquer' : 'Afficher la vérification';
            });
        }
        const repairBtn = document.getElementById('ph-repair-pages-btn');
        const repairFb = document.getElementById('ph-repair-pages-fb');
        if (repairBtn) {
            repairBtn.addEventListener('click', () => {
                repairBtn.disabled = true;
                repairBtn.textContent = 'Création...';
                fetch(AJAX_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({ action: 'pizza_hub_repair_pages', nonce: NONCE })
                }).then(r => r.json()).then(res => {
                    if (res && res.success) {
                        repairBtn.outerHTML = '<span style="font-size:11.5px;font-weight:700;color:#065F46;">Prêt</span>';
                        if (repairFb) {
                            repairFb.style.display = 'block';
                            repairFb.style.background = '#ECFDF5';
                            repairFb.style.color = '#065F46';
                            repairFb.textContent = res.data?.message || 'Pages /commander/ et /suivi-commande/ prêtes.';
                        }
                    } else {
                        repairBtn.disabled = false;
                        repairBtn.textContent = 'Créer automatiquement';
                    }
                }).catch(() => {
                    repairBtn.disabled = false;
                    repairBtn.textContent = 'Créer automatiquement';
                });
            });
        }
    })();
    </script>

    <div class="ph-card">
        <h2 class="ph-card-title">Commandes Récentes (8 dernières)</h2>
        <?php if ( ! empty( $m['recent_orders'] ) ) :
            $stage_badges = array(
                'prep'      => array( 'label' => '1. Garniture', 'bg' => '#F3F4F6', 'color' => '#374151' ),
                'oven'      => array( 'label' => '2. Au four',   'bg' => '#FEE2E2', 'color' => '#B91C1C' ),
                'ready'     => array( 'label' => '3. Comptoir',  'bg' => '#FEF3C7', 'color' => '#92400E' ),
                'completed' => array( 'label' => 'Remise',       'bg' => '#DCFCE7', 'color' => '#166534' ),
            );
        ?>
            <table class="ph-table">
                <thead>
                    <tr>
                        <th>#ID</th>
                        <th>Heure</th>
                        <th>Service</th>
                        <th>Articles</th>
                        <th>Total TTC</th>
                        <th>Statut KDS</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ( $m['recent_orders'] as $ord ) :
                        $b = $stage_badges[ $ord['stage'] ] ?? $stage_badges['prep'];
                    ?>
                        <tr>
                            <td><strong>#<?php echo esc_html( $ord['id'] ); ?></strong></td>
                            <td><?php echo esc_html( $ord['time'] ); ?></td>
                            <td><?php echo esc_html( $ord['service'] ); ?></td>
                            <td><?php echo esc_html( $ord['items_summary'] ); ?></td>
                            <td><strong><?php echo number_format( $ord['total'], 2, ',', ' ' ); ?> &euro;</strong></td>
                            <td>
                                <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; font-weight: 700; font-size: 11px; background: <?php echo esc_attr( $b['bg'] ); ?>; color: <?php echo esc_attr( $b['color'] ); ?>;">
                                    <?php echo esc_html( $b['label'] ); ?>
                                </span>
                            </td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        <?php else : ?>
            <p style="margin: 0; color: #6B7280; font-weight: 600;">Aucune commande récente sur les 7 derniers jours.</p>
        <?php endif; ?>
    </div>
    <?php
}

function pizza_hub_render_mode86_page() {
    $ajax_nonce = wp_create_nonce( 'pizza_hub_ajax_nonce' );
    ?>
    <div class="wrap" style="font-family: 'Plus Jakarta Sans', -apple-system, sans-serif; max-width: 1280px; margin: 20px 20px 40px 0; background: #F7F7F8; border-radius: 18px; padding: 24px;">
        <div style="background: #FFFFFF; border-radius: 14px; padding: 20px 24px; display: flex; justify-content: space-between; align-items: center; box-shadow: 0 8px 24px rgba(0,0,0,0.06); margin-bottom: 20px;">
            <div>
                <h1 style="color: #1A1A1A; font-size: 20px; font-weight: 800; margin: 0;">Gestion Rapide des Stocks — Ruptures de stock</h1>
                <p style="margin: 4px 0 0 0; color: #6B7280; font-size: 13px;">Coupez ou réactivez un produit WooCommerce en 1 clic : synchronisation instantanée sur tous vos écrans.</p>
            </div>
            <a href="admin.php?page=pizza-hub-os&tab=dashboard" style="background: #F7F7F8; color: #1A1A1A; border-radius: 10px; padding: 10px 16px; font-weight: 700; text-decoration: none;">Retour Dashboard</a>
        </div>
        <?php pizza_hub_render_mode86_panel( $ajax_nonce ); ?>
    </div>
    <?php
}

function pizza_hub_render_mode86_panel( $ajax_nonce ) {
    $products = function_exists( 'wc_get_products' ) ? wc_get_products( array( 'limit' => 200, 'orderby' => 'name', 'order' => 'ASC' ) ) : array();
    $oos_n    = 0;
    foreach ( $products as $p ) {
        if ( 'outofstock' === $p->get_stock_status() ) {
            $oos_n++;
        }
    }
    ?>
    <style>
        .ph-switch { position: relative; display: inline-block; width: 50px; height: 28px; flex-shrink: 0; }
        .ph-switch input { opacity: 0; width: 0; height: 0; }
        .ph-slider { position: absolute; cursor: pointer; inset: 0; background-color: #B91C1C; transition: .2s; border-radius: 999px; }
        .ph-slider:before { position: absolute; content: ""; height: 22px; width: 22px; left: 3px; bottom: 3px; background-color: #FFFFFF; transition: .2s; border-radius: 50%; box-shadow: 0 2px 4px rgba(0,0,0,0.2); }
        .ph-switch input:checked + .ph-slider { background-color: #16A34A; }
        .ph-switch input:checked + .ph-slider:before { transform: translateX(22px); }
        .ph-m86-tab { padding: 7px 13px; border-radius: 8px; border: 1px solid rgba(28,25,23,0.14); background: #F7F7F8; color: #1C1917; font-size: 12px; font-weight: 700; cursor: pointer; }
        .ph-m86-tab.is-active { background: #1C1917; color: #FFFFFF; border-color: #1C1917; }
    </style>

    <div class="ph-card">
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <button type="button" class="ph-m86-tab is-active" data-m86-filter="all">Tous (<?php echo count( $products ); ?>)</button>
                <button type="button" class="ph-m86-tab" data-m86-filter="out" id="ph-m86-oos-tab">En rupture (<?php echo (int) $oos_n; ?>)</button>
                <button type="button" id="ph-m86-restore-all" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);padding:7px 12px;font-size:12px;">Tout remettre en stock</button>
            </div>
            <input type="search" id="ph-mode86-search" oninput="phFilterMode86()" placeholder="Rechercher un plat ou une boisson..." class="ph-input" style="max-width: 280px;" />
        </div>

        <div id="ph-mode86-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(275px, 1fr)); gap: 12px;">
            <?php foreach ( $products as $prod ) :
                $pid       = $prod->get_id();
                $is_out    = ( 'outofstock' === $prod->get_stock_status() );
                $cats      = wp_get_post_terms( $pid, 'product_cat', array( 'fields' => 'names' ) );
                $cat_label = ( ! is_wp_error( $cats ) && ! empty( $cats ) ) ? implode( ', ', $cats ) : 'Catalogue';
            ?>
                <div class="ph-mode86-card" data-out="<?php echo $is_out ? '1' : '0'; ?>" data-name="<?php echo esc_attr( strtolower( remove_accents( $prod->get_name() . ' ' . $cat_label ) ) ); ?>" style="background: <?php echo $is_out ? '#FEF2F2' : '#F7F7F8'; ?>; border: 1px solid <?php echo $is_out ? '#FECACA' : 'rgba(28,25,23,0.08)'; ?>; border-radius: 12px; padding: 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px;">
                    <div>
                        <div style="font-size: 10.5px; font-weight: 700; text-transform: uppercase; color: #57534E;"><?php echo esc_html( $cat_label ); ?></div>
                        <div style="font-weight: 700; font-size: 14px; color: #1C1917; margin-top: 2px;"><?php echo esc_html( $prod->get_name() ); ?></div>
                        <div id="ph-stock-label-<?php echo esc_attr( $pid ); ?>" style="font-size: 11.5px; font-weight: 700; color: <?php echo $is_out ? '#B91C1C' : '#065F46'; ?>; margin-top: 3px;">
                            <?php echo $is_out ? 'En rupture' : 'En vente'; ?>
                        </div>
                    </div>
                    <label class="ph-switch" title="Basculer en vente / en rupture">
                        <input type="checkbox" <?php checked( ! $is_out ); ?> onchange="phToggle86Switch(<?php echo esc_attr( $pid ); ?>, this)" />
                        <span class="ph-slider"></span>
                    </label>
                </div>
            <?php endforeach; ?>
        </div>
    </div>

    <script>
        (function() {
            const ajaxUrl = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
            const nonce   = "<?php echo esc_js( $ajax_nonce ); ?>";
            let curFilter = 'all';

            function updateOosCount() {
                const n = document.querySelectorAll('.ph-mode86-card[data-out="1"]').length;
                const tab = document.getElementById('ph-m86-oos-tab');
                if (tab) tab.textContent = 'En rupture (' + n + ')';
            }

            window.phFilterMode86 = function() {
                const q = (document.getElementById('ph-mode86-search')?.value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
                document.querySelectorAll('.ph-mode86-card').forEach(el => {
                    const hay = el.getAttribute('data-name') || '';
                    const isOut = el.getAttribute('data-out') === '1';
                    const okQ = !q || hay.includes(q);
                    const okF = curFilter === 'all' || (curFilter === 'out' && isOut);
                    el.style.display = (okQ && okF) ? 'flex' : 'none';
                });
            };

            document.querySelectorAll('[data-m86-filter]').forEach(btn => {
                btn.addEventListener('click', () => {
                    curFilter = btn.dataset.m86Filter;
                    document.querySelectorAll('[data-m86-filter]').forEach(b => b.classList.toggle('is-active', b === btn));
                    window.phFilterMode86();
                });
            });

            const restBtn = document.getElementById('ph-m86-restore-all');
            if (restBtn) {
                restBtn.addEventListener('click', () => {
                    restBtn.disabled = true;
                    fetch(ajaxUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({ action: 'pizza_hub_restore_all_stock', nonce: nonce })
                    }).then(r => r.json()).then(res => {
                        restBtn.disabled = false;
                        if (res && res.success) {
                            document.querySelectorAll('.ph-mode86-card').forEach(card => {
                                card.setAttribute('data-out', '0');
                                card.style.background = '#F7F7F8';
                                card.style.borderColor = 'rgba(28,25,23,0.08)';
                                const cb = card.querySelector('input[type="checkbox"]');
                                if (cb) cb.checked = true;
                                const lbl = card.querySelector('[id^="ph-stock-label-"]');
                                if (lbl) { lbl.textContent = 'En vente'; lbl.style.color = '#065F46'; }
                            });
                            updateOosCount();
                            window.phFilterMode86();
                        }
                    }).catch(() => { restBtn.disabled = false; });
                });
            }

            window.phToggle86Switch = function(productId, checkbox) {
                checkbox.disabled = true;
                fetch(ajaxUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({ action: 'pizza_hub_toggle_86', product_id: productId, nonce: nonce })
                }).then(r => r.json()).then(res => {
                    checkbox.disabled = false;
                    if (res.success) {
                        const isOut = res.data.new_stock === 'outofstock';
                        checkbox.checked = !isOut;
                        const lbl = document.getElementById('ph-stock-label-' + productId);
                        if (lbl) {
                            lbl.textContent = isOut ? 'En rupture' : 'En vente';
                            lbl.style.color = isOut ? '#B91C1C' : '#065F46';
                            const card = lbl.closest('.ph-mode86-card');
                            if (card) {
                                card.setAttribute('data-out', isOut ? '1' : '0');
                                card.style.background = isOut ? '#FEF2F2' : '#F7F7F8';
                                card.style.borderColor = isOut ? '#FECACA' : 'rgba(28,25,23,0.08)';
                            }
                        }
                        updateOosCount();
                        window.phFilterMode86();
                    } else {
                        checkbox.checked = !checkbox.checked;
                    }
                }).catch(() => {
                    checkbox.disabled = false;
                    checkbox.checked = !checkbox.checked;
                });
            };
        })();
        </script>
    <?php
}

function pizza_hub_render_cash_tab( $ajax_nonce ) {
    $orders_today = function_exists( 'wc_get_orders' ) ? wc_get_orders( array(
        'date_created' => '>=' . date( 'Y-m-d 00:00:00' ),
        'status'       => array( 'processing', 'completed', 'on-hold' ),
        'limit'        => -1,
    ) ) : array();

    $today_revenue = 0.0;
    $cash_sales    = 0.0;
    $card_sales    = 0.0;
    $nfc_sales     = 0.0;
    $open_orders   = 0;
    foreach ( $orders_today as $ord ) {
        $amt           = (float) $ord->get_total();
        $today_revenue += $amt;
        if ( in_array( $ord->get_status(), array( 'processing', 'on-hold' ), true ) ) {
            $open_orders++;
        }
        $method        = strtolower( (string) $ord->get_payment_method() );
        if ( false !== strpos( $method, 'cash' ) || false !== strpos( $method, 'cod' ) ) {
            $cash_sales += $amt;
        } elseif ( false !== strpos( $method, 'nfc' ) || false !== strpos( $method, 'borne' ) ) {
            $nfc_sales += $amt;
        } else {
            $card_sales += $amt;
        }
    }
    $vat_10_amt = round( $today_revenue * 0.10 / 1.10, 2 );
    $out_of_stock_count = 0;
    if ( function_exists( 'wc_get_products' ) ) {
        $oos_ids = wc_get_products( array(
            'status'       => 'publish',
            'stock_status' => 'outofstock',
            'limit'        => 200,
            'return'       => 'ids',
        ) );
        $out_of_stock_count = is_array( $oos_ids ) ? count( $oos_ids ) : 0;
    }
    ?>
    <style>
        .ph-close-grid { display:grid; grid-template-columns:1.35fr 1fr; gap:16px; margin-top:16px; }
        @media (max-width: 960px) { .ph-close-grid { grid-template-columns:1fr; } }
        .ph-denom-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px; margin:12px 0; }
        @media (max-width: 640px) { .ph-denom-grid { grid-template-columns:repeat(2, minmax(0, 1fr)); } }
        .ph-denom-item { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; border:1px solid rgba(28,25,23,0.1); border-radius:9px; background:#FFFFFF; }
        .ph-denom-item label { font-size:12.5px; font-weight:700; color:#1C1917; font-variant-numeric:tabular-nums; }
        .ph-denom-item input { width:62px; padding:5px 7px; border:1px solid rgba(28,25,23,0.18); border-radius:7px; text-align:right; font-size:13px; font-weight:700; font-variant-numeric:tabular-nums; }
        .ph-close-summary { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; padding:12px 14px; border-radius:10px; background:#F7F7F8; border:1px solid rgba(28,25,23,0.08); }
        .ph-close-summary strong { display:block; font-size:17px; color:#1C1917; font-variant-numeric:tabular-nums; margin-top:2px; }
        .ph-close-summary span { font-size:11.5px; color:#57534E; font-weight:600; }
        .ph-close-check { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 14px; border:1px solid rgba(28,25,23,0.09); border-radius:10px; background:#FFFFFF; margin-bottom:10px; }
        .ph-close-check p { margin:2px 0 0; font-size:12.5px; color:#57534E; }
        .ph-close-badge { padding:4px 9px; border-radius:7px; font-size:11.5px; font-weight:700; white-space:nowrap; }
        .ph-close-badge.is-ok { background:#ECFDF5; color:#065F46; }
        .ph-close-badge.is-warn { background:#FFFBEB; color:#92400E; }
    </style>

    <div class="ph-card">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; border-bottom: 1px solid #ECECEF; padding-bottom: 16px; margin-bottom: 20px;">
            <div>
                <h2 style="font-family: 'Plus Jakarta Sans', sans-serif; font-size: 21px; font-weight: 800; margin: 0;">Clôture de Caisse — <?php echo esc_html( date_i18n( 'd/m/Y' ) ); ?></h2>
                <p style="margin: 4px 0 0; font-size: 13px; color: #57534E;">Vérifiez vos tickets ouverts, comptez le tiroir espèces et réinitialisez vos ruptures pour demain.</p>
            </div>
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                <input type="date" id="ph-z-csv-date" value="<?php echo esc_attr( date( 'Y-m-d' ) ); ?>" class="ph-input" style="max-width: 170px;" />
                <button type="button" onclick="window.print()" class="ph-btn" style="background: #F7F7F8; color: #1C1917; border-color: rgba(28,25,23,0.14);">
                    Imprimer la feuille du soir
                </button>
                <button type="button" onclick="phExportZCsv()" class="ph-btn" style="background: #1C1917; color: #FFFFFF;">
                    Exporter le Z (CSV)
                </button>
            </div>
        </div>

        <div class="ph-kpi-grid" style="margin-bottom: 0;">
            <div class="ph-stat-card">
                <span class="ph-label">CA Total TTC (Jour)</span>
                <div class="ph-stat-num"><?php echo number_format( $today_revenue, 2, ',', ' ' ); ?> &euro;</div>
                <span style="font-size: 12px; color: #6B7280;">TVA 10% estimée : <?php echo number_format( $vat_10_amt, 2, ',', ' ' ); ?> &euro;</span>
            </div>
            <div class="ph-stat-card">
                <span class="ph-label">Borne Tactile &amp; NFC</span>
                <div class="ph-stat-num" style="color: #D62828;"><?php echo number_format( $nfc_sales, 2, ',', ' ' ); ?> &euro;</div>
                <span style="font-size: 12px; color: #6B7280;"><?php echo esc_html( count( $orders_today ) ); ?> commande(s)</span>
            </div>
            <div class="ph-stat-card">
                <span class="ph-label">Carte Bancaire / Web</span>
                <div class="ph-stat-num"><?php echo number_format( $card_sales, 2, ',', ' ' ); ?> &euro;</div>
                <span style="font-size: 12px; color: #6B7280;">CB TPE &amp; commande en ligne</span>
            </div>
            <div class="ph-stat-card">
                <span class="ph-label">Espèces Comptoir / POS</span>
                <div class="ph-stat-num" style="color: #16A34A;"><?php echo number_format( $cash_sales, 2, ',', ' ' ); ?> &euro;</div>
                <span style="font-size: 12px; color: #6B7280;">Encaissements cash</span>
            </div>
        </div>
    </div>

    <div class="ph-close-grid">
        <div class="ph-card" style="margin-top:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
                <h3 style="margin:0;font-size:15.5px;font-weight:700;color:#1C1917;">Comptage du tiroir-caisse</h3>
                <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;color:#57534E;">
                    Fond de caisse initial (€)
                    <input type="number" step="0.50" min="0" id="ph-close-float" value="150.00" class="ph-input" style="width:96px;padding:6px 8px;text-align:right;font-weight:700;">
                </label>
            </div>
            <p style="margin:0;font-size:12.5px;color:#57534E;">Saisissez le nombre de billets et de pièces présents dans le tiroir. L'écart avec les ventes espèces du jour se calcule instantanément.</p>

            <div class="ph-denom-grid" id="ph-denom-grid">
                <?php
                $denoms = array(
                    array( 'v' => 50, 'l' => '50 €' ),
                    array( 'v' => 20, 'l' => '20 €' ),
                    array( 'v' => 10, 'l' => '10 €' ),
                    array( 'v' => 5, 'l' => '5 €' ),
                    array( 'v' => 2, 'l' => '2 €' ),
                    array( 'v' => 1, 'l' => '1 €' ),
                    array( 'v' => 0.5, 'l' => '0,50 €' ),
                    array( 'v' => 0.2, 'l' => '0,20 €' ),
                    array( 'v' => 0.1, 'l' => '0,10 €' ),
                );
                foreach ( $denoms as $dn ) :
                    ?>
                    <div class="ph-denom-item">
                        <label><?php echo esc_html( $dn['l'] ); ?></label>
                        <input type="number" min="0" step="1" value="0" class="ph-denom-qty" data-val="<?php echo esc_attr( $dn['v'] ); ?>">
                    </div>
                <?php endforeach; ?>
            </div>

            <div class="ph-close-summary">
                <div>
                    <span>Total compté</span>
                    <strong id="ph-close-counted">0,00 €</strong>
                </div>
                <div>
                    <span>Attendu (fond + cash)</span>
                    <strong id="ph-close-expected"><?php echo number_format( 150.0 + $cash_sales, 2, ',', ' ' ); ?> €</strong>
                </div>
                <div>
                    <span>Écart de caisse</span>
                    <strong id="ph-close-diff" style="color:#57534E;">—</strong>
                </div>
            </div>
        </div>

        <div class="ph-card" style="margin-top:0;">
            <h3 style="margin:0 0 12px;font-size:15.5px;font-weight:700;color:#1C1917;">Vérifications de fin de service</h3>

            <div class="ph-close-check">
                <div>
                    <strong style="font-size:13.5px;color:#1C1917;">Tickets encore ouverts</strong>
                    <p><?php echo $open_orders > 0 ? esc_html( $open_orders ) . ' commande(s) toujours en préparation ou en attente.' : 'Aucune commande en cours, la cuisine est vide.'; ?></p>
                </div>
                <span class="ph-close-badge <?php echo $open_orders > 0 ? 'is-warn' : 'is-ok'; ?>">
                    <?php echo $open_orders > 0 ? esc_html( $open_orders ) . ' à vérifier' : 'Complet'; ?>
                </span>
            </div>

            <div class="ph-close-check">
                <div>
                    <strong style="font-size:13.5px;color:#1C1917;">Ruptures de stock à réinitialiser</strong>
                    <p id="ph-close-oos-txt"><?php echo $out_of_stock_count > 0 ? esc_html( $out_of_stock_count ) . ' plat(s) actuellement masqué(s) en rupture.' : 'Tous vos plats sont prêts pour le prochain service.'; ?></p>
                </div>
                <?php if ( $out_of_stock_count > 0 ) : ?>
                    <button type="button" id="ph-close-restore-oos" class="ph-btn" style="background:#1C1917;color:#FFFFFF;white-space:nowrap;">Tout réactiver</button>
                <?php else : ?>
                    <span class="ph-close-badge is-ok">Prêt</span>
                <?php endif; ?>
            </div>

            <div class="ph-close-check" style="margin-bottom:0;">
                <div>
                    <strong style="font-size:13.5px;color:#1C1917;">Export comptable journalier</strong>
                    <p>Archivez votre Z de caisse au format CSV pour votre expert-comptable.</p>
                </div>
                <button type="button" onclick="phExportZCsv()" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);white-space:nowrap;">Télécharger Z</button>
            </div>
            <div id="ph-close-fb" style="display:none;margin-top:10px;padding:9px 12px;border-radius:9px;font-size:12.5px;font-weight:600;"></div>
        </div>
    </div>

    <script>
    (function(){
        const cashSales = <?php echo wp_json_encode( round( $cash_sales, 2 ) ); ?>;
        const floatInp  = document.getElementById('ph-close-float');
        const countedEl = document.getElementById('ph-close-counted');
        const expEl     = document.getElementById('ph-close-expected');
        const diffEl    = document.getElementById('ph-close-diff');
        const grid      = document.getElementById('ph-denom-grid');

        function fmt(n) {
            return Number(n || 0).toFixed(2).replace('.', ',') + ' €';
        }
        function recalc() {
            if (!grid) return;
            let total = 0;
            let anyFilled = false;
            grid.querySelectorAll('.ph-denom-qty').forEach((inp) => {
                const q = Math.max(0, parseInt(inp.value, 10) || 0);
                if (q > 0) anyFilled = true;
                total += q * parseFloat(inp.dataset.val || '0');
            });
            const fl = Math.max(0, parseFloat(floatInp?.value || '0') || 0);
            const expected = fl + cashSales;
            const diff = Math.round((total - expected) * 100) / 100;
            if (countedEl) countedEl.textContent = fmt(total);
            if (expEl) expEl.textContent = fmt(expected);
            if (diffEl) {
                if (!anyFilled) {
                    diffEl.textContent = '—';
                    diffEl.style.color = '#57534E';
                } else {
                    diffEl.textContent = (diff > 0 ? '+' : '') + fmt(diff);
                    diffEl.style.color = Math.abs(diff) < 0.01 ? '#065F46' : (diff < 0 ? '#991B1B' : '#92400E');
                }
            }
        }
        if (grid) grid.addEventListener('input', recalc);
        if (floatInp) floatInp.addEventListener('input', recalc);

        const restoreBtn = document.getElementById('ph-close-restore-oos');
        const fb = document.getElementById('ph-close-fb');
        if (restoreBtn) {
            restoreBtn.addEventListener('click', () => {
                restoreBtn.disabled = true;
                restoreBtn.textContent = 'Réactivation...';
                fetch("<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>", {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({
                        action: 'pizza_hub_restore_all_stock',
                        nonce: "<?php echo esc_js( $ajax_nonce ); ?>"
                    })
                }).then(r => r.json()).then(res => {
                    if (res && res.success) {
                        const txt = document.getElementById('ph-close-oos-txt');
                        if (txt) txt.textContent = 'Tous vos plats sont prêts pour le prochain service.';
                        restoreBtn.outerHTML = '<span class="ph-close-badge is-ok">Prêt</span>';
                        if (fb) {
                            fb.style.display = 'block';
                            fb.style.background = '#ECFDF5';
                            fb.style.color = '#065F46';
                            fb.textContent = res.data?.message || 'Tous les plats ont été remis en stock.';
                        }
                    } else {
                        restoreBtn.disabled = false;
                        restoreBtn.textContent = 'Tout réactiver';
                    }
                }).catch(() => {
                    restoreBtn.disabled = false;
                    restoreBtn.textContent = 'Tout réactiver';
                });
            });
        }
    })();
    </script>
    <?php
}

add_action( 'wp_ajax_pizza_hub_repair_pages', 'pizza_hub_ajax_repair_pages' );
function pizza_hub_ajax_repair_pages() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    $created = array();
    $specs   = array(
        array( 'slug' => 'commander', 'title' => 'Commander', 'content' => '<!-- Page de commande Pizza Hub Storefront -->' ),
        array( 'slug' => 'suivi-commande', 'title' => 'Suivi de commande', 'content' => '<!-- Page de suivi Pizza Hub Storefront -->' ),
    );
    foreach ( $specs as $sp ) {
        if ( ! get_page_by_path( $sp['slug'] ) ) {
            $id = wp_insert_post( array(
                'post_title'   => $sp['title'],
                'post_name'    => $sp['slug'],
                'post_content' => $sp['content'],
                'post_status'  => 'publish',
                'post_type'    => 'page',
            ) );
            if ( $id && ! is_wp_error( $id ) ) {
                $created[] = '/' . $sp['slug'] . '/';
            }
        }
    }
    flush_rewrite_rules();
    wp_send_json_success( array(
        'created' => $created,
        'message' => ! empty( $created )
            ? 'Pages créées automatiquement : ' . implode( ', ', $created ) . '.'
            : 'Les pages /commander/ et /suivi-commande/ étaient déjà en place.',
    ) );
}

add_action( 'wp_ajax_pizza_hub_test_setup', 'pizza_hub_ajax_test_setup' );
function pizza_hub_ajax_test_setup() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    $hw          = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( (string) ( $hw['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( (string) ( $hw['tenant_id'] ?? 'default' ) ) ?: 'default';
    $license_key = sanitize_text_field( (string) ( $hw['license_key'] ?? '' ) );

    $checks = array();
    $node_ok = false;
    $node_msg = 'Adresse du serveur ou clé de licence manquante.';
    if ( '' !== $node_url && '' !== $license_key ) {
        $resp = wp_remote_get( $node_url . '/api/license/verify?tenant=' . rawurlencode( $tenant_id ), array(
            'headers'   => array( 'x-license-key' => $license_key, 'x-tenant-id' => $tenant_id ),
            'timeout'   => 5,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        ) );
        if ( ! is_wp_error( $resp ) && 200 === (int) wp_remote_retrieve_response_code( $resp ) ) {
            $body = json_decode( wp_remote_retrieve_body( $resp ), true );
            if ( ! empty( $body['valid'] ) ) {
                $node_ok  = true;
                $node_msg = 'Connecté (' . sanitize_text_field( (string) ( $body['tenant_name'] ?? $tenant_id ) ) . ').';
            } else {
                $node_msg = 'Serveur joignable mais clé de licence refusée. Vérifiez la clé et le Tenant ID.';
            }
        } else {
            $node_msg = 'Impossible de joindre le serveur. Vérifiez l\'URL renseignée.';
        }
    }
    $checks[] = array( 'ok' => $node_ok, 'label' => 'Serveur & Licence', 'detail' => $node_msg );

    $has_cmd   = (bool) get_page_by_path( 'commander' );
    $has_track = (bool) get_page_by_path( 'suivi-commande' );
    $checks[]  = array(
        'ok'     => ( $has_cmd && $has_track ),
        'label'  => 'Pages /commander/ et /suivi-commande/',
        'detail' => ( $has_cmd && $has_track ) ? 'En ligne et prêtes pour vos clients.' : 'Page(s) manquante(s) : créez-les en 1 clic depuis le Tableau de bord.',
    );

    $prod_cnt = function_exists( 'wc_get_products' ) ? count( wc_get_products( array( 'status' => 'publish', 'limit' => 50, 'return' => 'ids' ) ) ) : 0;
    $checks[] = array(
        'ok'     => $prod_cnt > 0,
        'label'  => 'Carte produits WooCommerce',
        'detail' => $prod_cnt > 0 ? $prod_cnt . ' plat(s) publié(s).' : 'Aucun plat publié. Ouvrez Ma Carte > Packs Métier pour démarrer.',
    );

    $is_sf    = ( 'pizza-hub-storefront' === wp_get_theme()->get_stylesheet() );
    $checks[] = array(
        'ok'     => $is_sf,
        'label'  => 'Thème vitrine Pizza Hub Storefront',
        'detail' => $is_sf ? 'Thème actif.' : 'Autre thème actif actuellement (Apparence > Thèmes).',
    );

    wp_send_json_success( array( 'checks' => $checks ) );
}

add_action( 'admin_post_pizza_hub_save_tpe_config', 'pizza_hub_handle_save_tpe_config' );
function pizza_hub_handle_save_tpe_config() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Accès refusé.' );
    }
    check_admin_referer( 'pizza_hub_tpe_nonce', 'ph_tpe_nonce' );

    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( (string) ( $hardware['tenant_id'] ?? 'default' ) ) ?: 'default';
    $license_key = sanitize_text_field( (string) ( $hardware['license_key'] ?? '' ) );
    $back_url    = admin_url( 'admin.php?page=pizza-hub-os&tab=settings' );

    $payload = array(
        'enabled'       => ! empty( $_POST['tpe_enabled'] ),
        'provider'      => sanitize_key( wp_unslash( $_POST['tpe_provider'] ?? 'simulator' ) ),
        'reader_id'     => sanitize_text_field( wp_unslash( $_POST['tpe_reader_id'] ?? '' ) ),
        'merchant_code' => sanitize_text_field( wp_unslash( $_POST['tpe_merchant_code'] ?? '' ) ),
        'api_key'       => sanitize_text_field( wp_unslash( $_POST['tpe_api_key'] ?? '' ) ),
    );
    update_option( 'pizza_hub_tpe_ui', array(
        'enabled'       => $payload['enabled'],
        'provider'      => $payload['provider'],
        'reader_id'     => $payload['reader_id'],
        'merchant_code' => $payload['merchant_code'],
    ) );

    if ( '' !== $node_url && '' !== $license_key ) {
        wp_remote_post( $node_url . '/api/tpe/config?tenant=' . rawurlencode( $tenant_id ), array(
            'headers'   => array(
                'Content-Type'  => 'application/json',
                'x-license-key' => $license_key,
                'x-tenant-id'   => $tenant_id,
            ),
            'body'      => wp_json_encode( $payload ),
            'timeout'   => 6,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        ) );
    }

    wp_safe_redirect( add_query_arg( 'billing_msg', rawurlencode( 'Configuration du terminal CB physique (TPE) enregistrée.' ), $back_url ) );
    exit;
}

add_action( 'admin_post_pizza_hub_open_billing_portal', 'pizza_hub_handle_open_billing_portal' );
function pizza_hub_handle_open_billing_portal() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Accès refusé.' );
    }
    check_admin_referer( 'pizza_hub_billing_portal_nonce', 'ph_bp_nonce' );

    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( (string) ( $hardware['tenant_id'] ?? 'default' ) ) ?: 'default';
    $license_key = sanitize_text_field( (string) ( $hardware['license_key'] ?? '' ) );
    $back_url    = admin_url( 'admin.php?page=pizza-hub-os&tab=settings' );

    if ( '' === $node_url || '' === $license_key ) {
        wp_safe_redirect( add_query_arg( 'billing_msg', rawurlencode( 'Configurez d\'abord votre serveur et votre clé de licence.' ), $back_url ) );
        exit;
    }

    $resp = wp_remote_post( $node_url . '/api/tenant/billing-portal?tenant=' . rawurlencode( $tenant_id ), array(
        'headers'   => array(
            'Content-Type'  => 'application/json',
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'body'      => '{}',
        'timeout'   => 8,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    ) );

    if ( is_wp_error( $resp ) ) {
        wp_safe_redirect( add_query_arg( 'billing_msg', rawurlencode( 'Serveur temporairement injoignable.' ), $back_url ) );
        exit;
    }

    $body = json_decode( wp_remote_retrieve_body( $resp ), true );
    if ( 200 === wp_remote_retrieve_response_code( $resp ) && ! empty( $body['url'] ) ) {
        $portal_url = esc_url_raw( (string) $body['url'] );
        $parsed_p   = wp_parse_url( $portal_url );
        $p_scheme   = strtolower( (string) ( $parsed_p['scheme'] ?? '' ) );
        $p_host     = strtolower( (string) ( $parsed_p['host'] ?? '' ) );
        if ( 'https' === $p_scheme && ( 'billing.stripe.com' === $p_host || '.stripe.com' === substr( $p_host, -11 ) ) ) {
            wp_redirect( $portal_url );
            exit;
        }
    }

    $err = ! empty( $body['error'] ) ? (string) $body['error'] : 'Portail de facturation indisponible pour cet établissement.';
    wp_safe_redirect( add_query_arg( 'billing_msg', rawurlencode( $err ), $back_url ) );
    exit;
}

function pizza_hub_render_settings_tab( $branding, $hardware, $node_url ) {
    $tenant_id     = $hardware['tenant_id'] ?? 'default';
    $license_key   = $hardware['license_key'] ?? '';
    $stripe        = get_option( 'pizza_hub_stripe', array() );
    $notifications = get_option( 'pizza_hub_notifications', array() );
    $use_bridge    = ! empty( $hardware['use_local_bridge'] );

    // Statut licence & facturation (lecture rapide, cache transient 60s)
    $billing_info = null;
    if ( '' !== rtrim( (string) $node_url, '/' ) && '' !== $license_key ) {
        $b_key        = 'ph_billing_st_' . md5( $node_url . '|' . $tenant_id );
        $billing_info = get_transient( $b_key );
        if ( false === $billing_info ) {
            $b_resp = wp_remote_get( rtrim( (string) $node_url, '/' ) . '/api/tenant/billing-status?tenant=' . rawurlencode( $tenant_id ), array(
                'headers'   => array(
                    'x-license-key' => $license_key,
                    'x-tenant-id'   => $tenant_id,
                ),
                'timeout'   => 3,
                'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
            ) );
            $billing_info = ( ! is_wp_error( $b_resp ) && 200 === wp_remote_retrieve_response_code( $b_resp ) )
                ? json_decode( wp_remote_retrieve_body( $b_resp ), true )
                : array();
            set_transient( $b_key, is_array( $billing_info ) ? $billing_info : array(), 60 );
        }
    }
    ?>
    <?php if ( ! empty( $_GET['billing_msg'] ) ) : ?>
        <div class="notice notice-info" style="padding:12px 16px;border-radius:8px;margin-bottom:16px;">
            <p style="margin:0;font-weight:600;"><?php echo esc_html( sanitize_text_field( wp_unslash( $_GET['billing_msg'] ) ) ); ?></p>
        </div>
    <?php endif; ?>

    <?php if ( is_array( $billing_info ) && ! empty( $billing_info['tenant_id'] ) ) : ?>
        <?php
        $b_status = (string) ( $billing_info['status'] ?? 'active' );
        $b_exp    = (string) ( $billing_info['expires_at'] ?? '' );
        $b_days   = isset( $billing_info['days_remaining'] ) ? (int) $billing_info['days_remaining'] : null;
        $b_label  = 'Actif';
        $b_bg     = '#ECFDF5';
        $b_col    = '#065F46';
        if ( 'past_due' === $b_status ) {
            $b_label = 'Paiement à régulariser (grâce active)';
            $b_bg    = '#FFFBEB';
            $b_col   = '#92400E';
        } elseif ( 'suspended' === $b_status || 'expired' === $b_status ) {
            $b_label = 'Licence suspendue / expirée';
            $b_bg    = '#FEF2F2';
            $b_col   = '#991B1B';
        } elseif ( 'trial' === (string) ( $billing_info['plan'] ?? '' ) ) {
            $b_label = 'Période d\'essai';
            $b_bg    = '#EEF2FF';
            $b_col   = '#3730A3';
        }
        ?>
        <div class="ph-card" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
            <div>
                <div style="font-size:15px;font-weight:600;color:#1C1917;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span>Statut de votre licence et facturation</span>
                    <span style="padding:3px 10px;border-radius:999px;font-size:12px;font-weight:500;background:<?php echo esc_attr( $b_bg ); ?>;color:<?php echo esc_attr( $b_col ); ?>;"><?php echo esc_html( $b_label ); ?></span>
                </div>
                <div style="font-size:12.5px;color:#57534E;margin-top:4px;font-variant-numeric:tabular-nums;">
                    <?php if ( '' !== $b_exp ) : ?>
                        Échéance : <strong><?php echo esc_html( $b_exp ); ?></strong>
                        <?php if ( null !== $b_days && $b_days >= 0 && $b_days <= 60 ) : ?>
                            (<?php echo esc_html( (string) $b_days ); ?> jour(s) restant(s))
                        <?php endif; ?>
                    <?php endif; ?>
                </div>
            </div>
            <?php if ( ! empty( $billing_info['has_stripe_portal'] ) ) : ?>
                <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="margin:0;">
                    <input type="hidden" name="action" value="pizza_hub_open_billing_portal" />
                    <?php wp_nonce_field( 'pizza_hub_billing_portal_nonce', 'ph_bp_nonce' ); ?>
                    <button type="submit" class="ph-btn" style="background:#1C1917;color:#FFFFFF;font-size:12.5px;padding:9px 16px;">
                        Gérer mon abonnement et mes factures
                    </button>
                </form>
            <?php endif; ?>
        </div>
    <?php endif; ?>

    <form method="post" action="?page=pizza-hub-os&tab=settings">
        <?php wp_nonce_field( 'pizza_hub_admin_action', 'pizza_hub_nonce' ); ?>
        <input type="hidden" name="pizza_hub_save_settings" value="1" />

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="ph-set-tab is-active" data-set-pane="conn" style="padding:8px 14px;border-radius:9px;border:1px solid #1C1917;background:#1C1917;color:#FFFFFF;font-size:12.5px;font-weight:700;cursor:pointer;">Connexion &amp; Imprimante</button>
                <button type="button" class="ph-set-tab" data-set-pane="stripe" style="padding:8px 14px;border-radius:9px;border:1px solid rgba(28,25,23,0.14);background:#FFFFFF;color:#1C1917;font-size:12.5px;font-weight:700;cursor:pointer;">Paiement Stripe</button>
                <button type="button" class="ph-set-tab" data-set-pane="alerts" style="padding:8px 14px;border-radius:9px;border:1px solid rgba(28,25,23,0.14);background:#FFFFFF;color:#1C1917;font-size:12.5px;font-weight:700;cursor:pointer;">Alertes SMS &amp; Email</button>
            </div>
            <button type="submit" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">Enregistrer les réglages</button>
        </div>

        <div class="ph-card ph-set-pane" data-pane-id="conn">
            <h2 class="ph-card-title">Connexion du restaurant, Licence &amp; Imprimante 80mm</h2>
            <p style="font-size: 13px; color: #57534E; margin-top: 0; margin-bottom: 18px;">Pour le logo, les couleurs et les thèmes, utilisez <strong>Design &amp; Modules</strong> ou <strong>Studio Borne</strong>.</p>

            <div class="ph-form-row">
                <label class="ph-label" for="ph-node-endpoint">URL Serveur Node.js (Apps Borne / POS / KDS / Retrait / TV)</label>
                <input id="ph-node-endpoint" type="url" name="node_endpoint" class="ph-input" value="<?php echo esc_attr( $node_url ); ?>" required />
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;max-width:520px;">
                <div class="ph-form-row">
                    <label class="ph-label" for="ph-tenant-id">ID Tenant (Restaurant)</label>
                    <input id="ph-tenant-id" type="text" name="tenant_id" class="ph-input" value="<?php echo esc_attr( $tenant_id ); ?>" required />
                </div>
                <div class="ph-form-row">
                    <label class="ph-label" for="ph-license-key">Clé de licence (x-license-key)</label>
                    <input id="ph-license-key" type="text" name="license_key" class="ph-input" style="font-family:monospace;" value="<?php echo esc_attr( $license_key ); ?>" placeholder="PH-XXXX-XXXX" required />
                </div>
            </div>

            <div class="ph-form-row" style="background:#F7F7F8;border:1px solid #ECECEF;border-radius:12px;padding:12px 16px;max-width:560px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                    <div>
                        <span class="ph-label" style="margin-bottom:2px;">Diagnostic complet de votre installation</span>
                        <div id="ph-node-status-text" style="font-weight:700;font-size:13px;color:#1C1917;">Vérifiez en 1 clic votre licence, vos pages et votre carte.</div>
                    </div>
                    <button type="button" id="ph-run-diag-btn" class="ph-btn" style="background:#1C1917;color:#FFFFFF;font-size:12px;padding:8px 14px;">
                        Lancer le diagnostic
                    </button>
                </div>
                <div id="ph-diag-results" style="display:none;margin-top:12px;display:flex;flex-direction:column;gap:6px;"></div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;max-width:520px;">
                <div class="ph-form-row">
                    <label class="ph-label" for="ph-printer-ip">IP Imprimante ESC/POS 80mm</label>
                    <input id="ph-printer-ip" type="text" name="printer_ip" class="ph-input" value="<?php echo esc_attr( $hardware['printer_ip'] ?? '192.168.1.200' ); ?>" />
                </div>
                <div class="ph-form-row">
                    <label class="ph-label" for="ph-printer-port">Port ESC/POS</label>
                    <input id="ph-printer-port" type="number" name="printer_port" class="ph-input" value="<?php echo esc_attr( $hardware['printer_port'] ?? 9100 ); ?>" />
                </div>
            </div>

            <div class="ph-form-row">
                <label style="font-weight:700;font-size:13px;display:flex;align-items:center;gap:8px;cursor:pointer;">
                    <input type="checkbox" name="use_local_bridge" value="1" <?php checked( $use_bridge ); ?> />
                    Activer le Pont d'Impression Local Silencieux (<code>http://localhost:9100/print</code>) avec fallback <code>window.print()</code>
                </label>
            </div>
        </div>

        <div class="ph-card ph-set-pane" data-pane-id="stripe" style="display:none;">
            <h2 class="ph-card-title">Paiement en Ligne Stripe (CB, Apple Pay &amp; Google Pay)</h2>
            <p style="font-size: 13px; color: #6B7280; margin-top: 0; margin-bottom: 16px;">
                Laissez les clés vides pour conserver automatiquement le <strong>Mode Démo / Paiement au comptoir</strong> sur le site et l'application mobile.
            </p>
            <div class="ph-form-row">
                <label class="ph-label" for="ph-stripe-mode">Mode Stripe</label>
                <select id="ph-stripe-mode" name="stripe_mode" class="ph-select" style="max-width:240px;">
                    <option value="test" <?php selected( $stripe['mode'] ?? 'test', 'test' ); ?>>Mode Test (Sandbox)</option>
                    <option value="live" <?php selected( $stripe['mode'] ?? 'test', 'live' ); ?>>Mode Production (Live)</option>
                </select>
            </div>
            <div class="ph-form-row">
                <label class="ph-label" for="ph-stripe-pk">Clé Publique Stripe (<code>pk_test_...</code> ou <code>pk_live_...</code>)</label>
                <input id="ph-stripe-pk" type="text" name="stripe_publishable_key" class="ph-input" style="font-family:monospace;" value="<?php echo esc_attr( $stripe['publishable_key'] ?? '' ); ?>" placeholder="pk_test_..." />
            </div>
            <div class="ph-form-row">
                <label class="ph-label" for="ph-stripe-sk">Clé Secrète Stripe (<code>sk_test_...</code> — transmise au serveur Node.js)</label>
                <input id="ph-stripe-sk" type="password" name="stripe_secret_key" class="ph-input" style="font-family:monospace;" value="" placeholder="<?php echo ! empty( $stripe['has_secret'] ) ? '•••••••• (clé enregistrée — laisser vide pour conserver)' : 'sk_test_...'; ?>" autocomplete="new-password" />
            </div>
            <div class="ph-form-row">
                <label class="ph-label" for="ph-stripe-wh">Webhook Secret Stripe (<code>whsec_...</code>)</label>
                <input id="ph-stripe-wh" type="password" name="stripe_webhook_secret" class="ph-input" style="font-family:monospace;" value="" placeholder="<?php echo ! empty( $stripe['has_webhook'] ) ? '•••••••• (enregistré — laisser vide pour conserver)' : 'whsec_...'; ?>" autocomplete="new-password" />
            </div>
        </div>

        <div class="ph-card ph-set-pane" data-pane-id="alerts" style="display:none;">
            <h2 class="ph-card-title">Alertes Client Automatiques (SMS &amp; Email « Commande Prête »)</h2>
            <p style="font-size: 13px; color: #6B7280; margin-top: 0; margin-bottom: 16px;">
                En plus des notifications Web Push PWA natives (générées automatiquement), déclenchez un SMS (Brevo / Twilio / Make / n8n) ou un e-mail dès qu'un ticket passe à <strong>PRÊT</strong> sur le KDS.
            </p>
            <div class="ph-form-row">
                <label class="ph-label" for="ph-sms-webhook">URL Webhook SMS (optionnel — reçoit JSON <code>{order_id, phone, client_name, message}</code>)</label>
                <input id="ph-sms-webhook" type="url" name="sms_webhook_url" class="ph-input" value="<?php echo esc_attr( $notifications['sms_webhook_url'] ?? '' ); ?>" placeholder="https://hook.eu1.make.com/..." />
            </div>
            <div class="ph-form-row">
                <label style="font-weight:700;font-size:13px;display:flex;align-items:center;gap:8px;cursor:pointer;">
                    <input type="checkbox" name="enable_ready_email" value="1" <?php checked( ! empty( $notifications['enable_ready_email'] ) ); ?> />
                    Envoyer automatiquement un e-mail WordPress (« Votre commande #XX est prête ! ») si l'e-mail client est renseigné
                </label>
            </div>
        </div>

        <button type="submit" class="ph-btn" style="background: #B91C1C; color: #FFFFFF; padding: 12px 24px;">
            Enregistrer et synchroniser les réglages
        </button>
    </form>

    <?php
    $tpe_ui = get_option( 'pizza_hub_tpe_ui', array() );
    $tpe_prov = (string) ( $tpe_ui['provider'] ?? 'simulator' );
    ?>
    <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="margin-top: 22px;">
        <input type="hidden" name="action" value="pizza_hub_save_tpe_config" />
        <?php wp_nonce_field( 'pizza_hub_tpe_nonce', 'ph_tpe_nonce' ); ?>
        <div class="ph-card">
            <h2 class="ph-card-title">4. Terminal CB Physique (TPE — Stripe Terminal / SumUp)</h2>
            <p style="font-size: 13px; color: #57534E; margin-top: 0; margin-bottom: 16px;">
                Connectez un lecteur physique pour encaisser sans ressaisir le montant sur votre Borne tactile ou votre Caisse POS.
            </p>
            <div class="ph-form-row">
                <label style="font-weight:500;font-size:13px;display:flex;align-items:center;gap:8px;cursor:pointer;">
                    <input type="checkbox" name="tpe_enabled" value="1" <?php checked( ! empty( $tpe_ui['enabled'] ) ); ?> />
                    Activer le pilotage automatique du terminal CB physique
                </label>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;max-width:680px;">
                <div class="ph-form-row">
                    <label class="ph-label" for="ph-tpe-provider">Modèle / Pilote TPE</label>
                    <select id="ph-tpe-provider" name="tpe_provider" class="ph-select">
                        <option value="simulator" <?php selected( $tpe_prov, 'simulator' ); ?>>Mode Simulateur (Test sans lecteur)</option>
                        <option value="stripe_terminal" <?php selected( $tpe_prov, 'stripe_terminal' ); ?>>Stripe Terminal (WisePOS E / S700)</option>
                        <option value="sumup" <?php selected( $tpe_prov, 'sumup' ); ?>>SumUp Cloud API (SumUp Solo)</option>
                    </select>
                </div>
                <div class="ph-form-row">
                    <label class="ph-label" for="ph-tpe-reader">Identifiant lecteur (Reader ID)</label>
                    <input id="ph-tpe-reader" type="text" name="tpe_reader_id" class="ph-input" style="font-family:monospace;" value="<?php echo esc_attr( $tpe_ui['reader_id'] ?? '' ); ?>" placeholder="tmr_... ou rdr_..." />
                </div>
                <div class="ph-form-row">
                    <label class="ph-label" for="ph-tpe-merchant">Code Marchand (SumUp uniquement)</label>
                    <input id="ph-tpe-merchant" type="text" name="tpe_merchant_code" class="ph-input" style="font-family:monospace;" value="<?php echo esc_attr( $tpe_ui['merchant_code'] ?? '' ); ?>" placeholder="MXXXXXX" />
                </div>
                <div class="ph-form-row">
                    <label class="ph-label" for="ph-tpe-key">Clé API TPE (laisser vide pour conserver)</label>
                    <input id="ph-tpe-key" type="password" name="tpe_api_key" class="ph-input" style="font-family:monospace;" value="" placeholder="sk_live_... ou sup_sk_..." autocomplete="new-password" />
                </div>
            </div>
            <button type="submit" class="ph-btn" style="background: #1C1917; color: #FFFFFF; padding: 10px 20px;">
                Enregistrer la configuration TPE
            </button>
        </div>
    </form>
    <script>
    (function(){
        const tabs = Array.from(document.querySelectorAll('.ph-set-tab'));
        const panes = Array.from(document.querySelectorAll('.ph-set-pane'));
        tabs.forEach((btn) => {
            btn.addEventListener('click', () => {
                const target = btn.dataset.setPane;
                tabs.forEach((t) => {
                    const active = t === btn;
                    t.classList.toggle('is-active', active);
                    t.style.background = active ? '#1C1917' : '#FFFFFF';
                    t.style.color = active ? '#FFFFFF' : '#1C1917';
                    t.style.borderColor = active ? '#1C1917' : 'rgba(28,25,23,0.14)';
                });
                panes.forEach((p) => {
                    p.style.display = (p.dataset.paneId === target) ? '' : 'none';
                });
            });
        });

        const diagBtn = document.getElementById('ph-run-diag-btn');
        const diagBox = document.getElementById('ph-diag-results');
        if (diagBtn && diagBox) {
            diagBtn.addEventListener('click', () => {
                diagBtn.disabled = true;
                diagBtn.textContent = 'Vérification...';
                fetch("<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>", {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({
                        action: 'pizza_hub_test_setup',
                        nonce: "<?php echo esc_js( wp_create_nonce( 'pizza_hub_ajax_nonce' ) ); ?>"
                    })
                }).then(r => r.json()).then(res => {
                    diagBtn.disabled = false;
                    diagBtn.textContent = 'Relancer le diagnostic';
                    if (res && res.success && Array.isArray(res.data?.checks)) {
                        diagBox.style.display = 'flex';
                        diagBox.innerHTML = res.data.checks.map((c) =>
                            '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:8px;background:#FFFFFF;border:1px solid ' + (c.ok ? '#A7F3D0' : '#FDE68A') + ';font-size:12px;">' +
                            '<div><strong style="color:#1C1917;">' + (c.ok ? '✓ ' : '! ') + c.label + '</strong><div style="color:#57534E;margin-top:2px;">' + c.detail + '</div></div>' +
                            '<span style="font-weight:700;color:' + (c.ok ? '#065F46' : '#92400E') + ';white-space:nowrap;">' + (c.ok ? 'OK' : 'À vérifier') + '</span>' +
                            '</div>'
                        ).join('');
                    }
                }).catch(() => {
                    diagBtn.disabled = false;
                    diagBtn.textContent = 'Lancer le diagnostic';
                });
            });
        }
    })();
    </script>
    <?php
}
