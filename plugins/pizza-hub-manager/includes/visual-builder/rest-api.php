<?php
/**
 * Pizza Hub OS — Visual Builder : Endpoints REST sécurisés (`pizza-hub/v1/builder/*`).
 *
 * Tous les endpoints exigent `current_user_can('manage_options')` + cookie/nonce REST WP.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

add_action( 'rest_api_init', 'pizza_hub_vb_register_rest_routes' );
function pizza_hub_vb_register_rest_routes() {
    $perm = function() {
        return current_user_can( 'manage_options' );
    };

    register_rest_route( 'pizza-hub/v1', '/builder/state', array(
        'methods'             => 'GET',
        'permission_callback' => $perm,
        'callback'            => 'pizza_hub_vb_rest_get_state',
    ) );

    register_rest_route( 'pizza-hub/v1', '/builder/render-block', array(
        'methods'             => 'POST',
        'permission_callback' => $perm,
        'callback'            => 'pizza_hub_vb_rest_render_block',
    ) );

    register_rest_route( 'pizza-hub/v1', '/builder/save-draft', array(
        'methods'             => 'POST',
        'permission_callback' => $perm,
        'callback'            => 'pizza_hub_vb_rest_save_draft',
    ) );

    register_rest_route( 'pizza-hub/v1', '/builder/publish', array(
        'methods'             => 'POST',
        'permission_callback' => $perm,
        'callback'            => 'pizza_hub_vb_rest_publish',
    ) );

    register_rest_route( 'pizza-hub/v1', '/builder/reset-page', array(
        'methods'             => 'POST',
        'permission_callback' => $perm,
        'callback'            => 'pizza_hub_vb_rest_reset_page',
    ) );

    register_rest_route( 'pizza-hub/v1', '/builder/snapshot-create', array(
        'methods'             => 'POST',
        'permission_callback' => $perm,
        'callback'            => 'pizza_hub_vb_rest_snapshot_create',
    ) );

    register_rest_route( 'pizza-hub/v1', '/builder/snapshot-restore', array(
        'methods'             => 'POST',
        'permission_callback' => $perm,
        'callback'            => 'pizza_hub_vb_rest_snapshot_restore',
    ) );

    register_rest_route( 'pizza-hub/v1', '/builder/reset-design', array(
        'methods'             => 'POST',
        'permission_callback' => $perm,
        'callback'            => 'pizza_hub_vb_rest_reset_design',
    ) );
}

/**
 * Liste les pages éditables du site (Accueil, /commander/, pages WordPress publiées).
 */
function pizza_hub_vb_get_editable_pages() {
    $pages = array(
        array(
            'key'        => 'front',
            'label'      => 'Page d\'accueil',
            'url'        => home_url( '/' ),
            'blocksMode' => true,
        ),
    );
    $front_id = (int) get_option( 'page_on_front', 0 );
    $wp_pages = get_pages( array(
        'post_status' => 'publish',
        'sort_column' => 'menu_order,post_title',
    ) );
    if ( is_array( $wp_pages ) ) {
        foreach ( $wp_pages as $p ) {
            if ( $front_id > 0 && (int) $p->ID === $front_id ) continue;
            $slug        = $p->post_name;
            $is_commerce = in_array( $slug, array( 'commander', 'la-carte', 'suivi-commande', 'suivi', 'panier', 'mon-compte' ), true );
            $pages[]     = array(
                'key'        => (string) $p->ID,
                'slug'       => $slug,
                'label'      => $p->post_title . ( 'commander' === $slug ? ' (/commander/)' : '' ),
                'url'        => get_permalink( $p->ID ),
                'blocksMode' => ! $is_commerce,
            );
        }
    }
    return $pages;
}

/**
 * Liste les 10 thèmes officiels avec leur aperçu palette pour le sélecteur visuel.
 */
function pizza_hub_vb_get_themes_catalog() {
    return array(
        array( 'id' => 'american-diner',  'name' => 'American Diner',  'tag' => 'Smash Burger & US',   'colors' => array( '#FFF8F0', '#D61C1C', '#141414' ) ),
        array( 'id' => 'cheesy-grill',    'name' => 'Cheesy Grill',    'tag' => 'Gourmand & Cheddar',  'colors' => array( '#FFF6E6', '#6B250A', '#FFC20E' ) ),
        array( 'id' => 'flame-express',   'name' => 'Flame Express',   'tag' => 'Grill & Fast-Food',   'colors' => array( '#FFFFFF', '#E53935', '#FF9800' ) ),
        array( 'id' => 'soft-clay-3d',    'name' => 'Soft Clay 3D',    'tag' => 'Doux & Moderne',      'colors' => array( '#F7F7F9', '#FF5A36', '#18181B' ) ),
        array( 'id' => 'sweet-scoop',     'name' => 'Sweet Scoop',     'tag' => 'Desserts & Sucré',    'colors' => array( '#FFF5F8', '#E11D48', '#3F1D2E' ) ),
        array( 'id' => 'coral-bento',     'name' => 'Coral Bento',     'tag' => 'Food-Tech Épuré',     'colors' => array( '#F8F8FA', '#FF4D1C', '#141416' ) ),
        array( 'id' => 'parisian-pizza',  'name' => 'Parisian Pizza',  'tag' => 'Pizzeria Artisanale', 'colors' => array( '#FDFCFB', '#E12D2D', '#1E7E48' ) ),
        array( 'id' => 'crispy-tacos',    'name' => 'Crispy Tacos',    'tag' => 'Tacos & Street',      'colors' => array( '#FFFFFF', '#F59E0B', '#18181B' ) ),
        array( 'id' => 'fresh-poke',      'name' => 'Fresh Poké',      'tag' => 'Healthy & Salades',   'colors' => array( '#F8FAF9', '#16A34A', '#0F3D28' ) ),
        array( 'id' => 'midnight-bucket', 'name' => 'Midnight Bucket', 'tag' => 'Nocturne & Intense',  'colors' => array( '#121214', '#EF4444', '#FACC15' ) ),
    );
}

