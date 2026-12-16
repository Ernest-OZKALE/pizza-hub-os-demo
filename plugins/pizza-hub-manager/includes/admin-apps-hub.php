<?php
/**
 * Onglet Applications & Déploiement (1-Clic) — Hub de lancement Kiosque, POS, KDS, Retrait, TV & Mobile PWA.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Retourne la liste des écrans / postes personnalisés (Multi-TV, Multi-KDS, Multi-Bornes, Multi-Caisses).
 */
function pizza_hub_get_multi_screens() {
    $list = get_option( 'pizza_hub_multi_screens', array() );
    return is_array( $list ) ? array_values( $list ) : array();
}

/**
 * Construit l'URL dédiée d'un écran / poste personnalisé.
 */
function pizza_hub_build_multi_screen_url( $node_url, $tenant_id, $sc ) {
    $base = rtrim( (string) $node_url, '/' );
    $type = sanitize_key( $sc['type'] ?? 'tv' );
    $args = array( 'tenant' => $tenant_id );

    if ( 'tv' === $type ) {
        $path = '/tv-menu.html';
        if ( ! empty( $sc['name'] ) ) {
            $args['title'] = (string) $sc['name'];
        }
        if ( ! empty( $sc['cats'] ) && is_array( $sc['cats'] ) ) {
            $args['cats'] = implode( ',', array_map( 'sanitize_title', $sc['cats'] ) );
        }
        if ( isset( $sc['tv_rotate'] ) && '0' === (string) $sc['tv_rotate'] ) {
            $args['rotate'] = '0';
        }
    } elseif ( 'kds' === $type ) {
        $path = '/kitchen.kds2.html';
        if ( ! empty( $sc['name'] ) ) {
            $args['label'] = (string) $sc['name'];
        }
        if ( ! empty( $sc['kds_post'] ) && 'all' !== $sc['kds_post'] ) {
            $args['post'] = sanitize_key( $sc['kds_post'] );
        }
        if ( ! empty( $sc['kds_stage'] ) && 'all' !== $sc['kds_stage'] ) {
            $args['station'] = sanitize_key( $sc['kds_stage'] );
        }
    } elseif ( 'kiosk' === $type ) {
        $path = '/kiosk.html';
        if ( ! empty( $sc['name'] ) ) {
            $args['kiosk_name'] = (string) $sc['name'];
        }
        if ( ! empty( $sc['cats'] ) && is_array( $sc['cats'] ) ) {
            $args['cats'] = implode( ',', array_map( 'sanitize_title', $sc['cats'] ) );
        }
        if ( ! empty( $sc['kiosk_mode'] ) && in_array( $sc['kiosk_mode'], array( 'dine_in', 'takeaway' ), true ) ) {
            $args['mode'] = $sc['kiosk_mode'];
        }
        if ( isset( $sc['kiosk_printer'] ) && '0' === (string) $sc['kiosk_printer'] ) {
            $args['printer'] = '0';
        }
    } else {
        $path = '/pos.html';
        if ( ! empty( $sc['name'] ) ) {
            $args['pos_name'] = (string) $sc['name'];
        }
        if ( ! empty( $sc['pos_bridge'] ) ) {
            $args['bridge'] = esc_url_raw( $sc['pos_bridge'] );
        }
    }

    return add_query_arg( $args, $base . $path );
}

/**
 * Traitement ajout / suppression / pack exemple du Gestionnaire Multi-Écrans.
 */
add_action( 'admin_init', 'pizza_hub_handle_multi_screens_save' );
function pizza_hub_handle_multi_screens_save() {
    if ( ! isset( $_POST['pizza_hub_multi_screen_action'] ) || ! check_admin_referer( 'pizza_hub_multi_screens_nonce_act', 'pizza_hub_multi_screens_nonce' ) ) {
        return;
    }
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Accès refusé.' );
    }

    $act  = sanitize_key( wp_unslash( $_POST['pizza_hub_multi_screen_action'] ) );
    $list = pizza_hub_get_multi_screens();

    if ( 'add' === $act || 'save' === $act ) {
        $edit_id = sanitize_key( wp_unslash( $_POST['ms_id'] ?? '' ) );
        $type    = sanitize_key( wp_unslash( $_POST['ms_type'] ?? 'kiosk' ) );
        if ( ! in_array( $type, array( 'tv', 'kds', 'kiosk', 'pos' ), true ) ) {
            $type = 'kiosk';
        }
        $name = sanitize_text_field( wp_unslash( $_POST['ms_name'] ?? '' ) );
        if ( '' === $name ) {
            $defaults_names = array(
                'tv'    => 'TV Menu #' . ( count( $list ) + 1 ),
                'kds'   => 'Écran Cuisine #' . ( count( $list ) + 1 ),
                'kiosk' => 'Borne #' . ( count( $list ) + 1 ),
                'pos'   => 'Caisse #' . ( count( $list ) + 1 ),
            );
            $name = $defaults_names[ $type ];
        }

        $raw_cats   = isset( $_POST['ms_cats'] ) && is_array( $_POST['ms_cats'] ) ? wp_unslash( $_POST['ms_cats'] ) : array();
        $cats       = array_values( array_filter( array_map( 'sanitize_title', $raw_cats ) ) );
        $kds_post   = sanitize_key( wp_unslash( $_POST['ms_kds_post'] ?? 'all' ) );
        $kds_stage  = sanitize_key( wp_unslash( $_POST['ms_kds_stage'] ?? 'all' ) );
        $kiosk_mode = sanitize_key( wp_unslash( $_POST['ms_kiosk_mode'] ?? 'choice' ) );
        $pos_bridge = esc_url_raw( trim( (string) wp_unslash( $_POST['ms_pos_bridge'] ?? '' ) ) );

        $entry = array(
            'id'         => '' !== $edit_id ? $edit_id : ( 'sc_' . substr( md5( uniqid( '', true ) ), 0, 8 ) ),
            'type'       => $type,
            'name'       => $name,
            'cats'       => $cats,
            'tv_rotate'  => ! empty( $_POST['ms_tv_rotate'] ) ? '1' : '0',
            'kds_post'   => in_array( $kds_post, array( 'all', 'hot', 'fryer', 'cold' ), true ) ? $kds_post : 'all',
            'kds_stage'  => in_array( $kds_stage, array( 'all', 'prep', 'oven', 'ready' ), true ) ? $kds_stage : 'all',
            'kiosk_mode'    => in_array( $kiosk_mode, array( 'choice', 'dine_in', 'takeaway' ), true ) ? $kiosk_mode : 'choice',
            'kiosk_printer' => ! empty( $_POST['ms_kiosk_printer'] ) ? '1' : '0',
            'pos_bridge'    => $pos_bridge,
        );

        $updated = false;
        if ( '' !== $edit_id ) {
            foreach ( $list as $idx => $existing ) {
                if ( ( $existing['id'] ?? '' ) === $edit_id ) {
                    $list[ $idx ] = $entry;
                    $updated      = true;
                    break;
                }
            }
        }
        if ( ! $updated ) {
            $list[] = $entry;
        }
        update_option( 'pizza_hub_multi_screens', array_values( $list ), false );
    } elseif ( 'duplicate' === $act ) {
        $dup_id = sanitize_key( wp_unslash( $_POST['ms_id'] ?? '' ) );
        foreach ( $list as $existing ) {
            if ( ( $existing['id'] ?? '' ) === $dup_id ) {
                $copy         = $existing;
                $copy['id']   = 'sc_' . substr( md5( uniqid( '', true ) ), 0, 8 );
                $copy['name'] = ( $existing['name'] ?? 'Écran' ) . ' (copie)';
                $list[]       = $copy;
                break;
            }
        }
        update_option( 'pizza_hub_multi_screens', array_values( $list ), false );
    } elseif ( 'delete' === $act ) {
        $del_id = sanitize_key( wp_unslash( $_POST['ms_id'] ?? '' ) );
        $list   = array_values( array_filter( $list, function( $item ) use ( $del_id ) {
            return ( $item['id'] ?? '' ) !== $del_id;
        } ) );
        update_option( 'pizza_hub_multi_screens', $list, false );
    } elseif ( 'seed_preset' === $act ) {
        $presets = array(
            array( 'id' => 'sc_tv1', 'type' => 'tv', 'name' => 'TV Gauche — Pizzas & Formules', 'cats' => array( 'pizzas', 'menus-box', 'formules' ), 'tv_rotate' => '0' ),
            array( 'id' => 'sc_tv2', 'type' => 'tv', 'name' => 'TV Droite — Burgers, Desserts & Boissons', 'cats' => array( 'burgers-smash', 'burgers', 'desserts', 'boissons' ), 'tv_rotate' => '1' ),
            array( 'id' => 'sc_kds1', 'type' => 'kds', 'name' => 'KDS Four & Chaud', 'kds_post' => 'hot', 'kds_stage' => 'all' ),
            array( 'id' => 'sc_kds2', 'type' => 'kds', 'name' => 'KDS Bar, Boissons & Desserts', 'kds_post' => 'cold', 'kds_stage' => 'all' ),
            array( 'id' => 'sc_kiosk1', 'type' => 'kiosk', 'name' => 'Borne #1 Entrée', 'cats' => array(), 'kiosk_mode' => 'choice' ),
            array( 'id' => 'sc_pos1', 'type' => 'pos', 'name' => 'Caisse #1 Comptoir', 'pos_bridge' => '' ),
        );
        $existing_ids = array_column( $list, 'id' );
        foreach ( $presets as $p ) {
            if ( ! in_array( $p['id'], $existing_ids, true ) ) {
                $list[] = $p;
            }
        }
        update_option( 'pizza_hub_multi_screens', $list, false );
    }

    wp_safe_redirect( add_query_arg( array( 'page' => 'pizza-hub-os', 'tab' => 'apps', 'saved' => '1' ), admin_url( 'admin.php' ) ) );
    exit;
}

