<?php
/**
 * Éditeur Rapide de la Carte (Prix, Ruptures, Best-Sellers, Ordre)
 * + Préréglages 1-clic Modes de Service (Calme / Midi / Rush Soir).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

add_action( 'wp_ajax_pizza_hub_quick_menu_save', 'pizza_hub_ajax_quick_menu_save' );
function pizza_hub_ajax_quick_menu_save() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    if ( ! function_exists( 'wc_get_product' ) ) {
        wp_send_json_error( array( 'message' => 'WooCommerce inactif.' ), 400 );
    }

    $raw_items = isset( $_POST['items'] ) ? wp_unslash( $_POST['items'] ) : '[]';
    $items     = json_decode( (string) $raw_items, true );
    if ( ! is_array( $items ) ) {
        wp_send_json_error( array( 'message' => 'Données invalides.' ), 400 );
    }

    $updated = 0;
    foreach ( $items as $row ) {
        $pid = absint( $row['id'] ?? 0 );
        if ( ! $pid ) {
            continue;
        }
        $product = wc_get_product( $pid );
        if ( ! $product ) {
            continue;
        }

        if ( isset( $row['price'] ) ) {
            $price_clean = str_replace( ',', '.', preg_replace( '/[^0-9.,]/', '', (string) $row['price'] ) );
            if ( '' !== $price_clean && is_numeric( $price_clean ) ) {
                $val = max( 0, round( (float) $price_clean, 2 ) );
                $product->set_regular_price( number_format( $val, 2, '.', '' ) );
                $product->set_price( number_format( $val, 2, '.', '' ) );
            }
        }

        if ( isset( $row['stock'] ) ) {
            $in_stock = ( 'instock' === $row['stock'] );
            $product->set_stock_status( $in_stock ? 'instock' : 'outofstock' );
        }

        if ( isset( $row['order'] ) ) {
            $product->set_menu_order( (int) $row['order'] );
        }

        $product->save();

        if ( isset( $row['bestseller'] ) ) {
            $want_bs = ! empty( $row['bestseller'] );
            $tags    = wp_get_object_terms( $pid, 'product_tag', array( 'fields' => 'slugs' ) );
            if ( is_wp_error( $tags ) || ! is_array( $tags ) ) {
                $tags = array();
            }
            if ( $want_bs && ! in_array( 'best-seller', $tags, true ) ) {
                $tags[] = 'best-seller';
                wp_set_object_terms( $pid, $tags, 'product_tag', false );
            } elseif ( ! $want_bs && in_array( 'best-seller', $tags, true ) ) {
                $tags = array_values( array_diff( $tags, array( 'best-seller' ) ) );
                wp_set_object_terms( $pid, $tags, 'product_tag', false );
            }
        }

        $updated++;
    }

    if ( function_exists( 'wc_delete_product_transients' ) ) {
        wc_delete_product_transients();
    }

    wp_send_json_success( array(
        'updated' => $updated,
        'message' => $updated . ' produit(s) enregistré(s) et synchronisé(s) sur la carte.',
    ) );
}

add_action( 'wp_ajax_pizza_hub_restore_all_stock', 'pizza_hub_ajax_restore_all_stock' );
function pizza_hub_ajax_restore_all_stock() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    if ( ! function_exists( 'wc_get_products' ) ) {
        wp_send_json_error( array( 'message' => 'WooCommerce inactif.' ), 400 );
    }

    $oos = wc_get_products( array(
        'status'       => 'publish',
        'stock_status' => 'outofstock',
        'limit'        => 200,
    ) );
    $count = 0;
    foreach ( $oos as $p ) {
        $p->set_stock_status( 'instock' );
        $p->save();
        $count++;
    }
    wp_send_json_success( array(
        'restored' => $count,
        'message'  => $count > 0 ? $count . ' plat(s) remis en stock.' : 'Tous les plats sont déjà en stock.',
    ) );
}

add_action( 'wp_ajax_pizza_hub_apply_service_mode', 'pizza_hub_ajax_apply_service_mode' );
function pizza_hub_ajax_apply_service_mode() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    $mode = sanitize_key( $_POST['mode'] ?? '' );
    $presets = array(
        'calm' => array(
            'label'             => 'Service Calme',
            'prep_time_minutes' => 12,
            'orders_paused'     => 0,
            'slot_capacity'     => 10,
            'enable_upsell'     => true,
            'show_lunch_promo'  => false,
        ),
        'lunch' => array(
            'label'             => 'Service Midi',
            'prep_time_minutes' => 15,
            'orders_paused'     => 0,
            'slot_capacity'     => 8,
            'enable_upsell'     => true,
            'show_lunch_promo'  => true,
        ),
        'rush' => array(
            'label'             => 'Rush Soir / Week-end',
            'prep_time_minutes' => 28,
            'orders_paused'     => 0,
            'slot_capacity'     => 4,
            'enable_upsell'     => false,
            'show_lunch_promo'  => false,
        ),
    );
    if ( ! isset( $presets[ $mode ] ) ) {
        wp_send_json_error( array( 'message' => 'Mode inconnu.' ), 400 );
    }

    $p   = $presets[ $mode ];
    $svc = get_option( 'pizza_hub_service', array() );
    if ( ! is_array( $svc ) ) {
        $svc = array();
    }
    $svc['prep_time_minutes'] = $p['prep_time_minutes'];
    $svc['orders_paused']     = $p['orders_paused'];
    $svc['slot_capacity']     = $p['slot_capacity'];
    $svc['active_mode']       = $mode;
    update_option( 'pizza_hub_service', $svc );

    if ( function_exists( 'pizza_hub_get_modular_config' ) ) {
        $cfg = pizza_hub_get_modular_config();
        $cfg['modules']['kioskShowUpsell']         = $p['enable_upsell'];
        $cfg['modules']['kioskShowLunchPromoBtn']  = $p['show_lunch_promo'];
        update_option( 'pizza_hub_modular_config', $cfg );
        if ( function_exists( 'pizza_hub_push_modular_config_to_node' ) ) {
            pizza_hub_push_modular_config_to_node( $cfg );
        }
    }

    wp_send_json_success( array(
        'mode'              => $mode,
        'label'             => $p['label'],
        'prep_time_minutes' => $p['prep_time_minutes'],
        'slot_capacity'     => $p['slot_capacity'],
        'message'           => 'Mode « ' . $p['label'] . ' » activé (~' . $p['prep_time_minutes'] . ' min, ' . $p['slot_capacity'] . ' cmd/créneau) et synchronisé.',
    ) );
}

add_action( 'wp_ajax_pizza_hub_save_daypart_rules', 'pizza_hub_ajax_save_daypart_rules' );
function pizza_hub_ajax_save_daypart_rules() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    $raw   = isset( $_POST['rules'] ) ? wp_unslash( $_POST['rules'] ) : '[]';
    $rules = json_decode( (string) $raw, true );
    if ( ! is_array( $rules ) ) {
        wp_send_json_error( array( 'message' => 'Format de règles invalide.' ), 400 );
    }

    $clean = array();
    foreach ( array_slice( $rules, 0, 24 ) as $r ) {
        $slug = sanitize_key( $r['slug'] ?? '' );
        if ( '' === $slug ) {
            continue;
        }
        $start = preg_match( '/^\d{2}:\d{2}$/', (string) ( $r['start'] ?? '' ) ) ? (string) $r['start'] : '11:30';
        $end   = preg_match( '/^\d{2}:\d{2}$/', (string) ( $r['end'] ?? '' ) ) ? (string) $r['end'] : '14:30';
        $days  = array_values( array_filter( array_map( 'intval', is_array( $r['days'] ?? null ) ? $r['days'] : array( 0, 1, 2, 3, 4, 5, 6 ) ), function( $d ) {
            return $d >= 0 && $d <= 6;
        } ) );
        $clean[] = array(
            'slug'    => $slug,
            'start'   => $start,
            'end'     => $end,
            'days'    => ! empty( $days ) ? $days : array( 0, 1, 2, 3, 4, 5, 6 ),
            'enabled' => ! empty( $r['enabled'] ),
        );
    }

    if ( function_exists( 'pizza_hub_get_modular_config' ) ) {
        $cfg = pizza_hub_get_modular_config();
        $cfg['modules']['kioskDaypartRulesJson'] = wp_json_encode( $clean );
        update_option( 'pizza_hub_modular_config', $cfg );
        if ( function_exists( 'pizza_hub_push_modular_config_to_node' ) ) {
            pizza_hub_push_modular_config_to_node( $cfg );
        }
    }

    wp_send_json_success( array(
        'count'   => count( $clean ),
        'message' => count( $clean ) . ' règle(s) horaire(s) enregistrée(s) et synchronisée(s) sur la borne.',
    ) );
}

add_action( 'wp_ajax_pizza_hub_import_csv_menu', 'pizza_hub_ajax_import_csv_menu' );
function pizza_hub_ajax_import_csv_menu() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    if ( ! class_exists( 'WC_Product_Simple' ) ) {
        wp_send_json_error( array( 'message' => 'WooCommerce inactif.' ), 400 );
    }

    $csv_raw = isset( $_POST['csv'] ) ? (string) wp_unslash( $_POST['csv'] ) : '';
    $lines   = preg_split( '/\r\n|\r|\n/', trim( $csv_raw ) );
    if ( ! is_array( $lines ) || empty( $lines ) ) {
        wp_send_json_error( array( 'message' => 'Aucune ligne à importer.' ), 400 );
    }

    $created = 0;
    $updated = 0;
    foreach ( array_slice( $lines, 0, 100 ) as $line ) {
        $line = trim( $line );
        if ( '' === $line || 0 === stripos( $line, 'nom;' ) || 0 === stripos( $line, 'nom,' ) ) {
            continue;
        }
        $sep   = ( false !== strpos( $line, ';' ) ) ? ';' : ',';
        $parts = str_getcsv( $line, $sep );
        $name  = sanitize_text_field( trim( (string) ( $parts[0] ?? '' ) ) );
        $cat   = sanitize_text_field( trim( (string) ( $parts[1] ?? 'La Carte' ) ) ) ?: 'La Carte';
        $p_raw = str_replace( ',', '.', preg_replace( '/[^0-9.,]/', '', (string) ( $parts[2] ?? '0' ) ) );
        $price = is_numeric( $p_raw ) ? max( 0, round( (float) $p_raw, 2 ) ) : 0.0;
        $desc  = sanitize_text_field( trim( (string) ( $parts[3] ?? '' ) ) );
        if ( '' === $name ) {
            continue;
        }

        $term = term_exists( $cat, 'product_cat' );
        if ( ! $term ) {
            $term = wp_insert_term( $cat, 'product_cat' );
        }
        $cat_id = ( ! is_wp_error( $term ) && is_array( $term ) ) ? (int) $term['term_id'] : 0;

        $existing_q = new WP_Query( array(
            'post_type'      => 'product',
            'post_status'    => array( 'publish', 'draft', 'private' ),
            'title'          => $name,
            'posts_per_page' => 1,
            'fields'         => 'ids',
            'no_found_rows'  => true,
        ) );
        $existing_id = ! empty( $existing_q->posts[0] ) ? (int) $existing_q->posts[0] : 0;
        if ( $existing_id > 0 && function_exists( 'wc_get_product' ) ) {
            $prod = wc_get_product( $existing_id );
            if ( $prod ) {
                $prod->set_status( 'publish' );
                $prod->set_regular_price( number_format( $price, 2, '.', '' ) );
                $prod->set_price( number_format( $price, 2, '.', '' ) );
                $prod->set_stock_status( 'instock' );
                if ( '' !== $desc ) {
                    $prod->set_short_description( $desc );
                }
                if ( $cat_id > 0 ) {
                    $prod->set_category_ids( array( $cat_id ) );
                }
                $prod->save();
                $updated++;
                continue;
            }
        }

        $prod = new WC_Product_Simple();
        $prod->set_name( $name );
        $prod->set_status( 'publish' );
        $prod->set_regular_price( number_format( $price, 2, '.', '' ) );
        $prod->set_price( number_format( $price, 2, '.', '' ) );
        $prod->set_stock_status( 'instock' );
        if ( '' !== $desc ) {
            $prod->set_short_description( $desc );
        }
        if ( $cat_id > 0 ) {
            $prod->set_category_ids( array( $cat_id ) );
        }
        $prod->save();
        $created++;
    }

    if ( function_exists( 'pizza_hub_push_catalog_to_node' ) ) {
        pizza_hub_push_catalog_to_node();
    }

    wp_send_json_success( array(
        'created' => $created,
        'updated' => $updated,
        'message' => $created . ' plat(s) créé(s) et ' . $updated . ' mis à jour dans votre carte. Rechargement du tableau...',
    ) );
}

add_action( 'wp_ajax_pizza_hub_save_upsell_config', 'pizza_hub_ajax_save_upsell_config' );
function pizza_hub_ajax_save_upsell_config() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    $enabled = ! empty( $_POST['enabled'] ) && '0' !== (string) $_POST['enabled'];
    $raw_ids = isset( $_POST['product_ids'] ) ? wp_unslash( $_POST['product_ids'] ) : '[]';
    $decoded = json_decode( (string) $raw_ids, true );
    $clean_ids = array();
    if ( is_array( $decoded ) ) {
        foreach ( array_slice( $decoded, 0, 6 ) as $id ) {
            $n = absint( $id );
            if ( $n > 0 && ! in_array( $n, $clean_ids, true ) ) {
                $clean_ids[] = $n;
            }
        }
    }

    if ( function_exists( 'pizza_hub_get_modular_config' ) ) {
        $cfg = pizza_hub_get_modular_config();
        $cfg['modules']['kioskShowUpsell']       = $enabled;
        $cfg['modules']['kioskUpsellProductIds'] = $clean_ids;
        update_option( 'pizza_hub_modular_config', $cfg );
        if ( function_exists( 'pizza_hub_push_modular_config_to_node' ) ) {
            pizza_hub_push_modular_config_to_node( $cfg );
        }
    }

    wp_send_json_success( array(
        'count'   => count( $clean_ids ),
        'message' => 'Réglages Upsell enregistrés (' . count( $clean_ids ) . ' produit(s) mis en avant) et synchronisés sur la borne.',
    ) );
}

add_action( 'wp_ajax_pizza_hub_quick_add_product', 'pizza_hub_ajax_quick_add_product' );
function pizza_hub_ajax_quick_add_product() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    if ( ! class_exists( 'WC_Product_Simple' ) ) {
        wp_send_json_error( array( 'message' => 'WooCommerce requis.' ), 400 );
    }

    $name     = sanitize_text_field( wp_unslash( $_POST['name'] ?? '' ) );
    $cat_name = sanitize_text_field( wp_unslash( $_POST['category'] ?? '' ) );
    $price    = str_replace( ',', '.', preg_replace( '/[^0-9.,]/', '', (string) wp_unslash( $_POST['price'] ?? '' ) ) );
    $desc     = sanitize_textarea_field( wp_unslash( $_POST['description'] ?? '' ) );
    $img_id   = absint( $_POST['image_id'] ?? 0 );
    $is_bs    = ! empty( $_POST['bestseller'] ) && '0' !== (string) $_POST['bestseller'];

    if ( '' === $name || '' === $price || ! is_numeric( $price ) ) {
        wp_send_json_error( array( 'message' => 'Indiquez au moins le nom du plat et un prix valide.' ), 400 );
    }

    $cat_id = 0;
    if ( '' !== $cat_name ) {
        $term = get_term_by( 'name', $cat_name, 'product_cat' );
        if ( $term && ! is_wp_error( $term ) ) {
            $cat_id = (int) $term->term_id;
        } else {
            $ins = wp_insert_term( $cat_name, 'product_cat' );
            if ( ! is_wp_error( $ins ) && ! empty( $ins['term_id'] ) ) {
                $cat_id = (int) $ins['term_id'];
            }
        }
    }

    $prod = new WC_Product_Simple();
    $prod->set_name( $name );
    $prod->set_status( 'publish' );
    $prod->set_regular_price( number_format( (float) $price, 2, '.', '' ) );
    $prod->set_stock_status( 'instock' );
    if ( '' !== $desc ) {
        $prod->set_short_description( $desc );
    }
    if ( $cat_id > 0 ) {
        $prod->set_category_ids( array( $cat_id ) );
    }
    if ( $img_id > 0 ) {
        $prod->set_image_id( $img_id );
    }
    $pid = $prod->save();

    if ( $is_bs && $pid > 0 ) {
        wp_set_object_terms( $pid, array( 'best-seller' ), 'product_tag', true );
    }

    wp_send_json_success( array(
        'id'       => $pid,
        'name'     => $name,
        'cat'      => '' !== $cat_name ? $cat_name : 'Sans catégorie',
        'price'    => number_format( (float) $price, 2, '.', '' ),
        'img'      => $img_id > 0 ? (string) wp_get_attachment_image_url( $img_id, 'thumbnail' ) : '',
        'edit_url' => (string) get_edit_post_link( $pid, 'raw' ),
        'message'  => '« ' . $name . ' » ajouté à votre carte et publié immédiatement.',
    ) );
}

function pizza_hub_render_menu_editor_tab( $ajax_nonce ) {
    if ( ! function_exists( 'wc_get_products' ) ) {
        echo '<div class="ph-card"><p>WooCommerce doit être activé pour utiliser le Studio Carte &amp; Menu.</p></div>';
        return;
    }

    $products = wc_get_products( array(
        'status'  => 'publish',
        'limit'   => 200,
        'orderby' => 'menu_order title',
        'order'   => 'ASC',
    ) );

    $cat_map = array();
    $rows    = array();
    foreach ( $products as $p ) {
        $pid   = $p->get_id();
        $cats  = wp_get_object_terms( $pid, 'product_cat', array( 'fields' => 'names' ) );
        $tags  = wp_get_object_terms( $pid, 'product_tag', array( 'fields' => 'slugs' ) );
        $cname = ( ! is_wp_error( $cats ) && ! empty( $cats ) ) ? (string) $cats[0] : 'Sans catégorie';
        $cat_map[ $cname ] = true;
        $img_id  = $p->get_image_id();
        $img_url = $img_id ? wp_get_attachment_image_url( $img_id, 'thumbnail' ) : '';
        $rows[]  = array(
            'id'         => $pid,
            'name'       => $p->get_name(),
            'cat'        => $cname,
            'price'      => (string) $p->get_regular_price(),
            'stock'      => $p->get_stock_status(),
            'order'      => (int) $p->get_menu_order(),
            'bestseller' => ( ! is_wp_error( $tags ) && in_array( 'best-seller', $tags, true ) ),
            'img'        => $img_url,
            'edit_url'   => get_edit_post_link( $pid ),
        );
    }
    ksort( $cat_map );

    $all_wc_cats = get_terms( array(
        'taxonomy'   => 'product_cat',
        'hide_empty' => false,
    ) );
    $cat_options = array();
    if ( ! is_wp_error( $all_wc_cats ) && is_array( $all_wc_cats ) ) {
        foreach ( $all_wc_cats as $t ) {
            if ( $t->slug === 'uncategorized' ) {
                continue;
            }
            $cat_options[] = array( 'slug' => $t->slug, 'name' => $t->name );
        }
    }

    $saved_daypart = array();
    $saved_upsell_on = true;
    $saved_upsell_ids = array();
    if ( function_exists( 'pizza_hub_get_modular_config' ) ) {
        $mcfg = pizza_hub_get_modular_config();
        $raw_dp = (string) ( $mcfg['modules']['kioskDaypartRulesJson'] ?? '[]' );
        $decoded_dp = json_decode( $raw_dp, true );
        if ( is_array( $decoded_dp ) ) {
            $saved_daypart = $decoded_dp;
        }
        $saved_upsell_on = ! isset( $mcfg['modules']['kioskShowUpsell'] ) || ! empty( $mcfg['modules']['kioskShowUpsell'] );
        $u_raw = $mcfg['modules']['kioskUpsellProductIds'] ?? array();
        if ( is_array( $u_raw ) ) {
            $saved_upsell_ids = array_map( 'intval', $u_raw );
        }
    }
    ?>
    <style>
        .ph-me-subtabs { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:14px; border-bottom:1px solid rgba(28,25,23,0.09); padding-bottom:10px; }
        .ph-me-subtab { padding:8px 14px; border-radius:9px; font-size:13px; font-weight:600; cursor:pointer; border:1px solid transparent; background:transparent; color:#57534E; transition:all 140ms cubic-bezier(0.22,1,0.36,1); }
        .ph-me-subtab:hover { background:#F4F4F5; color:#1C1917; }
        .ph-me-subtab.is-active { background:#1C1917; color:#FFFFFF; }
        .ph-me-panel { display:none; }
        .ph-me-panel.is-active { display:block; }
        .ph-me-toolbar { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:14px; }
        .ph-me-filters { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
        .ph-me-table-wrap { overflow-x:auto; border:1px solid rgba(28,25,23,0.09); border-radius:12px; background:#FFFFFF; }
        .ph-me-row.is-dirty { background:#FFFBEB; }
        .ph-me-thumb { width:38px; height:38px; border-radius:8px; object-fit:cover; background:#F4F4F5; border:1px solid rgba(28,25,23,0.08); flex-shrink:0; }
        .ph-me-price { width:84px; padding:6px 8px; border:1px solid rgba(28,25,23,0.18); border-radius:8px; font-size:13px; font-weight:700; text-align:right; font-variant-numeric:tabular-nums; }
        .ph-me-order { width:62px; padding:6px 8px; border:1px solid rgba(28,25,23,0.15); border-radius:8px; font-size:12.5px; text-align:center; }
        .ph-me-stock-btn { padding:6px 11px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer; border:1px solid transparent; }
        .ph-me-stock-btn.is-in { background:#ECFDF5; color:#065F46; border-color:#A7F3D0; }
        .ph-me-stock-btn.is-out { background:#FEF2F2; color:#991B1B; border-color:#FECACA; }
        .ph-me-bs-btn { padding:6px 10px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer; border:1px solid rgba(28,25,23,0.14); background:#F7F7F8; color:#57534E; }
        .ph-me-bs-btn.is-on { background:#1C1917; color:#FFFFFF; border-color:#1C1917; }
        .ph-dp-row { display:grid; grid-template-columns:minmax(160px,1.2fr) 110px 110px minmax(220px,1.4fr) auto auto; gap:10px; align-items:center; padding:12px 14px; border:1px solid rgba(28,25,23,0.09); border-radius:10px; background:#FFFFFF; margin-bottom:8px; }
        @media (max-width: 960px) { .ph-dp-row { grid-template-columns:1fr 1fr; } }
        .ph-dp-days { display:flex; gap:4px; flex-wrap:wrap; }
        .ph-dp-day { width:30px; height:28px; border-radius:7px; border:1px solid rgba(28,25,23,0.14); background:#F7F7F8; color:#57534E; font-size:11px; font-weight:700; cursor:pointer; }
        .ph-dp-day.is-on { background:#1C1917; color:#FFFFFF; border-color:#1C1917; }
        .ph-pack-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:10px; margin-bottom:16px; }
        .ph-pack-card { border:1px solid rgba(28,25,23,0.1); border-radius:11px; padding:14px; background:#FFFFFF; display:flex; flex-direction:column; justify-content:space-between; gap:10px; }
        .ph-pack-card strong { font-size:14px; color:#1C1917; display:block; margin-bottom:4px; }
        .ph-pack-card p { margin:0; font-size:12.5px; color:#57534E; line-height:1.45; }
    </style>

    <div class="ph-card" style="padding:18px 20px;">
        <div class="ph-me-subtabs" role="tablist">
            <button type="button" class="ph-me-subtab is-active" data-me-tab="catalog">Ma Carte &amp; Plats</button>
            <button type="button" class="ph-me-subtab" data-me-tab="options">Options &amp; Suppléments</button>
            <button type="button" class="ph-me-subtab" data-me-tab="dayparting">Horaires Auto (Midi / Soir)</button>
            <button type="button" class="ph-me-subtab" data-me-tab="upsell">Suggestions Borne (Upsell)</button>
            <button type="button" class="ph-me-subtab" data-me-tab="import">Packs Métier &amp; CSV</button>
        </div>

        <div id="ph-me-panel-catalog" class="ph-me-panel is-active">
            <?php
            if ( function_exists( 'pizza_hub_render_menu_studio_panel' ) ) {
                pizza_hub_render_menu_studio_panel( $ajax_nonce );
            }
            ?>
        </div><!-- /#ph-me-panel-catalog -->

        <div id="ph-me-panel-options" class="ph-me-panel">
            <?php
            if ( function_exists( 'pizza_hub_render_menu_studio_options_panel' ) ) {
                pizza_hub_render_menu_studio_options_panel( $ajax_nonce );
            }
            ?>
        </div><!-- /#ph-me-panel-options -->

        <div id="ph-me-panel-dayparting" class="ph-me-panel">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
                <div>
                    <h3 style="margin:0 0 4px;font-size:15px;color:#1C1917;">Affichage automatique par tranche horaire</h3>
                    <p style="margin:0;font-size:13px;color:#57534E;">Choisissez une catégorie WooCommerce et sa plage d'ouverture. En dehors de ces horaires, la borne masque automatiquement la catégorie sans aucune action manuelle.</p>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" id="ph-dp-add" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);">Ajouter une règle</button>
                    <button type="button" id="ph-dp-save" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">Enregistrer et synchroniser sur la borne</button>
                </div>
            </div>
            <div id="ph-dp-fb" style="display:none;margin-bottom:12px;padding:10px 14px;border-radius:10px;font-size:12.5px;font-weight:600;"></div>
            <div id="ph-dp-list"></div>
            <p style="margin:10px 0 0;font-size:12px;color:#78716C;">Exemple : affichez « Formules Midi » de 11:30 à 14:30 du lundi au vendredi, ou « Pizzas Soirée » de 18:00 à 23:00.</p>
        </div>

        <div id="ph-me-panel-upsell" class="ph-me-panel">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
                <div>
                    <h3 style="margin:0 0 4px;font-size:15px;color:#1C1917;">Ventes additionnelles automatiques sur la borne</h3>
                    <p style="margin:0;font-size:13px;color:#57534E;">Sélectionnez jusqu'à 6 produits (desserts, boissons, accompagnements) à proposer en priorité avant le paiement. Si aucun n'est coché, la borne choisit automatiquement selon le panier.</p>
                </div>
                <button type="button" id="ph-upsell-save" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">Enregistrer &amp; synchroniser</button>
            </div>
            <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#1C1917;margin-bottom:12px;">
                <input type="checkbox" id="ph-upsell-enabled" <?php checked( $saved_upsell_on ); ?>>
                Activer l'écran de suggestion avant paiement sur la borne
            </label>
            <div id="ph-upsell-fb" style="display:none;margin-bottom:12px;padding:10px 14px;border-radius:10px;font-size:12.5px;font-weight:600;"></div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;max-height:360px;overflow-y:auto;padding:2px;" id="ph-upsell-list">
                <?php foreach ( $rows as $r ) :
                    $is_u = in_array( (int) $r['id'], $saved_upsell_ids, true );
                    ?>
                    <label style="display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid <?php echo $is_u ? '#1C1917' : 'rgba(28,25,23,0.1)'; ?>;border-radius:9px;background:<?php echo $is_u ? '#F7F7F8' : '#FFFFFF'; ?>;cursor:pointer;font-size:12.5px;">
                        <input type="checkbox" class="ph-upsell-chk" value="<?php echo (int) $r['id']; ?>" <?php checked( $is_u ); ?>>
                        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;color:#1C1917;"><?php echo esc_html( $r['name'] ); ?></span>
                        <span style="font-size:11.5px;color:#78716C;font-variant-numeric:tabular-nums;"><?php echo esc_html( $r['price'] ); ?> €</span>
                    </label>
                <?php endforeach; ?>
            </div>
        </div>

        <div id="ph-me-panel-import" class="ph-me-panel">
            <h3 style="margin:0 0 4px;font-size:15px;color:#1C1917;">Création de carte express par métier ou CSV</h3>
            <p style="margin:0 0 14px;font-size:13px;color:#57534E;">Chargez un pack métier prêt à l'emploi pour démarrer en quelques secondes, ou collez votre carte au format <code>Nom;Catégorie;Prix;Description</code> (une ligne par plat).</p>

            <div class="ph-pack-grid">
                <div class="ph-pack-card">
                    <div>
                        <strong>Pizzeria Napolitaine</strong>
                        <p>Pizzas classiques, blanches, signatures, tiramisu et boissons (7 plats).</p>
                    </div>
                    <button type="button" class="ph-btn" data-pack-key="pizzeria" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);">Charger ce pack</button>
                </div>
                <div class="ph-pack-card">
                    <div>
                        <strong>Smash Burger</strong>
                        <p>Burgers smashés, poulet croustillant, frites cheddar, cookie et boissons (7 plats).</p>
                    </div>
                    <button type="button" class="ph-btn" data-pack-key="burger" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);">Charger ce pack</button>
                </div>
                <div class="ph-pack-card">
                    <div>
                        <strong>Boulangerie Artisanale</strong>
                        <p>Formule midi, sandwiches tradition, viennoiseries, pâtisseries et café (7 plats).</p>
                    </div>
                    <button type="button" class="ph-btn" data-pack-key="boulangerie" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);">Charger ce pack</button>
                </div>
                <div class="ph-pack-card">
                    <div>
                        <strong>Tacos &amp; Street</strong>
                        <p>French Tacos M/L/XL, tenders, nuggets, tiramisu et canettes (7 plats).</p>
                    </div>
                    <button type="button" class="ph-btn" data-pack-key="tacos" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);">Charger ce pack</button>
                </div>
                <div class="ph-pack-card">
                    <div>
                        <strong>Sushi &amp; Poké</strong>
                        <p>Poké bowls, california, sushis, gyozas, mochis et thé matcha (7 plats).</p>
                    </div>
                    <button type="button" class="ph-btn" data-pack-key="sushi" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);">Charger ce pack</button>
                </div>
            </div>

            <div id="ph-csv-fb" style="display:none;margin-bottom:12px;padding:10px 14px;border-radius:10px;font-size:12.5px;font-weight:600;"></div>
            <textarea id="ph-csv-input" class="ph-input" rows="8" style="width:100%;font-family:ui-monospace,Consolas,monospace;font-size:12.5px;line-height:1.5;margin-bottom:10px;" placeholder="Margherita;Pizzas;11.50;Sauce tomate, mozzarella, basilic"></textarea>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                <span style="font-size:12px;color:#78716C;">Les plats existants portant le même nom sont mis à jour sans doublon.</span>
                <button type="button" id="ph-csv-import-btn" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">Importer dans ma carte WooCommerce</button>
            </div>
        </div>
    </div>

    <script>
    (function(){
        const AJAX_URL = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
        const NONCE    = "<?php echo esc_js( $ajax_nonce ); ?>";

        // Unified 5-tab switcher (exposed globally so Studio buttons can switch tabs in 1 click)
        window.phSwitchMenuTab = function(target) {
            document.querySelectorAll('.ph-me-subtab').forEach((b) => b.classList.toggle('is-active', b.dataset.meTab === target));
            document.querySelectorAll('.ph-me-panel').forEach((p) => p.classList.toggle('is-active', p.id === 'ph-me-panel-' + target));
        };
        document.querySelectorAll('.ph-me-subtab').forEach((btn) => {
            btn.addEventListener('click', () => window.phSwitchMenuTab(btn.dataset.meTab));
        });

        // Dayparting builder
        const dpList = document.getElementById('ph-dp-list');
        const dpFb = document.getElementById('ph-dp-fb');
        const dpCats = <?php echo wp_json_encode( $cat_options ); ?>;
        const dpInitial = <?php echo wp_json_encode( $saved_daypart ); ?>;
        const dayLabels = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

        function showBoxFb(el, msg, ok) {
            if (!el) return;
            el.style.display = 'block';
            el.style.background = ok ? '#ECFDF5' : '#FEF2F2';
            el.style.color = ok ? '#065F46' : '#991B1B';
            el.style.border = ok ? '1px solid #A7F3D0' : '1px solid #FECACA';
            el.textContent = msg;
        }

        function createDpRow(rule) {
            const r = Object.assign({ slug: dpCats[0]?.slug || '', start: '11:30', end: '14:30', days: [1,2,3,4,5], enabled: true }, rule || {});
            const row = document.createElement('div');
            row.className = 'ph-dp-row';
            const optsHtml = dpCats.map((c) => '<option value="' + c.slug + '"' + (c.slug === r.slug ? ' selected' : '') + '>' + c.name + '</option>').join('');
            const daysHtml = [1,2,3,4,5,6,0].map((d) => {
                const on = Array.isArray(r.days) && r.days.includes(d);
                return '<button type="button" class="ph-dp-day' + (on ? ' is-on' : '') + '" data-day="' + d + '">' + dayLabels[d] + '</button>';
            }).join('');
            row.innerHTML =
                '<select class="ph-select ph-dp-slug">' + optsHtml + '</select>' +
                '<input type="time" class="ph-input ph-dp-start" value="' + (r.start || '11:30') + '">' +
                '<input type="time" class="ph-input ph-dp-end" value="' + (r.end || '14:30') + '">' +
                '<div class="ph-dp-days">' + daysHtml + '</div>' +
                '<label style="display:flex;align-items:center;gap:5px;font-size:12px;font-weight:600;color:#1C1917;"><input type="checkbox" class="ph-dp-enabled"' + (r.enabled ? ' checked' : '') + '> Actif</label>' +
                '<button type="button" class="ph-btn ph-dp-del" style="padding:6px 10px;background:#FEF2F2;color:#991B1B;border-color:#FECACA;">Supprimer</button>';
            row.querySelectorAll('.ph-dp-day').forEach((b) => {
                b.addEventListener('click', () => b.classList.toggle('is-on'));
            });
            row.querySelector('.ph-dp-del').addEventListener('click', () => row.remove());
            dpList.appendChild(row);
        }

        if (dpList) {
            if (Array.isArray(dpInitial) && dpInitial.length) {
                dpInitial.forEach(createDpRow);
            }
            const addDpBtn = document.getElementById('ph-dp-add');
            const saveDpBtn = document.getElementById('ph-dp-save');
            if (addDpBtn) addDpBtn.addEventListener('click', () => createDpRow());
            if (saveDpBtn) {
                saveDpBtn.addEventListener('click', () => {
                    const rules = [];
                    dpList.querySelectorAll('.ph-dp-row').forEach((row) => {
                        const slug = row.querySelector('.ph-dp-slug')?.value || '';
                        if (!slug) return;
                        const days = [];
                        row.querySelectorAll('.ph-dp-day.is-on').forEach((b) => days.push(Number(b.dataset.day)));
                        rules.push({
                            slug,
                            start: row.querySelector('.ph-dp-start')?.value || '11:30',
                            end: row.querySelector('.ph-dp-end')?.value || '14:30',
                            days: days.length ? days : [0,1,2,3,4,5,6],
                            enabled: !!row.querySelector('.ph-dp-enabled')?.checked
                        });
                    });
                    saveDpBtn.disabled = true;
                    saveDpBtn.textContent = 'Synchronisation...';
                    fetch(AJAX_URL, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({ action: 'pizza_hub_save_daypart_rules', nonce: NONCE, rules: JSON.stringify(rules) })
                    }).then(r => r.json()).then(res => {
                        saveDpBtn.disabled = false;
                        saveDpBtn.textContent = 'Enregistrer et synchroniser sur la borne';
                        showBoxFb(dpFb, res?.data?.message || (res?.success ? 'Règles enregistrées.' : 'Erreur.'), !!res?.success);
                    }).catch(() => {
                        saveDpBtn.disabled = false;
                        saveDpBtn.textContent = 'Enregistrer et synchroniser sur la borne';
                        showBoxFb(dpFb, 'Erreur réseau.', false);
                    });
                });
            }
        }

        // CSV & Business Packs importer
        const PACKS = {
            pizzeria: [
                'Margherita AOP;Pizzas Classiques;11.50;Sauce tomate San Marzano, mozzarella fior di latte, basilic frais',
                'Regina;Pizzas Classiques;13.50;Tomate, mozzarella, jambon blanc supérieur, champignons frais',
                'Diavola;Pizzas Classiques;14.50;Tomate, mozzarella, spianata piquante de Calabre, olives noires',
                '4 Fromages;Pizzas Blanches;14.90;Crème légère, mozzarella, gorgonzola, taleggio, parmesan affiné',
                'Truffata;Pizzas Signatures;17.90;Crème de truffe noire, mozzarella fior di latte, roquette, copeaux de parmesan',
                'Tiramisu Maison;Desserts;6.50;Mascarpone fouetté, biscuit cuillère imbibé espresso, cacao amer',
                'San Pellegrino 50cl;Boissons;3.50;Eau minérale naturelle gazeuse'
            ].join('\n'),
            burger: [
                'Classic Smash;Burgers;10.90;Double steak smashé, cheddar affiné, pickles, oignons grillés, sauce maison',
                'Bacon BBQ Smash;Burgers;12.90;Double steak smashé, bacon fumé croustillant, cheddar, sauce barbecue',
                'Crispy Chicken;Burgers;11.50;Filet de poulet pané maison, salade croquante, sauce mayo citronnée',
                'Frites Maison Cheddar;Accompagnements;4.90;Pommes de terre fraîches double cuisson et sauce cheddar chaud',
                'Onion Rings x6;Accompagnements;4.50;Rondelles d\'oignons dorées servies avec sauce barbecue',
                'Cookie Choco Noisette;Desserts;3.90;Cœur fondant chocolat noir et éclats de noisettes torréfiées',
                'Cola Artisanal 33cl;Boissons;3.50;Boisson fraîche servie glacée'
            ].join('\n'),
            boulangerie: [
                'Formule Midi Sandwich;Formules Midi;9.90;Sandwich baguette tradition, boisson fraîche et pâtisserie au choix',
                'Jambon Beurre Tradition;Sandwiches;5.20;Baguette tradition croustillante, beurre de baratte, jambon supérieur',
                'Poulet Crudités;Sandwiches;5.90;Pain aux céréales, filet de poulet rôti, tomate, salade, œuf',
                'Croissant Beurre AOP;Viennoiseries;1.40;Feuilletage pur beurre AOP Charentes-Poitou',
                'Pain au Chocolat;Viennoiseries;1.50;Double barre de chocolat noir 70%',
                'Tartelette Citron Meringuée;Pâtisseries;4.20;Pâte sablée, crémeux citron jaune, meringue italienne',
                'Espresso Arabica;Boissons Chaudes;2.20;Café torréfié sur place'
            ].join('\n'),
            tacos: [
                'Tacos M (1 Viande);French Tacos;8.50;Galette blé grillée, 1 viande au choix, frites, sauce fromagère maison',
                'Tacos L (2 Viandes);French Tacos;10.50;Galette blé grillée, 2 viandes au choix, frites, sauce fromagère maison',
                'Tacos XL (3 Viandes);French Tacos;12.90;Format généreux 3 viandes, frites et double sauce fromagère',
                'Tenders x5;Tex-Mex;6.90;Aiguillettes de poulet croustillantes, 2 sauces au choix',
                'Nuggets x6;Tex-Mex;5.50;Bouchées de poulet dorées',
                'Tiramisu Spéculoos;Desserts;4.50;Dessert individuel prêt à emporter',
                'Ice Tea Pêche 33cl;Boissons;2.50;Canette fraîche 33cl'
            ].join('\n'),
            sushi: [
                'Poké Saumon Avocat;Poké Bowls;13.90;Riz vinaigré, saumon frais, avocat, edamame, mangue, sésame',
                'Poké Poulet Katsu;Poké Bowls;12.90;Riz vinaigré, poulet croustillant, carotte, concombre, sauce teriyaki',
                'California Saumon Avocat x6;Sushis & Makis;6.90;Roulé nori, riz vinaigré, saumon frais, avocat, sésame',
                'Sushi Saumon x4;Sushis & Makis;7.50;Tranches de saumon frais sur riz vinaigré',
                'Gyozas Poulet x5;Entrées Chaudes;6.20;Raviolis japonais grillés servis avec sauce soja sucrée',
                'Mochi Glacé Mangue x2;Desserts;5.50;Pâte de riz gluant et cœur glacé mangue',
                'Thé Vert Glacé Matcha;Boissons;3.90;Infusion fraîche peu sucrée'
            ].join('\n')
        };

        const csvBox = document.getElementById('ph-csv-input');
        const csvFb = document.getElementById('ph-csv-fb');
        const csvBtn = document.getElementById('ph-csv-import-btn');
        document.querySelectorAll('[data-pack-key]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const key = btn.dataset.packKey;
                if (PACKS[key] && csvBox) {
                    csvBox.value = PACKS[key];
                    showBoxFb(csvFb, 'Pack chargé ci-dessous (7 plats). Cliquez maintenant sur « Importer dans ma carte WooCommerce » pour les ajouter à votre carte.', true);
                    try { csvBox.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
                }
            });
        });
        if (csvBtn && csvBox) {
            csvBtn.addEventListener('click', () => {
                const txt = (csvBox.value || '').trim();
                if (!txt) {
                    showBoxFb(csvFb, 'Collez au moins une ligne (Nom;Catégorie;Prix;Description) ou chargez un pack métier.', false);
                    return;
                }
                csvBtn.disabled = true;
                csvBtn.textContent = 'Import en cours...';
                fetch(AJAX_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({ action: 'pizza_hub_import_csv_menu', nonce: NONCE, csv: txt })
                }).then(r => r.json()).then(res => {
                    csvBtn.disabled = false;
                    csvBtn.textContent = 'Importer dans ma carte WooCommerce';
                    showBoxFb(csvFb, res?.data?.message || (res?.success ? 'Import terminé. Rechargement...' : 'Erreur d\'import.'), !!res?.success);
                    if (res && res.success) {
                        setTimeout(() => { window.location.reload(); }, 900);
                    }
                }).catch(() => {
                    csvBtn.disabled = false;
                    csvBtn.textContent = 'Importer dans ma carte WooCommerce';
                    showBoxFb(csvFb, 'Erreur réseau.', false);
                });
            });
        }

        // Upsell config saver
        const upSave = document.getElementById('ph-upsell-save');
        const upFb = document.getElementById('ph-upsell-fb');
        const upList = document.getElementById('ph-upsell-list');
        if (upList) {
            upList.addEventListener('change', (e) => {
                const chk = e.target.closest('.ph-upsell-chk');
                if (!chk) return;
                const checked = upList.querySelectorAll('.ph-upsell-chk:checked');
                if (checked.length > 6) {
                    chk.checked = false;
                    showBoxFb(upFb, 'Maximum 6 produits prioritaires pour l\'upsell borne.', false);
                }
            });
        }
        if (upSave) {
            upSave.addEventListener('click', () => {
                const ids = [];
                document.querySelectorAll('.ph-upsell-chk:checked').forEach((c) => ids.push(Number(c.value)));
                const enabled = document.getElementById('ph-upsell-enabled')?.checked ? '1' : '0';
                upSave.disabled = true;
                upSave.textContent = 'Synchronisation...';
                fetch(AJAX_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({ action: 'pizza_hub_save_upsell_config', nonce: NONCE, enabled, product_ids: JSON.stringify(ids) })
                }).then(r => r.json()).then(res => {
                    upSave.disabled = false;
                    upSave.textContent = 'Enregistrer & synchroniser';
                    showBoxFb(upFb, res?.data?.message || (res?.success ? 'Upsell enregistré.' : 'Erreur.'), !!res?.success);
                }).catch(() => {
                    upSave.disabled = false;
                    upSave.textContent = 'Enregistrer & synchroniser';
                    showBoxFb(upFb, 'Erreur réseau.', false);
                });
            });
        }

    })();
    </script>
    <?php
}