function pizza_hub_vb_rest_get_state( WP_REST_Request $req ) {
    $page_key = pizza_hub_vb_normalize_page_key( $req->get_param( 'page' ) ?: 'front' );
    $state    = pizza_hub_vb_get_unified_state( $page_key, true );

    $wc_cats = array();
    $terms   = get_terms( array( 'taxonomy' => 'product_cat', 'hide_empty' => false ) );
    if ( ! is_wp_error( $terms ) && is_array( $terms ) ) {
        foreach ( $terms as $t ) {
            if ( 'uncategorized' === $t->slug ) continue;
            $wc_cats[] = array( 'slug' => $t->slug, 'name' => $t->name, 'count' => (int) $t->count );
        }
    }

    $all_fonts = function_exists( 'pizza_hub_vb_get_all_fonts' ) ? pizza_hub_vb_get_all_fonts() : array( 'Plus Jakarta Sans' => 'Plus Jakarta Sans' );

    return rest_ensure_response( array(
        'state'        => $state,
        'registry'     => pizza_hub_vb_get_block_registry(),
        'templates'    => function_exists( 'pizza_hub_vb_get_page_templates' ) ? pizza_hub_vb_get_page_templates() : array(),
        'pages'        => pizza_hub_vb_get_editable_pages(),
        'themes'       => pizza_hub_vb_get_themes_catalog(),
        'wcCategories' => $wc_cats,
        'displayFonts' => $all_fonts,
        'bodyFonts'    => $all_fonts,
        'snapshots'    => pizza_hub_vb_list_snapshots_meta(),
    ) );
}

function pizza_hub_vb_rest_render_block( WP_REST_Request $req ) {
    $params = $req->get_json_params();
    $blk    = isset( $params['block'] ) && is_array( $params['block'] ) ? $params['block'] : array();
    $clean  = pizza_hub_vb_sanitize_blocks( array( $blk ) );
    if ( empty( $clean[0] ) ) {
        return new WP_Error( 'invalid_block', 'Bloc invalide.', array( 'status' => 400 ) );
    }
    $html = pizza_hub_vb_render_single_block( $clean[0], true );
    return rest_ensure_response( array(
        'block' => $clean[0],
        'html'  => $html,
    ) );
}

function pizza_hub_vb_rest_save_draft( WP_REST_Request $req ) {
    $params = $req->get_json_params();
    $res    = pizza_hub_vb_save_draft(
        $params['pageKey'] ?? 'front',
        $params['site'] ?? array(),
        $params['globals'] ?? array(),
        $params['blocks'] ?? array()
    );
    return rest_ensure_response( array( 'ok' => true, 'data' => $res ) );
}

function pizza_hub_vb_rest_publish( WP_REST_Request $req ) {
    $params      = $req->get_json_params();
    $save_layout = ! isset( $params['saveLayout'] ) || ! empty( $params['saveLayout'] );
    $res         = pizza_hub_vb_publish(
        $params['pageKey'] ?? 'front',
        $params['site'] ?? array(),
        $params['globals'] ?? array(),
        $params['blocks'] ?? array(),
        $save_layout
    );
    return rest_ensure_response( array( 'ok' => true, 'data' => $res ) );
}

function pizza_hub_vb_rest_reset_page( WP_REST_Request $req ) {
    $params = $req->get_json_params();
    $key    = pizza_hub_vb_normalize_page_key( $params['pageKey'] ?? 'front' );
    pizza_hub_vb_reset_page_layout( $key );
    return rest_ensure_response( array(
        'ok'     => true,
        'blocks' => 'front' === $key ? pizza_hub_vb_build_default_front_blocks() : array(),
    ) );
}

function pizza_hub_vb_rest_snapshot_create( WP_REST_Request $req ) {
    $params = $req->get_json_params();
    $key    = pizza_hub_vb_normalize_page_key( $params['pageKey'] ?? 'front' );
    $site   = pizza_hub_vb_sanitize_site( $params['site'] ?? array() );
    $glob   = pizza_hub_vb_sanitize_globals( $params['globals'] ?? array() );
    $blks   = pizza_hub_vb_sanitize_blocks( $params['blocks'] ?? array() );
    $label  = sanitize_text_field( (string) ( $params['label'] ?? '' ) );
    pizza_hub_vb_create_snapshot( $key, $site, $glob, $blks, $label );
    return rest_ensure_response( array(
        'ok'        => true,
        'snapshots' => pizza_hub_vb_list_snapshots_meta(),
    ) );
}

function pizza_hub_vb_rest_snapshot_restore( WP_REST_Request $req ) {
    $params = $req->get_json_params();
    $sid    = sanitize_key( (string) ( $params['snapshotId'] ?? '' ) );
    $snap   = pizza_hub_vb_restore_snapshot( $sid );
    if ( ! $snap ) {
        return new WP_Error( 'not_found', 'Point de restauration introuvable.', array( 'status' => 404 ) );
    }
    return rest_ensure_response( array(
        'ok'   => true,
        'snap' => $snap,
    ) );
}

function pizza_hub_vb_rest_reset_design() {
    pizza_hub_vb_reset_all_design();
    return rest_ensure_response( array( 'ok' => true ) );
}