add_action( 'wp_ajax_pizza_hub_device_action', 'pizza_hub_ajax_device_action' );
function pizza_hub_ajax_device_action() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( (string) ( $hardware['tenant_id'] ?? 'default' ) ) ?: 'default';
    $license_key = sanitize_text_field( (string) ( $hardware['license_key'] ?? '' ) );
    if ( '' === $node_url || '' === $license_key ) {
        wp_send_json_error( array( 'message' => 'Configurez d\'abord votre clé de licence dans Réglages.' ), 400 );
    }

    $op = sanitize_key( wp_unslash( $_POST['op'] ?? '' ) );
    if ( 'pair' === $op ) {
        $role = sanitize_key( wp_unslash( $_POST['role'] ?? 'pos' ) );
        if ( ! in_array( $role, array( 'pos', 'kds', 'driver', 'kiosk', 'tv', 'pickup' ), true ) ) {
            $role = 'pos';
        }
        $resp = wp_remote_post( $node_url . '/api/devices/pairing-code?tenant=' . rawurlencode( $tenant_id ), array(
            'headers'   => array(
                'Content-Type'  => 'application/json',
                'x-license-key' => $license_key,
                'x-tenant-id'   => $tenant_id,
            ),
            'body'      => wp_json_encode( array( 'role' => $role, 'label' => strtoupper( $role ) ) ),
            'timeout'   => 6,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        ) );
    } elseif ( 'local_lock' === $op ) {
        $local_lock_enabled     = ! empty( $_POST['local_lock_enabled'] ) && '1' === (string) $_POST['local_lock_enabled'];
        $require_screen_pairing = ! empty( $_POST['require_screen_pairing'] ) && '1' === (string) $_POST['require_screen_pairing'];
        $add_current_ip         = ! empty( $_POST['add_current_ip'] ) && '1' === (string) $_POST['add_current_ip'];
        $allowed_ips            = sanitize_text_field( wp_unslash( $_POST['allowed_ips'] ?? '' ) );
        $client_ip              = sanitize_text_field( $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '' );
        if ( $add_current_ip && '' !== $client_ip ) {
            $allowed_ips = trim( $allowed_ips . ' ' . $client_ip );
        }
        $resp = wp_remote_post( $node_url . '/api/devices/local-lock?tenant=' . rawurlencode( $tenant_id ), array(
            'headers'   => array(
                'Content-Type'  => 'application/json',
                'x-license-key' => $license_key,
                'x-tenant-id'   => $tenant_id,
            ),
            'body'      => wp_json_encode( array(
                'local_lock_enabled'     => $local_lock_enabled,
                'require_screen_pairing' => $require_screen_pairing,
                'allowed_ips'            => $allowed_ips,
            ) ),
            'timeout'   => 6,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        ) );
    } elseif ( 'revoke' === $op ) {
        $scope = ( 'driver' === sanitize_key( wp_unslash( $_POST['scope'] ?? 'all' ) ) ) ? 'driver' : 'all';
        $resp  = wp_remote_post( $node_url . '/api/devices/revoke?tenant=' . rawurlencode( $tenant_id ), array(
            'headers'   => array(
                'Content-Type'  => 'application/json',
                'x-license-key' => $license_key,
                'x-tenant-id'   => $tenant_id,
            ),
            'body'      => wp_json_encode( array( 'scope' => $scope ) ),
            'timeout'   => 6,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        ) );
    } else {
        wp_send_json_error( array( 'message' => 'Action inconnue.' ), 400 );
    }

    if ( is_wp_error( $resp ) ) {
        wp_send_json_error( array( 'message' => $resp->get_error_message() ), 502 );
    }
    $code = wp_remote_retrieve_response_code( $resp );
    $body = json_decode( wp_remote_retrieve_body( $resp ), true );
    if ( $code >= 200 && $code < 300 && is_array( $body ) ) {
        wp_send_json_success( $body );
    }
    wp_send_json_error( array( 'message' => $body['error'] ?? ( 'Erreur serveur (' . $code . ')' ) ), $code ?: 500 );
}

function pizza_hub_render_apps_hub_tab( $node_url, $ajax_nonce ) {
    $node_url  = rtrim( $node_url, '/' );
    $hardware  = get_option( 'pizza_hub_hardware', array() );
    $tenant_id = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $q_tenant  = '?tenant=' . rawurlencode( $tenant_id );

    $apps = array(
        array(
            'key'   => 'kiosk',
            'group' => 'salle',
            'badge' => 'Salle & Entrée',
            'color' => '#1C1917',
            'title' => 'Borne Tactile Client',
            'desc'  => 'Prise de commande autonome plein écran : Sur Place / À Emporter, personnalisation, paiement CB ou Comptoir et ticket 80mm.',
            'url'   => $node_url . '/kiosk.html' . $q_tenant,
            'kiosk' => true,
            'extra_url'   => admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=kiosk' ),
            'extra_label' => 'Personnaliser (Studio Borne)',
        ),
        array(
            'key'   => 'pos',
            'group' => 'service',
            'badge' => 'Comptoir',
            'color' => '#1C1917',
            'title' => 'Caisse Enregistreuse POS',
            'desc'  => 'Écran caissier rapide en vue unique : grille tactile synchronisée avec les ruptures, rendu monnaie espèces/CB et impression.',
            'url'   => $node_url . '/pos.html' . $q_tenant,
            'kiosk' => true,
        ),
        array(
            'key'   => 'kds',
            'group' => 'service',
            'badge' => 'Cuisine / Four',
            'color' => '#1C1917',
            'title' => 'Cuisine KDS 2.0',
            'desc'  => 'Affichage temps réel des bons en cuisine avec séparation Four & Boissons, alertes sonores et changement d\'état en 1 touche.',
            'url'   => $node_url . '/kitchen.kds2.html' . $q_tenant,
            'kiosk' => true,
        ),
        array(
            'key'   => 'pickup',
            'group' => 'salle',
            'badge' => 'Comptoir Retrait',
            'color' => '#1C1917',
            'title' => 'Écran Retrait Clients',
            'desc'  => 'Tableau d\'appel des numéros de commande en préparation et prêts, avec bandeau défilant personnalisé.',
            'url'   => $node_url . '/pickup.kds2.html' . $q_tenant,
            'kiosk' => true,
        ),
        array(
            'key'   => 'tv',
            'group' => 'salle',
            'badge' => 'Affichage Salle',
            'color' => '#1C1917',
            'title' => 'Écran TV Menu Board',
            'desc'  => 'Menu 16:9 synchronisé avec votre carte WooCommerce et vos ruptures de stock en temps réel.',
            'url'   => $node_url . '/tv-menu.html' . $q_tenant,
            'kiosk' => true,
        ),
        array(
            'key'   => 'mobile',
            'group' => 'salle',
            'badge' => 'Mobile Client',
            'color' => '#1C1917',
            'title' => 'Application Mobile Client',
            'desc'  => 'Commande sur smartphone installable (iOS / Android) avec menu interactif, panier et suivi cuisine en direct.',
            'url'   => $node_url . '/app.html' . $q_tenant,
            'kiosk' => false,
        ),
        array(
            'key'   => 'driver',
            'group' => 'livraison',
            'badge' => 'Livraison',
            'color' => '#1C1917',
            'title' => 'Écran Mobile Livreur',
            'desc'  => 'Interface mobile pour vos livreurs : liste des courses, itinéraire Waze / Google Maps, appel client et validation de remise.',
            'url'   => $node_url . '/driver.html' . $q_tenant,
            'kiosk' => false,
        ),
    );
    ?>
    <style>
        .ph-apps-filter { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:16px; }
        .ph-apps-tab { padding:7px 14px; border-radius:8px; border:1px solid rgba(28,25,23,0.14); background:#FFFFFF; color:#1C1917; font-size:12.5px; font-weight:600; cursor:pointer; }
        .ph-apps-tab.is-active { background:#1C1917; color:#FFFFFF; border-color:#1C1917; }
        .ph-app-details { border-top:1px solid rgba(28,25,23,0.08); padding-top:8px; }
        .ph-app-details summary { font-size:12px; font-weight:600; color:#57534E; cursor:pointer; list-style:none; display:flex; align-items:center; justify-content:space-between; }
        .ph-app-details summary::-webkit-details-marker { display:none; }
        .ph-ms-add-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(195px,1fr)); gap:10px; margin-bottom:16px; }
        .ph-ms-add-btn { text-align:left; background:#FFFFFF; border:1px solid rgba(28,25,23,0.14); border-radius:12px; padding:12px 14px; cursor:pointer; transition:border-color 140ms ease, background-color 140ms ease, transform 120ms ease; }
        .ph-ms-add-btn:hover { border-color:#1C1917; background:#FAFAFA; transform:translateY(-1px); }
        .ph-ms-add-btn strong { display:block; font-size:13.5px; font-weight:700; color:#1C1917; margin-bottom:2px; }
        .ph-ms-add-btn span { display:block; font-size:11.8px; color:#57534E; line-height:1.35; }
        .ph-ms-modal-bg { position:fixed; inset:0; background:rgba(20,20,22,0.5); z-index:100060; display:none; align-items:center; justify-content:center; padding:20px; }
        .ph-ms-modal-bg.is-open { display:flex; }
        .ph-ms-modal { width:100%; max-width:560px; max-height:90vh; overflow-y:auto; background:#FFFFFF; border-radius:18px; border:1px solid rgba(28,25,23,0.1); box-shadow:0 24px 60px rgba(0,0,0,0.22); padding:22px 24px; color:#1C1917; }
        .ph-ms-cat-pill { display:inline-flex; align-items:center; gap:6px; padding:6px 10px; border-radius:8px; border:1px solid rgba(28,25,23,0.14); background:#FFFFFF; font-size:12.5px; cursor:pointer; }
        .ph-ms-cat-pill:hover { background:#F8F9FA; }
        .ph-ms-qr-zoom { cursor:pointer; transition:transform 140ms ease; }
        .ph-ms-qr-zoom:hover { transform:scale(1.06); }
    </style>

    <!-- GESTIONNAIRE MULTI-ÉCRANS EN HAUT DE PAGE (Bornes, TV, Cuisine KDS, Caisses POS) -->
    <?php
    $multi_screens = pizza_hub_get_multi_screens();
    $wc_cats       = get_terms( array(
        'taxonomy'   => 'product_cat',
        'hide_empty' => false,
    ) );
    if ( is_wp_error( $wc_cats ) ) {
        $wc_cats = array();
    }
    $ms_type_labels = array(
        'kiosk' => 'Borne Tactile',
        'tv'    => 'TV Menu',
        'kds'   => 'Cuisine KDS',
        'pos'   => 'Caisse POS',
    );
    $ms_post_labels = array(
        'all'   => 'Toute la cuisine',
        'hot'   => 'Four & Chaud',
        'fryer' => 'Friteuse & Grill',
        'cold'  => 'Froid, Bar & Desserts',
    );
    $ms_stage_labels = array(
        'all'   => '3 colonnes complètes',
        'prep'  => 'Préparation seule',
        'oven'  => 'Cuisson seule',
        'ready' => 'Prêt / Expédition seul',
    );
    ?>
    <div class="ph-card" id="ph-multi-screens" style="margin-bottom:18px;border-color:rgba(28,25,23,0.16);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;margin-bottom:14px;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;font-size:18px;">Gérer mes Bornes, TV, Écrans Cuisine &amp; Caisses</h2>
                <p style="margin:0;font-size:13px;color:#57534E;line-height:1.5;">
                    Ajoutez un écran ci-dessous, choisissez ce qu'il affiche, puis scannez son QR code (ou ouvrez son lien) sur votre borne, TV ou tablette. Tout reste modifiable à tout moment.
                </p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" id="ph-hw-guide-open-btn" class="ph-btn" style="background:#1C1917;color:#FFFFFF;font-size:12px;">Comment installer sur mon matériel ? (Guide)</button>
                <?php if ( empty( $multi_screens ) ) : ?>
                    <form method="post" action="" style="margin:0;">
                        <?php wp_nonce_field( 'pizza_hub_multi_screens_nonce_act', 'pizza_hub_multi_screens_nonce' ); ?>
                        <input type="hidden" name="pizza_hub_multi_screen_action" value="seed_preset" />
                        <button type="submit" class="ph-btn" style="background:#F4F4F5;color:#1C1917;border-color:rgba(28,25,23,0.14);font-size:12px;">Charger un exemple prêt à l'emploi</button>
                    </form>
                <?php endif; ?>
            </div>
        </div>

        <div class="ph-ms-add-grid">
            <button type="button" class="ph-ms-add-btn" data-ph-ms-open-add="kiosk">
                <strong>+ Ajouter une Borne</strong>
                <span>Borne entrée, terrasse ou dédiée desserts / boissons</span>
            </button>
            <button type="button" class="ph-ms-add-btn" data-ph-ms-open-add="tv">
                <strong>+ Ajouter une TV Menu</strong>
                <span>Choisissez quelles catégories afficher sur chaque TV</span>
            </button>
            <button type="button" class="ph-ms-add-btn" data-ph-ms-open-add="kds">
                <strong>+ Ajouter un Écran Cuisine</strong>
                <span>Filtrez par poste (Four, Grill, Bar / Froid)</span>
            </button>
            <button type="button" class="ph-ms-add-btn" data-ph-ms-open-add="pos">
                <strong>+ Ajouter une Caisse POS</strong>
                <span>Nommez chaque comptoir et son imprimante tickets</span>
            </button>
        </div>

        <?php if ( ! empty( $multi_screens ) ) : ?>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
                <div style="font-size:12.5px;font-weight:700;color:#57534E;">Vos écrans configurés (<?php echo esc_html( (string) count( $multi_screens ) ); ?>)</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="ph-ms-filter-btn ph-btn" data-ms-filter="all" style="padding:4px 10px;font-size:11.5px;background:#1C1917;color:#FFFFFF;">Tous</button>
                    <button type="button" class="ph-ms-filter-btn ph-btn" data-ms-filter="kiosk" style="padding:4px 10px;font-size:11.5px;background:#F4F4F5;color:#1C1917;">Bornes</button>
                    <button type="button" class="ph-ms-filter-btn ph-btn" data-ms-filter="tv" style="padding:4px 10px;font-size:11.5px;background:#F4F4F5;color:#1C1917;">TV Menu</button>
                    <button type="button" class="ph-ms-filter-btn ph-btn" data-ms-filter="kds" style="padding:4px 10px;font-size:11.5px;background:#F4F4F5;color:#1C1917;">Cuisine KDS</button>
                    <button type="button" class="ph-ms-filter-btn ph-btn" data-ms-filter="pos" style="padding:4px 10px;font-size:11.5px;background:#F4F4F5;color:#1C1917;">Caisses POS</button>
                </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(310px,1fr));gap:12px;">
                <?php foreach ( $multi_screens as $sc ) :
                    $sc_url  = pizza_hub_build_multi_screen_url( $node_url, $tenant_id, $sc );
                    $sc_type = $sc['type'] ?? 'kiosk';
                    $details = array();
                    if ( ! empty( $sc['cats'] ) && is_array( $sc['cats'] ) ) {
                        $details[] = 'Catégories : ' . implode( ', ', $sc['cats'] );
                    } elseif ( in_array( $sc_type, array( 'tv', 'kiosk' ), true ) ) {
                        $details[] = 'Toute la carte';
                    }
                    if ( 'tv' === $sc_type ) {
                        $details[] = ( '0' === (string) ( $sc['tv_rotate'] ?? '1' ) ) ? 'Carte fixe' : 'Rotation vedettes active';
                    }
                    if ( 'kds' === $sc_type ) {
                        $details[] = $ms_post_labels[ $sc['kds_post'] ?? 'all' ] ?? 'Toute la cuisine';
                        $details[] = $ms_stage_labels[ $sc['kds_stage'] ?? 'all' ] ?? '3 colonnes';
                    }
                    if ( 'kiosk' === $sc_type ) {
                        $km = $sc['kiosk_mode'] ?? 'choice';
                        $details[] = ( 'dine_in' === $km ) ? 'Sur place uniquement' : ( ( 'takeaway' === $km ) ? 'À emporter uniquement' : 'Choix Sur place / À emporter' );
                        $details[] = ( '0' === (string) ( $sc['kiosk_printer'] ?? '1' ) ) ? 'Sans imprimante (QR seul)' : 'Ticket imprimé auto';
                    }
                    if ( 'pos' === $sc_type ) {
                        $details[] = ! empty( $sc['pos_bridge'] ) ? ( 'Imprimante : ' . $sc['pos_bridge'] ) : 'Imprimante principale';
                    }
                    $sc_json = wp_json_encode( $sc, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
                    ?>
                    <div data-ms-card-type="<?php echo esc_attr( $sc_type ); ?>" style="background:#FFFFFF;border:1px solid rgba(28,25,23,0.1);border-radius:14px;padding:15px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                            <div style="min-width:0;flex:1;">
                                <span style="display:inline-block;font-size:11px;font-weight:700;padding:3px 8px;border-radius:6px;background:#F4F4F5;color:#1C1917;margin-bottom:5px;">
                                    <?php echo esc_html( $ms_type_labels[ $sc_type ] ?? strtoupper( $sc_type ) ); ?>
                                </span>
                                <h3 style="margin:0 0 4px;font-size:15px;font-weight:700;color:#1C1917;"><?php echo esc_html( $sc['name'] ?? 'Écran' ); ?></h3>
                                <div style="font-size:12px;color:#57534E;line-height:1.45;"><?php echo esc_html( implode( ' — ', $details ) ); ?></div>
                            </div>
                            <div class="ph-app-qr ph-ms-qr-zoom" title="Cliquer pour agrandir le QR code" data-url="<?php echo esc_url( $sc_url ); ?>" data-qr-title="<?php echo esc_attr( $sc['name'] ?? 'Écran' ); ?>" style="width:70px;height:70px;flex-shrink:0;border:1px solid rgba(28,25,23,0.12);border-radius:8px;padding:3px;background:#FFFFFF;display:flex;align-items:center;justify-content:center;">
                                <img src="<?php echo esc_url( 'https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=' . rawurlencode( $sc_url ) ); ?>" alt="QR <?php echo esc_attr( $sc['name'] ?? 'Écran' ); ?>" style="width:62px;height:62px;display:block;border-radius:4px;" loading="lazy" />
                            </div>
                        </div>

                        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding-top:10px;border-top:1px solid rgba(28,25,23,0.07);">
                            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                                <a href="<?php echo esc_url( $sc_url ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#1C1917;color:#FFFFFF;padding:6px 11px;font-size:12px;text-decoration:none;">Ouvrir</a>
                                <button type="button" class="ph-btn" data-ph-ms-edit="<?php echo esc_attr( $sc_json ); ?>" style="background:#F4F4F5;color:#1C1917;padding:6px 11px;font-size:12px;border-color:rgba(28,25,23,0.12);">Modifier</button>
                                <button type="button" class="ph-copy-app-btn ph-btn" data-copy-url="<?php echo esc_url( $sc_url ); ?>" style="background:#F4F4F5;color:#1C1917;padding:6px 10px;font-size:12px;border-color:rgba(28,25,23,0.12);">Copier</button>
                            </div>
                            <div style="display:flex;align-items:center;gap:4px;">
                                <form method="post" action="" style="margin:0;">
                                    <?php wp_nonce_field( 'pizza_hub_multi_screens_nonce_act', 'pizza_hub_multi_screens_nonce' ); ?>
                                    <input type="hidden" name="pizza_hub_multi_screen_action" value="duplicate" />
                                    <input type="hidden" name="ms_id" value="<?php echo esc_attr( $sc['id'] ?? '' ); ?>" />
                                    <button type="submit" style="background:none;border:none;color:#57534E;font-size:11.5px;font-weight:600;cursor:pointer;padding:4px 6px;">Dupliquer</button>
                                </form>
                                <form method="post" action="" style="margin:0;" onsubmit="return confirm('Supprimer cet écran ?');">
                                    <?php wp_nonce_field( 'pizza_hub_multi_screens_nonce_act', 'pizza_hub_multi_screens_nonce' ); ?>
                                    <input type="hidden" name="pizza_hub_multi_screen_action" value="delete" />
                                    <input type="hidden" name="ms_id" value="<?php echo esc_attr( $sc['id'] ?? '' ); ?>" />
                                    <button type="submit" style="background:none;border:none;color:#B91C1C;font-size:11.5px;font-weight:600;cursor:pointer;padding:4px 6px;">Supprimer</button>
                                </form>
                            </div>
                        </div>
                    </div>
                <?php endforeach; ?>
            </div>
        <?php else : ?>
            <div style="background:#F8F9FA;border:1px dashed rgba(28,25,23,0.18);border-radius:12px;padding:16px;text-align:center;font-size:13px;color:#57534E;">
                Aucun poste personnalisé pour le moment. Cliquez sur l'un des 4 boutons ci-dessus pour créer votre première Borne, TV Menu, Écran Cuisine ou Caisse POS.
            </div>
        <?php endif; ?>
    </div>

    <!-- MODALE CRÉATION / MODIFICATION D'UN ÉCRAN -->
    <div id="ph-ms-modal-bg" class="ph-ms-modal-bg" role="dialog" aria-modal="true" aria-labelledby="ph-ms-modal-title">
        <div class="ph-ms-modal">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:12px;border-bottom:1px solid rgba(28,25,23,0.08);margin-bottom:14px;">
                <h3 id="ph-ms-modal-title" style="margin:0;font-size:17px;font-weight:700;color:#1C1917;">Configurer un écran</h3>
                <button type="button" id="ph-ms-modal-close" style="background:#F4F4F5;border:none;width:32px;height:32px;border-radius:9px;font-size:18px;cursor:pointer;color:#1C1917;">&times;</button>
            </div>
            <form method="post" action="" id="ph-ms-form">
                <?php wp_nonce_field( 'pizza_hub_multi_screens_nonce_act', 'pizza_hub_multi_screens_nonce' ); ?>
                <input type="hidden" name="pizza_hub_multi_screen_action" value="save" />
                <input type="hidden" name="ms_id" id="ph-ms-id" value="" />

                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
                    <div>
                        <label for="ph-ms-type" class="ph-label">Type d'écran</label>
                        <select id="ph-ms-type" name="ms_type" style="width:100%;padding:9px 10px;border-radius:9px;border:1px solid rgba(28,25,23,0.16);background:#FFFFFF;font-size:13px;">
                            <option value="kiosk">Borne Tactile</option>
                            <option value="tv">TV Menu (salle)</option>
                            <option value="kds">Écran Cuisine (KDS)</option>
                            <option value="pos">Caisse Enregistreuse (POS)</option>
                        </select>
                    </div>
                    <div>
                        <label for="ph-ms-name" class="ph-label">Nom affiché de ce poste</label>
                        <input type="text" id="ph-ms-name" name="ms_name" placeholder="Ex: Borne #1 Entrée" style="width:100%;padding:9px 10px;border-radius:9px;border:1px solid rgba(28,25,23,0.16);background:#FFFFFF;font-size:13px;box-sizing:border-box;" />
                    </div>
                </div>

                <!-- Options Borne -->
                <div data-ms-only="kiosk" style="margin-bottom:14px;">
                    <label for="ph-ms-kiosk-mode" class="ph-label">Parcours client sur cette borne</label>
                    <select id="ph-ms-kiosk-mode" name="ms_kiosk_mode" style="width:100%;padding:9px 10px;border-radius:9px;border:1px solid rgba(28,25,23,0.16);background:#FFFFFF;font-size:13px;margin-bottom:10px;">
                        <option value="choice">Laisser choisir (Sur place ou À emporter)</option>
                        <option value="dine_in">Sur place par défaut</option>
                        <option value="takeaway">À emporter par défaut</option>
                    </select>
                    <label style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:10px;border:1px solid rgba(28,25,23,0.12);background:#FAFAFA;font-size:13px;cursor:pointer;">
                        <input type="checkbox" id="ph-ms-kiosk-printer" name="ms_kiosk_printer" value="1" checked />
                        <span>Imprimante ticket papier branchée sur cette borne (décocher pour QR code seul)</span>
                    </label>
                </div>

                <!-- Options TV -->
                <div data-ms-only="tv" style="margin-bottom:14px;">
                    <label style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:10px;border:1px solid rgba(28,25,23,0.12);background:#FAFAFA;font-size:13px;cursor:pointer;">
                        <input type="checkbox" id="ph-ms-tv-rotate" name="ms_tv_rotate" value="1" checked />
                        <span>Alterner la carte avec des diapos « Plats vedettes » toutes les 12 secondes</span>
                    </label>
                </div>

                <!-- Options KDS -->
                <div data-ms-only="kds" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
                    <div>
                        <label for="ph-ms-kds-post" class="ph-label">Quels plats afficher ?</label>
                        <select id="ph-ms-kds-post" name="ms_kds_post" style="width:100%;padding:9px 10px;border-radius:9px;border:1px solid rgba(28,25,23,0.16);background:#FFFFFF;font-size:13px;">
                            <option value="all">Toute la cuisine</option>
                            <option value="hot">Four &amp; Plats chauds</option>
                            <option value="fryer">Friteuse &amp; Grill</option>
                            <option value="cold">Froid, Bar &amp; Desserts</option>
                        </select>
                    </div>
                    <div>
                        <label for="ph-ms-kds-stage" class="ph-label">Vue affichée</label>
                        <select id="ph-ms-kds-stage" name="ms_kds_stage" style="width:100%;padding:9px 10px;border-radius:9px;border:1px solid rgba(28,25,23,0.16);background:#FFFFFF;font-size:13px;">
                            <option value="all">3 colonnes complètes</option>
                            <option value="prep">Préparation uniquement</option>
                            <option value="oven">Cuisson / Four uniquement</option>
                            <option value="ready">Prêt / Expédition uniquement</option>
                        </select>
                    </div>
                </div>

                <!-- Options POS -->
                <div data-ms-only="pos" style="margin-bottom:14px;">
                    <label for="ph-ms-pos-bridge" class="ph-label">Imprimante tickets dédiée à cette caisse (facultatif)</label>
                    <input type="text" id="ph-ms-pos-bridge" name="ms_pos_bridge" placeholder="Laissez vide pour l'imprimante principale (ou ex: http://192.168.1.55:9100)" style="width:100%;padding:9px 10px;border-radius:9px;border:1px solid rgba(28,25,23,0.16);background:#FFFFFF;font-size:13px;box-sizing:border-box;" />
                </div>

                <!-- Catégories (Borne & TV) -->
                <div data-ms-only="tv,kiosk" style="margin-bottom:16px;">
                    <div class="ph-label" style="margin-bottom:6px;">Catégories visibles sur cet écran (laissez tout décoché pour afficher toute la carte)</div>
                    <div style="display:flex;flex-wrap:wrap;gap:7px;">
                        <?php foreach ( $wc_cats as $cat ) :
                            if ( 'uncategorized' === $cat->slug ) {
                                continue;
                            }
                            ?>
                            <label class="ph-ms-cat-pill">
                                <input type="checkbox" class="ph-ms-cat-cb" name="ms_cats[]" value="<?php echo esc_attr( $cat->slug ); ?>" />
                                <span><?php echo esc_html( $cat->name ); ?></span>
                            </label>
                        <?php endforeach; ?>
                    </div>
                </div>

                <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:12px;border-top:1px solid rgba(28,25,23,0.08);">
                    <button type="button" id="ph-ms-modal-cancel" class="ph-btn" style="background:#F4F4F5;color:#1C1917;">Annuler</button>
                    <button type="submit" id="ph-ms-modal-submit" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">Enregistrer cet écran</button>
                </div>
            </form>
        </div>
    </div>

    <!-- MODALE ZOOM QR CODE (pour scanner facilement depuis une tablette ou TV) -->
    <div id="ph-ms-qr-bg" class="ph-ms-modal-bg" role="dialog" aria-modal="true">
        <div class="ph-ms-modal" style="max-width:360px;text-align:center;">
            <h3 id="ph-ms-qr-title" style="margin:0 0 6px;font-size:17px;font-weight:700;color:#1C1917;"></h3>
            <p style="margin:0 0 14px;font-size:12.5px;color:#57534E;">Scannez ce QR code avec l'appareil photo de votre tablette ou téléphone pour ouvrir cet écran.</p>
            <div id="ph-ms-qr-big" style="display:inline-block;padding:12px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.1);border-radius:14px;margin-bottom:14px;"></div>
            <div>
                <button type="button" id="ph-ms-qr-close" class="ph-btn" style="background:#1C1917;color:#FFFFFF;width:100%;">Fermer</button>
            </div>
        </div>
    </div>

    <!-- MODALE GUIDE MATÉRIEL PAS À PAS (Borne, TV, Tablette Cuisine, Caisse) -->
    <div id="ph-hw-guide-bg" class="ph-ms-modal-bg" role="dialog" aria-modal="true" aria-labelledby="ph-hw-guide-title">
        <div class="ph-ms-modal" style="max-width:640px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:12px;border-bottom:1px solid rgba(28,25,23,0.08);margin-bottom:14px;">
                <div>
                    <h3 id="ph-hw-guide-title" style="margin:0;font-size:18px;font-weight:700;color:#1C1917;">Comment installer sur mon matériel ?</h3>
                    <p style="margin:3px 0 0;font-size:12.5px;color:#57534E;">Choisissez votre appareil ci-dessous pour suivre les étapes exactes.</p>
                </div>
                <button type="button" id="ph-hw-guide-close" style="background:#F4F4F5;border:none;width:32px;height:32px;border-radius:9px;font-size:18px;cursor:pointer;color:#1C1917;">&times;</button>
            </div>

            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
                <button type="button" class="ph-hw-tab ph-btn" data-hw-tab="kiosk" style="background:#1C1917;color:#FFFFFF;padding:7px 12px;font-size:12px;">Borne Tactile</button>
                <button type="button" class="ph-hw-tab ph-btn" data-hw-tab="tv" style="background:#F4F4F5;color:#1C1917;padding:7px 12px;font-size:12px;">TV Menu</button>
                <button type="button" class="ph-hw-tab ph-btn" data-hw-tab="kds" style="background:#F4F4F5;color:#1C1917;padding:7px 12px;font-size:12px;">Écran Cuisine (KDS)</button>
                <button type="button" class="ph-hw-tab ph-btn" data-hw-tab="pos" style="background:#F4F4F5;color:#1C1917;padding:7px 12px;font-size:12px;">Caisse (POS)</button>
            </div>

            <div data-hw-panel="kiosk" style="font-size:13px;color:#374151;line-height:1.55;">
                <div style="background:#F8F9FA;border:1px solid rgba(28,25,23,0.08);border-radius:12px;padding:14px;margin-bottom:10px;">
                    <strong style="display:block;color:#1C1917;margin-bottom:6px;">Sur une Borne Windows (écran tactile 22" à 32")</strong>
                    <ol style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;">
                        <li>Créez votre borne ci-dessus (ex. <em>Borne #1 Entrée</em>) puis cliquez sur <strong>Copier</strong> pour récupérer son lien dédié.</li>
                        <li>Sur la borne, ouvrez Google Chrome et collez le lien, puis appuyez sur la touche <strong>F11</strong> pour passer en plein écran (sans barre d'adresse).</li>
                        <li>Pour qu'elle s'ouvre automatiquement chaque matin à l'allumage : téléchargez le script <code>.bat</code> en bas de cette page et glissez-le dans le dossier démarrage Windows (<code>Win + R</code> puis <code>shell:startup</code>).</li>
                        <li>Si vous avez une imprimante ticket 80 mm branchée sur la borne, lancez le <strong>Print Bridge</strong> (fourni en bas de page) pour l'impression instantanée.</li>
                    </ol>
                </div>
                <div style="background:#F8F9FA;border:1px solid rgba(28,25,23,0.08);border-radius:12px;padding:14px;">
                    <strong style="display:block;color:#1C1917;margin-bottom:6px;">Sur un iPad ou une tablette Android sur pied</strong>
                    <ol style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;">
                        <li>Cliquez sur le QR code de votre borne pour l'agrandir, puis scannez-le avec l'appareil photo de la tablette.</li>
                        <li>Une fois la borne ouverte dans Safari (iPad) ou Chrome (Android), choisissez <strong>Partager / Menu</strong> puis <strong>« Sur l'écran d'accueil »</strong>.</li>
                        <li>Activez l'<strong>Accès Guidé</strong> (iPad) ou l'<strong>Épinglage d'écran</strong> (Android) pour empêcher les clients de quitter l'application.</li>
                    </ol>
                </div>
            </div>

            <div data-hw-panel="tv" style="display:none;font-size:13px;color:#374151;line-height:1.55;">
                <div style="background:#F8F9FA;border:1px solid rgba(28,25,23,0.08);border-radius:12px;padding:14px;margin-bottom:10px;">
                    <strong style="display:block;color:#1C1917;margin-bottom:6px;">Comment afficher des menus différents sur 2 ou 3 TV ?</strong>
                    <ol style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;">
                        <li>Créez une fiche <strong>TV #1</strong> (ex. cochez uniquement <em>Pizzas</em> et <em>Formules</em>) et une fiche <strong>TV #2</strong> (ex. cochez <em>Burgers</em>, <em>Desserts</em> et <em>Boissons</em>).</li>
                        <li>Branchez une clé <strong>Amazon Fire TV Stick</strong>, une box Android TV ou un mini-PC sur le port HDMI de chaque TV (ou utilisez le navigateur intégré d'une Smart TV récente).</li>
                        <li>Ouvrez le lien dédié de la TV #1 sur le premier écran et celui de la TV #2 sur le second, puis passez en plein écran.</li>
                        <li>Dès que vous changez un prix ou mettez un plat en rupture dans WordPress, toutes vos TV se mettent à jour instantanément sans rien toucher.</li>
                    </ol>
                </div>
            </div>

            <div data-hw-panel="kds" style="display:none;font-size:13px;color:#374151;line-height:1.55;">
                <div style="background:#F8F9FA;border:1px solid rgba(28,25,23,0.08);border-radius:12px;padding:14px;">
                    <strong style="display:block;color:#1C1917;margin-bottom:6px;">Installer une ou plusieurs tablettes Cuisine (KDS)</strong>
                    <ol style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;">
                        <li>Créez un écran par poste si besoin (ex. <em>KDS Four</em> filtré sur <em>Four &amp; Chaud</em>, et <em>KDS Bar</em> filtré sur <em>Froid, Bar &amp; Desserts</em>).</li>
                        <li>Ouvrez le bloc <strong>« Connecter un nouvel appareil sécurisé »</strong> sur cette page et générez un code <strong>Écran Cuisine KDS</strong> (valable 10 min) pour autoriser la tablette.</li>
                        <li>Scannez le QR code du poste cuisine sur la tablette, puis touchez l'écran une fois pour autoriser le carillon sonore des nouvelles commandes.</li>
                        <li>Ajoutez la page à l'écran d'accueil de la tablette pour la lancer en 1 touche chaque matin.</li>
                    </ol>
                </div>
            </div>

            <div data-hw-panel="pos" style="display:none;font-size:13px;color:#374151;line-height:1.55;">
                <div style="background:#F8F9FA;border:1px solid rgba(28,25,23,0.08);border-radius:12px;padding:14px;">
                    <strong style="display:block;color:#1C1917;margin-bottom:6px;">Installer une ou plusieurs Caisses Enregistreuses (POS)</strong>
                    <ol style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;">
                        <li>Créez chaque comptoir (ex. <em>Caisse #1 Comptoir</em>, <em>Caisse #2 Terrasse</em>) et renseignez son imprimante locale uniquement si elle diffère de l'imprimante principale.</li>
                        <li>Générez un code d'appairage <strong>Caisse POS</strong> dans le bloc <em>Connecter un nouvel appareil sécurisé</em> pour autoriser le PC ou la tablette caisse.</li>
                        <li>Ouvrez le lien dédié de la caisse en plein écran (<code>F11</code> sur Windows ou « Ajouter à l'écran d'accueil » sur tablette).</li>
                        <li>Installez le <strong>Print Bridge</strong> (en bas de page) sur le PC de caisse pour l'impression thermique 80 mm et l'ouverture automatique du tiroir-caisse.</li>
                    </ol>
                </div>
            </div>

            <div style="margin-top:16px;padding-top:12px;border-top:1px solid rgba(28,25,23,0.08);display:flex;justify-content:flex-end;">
                <button type="button" id="ph-hw-guide-done" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">J'ai compris</button>
            </div>
        </div>
    </div>

    <div class="ph-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;">Lancer vos écrans en 1 clic</h2>
                <p style="margin:0;color:#57534E;font-size:13px;">
                    Ouvrez directement l'écran voulu sur un ordinateur, ou scannez le QR code depuis une tablette ou un smartphone.
                </p>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=kiosk' ) ); ?>" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">
                    Studio Borne
                </a>
                <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=tv_table' ) ); ?>" class="ph-btn" style="background:#F4F4F5;color:#1C1917;border:1px solid rgba(28,25,23,0.12);">
                    Chevalets QR Tables (A4)
                </a>
                <a href="<?php echo esc_url( home_url( '/' ) ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#F4F4F5;color:#1C1917;border:1px solid rgba(28,25,23,0.12);">
                    Voir le Site Vitrine
                </a>
            </div>
        </div>
    </div>

    <div class="ph-apps-filter" aria-label="Filtrer par poste">
        <button type="button" class="ph-apps-tab is-active" data-app-group="all">Tous les écrans</button>
        <button type="button" class="ph-apps-tab" data-app-group="salle">Salle &amp; Clients</button>
        <button type="button" class="ph-apps-tab" data-app-group="service">Caisse &amp; Cuisine</button>
        <button type="button" class="ph-apps-tab" data-app-group="livraison">Livraison</button>
    </div>

    <!-- BLOC APPAIRAGE SÉCURISÉ & PROTECTION LOCALE (TOUS ÉCRANS) -->
    <details class="ph-card" style="border-color:rgba(28,25,23,0.14);background:#FFFFFF;padding:16px 20px;">
        <summary style="cursor:pointer;font-size:14.5px;font-weight:700;color:#1C1917;display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <span>Sécurité locale et appairage des écrans (Caisse, KDS, Borne, TV, Retrait, Livreur)</span>
            <span style="font-size:12px;font-weight:600;color:#57534E;">Protection lien fuite</span>
        </summary>
        <div style="margin-top:14px;padding-top:14px;border-top:1px solid rgba(28,25,23,0.08);">
            <p style="margin:0 0 12px 0;color:#57534E;font-size:13px;line-height:1.5;">
                Générez un code temporaire à usage unique (10 minutes) pour appairer chaque terminal du restaurant sans jamais partager votre clé de licence. Même si un tiers récupère l'URL d'un écran, l'accès est bloqué sans appairage ni IP autorisée.
            </p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="ph-btn ph-gen-pair-btn" data-role="pos" style="background:#1C1917;color:#FFFFFF;">Appairer Caisse POS</button>
                <button type="button" class="ph-btn ph-gen-pair-btn" data-role="kds" style="background:#F4F4F5;color:#1C1917;border-color:rgba(28,25,23,0.16);">Appairer Cuisine KDS</button>
                <button type="button" class="ph-btn ph-gen-pair-btn" data-role="kiosk" style="background:#F4F4F5;color:#1C1917;border-color:rgba(28,25,23,0.16);">Appairer Borne</button>
                <button type="button" class="ph-btn ph-gen-pair-btn" data-role="tv" style="background:#F4F4F5;color:#1C1917;border-color:rgba(28,25,23,0.16);">Appairer TV Menu</button>
                <button type="button" class="ph-btn ph-gen-pair-btn" data-role="pickup" style="background:#F4F4F5;color:#1C1917;border-color:rgba(28,25,23,0.16);">Appairer Retrait</button>
                <button type="button" class="ph-btn ph-gen-pair-btn" data-role="driver" style="background:#F4F4F5;color:#1C1917;border-color:rgba(28,25,23,0.16);">Appairer Livreur</button>
                <button type="button" id="ph-revoke-all-btn" class="ph-btn" style="background:#FEF2F2;color:#991B1B;border-color:#FECACA;">Révoquer tous les appareils</button>
            </div>
            <div style="margin-top:16px;padding:14px;border-radius:12px;background:#FCF7F6;border:1px solid rgba(58,28,22,0.12);display:flex;flex-direction:column;gap:10px;">
                <div style="font-size:13px;font-weight:700;color:#271917;">Verrouillage Réseau Local du Restaurant</div>
                <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#271917;cursor:pointer;">
                    <input type="checkbox" id="ph-local-ip-lock" value="1">
                    <span>Bloquer l'ouverture des écrans (Caisse, KDS, Borne, TV, Retrait) hors de l'IP Internet du restaurant</span>
                </label>
                <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#271917;cursor:pointer;">
                    <input type="checkbox" id="ph-require-screen-pairing" value="1">
                    <span>Exiger un appareil appairé (cookie sécurisé) pour ouvrir la Borne, le TV Menu et l'Écran Retrait</span>
                </label>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                    <input type="text" id="ph-allowed-ips" placeholder="IPs autorisées (ex : box fibre, 4G secours) — laissé vide = ajoute votre IP actuelle" style="flex:1;min-width:240px;padding:8px 10px;border:1px solid rgba(28,25,23,0.18);border-radius:8px;font-size:12.5px;">
                    <button type="button" id="ph-save-local-lock-btn" class="ph-btn" style="background:#BC241A;color:#FFFFFF;font-size:12.5px;padding:8px 14px;">Activer et enregistrer avec mon IP</button>
                </div>
            </div>
        </div>
        <div id="ph-pair-result-box" style="display:none;margin-top:16px;padding:16px;border-radius:12px;background:#F7F7F8;border:1px solid rgba(28,25,23,0.12);">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;">
                <div style="flex:1;min-width:240px;">
                    <div id="ph-pair-role-lbl" style="font-size:12px;font-weight:600;color:#57534E;margin-bottom:4px;">Code d'appairage temporaire (10 minutes, usage unique)</div>
                    <div id="ph-pair-code-val" style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:0.16em;color:#1C1917;margin-bottom:8px;">------</div>
                    <div id="ph-pair-url-val" style="font-family:monospace;font-size:11.5px;color:#57534E;word-break:break-all;margin-bottom:10px;"></div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <a id="ph-pair-open-link" href="#" target="_blank" rel="noopener" class="ph-btn" style="background:#1C1917;color:#FFFFFF;font-size:12px;padding:7px 14px;">Ouvrir &amp; Connecter en 1 clic</a>
                        <button type="button" id="ph-pair-copy-btn" class="ph-btn" style="background:#FFFFFF;color:#1C1917;border-color:rgba(28,25,23,0.16);font-size:12px;padding:7px 14px;">Copier le lien</button>
                    </div>
                </div>
                <div id="ph-pair-qr-box" style="width:108px;height:108px;padding:6px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.12);border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0;"></div>
            </div>
        </div>
        <div id="ph-pair-feedback" style="display:none;margin-top:10px;font-size:12.5px;font-weight:500;"></div>
    </details>

    <div id="ph-apps-grid" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap:16px; margin-bottom:22px;">
        <?php foreach ( $apps as $app ) :
            $win_dl   = admin_url( 'admin-ajax.php?action=pizza_hub_download_launcher&app=' . $app['key'] . '&os=win&nonce=' . $ajax_nonce );
            $linux_dl = admin_url( 'admin-ajax.php?action=pizza_hub_download_launcher&app=' . $app['key'] . '&os=linux&nonce=' . $ajax_nonce );
            ?>
            <div class="ph-card ph-app-card" data-app-card-group="<?php echo esc_attr( $app['group'] ); ?>" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
                <div>
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                        <div>
                            <span style="display:inline-block;padding:3px 9px;border-radius:6px;font-size:11px;font-weight:700;color:#57534E;background:#F4F4F5;border:1px solid rgba(28,25,23,0.08);margin-bottom:8px;">
                                <?php echo esc_html( $app['badge'] ); ?>
                            </span>
                            <h3 style="font-size:17px;font-weight:700;margin:0 0 6px 0;color:#1C1917;">
                                <?php echo esc_html( $app['title'] ); ?>
                            </h3>
                        </div>
                        <div class="ph-app-qr ph-ms-qr-zoom" title="Cliquer pour agrandir le QR code" data-url="<?php echo esc_url( $app['url'] ); ?>" data-qr-title="<?php echo esc_attr( $app['title'] ); ?>" style="width:72px;height:72px;padding:4px;background:#FFF;border:1px solid rgba(28,25,23,0.12);border-radius:10px;flex-shrink:0;display:flex;align-items:center;justify-content:center;">
                            <img src="<?php echo esc_url( 'https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=' . rawurlencode( $app['url'] ) ); ?>" alt="QR <?php echo esc_attr( $app['title'] ); ?>" style="width:64px;height:64px;display:block;border-radius:4px;" loading="lazy" />
                        </div>
                    </div>

                    <p style="font-size:13px;color:#57534E;line-height:1.45;margin:0;">
                        <?php echo esc_html( $app['desc'] ); ?>
                    </p>
                </div>

                <div style="display:flex;flex-direction:column;gap:8px;">
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <a href="<?php echo esc_url( $app['url'] ); ?>" target="_blank" rel="noopener" class="ph-btn" style="flex:1;background:#1C1917;color:#FFFFFF;">
                            Ouvrir l'écran
                        </a>
                        <button type="button" class="ph-btn ph-copy-app-btn" data-copy-url="<?php echo esc_url( $app['url'] ); ?>" style="background:#F4F4F5;color:#1C1917;border:1px solid rgba(28,25,23,0.12);">
                            Copier le lien
                        </button>
                    </div>
                    <?php if ( ! empty( $app['extra_url'] ) ) : ?>
                        <a href="<?php echo esc_url( $app['extra_url'] ); ?>" class="ph-btn" style="background:#FFFFFF;color:#1C1917;border:1px solid rgba(28,25,23,0.16);font-size:12px;padding:7px 12px;">
                            <?php echo esc_html( $app['extra_label'] ); ?>
                        </a>
                    <?php endif; ?>

                    <details class="ph-app-details">
                        <summary><span>Options d'installation (Lien &amp; Lanceurs PC)</span><span>+</span></summary>
                        <div style="margin-top:8px;display:flex;flex-direction:column;gap:8px;">
                            <div style="background:#F7F7F8;border:1px solid rgba(28,25,23,0.08);border-radius:8px;padding:7px 9px;font-family:monospace;font-size:11px;color:#44403C;word-break:break-all;">
                                <?php echo esc_html( $app['url'] ); ?>
                            </div>
                            <?php if ( $app['kiosk'] ) : ?>
                                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                    <a href="<?php echo esc_url( $win_dl ); ?>" class="ph-btn" style="flex:1;background:#FFFFFF;color:#1C1917;border:1px solid rgba(28,25,23,0.14);font-size:11.5px;padding:7px 9px;">
                                        Lanceur Windows (.bat)
                                    </a>
                                    <a href="<?php echo esc_url( $linux_dl ); ?>" class="ph-btn" style="flex:1;background:#FFFFFF;color:#1C1917;border:1px solid rgba(28,25,23,0.14);font-size:11.5px;padding:7px 9px;">
                                        Lanceur Linux (.desktop)
                                    </a>
                                </div>
                            <?php endif; ?>
                        </div>
                    </details>
                </div>
            </div>
        <?php endforeach; ?>

        <?php
        $printer_ip   = $hardware['printer_ip'] ?? '192.168.1.200';
        $printer_port = (int) ( $hardware['printer_port'] ?? 9100 );
        $bridge_bat   = admin_url( 'admin-ajax.php?action=pizza_hub_download_print_bridge&file=bat&nonce=' . $ajax_nonce );
        $bridge_js    = admin_url( 'admin-ajax.php?action=pizza_hub_download_print_bridge&file=js&nonce=' . $ajax_nonce );
        ?>
        <div class="ph-card" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;gap:14px;border:2px solid #1A1A1A;">
            <div>
                <span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;color:#FFF;background:#0F172A;margin-bottom:8px;">
                    Impression Silencieuse ESC/POS
                </span>
                <h3 style="font-family:'Outfit',sans-serif;font-size:19px;font-weight:800;margin:0 0 6px 0;color:#1A1A1A;">
                    Pont d'Impression 80mm
                </h3>
                <p style="font-size:13px;color:#4B5563;line-height:1.45;margin:0 0 12px 0;">
                    Imprimez automatiquement tickets clients (avec QR Code) et bons cuisine sans popup navigateur via <code>http://localhost:9100/print</code> (coupe-papier auto).
                </p>
                <div style="background:#F7F7F8;border:1px solid #ECECEF;border-radius:10px;padding:10px 12px;font-family:monospace;font-size:12px;color:#111827;">
                    Imprimante cible : <strong><?php echo esc_html( $printer_ip . ':' . $printer_port ); ?></strong>
                    <a href="?page=pizza-hub-os&tab=settings" style="margin-left:8px;font-family:sans-serif;font-weight:700;color:#D62828;">Modifier IP</a>
                </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <a href="<?php echo esc_url( $bridge_bat ); ?>" class="ph-btn" style="flex:1;background:#1A1A1A;color:#FFFFFF;font-size:12px;">
                    Télécharger start-bridge.bat
                </a>
                <a href="<?php echo esc_url( $bridge_js ); ?>" class="ph-btn" style="flex:1;background:#FFFFFF;color:#1A1A1A;border:1px solid #D1D5DB;font-size:12px;">
                    Télécharger bridge.js
                </a>
            </div>
        </div>
    </div>

    <div class="ph-card" style="margin-bottom:20px;">
        <details>
            <summary style="cursor:pointer;font-family:'Outfit',sans-serif;font-size:16px;font-weight:800;color:#1A1A1A;">
                Guide rapide d'installation sur matériel restaurant (Windows, Linux, Android, TV)
            </summary>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin-top:16px;font-size:13px;color:#374151;line-height:1.5;">
                <div style="background:#F7F7F8;border-radius:12px;padding:14px;">
                    <strong style="display:block;margin-bottom:6px;color:#1A1A1A;">1. Borne / Caisse Windows</strong>
                    Téléchargez le fichier <code>.bat</code> ci-dessus et placez-le dans <code>shell:startup</code>. Il lance Google Chrome en mode kiosque sans barre d'adresse avec <code>--kiosk-printing</code> pour l'impression directe sur votre imprimante thermique 80mm par défaut.
                </div>
                <div style="background:#F7F7F8;border-radius:12px;padding:14px;">
                    <strong style="display:block;margin-bottom:6px;color:#1A1A1A;">2. Linux / Raspberry Pi / Linux Mint</strong>
                    Téléchargez le fichier <code>.desktop</code> et copiez-le dans <code>~/.config/autostart/</code> pour démarrer automatiquement l'écran KDS ou Retrait au boot de la machine.
                </div>
                <div style="background:#F7F7F8;border-radius:12px;padding:14px;">
                    <strong style="display:block;margin-bottom:6px;color:#1A1A1A;">3. Tablette Android &amp; App Client Mobile</strong>
                    Scannez le QR code correspondant avec l'appareil photo, ouvrez le lien dans Chrome/Safari, puis touchez <strong>« Ajouter à l'écran d'accueil »</strong> pour l'installer en application native PWA plein écran.
                </div>
            </div>
        </details>
    </div>

    <script>
        (function() {
            function renderAllQRs() {
                document.querySelectorAll('.ph-app-qr[data-url]').forEach(function(el) {
                    if (el.querySelector('img') || el.dataset.rendered) return;
                    var u = el.dataset.url || '';
                    if (!u) return;
                    var img = document.createElement('img');
                    img.src = 'https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=' + encodeURIComponent(u);
                    img.alt = 'QR Code';
                    img.style.cssText = 'width:62px;height:62px;display:block;border-radius:4px;';
                    el.innerHTML = '';
                    el.appendChild(img);
                    el.dataset.rendered = '1';
                });
            }

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', renderAllQRs);
            } else {
                renderAllQRs();
            }
            window.addEventListener('load', renderAllQRs);

            document.querySelectorAll('.ph-copy-app-btn').forEach(function(btn) {
                btn.addEventListener('click', function() {
                    const url = btn.dataset.copyUrl || '';
                    const orig = btn.textContent;
                    const done = function() {
                        btn.textContent = 'Lien copié !';
                        btn.style.background = '#16A34A';
                        btn.style.color = '#FFFFFF';
                        setTimeout(function() {
                            btn.textContent = orig;
                            btn.style.background = '#F3F4F6';
                            btn.style.color = '#1A1A1A';
                        }, 1800);
                    };

                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(url).then(done).catch(function() {
                            fallbackCopy(url, done);
                        });
                    } else {
                        fallbackCopy(url, done);
                    }
                });
            });

            function fallbackCopy(text, cb) {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); } catch (e) {}
                document.body.removeChild(ta);
                if (cb) cb();
            }

            var ajaxUrl = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
            var ajaxNonce = "<?php echo esc_js( $ajax_nonce ); ?>";
            var pairBox = document.getElementById('ph-pair-result-box');
            var pairFb = document.getElementById('ph-pair-feedback');

            document.querySelectorAll('.ph-gen-pair-btn').forEach(function(btn) {
                btn.addEventListener('click', function() {
                    var role = btn.dataset.role || 'pos';
                    var orig = btn.textContent;
                    btn.disabled = true;
                    btn.textContent = 'Génération...';
                    if (pairFb) pairFb.style.display = 'none';
                    fetch(ajaxUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({ action: 'pizza_hub_device_action', op: 'pair', role: role, nonce: ajaxNonce })
                    }).then(function(r) { return r.json(); }).then(function(res) {
                        btn.disabled = false;
                        btn.textContent = orig;
                        if (!res || !res.success || !res.data) {
                            if (pairFb) { pairFb.style.display = 'block'; pairFb.style.color = '#991B1B'; pairFb.textContent = (res && res.data && res.data.message) ? res.data.message : 'Erreur lors de la génération.'; }
                            return;
                        }
                        var d = res.data;
                        var labels = { pos: 'Caisse POS', kds: 'Écran Cuisine KDS', driver: 'Smartphone Livreur (accès restreint courses)' };
                        document.getElementById('ph-pair-role-lbl').textContent = 'Appairage ' + (labels[role] || role) + ' — valable 10 min (usage unique)';
                        document.getElementById('ph-pair-code-val').textContent = String(d.code || '').replace(/(\d{3})(\d{3})/, '$1 $2');
                        document.getElementById('ph-pair-url-val').textContent = d.pair_url || '';
                        document.getElementById('ph-pair-open-link').href = d.pair_url || '#';
                        document.getElementById('ph-pair-copy-btn').dataset.url = d.pair_url || '';
                        var qrBox = document.getElementById('ph-pair-qr-box');
                        qrBox.innerHTML = '';
                        if (d.pair_url) {
                            var pImg = document.createElement('img');
                            pImg.src = 'https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=4&data=' + encodeURIComponent(d.pair_url);
                            pImg.alt = 'QR Appairage';
                            pImg.style.cssText = 'width:96px;height:96px;display:block;border-radius:4px;';
                            qrBox.appendChild(pImg);
                        }
                        if (pairBox) pairBox.style.display = 'block';
                    }).catch(function() {
                        btn.disabled = false;
                        btn.textContent = orig;
                    });
                });
            });

            var copyPairBtn = document.getElementById('ph-pair-copy-btn');
            if (copyPairBtn) {
                copyPairBtn.addEventListener('click', function() {
                    var u = copyPairBtn.dataset.url || '';
                    if (!u) return;
                    var orig = copyPairBtn.textContent;
                    var ok = function() { copyPairBtn.textContent = 'Lien copié'; setTimeout(function() { copyPairBtn.textContent = orig; }, 1600); };
                    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(ok).catch(function() { fallbackCopy(u, ok); });
                    else fallbackCopy(u, ok);
                });
            }

            var revokeBtn = document.getElementById('ph-revoke-all-btn');
            if (revokeBtn) {
                revokeBtn.addEventListener('click', function() {
                    if (!window.confirm('Déconnecter immédiatement toutes les caisses POS, écrans KDS et smartphones livreurs appairés ?')) return;
                    revokeBtn.disabled = true;
                    fetch(ajaxUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({ action: 'pizza_hub_device_action', op: 'revoke', scope: 'all', nonce: ajaxNonce })
                    }).then(function(r) { return r.json(); }).then(function(res) {
                        revokeBtn.disabled = false;
                        if (pairFb) {
                            pairFb.style.display = 'block';
                            pairFb.style.color = (res && res.success) ? '#065F46' : '#991B1B';
                            pairFb.textContent = (res && res.data && res.data.message) ? res.data.message : 'Appareils déconnectés.';
                        }
                        if (pairBox) pairBox.style.display = 'none';
                    }).catch(function() { revokeBtn.disabled = false; });
                });
            }
            var saveLockBtn = document.getElementById('ph-save-local-lock-btn');
            if (saveLockBtn) {
                saveLockBtn.addEventListener('click', function() {
                    saveLockBtn.disabled = true;
                    var ipLock = document.getElementById('ph-local-ip-lock') && document.getElementById('ph-local-ip-lock').checked ? '1' : '0';
                    var scrPair = document.getElementById('ph-require-screen-pairing') && document.getElementById('ph-require-screen-pairing').checked ? '1' : '0';
                    var ipsVal = (document.getElementById('ph-allowed-ips') ? document.getElementById('ph-allowed-ips').value : '').trim();
                    fetch(ajaxUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({
                            action: 'pizza_hub_device_action',
                            op: 'local_lock',
                            local_lock_enabled: ipLock,
                            require_screen_pairing: scrPair,
                            add_current_ip: '1',
                            allowed_ips: ipsVal,
                            nonce: ajaxNonce
                        })
                    }).then(function(r) { return r.json(); }).then(function(res) {
                        saveLockBtn.disabled = false;
                        if (pairFb) {
                            pairFb.style.display = 'block';
                            pairFb.style.color = (res && res.success) ? '#065F46' : '#991B1B';
                            if (res && res.success && res.data) {
                                var ipsOut = Array.isArray(res.data.allowed_ips) ? res.data.allowed_ips.join(', ') : '';
                                if (document.getElementById('ph-allowed-ips') && ipsOut) document.getElementById('ph-allowed-ips').value = ipsOut;
                                pairFb.textContent = 'Protection locale enregistrée. IPs autorisées : ' + (ipsOut || 'aucune');
                            } else {
                                pairFb.textContent = (res && res.data && res.data.message) ? res.data.message : 'Erreur lors de la sauvegarde.';
                            }
                        }
                    }).catch(function() { saveLockBtn.disabled = false; });
                });
            }
            document.querySelectorAll('.ph-apps-tab').forEach(function(tab) {
                tab.addEventListener('click', function() {
                    var g = tab.getAttribute('data-app-group') || 'all';
                    document.querySelectorAll('.ph-apps-tab').forEach(function(t) { t.classList.toggle('is-active', t === tab); });
                    document.querySelectorAll('.ph-app-card').forEach(function(card) {
                        var cg = card.getAttribute('data-app-card-group') || '';
                        card.style.display = (g === 'all' || cg === g) ? 'flex' : 'none';
                    });
                });
            });

            var msModalBg = document.getElementById('ph-ms-modal-bg');
            var msModalTitle = document.getElementById('ph-ms-modal-title');
            var msIdInp = document.getElementById('ph-ms-id');
            var msTypeSel = document.getElementById('ph-ms-type');
            var msNameInp = document.getElementById('ph-ms-name');
            var msTvRot = document.getElementById('ph-ms-tv-rotate');
            var msKdsPost = document.getElementById('ph-ms-kds-post');
            var msKdsStage = document.getElementById('ph-ms-kds-stage');
            var msKioskMode = document.getElementById('ph-ms-kiosk-mode');
            var msKioskPrinter = document.getElementById('ph-ms-kiosk-printer');
            var msPosBridge = document.getElementById('ph-ms-pos-bridge');

            var msPlaceholders = {
                kiosk: 'Ex: Borne #1 Entrée',
                tv: 'Ex: TV Gauche — Pizzas',
                kds: 'Ex: KDS Four Pizza',
                pos: 'Ex: Caisse #1 Comptoir'
            };
            var msTitlesAdd = {
                kiosk: 'Ajouter une Borne Tactile',
                tv: 'Ajouter une TV Menu',
                kds: 'Ajouter un Écran Cuisine (KDS)',
                pos: 'Ajouter une Caisse (POS)'
            };

            function syncMsFields() {
                if (!msTypeSel) return;
                var t = msTypeSel.value || 'kiosk';
                document.querySelectorAll('[data-ms-only]').forEach(function(el) {
                    var allowed = (el.getAttribute('data-ms-only') || '').split(',');
                    el.style.display = allowed.indexOf(t) !== -1 ? '' : 'none';
                });
                if (msNameInp && !msIdInp.value) {
                    msNameInp.placeholder = msPlaceholders[t] || 'Nom du poste';
                }
            }

            function openMsModal(mode, data) {
                if (!msModalBg) return;
                var sc = data || {};
                var t = sc.type || mode || 'kiosk';
                if (msIdInp) msIdInp.value = sc.id || '';
                if (msTypeSel) msTypeSel.value = t;
                if (msNameInp) msNameInp.value = sc.name || '';
                if (msTvRot) msTvRot.checked = (String(sc.tv_rotate !== undefined ? sc.tv_rotate : '1') !== '0');
                if (msKdsPost) msKdsPost.value = sc.kds_post || 'all';
                if (msKdsStage) msKdsStage.value = sc.kds_stage || 'all';
                if (msKioskMode) msKioskMode.value = sc.kiosk_mode || 'choice';
                if (msKioskPrinter) msKioskPrinter.checked = (String(sc.kiosk_printer !== undefined ? sc.kiosk_printer : '1') !== '0');
                if (msPosBridge) msPosBridge.value = sc.pos_bridge || '';

                var selectedCats = Array.isArray(sc.cats) ? sc.cats : [];
                document.querySelectorAll('.ph-ms-cat-cb').forEach(function(cb) {
                    cb.checked = selectedCats.indexOf(cb.value) !== -1;
                });

                if (msModalTitle) {
                    msModalTitle.textContent = sc.id ? ('Modifier : ' + (sc.name || 'Écran')) : (msTitlesAdd[t] || 'Ajouter un écran');
                }
                syncMsFields();
                msModalBg.classList.add('is-open');
                if (msNameInp) setTimeout(function() { msNameInp.focus(); }, 60);
            }

            function closeMsModal() {
                if (msModalBg) msModalBg.classList.remove('is-open');
            }

            if (msTypeSel) msTypeSel.addEventListener('change', syncMsFields);
            document.querySelectorAll('[data-ph-ms-open-add]').forEach(function(btn) {
                btn.addEventListener('click', function() {
                    openMsModal(btn.getAttribute('data-ph-ms-open-add') || 'kiosk', null);
                });
            });
            document.querySelectorAll('[data-ph-ms-edit]').forEach(function(btn) {
                btn.addEventListener('click', function() {
                    try {
                        var sc = JSON.parse(btn.getAttribute('data-ph-ms-edit') || '{}');
                        openMsModal(sc.type || 'kiosk', sc);
                    } catch (_e) {}
                });
            });
            ['ph-ms-modal-close', 'ph-ms-modal-cancel'].forEach(function(id) {
                var el = document.getElementById(id);
                if (el) el.addEventListener('click', closeMsModal);
            });
            if (msModalBg) {
                msModalBg.addEventListener('click', function(e) { if (e.target === msModalBg) closeMsModal(); });
            }

            document.querySelectorAll('.ph-ms-filter-btn').forEach(function(btn) {
                btn.addEventListener('click', function() {
                    var f = btn.getAttribute('data-ms-filter') || 'all';
                    document.querySelectorAll('.ph-ms-filter-btn').forEach(function(b) {
                        var active = (b === btn);
                        b.style.background = active ? '#1C1917' : '#F4F4F5';
                        b.style.color = active ? '#FFFFFF' : '#1C1917';
                    });
                    document.querySelectorAll('[data-ms-card-type]').forEach(function(c) {
                        var t = c.getAttribute('data-ms-card-type') || '';
                        c.style.display = (f === 'all' || t === f) ? 'flex' : 'none';
                    });
                });
            });

            var qrBg = document.getElementById('ph-ms-qr-bg');
            var qrTitle = document.getElementById('ph-ms-qr-title');
            var qrBig = document.getElementById('ph-ms-qr-big');
            document.querySelectorAll('.ph-ms-qr-zoom').forEach(function(box) {
                box.addEventListener('click', function() {
                    if (!qrBg || !qrBig) return;
                    var u = box.getAttribute('data-url') || '';
                    if (!u) return;
                    if (qrTitle) qrTitle.textContent = box.getAttribute('data-qr-title') || 'QR Code';
                    qrBig.innerHTML = '';
                    var img = document.createElement('img');
                    img.src = 'https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=' + encodeURIComponent(u);
                    img.alt = 'QR Code';
                    img.style.cssText = 'width:220px;height:220px;display:block;border-radius:6px;';
                    qrBig.appendChild(img);
                    qrBg.classList.add('is-open');
                });
            });
            var qrClose = document.getElementById('ph-ms-qr-close');
            if (qrClose) qrClose.addEventListener('click', function() { if (qrBg) qrBg.classList.remove('is-open'); });
            if (qrBg) qrBg.addEventListener('click', function(e) { if (e.target === qrBg) qrBg.classList.remove('is-open'); });

            var hwBg = document.getElementById('ph-hw-guide-bg');
            var hwOpen = document.getElementById('ph-hw-guide-open-btn');
            if (hwOpen && hwBg) hwOpen.addEventListener('click', function() { hwBg.classList.add('is-open'); });
            ['ph-hw-guide-close', 'ph-hw-guide-done'].forEach(function(id) {
                var el = document.getElementById(id);
                if (el && hwBg) el.addEventListener('click', function() { hwBg.classList.remove('is-open'); });
            });
            if (hwBg) hwBg.addEventListener('click', function(e) { if (e.target === hwBg) hwBg.classList.remove('is-open'); });
            document.querySelectorAll('.ph-hw-tab').forEach(function(tab) {
                tab.addEventListener('click', function() {
                    var key = tab.getAttribute('data-hw-tab') || 'kiosk';
                    document.querySelectorAll('.ph-hw-tab').forEach(function(t) {
                        var active = (t === tab);
                        t.style.background = active ? '#1C1917' : '#F4F4F5';
                        t.style.color = active ? '#FFFFFF' : '#1C1917';
                    });
                    document.querySelectorAll('[data-hw-panel]').forEach(function(p) {
                        p.style.display = (p.getAttribute('data-hw-panel') === key) ? 'block' : 'none';
                    });
                });
            });

            document.addEventListener('keydown', function(e) {
                if (e.key === 'Escape') {
                    closeMsModal();
                    if (qrBg) qrBg.classList.remove('is-open');
                    if (hwBg) hwBg.classList.remove('is-open');
                }
            });
        })();
    </script>
    <?php
}
