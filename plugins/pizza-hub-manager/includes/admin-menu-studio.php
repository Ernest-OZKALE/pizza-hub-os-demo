<?php
/**
 * Pizza Hub OS — Studio Carte & Menu Complet (Zéro WooCommerce, de A à Z)
 *
 * Permet de créer et piloter 100 % d'une carte restaurant sans jamais ouvrir WooCommerce :
 * - Catégories (créer, renommer, réordonner, supprimer)
 * - Fiche Produit complète A à Z (photo, prix & promo, TVA France 5,5%/10%/20%, food-cost & marge,
 *   groupes d'options & suppléments, formules, 14 allergènes UE, poste KDS, calories, tags, canaux)
 * - Duplication 1 clic & Actions en masse (hausse/baisse prix € ou %, stock, TVA, catégorie, suppression)
 * - Bibliothèque de Groupes d'Options réutilisables + 7 packs prêts à l'emploi + application par catégorie
 * - Diagnostic qualité de carte + Export CSV complet
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Liste officielle des 14 allergènes réglementaires UE.
 */
function pizza_hub_studio_get_eu_allergens() {
    return array(
        'gluten'      => 'Gluten',
        'lait'        => 'Lait / Lactose',
        'oeufs'       => 'Œufs',
        'fruits_coque'=> 'Fruits à coque',
        'arachides'   => 'Arachides',
        'poissons'    => 'Poissons',
        'crustaces'   => 'Crustacés',
        'mollusques'  => 'Mollusques',
        'soja'        => 'Soja',
        'celeri'      => 'Céleri',
        'moutarde'    => 'Moutarde',
        'sesame'      => 'Sésame',
        'sulfites'    => 'Sulfites',
        'lupin'       => 'Lupin',
    );
}

/**
 * Retourne la bibliothèque des groupes d'options réutilisables du restaurant.
 */
function pizza_hub_studio_get_option_groups() {
    $groups = get_option( 'pizza_hub_option_groups', array() );
    return is_array( $groups ) ? array_values( $groups ) : array();
}

/**
 * Helper interne : mappe un taux de TVA France (10, 5.5, 20) vers tax_class WooCommerce + meta dédiée.
 */
function pizza_hub_studio_apply_tax_rate( $product_id, $rate ) {
    $allowed = array( '10', '5.5', '20' );
    $rate    = in_array( (string) $rate, $allowed, true ) ? (string) $rate : '10';
    update_post_meta( $product_id, '_ph_tax_rate', $rate );

    $product = function_exists( 'wc_get_product' ) ? wc_get_product( $product_id ) : null;
    if ( $product ) {
        $tax_class = '';
        if ( '5.5' === $rate ) {
            $tax_class = 'taux-reduit-5-5';
        } elseif ( '20' === $rate ) {
            $tax_class = 'taux-normal-20';
        }
        $product->set_tax_status( 'taxable' );
        $product->set_tax_class( $tax_class );
        $product->save();
    }
}

/**
 * Helper interne : synchronise le catalogue vers Node + vide le cache SEO Local.
 */
function pizza_hub_studio_trigger_sync() {
    if ( function_exists( 'pizza_hub_flush_seo_schema_cache' ) ) {
        pizza_hub_flush_seo_schema_cache();
    }
    if ( function_exists( 'pizza_hub_push_catalog_to_node' ) ) {
        pizza_hub_push_catalog_to_node();
    }
}

/**
 * =========================================================================
 * AJAX 1 — CATÉGORIES (Créer / Renommer / Supprimer / Réordonner)
 * =========================================================================
 */
add_action( 'wp_ajax_pizza_hub_studio_save_category', 'pizza_hub_ajax_studio_save_category' );
function pizza_hub_ajax_studio_save_category() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }

    $term_id = absint( $_POST['term_id'] ?? 0 );
    $name    = sanitize_text_field( wp_unslash( $_POST['name'] ?? '' ) );
    $desc    = sanitize_textarea_field( wp_unslash( $_POST['description'] ?? '' ) );

    if ( '' === $name ) {
        wp_send_json_error( array( 'message' => 'Le nom de la catégorie est obligatoire.' ), 400 );
    }

    if ( $term_id > 0 ) {
        $res = wp_update_term( $term_id, 'product_cat', array(
            'name'        => $name,
            'description' => $desc,
        ) );
    } else {
        $res = wp_insert_term( $name, 'product_cat', array(
            'description' => $desc,
        ) );
    }

    if ( is_wp_error( $res ) ) {
        wp_send_json_error( array( 'message' => $res->get_error_message() ), 400 );
    }

    $new_id = (int) ( $res['term_id'] ?? $term_id );
    if ( isset( $_POST['order'] ) ) {
        update_term_meta( $new_id, 'order', absint( $_POST['order'] ) );
    }
    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'term_id' => $new_id, 'name' => $name ) );
}

add_action( 'wp_ajax_pizza_hub_studio_delete_category', 'pizza_hub_ajax_studio_delete_category' );
function pizza_hub_ajax_studio_delete_category() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $term_id = absint( $_POST['term_id'] ?? 0 );
    if ( $term_id <= 0 ) {
        wp_send_json_error( array( 'message' => 'Catégorie invalide.' ), 400 );
    }
    $res = wp_delete_term( $term_id, 'product_cat' );
    if ( is_wp_error( $res ) ) {
        wp_send_json_error( array( 'message' => $res->get_error_message() ), 400 );
    }
    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'deleted' => $term_id ) );
}

/**
 * =========================================================================
 * AJAX 2 — FICHE PRODUIT COMPLÈTE (Lire / Enregistrer / Dupliquer / Supprimer)
 * =========================================================================
 */
add_action( 'wp_ajax_pizza_hub_studio_get_product', 'pizza_hub_ajax_studio_get_product' );
function pizza_hub_ajax_studio_get_product() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $pid = absint( $_POST['product_id'] ?? 0 );
    if ( ! function_exists( 'wc_get_product' ) || $pid <= 0 ) {
        wp_send_json_error( array( 'message' => 'Produit introuvable.' ), 404 );
    }
    $p = wc_get_product( $pid );
    if ( ! $p ) {
        wp_send_json_error( array( 'message' => 'Produit introuvable.' ), 404 );
    }

    $img_id    = (int) $p->get_image_id();
    $img_url   = $img_id ? (string) wp_get_attachment_image_url( $img_id, 'medium' ) : '';
    $allergens = get_post_meta( $pid, '_ph_allergens', true );
    $tags      = get_post_meta( $pid, '_ph_tags', true );
    $opt_ids   = get_post_meta( $pid, '_ph_option_group_ids', true );
    $channels  = get_post_meta( $pid, '_ph_channels', true );

    if ( ! is_array( $allergens ) ) {
        $allergens = array();
    }
    if ( ! is_array( $tags ) ) {
        $tags = array();
    }
    if ( ! is_array( $opt_ids ) ) {
        $opt_ids = array();
    }
    if ( ! is_array( $channels ) || empty( $channels ) ) {
        $channels = array( 'web', 'kiosk', 'pos', 'tv' );
    }

    $sale_from = $p->get_date_on_sale_from() ? $p->get_date_on_sale_from()->date( 'Y-m-d' ) : '';
    $sale_to   = $p->get_date_on_sale_to() ? $p->get_date_on_sale_to()->date( 'Y-m-d' ) : '';
    $img_meta  = $img_id ? wp_get_attachment_metadata( $img_id ) : array();
    $img_w     = is_array( $img_meta ) && ! empty( $img_meta['width'] ) ? (int) $img_meta['width'] : 0;
    $img_h     = is_array( $img_meta ) && ! empty( $img_meta['height'] ) ? (int) $img_meta['height'] : 0;

    $gal_ids   = $p->get_gallery_image_ids();
    $gal_items = array();
    if ( is_array( $gal_ids ) ) {
        foreach ( $gal_ids as $gid_img ) {
            $gurl = wp_get_attachment_image_url( $gid_img, 'thumbnail' );
            if ( $gurl ) {
                $gal_items[] = array( 'id' => (int) $gid_img, 'url' => (string) $gurl );
            }
        }
    }

    wp_send_json_success( array(
        'id'                => $pid,
        'name'              => $p->get_name(),
        'description'       => $p->get_short_description() ?: $p->get_description(),
        'short_description' => $p->get_short_description() ?: $p->get_description(),
        'regular_price'     => $p->get_regular_price(),
        'sale_price'        => $p->get_sale_price(),
        'sale_from'         => $sale_from,
        'sale_to'           => $sale_to,
        'tax_rate'          => (string) ( get_post_meta( $pid, '_ph_tax_rate', true ) ?: '10' ),
        'food_cost'         => (string) get_post_meta( $pid, '_ph_food_cost', true ),
        'stock_status'      => $p->get_stock_status(),
        'manage_stock'      => (bool) $p->get_manage_stock(),
        'stock_quantity'    => $p->get_manage_stock() ? (int) $p->get_stock_quantity() : '',
        'status'            => $p->get_status(),
        'menu_order'        => (int) $p->get_menu_order(),
        'image_id'          => $img_id,
        'image_url'         => $img_url,
        'image_width'       => $img_w,
        'image_height'      => $img_h,
        'gallery_images'    => $gal_items,
        'cat_ids'           => array_map( 'intval', $p->get_category_ids() ),
        'category_ids'      => array_map( 'intval', $p->get_category_ids() ),
        'bestseller'        => ( '1' === (string) get_post_meta( $pid, '_ph_bestseller', true ) ),
        'daily_special'     => ( '1' === (string) get_post_meta( $pid, '_ph_daily_special', true ) ),
        'no_photo'          => ( '1' === (string) get_post_meta( $pid, '_ph_no_photo', true ) ),
        'delivery_price'    => (string) get_post_meta( $pid, '_ph_delivery_price', true ),
        'is_formula'        => ( '1' === (string) get_post_meta( $pid, '_ph_is_formula', true ) ),
        'formula_summary'   => (string) get_post_meta( $pid, '_ph_formula_summary', true ),
        'formula_regular_total' => (string) get_post_meta( $pid, '_ph_formula_regular_total', true ),
        'upsell_ids'        => array_values( array_filter( array_map( 'intval', (array) get_post_meta( $pid, '_ph_upsell_ids', true ) ) ) ),
        'kds_station'       => (string) ( get_post_meta( $pid, '_ph_kds_station', true ) ?: 'hot' ),
        'prep_time'         => (string) ( get_post_meta( $pid, '_ph_prep_time', true ) ?: '' ),
        'kcal'              => (string) ( get_post_meta( $pid, '_ph_kcal', true ) ?: '' ),
        'allergens'         => array_values( $allergens ),
        'tags'              => array_values( $tags ),
        'option_group_ids'  => array_values( $opt_ids ),
        'channels'          => array_values( $channels ),
        'translations'      => array(
            'en_name' => (string) get_post_meta( $pid, '_ph_name_en', true ),
            'en_desc' => (string) get_post_meta( $pid, '_ph_desc_en', true ),
            'es_name' => (string) get_post_meta( $pid, '_ph_name_es', true ),
            'es_desc' => (string) get_post_meta( $pid, '_ph_desc_es', true ),
        ),
    ) );
}

add_action( 'wp_ajax_pizza_hub_studio_save_product', 'pizza_hub_ajax_studio_save_product' );
function pizza_hub_ajax_studio_save_product() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    if ( ! class_exists( 'WC_Product_Simple' ) ) {
        wp_send_json_error( array( 'message' => 'WooCommerce doit être actif pour gérer la carte.' ), 400 );
    }

    $raw = isset( $_POST['payload'] ) ? wp_unslash( $_POST['payload'] ) : '';
    $d   = json_decode( $raw, true );
    if ( ! is_array( $d ) ) {
        wp_send_json_error( array( 'message' => 'Données invalides.' ), 400 );
    }

    $pid  = absint( $d['id'] ?? 0 );
    $name = sanitize_text_field( (string) ( $d['name'] ?? '' ) );
    if ( '' === $name ) {
        wp_send_json_error( array( 'message' => 'Le nom du plat est obligatoire.' ), 400 );
    }

    $product = ( $pid > 0 && function_exists( 'wc_get_product' ) ) ? wc_get_product( $pid ) : null;
    if ( ! $product ) {
        $product = new WC_Product_Simple();
    }

    $reg_price  = str_replace( ',', '.', (string) ( $d['regular_price'] ?? '0' ) );
    $reg_price  = max( 0, (float) $reg_price );
    $sale_raw   = trim( str_replace( ',', '.', (string) ( $d['sale_price'] ?? '' ) ) );
    $sale_price = ( '' !== $sale_raw && (float) $sale_raw > 0 && (float) $sale_raw < $reg_price ) ? number_format( (float) $sale_raw, 2, '.', '' ) : '';

    $status = in_array( (string) ( $d['status'] ?? 'publish' ), array( 'publish', 'draft' ), true ) ? (string) $d['status'] : 'publish';
    $stock  = ( 'outofstock' === (string) ( $d['stock_status'] ?? 'instock' ) ) ? 'outofstock' : 'instock';

    $desc_val = isset( $d['short_description'] ) ? (string) $d['short_description'] : (string) ( $d['description'] ?? '' );
    $product->set_name( $name );
    $product->set_short_description( sanitize_textarea_field( $desc_val ) );
    $product->set_regular_price( number_format( $reg_price, 2, '.', '' ) );
    $product->set_sale_price( $sale_price );
    $sale_from = sanitize_text_field( (string) ( $d['sale_from'] ?? '' ) );
    $sale_to   = sanitize_text_field( (string) ( $d['sale_to'] ?? '' ) );
    $product->set_date_on_sale_from( '' !== $sale_from && '' !== $sale_price ? $sale_from : '' );
    $product->set_date_on_sale_to( '' !== $sale_to && '' !== $sale_price ? $sale_to : '' );
    $product->set_status( $status );
    $product->set_stock_status( $stock );

    $manage_stock = ! empty( $d['manage_stock'] );
    $product->set_manage_stock( $manage_stock );
    if ( $manage_stock ) {
        $qty = max( 0, (int) ( $d['stock_quantity'] ?? 0 ) );
        $product->set_stock_quantity( $qty );
        $product->set_stock_status( $qty > 0 ? 'instock' : 'outofstock' );
    } else {
        $product->set_stock_quantity( null );
    }

    $product->set_menu_order( absint( $d['menu_order'] ?? 0 ) );

    $raw_cats = isset( $d['category_ids'] ) && is_array( $d['category_ids'] ) ? $d['category_ids'] : ( isset( $d['cat_ids'] ) && is_array( $d['cat_ids'] ) ? $d['cat_ids'] : array() );
    $cat_ids  = array_values( array_filter( array_map( 'absint', $raw_cats ) ) );
    $product->set_category_ids( $cat_ids );

    $img_id = absint( $d['image_id'] ?? 0 );
    $product->set_image_id( $img_id );

    if ( isset( $d['gallery_image_ids'] ) && is_array( $d['gallery_image_ids'] ) ) {
        $gal_clean = array_values( array_filter( array_map( 'absint', $d['gallery_image_ids'] ) ) );
        $product->set_gallery_image_ids( $gal_clean );
    }

    $saved_id = $product->save();
    if ( ! $saved_id ) {
        wp_send_json_error( array( 'message' => 'Impossible d\'enregistrer ce produit.' ), 500 );
    }

    pizza_hub_studio_apply_tax_rate( $saved_id, $d['tax_rate'] ?? '10' );

    $food_cost = trim( str_replace( ',', '.', (string) ( $d['food_cost'] ?? '' ) ) );
    update_post_meta( $saved_id, '_ph_food_cost', '' !== $food_cost ? number_format( max( 0, (float) $food_cost ), 2, '.', '' ) : '' );
    update_post_meta( $saved_id, '_ph_bestseller', ! empty( $d['bestseller'] ) ? '1' : '0' );
    update_post_meta( $saved_id, '_ph_daily_special', ! empty( $d['daily_special'] ) ? '1' : '0' );
    update_post_meta( $saved_id, '_ph_no_photo', ! empty( $d['no_photo'] ) ? '1' : '0' );
    $deliv_p = trim( str_replace( ',', '.', (string) ( $d['delivery_price'] ?? '' ) ) );
    update_post_meta( $saved_id, '_ph_delivery_price', '' !== $deliv_p && (float) $deliv_p > 0 ? number_format( (float) $deliv_p, 2, '.', '' ) : '' );
    update_post_meta( $saved_id, '_ph_is_formula', ! empty( $d['is_formula'] ) ? '1' : '0' );
    update_post_meta( $saved_id, '_ph_formula_summary', sanitize_text_field( (string) ( $d['formula_summary'] ?? '' ) ) );
    $frm_reg = trim( str_replace( ',', '.', (string) ( $d['formula_regular_total'] ?? '' ) ) );
    update_post_meta( $saved_id, '_ph_formula_regular_total', '' !== $frm_reg && (float) $frm_reg > 0 ? number_format( (float) $frm_reg, 2, '.', '' ) : '' );
    $up_ids = isset( $d['upsell_ids'] ) && is_array( $d['upsell_ids'] ) ? array_slice( array_values( array_filter( array_map( 'absint', $d['upsell_ids'] ) ) ), 0, 3 ) : array();
    update_post_meta( $saved_id, '_ph_upsell_ids', $up_ids );

    $station = sanitize_key( (string) ( $d['kds_station'] ?? 'hot' ) );
    if ( ! in_array( $station, array( 'hot', 'fryer', 'cold', 'direct' ), true ) ) {
        $station = 'hot';
    }
    update_post_meta( $saved_id, '_ph_kds_station', $station );
    update_post_meta( $saved_id, '_ph_prep_time', '' !== (string) ( $d['prep_time'] ?? '' ) ? (string) absint( $d['prep_time'] ) : '' );
    update_post_meta( $saved_id, '_ph_kcal', '' !== (string) ( $d['kcal'] ?? '' ) ? (string) absint( $d['kcal'] ) : '' );

    $valid_allergens = array_keys( pizza_hub_studio_get_eu_allergens() );
    $allergens       = isset( $d['allergens'] ) && is_array( $d['allergens'] )
        ? array_values( array_intersect( $valid_allergens, array_map( 'sanitize_key', $d['allergens'] ) ) )
        : array();
    update_post_meta( $saved_id, '_ph_allergens', $allergens );

    $valid_tags = array( 'vegetarien', 'vegan', 'halal', 'epice', 'sans-gluten', 'fait-maison', 'nouveau' );
    $tags       = isset( $d['tags'] ) && is_array( $d['tags'] )
        ? array_values( array_intersect( $valid_tags, array_map( 'sanitize_key', $d['tags'] ) ) )
        : array();
    update_post_meta( $saved_id, '_ph_tags', $tags );

    $opt_ids = isset( $d['option_group_ids'] ) && is_array( $d['option_group_ids'] )
        ? array_values( array_filter( array_map( 'sanitize_key', $d['option_group_ids'] ) ) )
        : array();
    update_post_meta( $saved_id, '_ph_option_group_ids', $opt_ids );

    $valid_ch = array( 'web', 'kiosk', 'pos', 'tv' );
    $channels = $valid_ch;
    if ( isset( $d['channels'] ) && is_array( $d['channels'] ) ) {
        if ( array_keys( $d['channels'] ) !== range( 0, count( $d['channels'] ) - 1 ) ) {
            // Associative map { web: true, kiosk: false, ... }
            $channels = array();
            foreach ( $valid_ch as $ck ) {
                if ( ! empty( $d['channels'][ $ck ] ) ) {
                    $channels[] = $ck;
                }
            }
        } else {
            $channels = array_values( array_intersect( $valid_ch, array_map( 'sanitize_key', $d['channels'] ) ) );
        }
    }
    update_post_meta( $saved_id, '_ph_channels', $channels );

    if ( isset( $d['translations'] ) && is_array( $d['translations'] ) ) {
        update_post_meta( $saved_id, '_ph_name_en', sanitize_text_field( (string) ( $d['translations']['en_name'] ?? '' ) ) );
        update_post_meta( $saved_id, '_ph_desc_en', sanitize_textarea_field( (string) ( $d['translations']['en_desc'] ?? '' ) ) );
        update_post_meta( $saved_id, '_ph_name_es', sanitize_text_field( (string) ( $d['translations']['es_name'] ?? '' ) ) );
        update_post_meta( $saved_id, '_ph_desc_es', sanitize_textarea_field( (string) ( $d['translations']['es_desc'] ?? '' ) ) );
    }

    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'id' => $saved_id, 'message' => 'Plat enregistré et synchronisé sur tous vos écrans.' ) );
}

add_action( 'wp_ajax_pizza_hub_studio_duplicate_product', 'pizza_hub_ajax_studio_duplicate_product' );
function pizza_hub_ajax_studio_duplicate_product() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $pid = absint( $_POST['product_id'] ?? 0 );
    $src = ( $pid > 0 && function_exists( 'wc_get_product' ) ) ? wc_get_product( $pid ) : null;
    if ( ! $src ) {
        wp_send_json_error( array( 'message' => 'Produit introuvable.' ), 404 );
    }

    $copy = new WC_Product_Simple();
    $copy->set_name( $src->get_name() . ' (copie)' );
    $copy->set_short_description( $src->get_short_description() );
    $copy->set_regular_price( $src->get_regular_price() );
    $copy->set_sale_price( $src->get_sale_price() );
    $copy->set_status( $src->get_status() );
    $copy->set_stock_status( $src->get_stock_status() );
    $copy->set_category_ids( $src->get_category_ids() );
    $copy->set_image_id( $src->get_image_id() );
    $copy->set_menu_order( (int) $src->get_menu_order() + 1 );
    $new_id = $copy->save();

    $meta_keys = array( '_ph_tax_rate', '_ph_food_cost', '_ph_bestseller', '_ph_is_formula', '_ph_kds_station', '_ph_prep_time', '_ph_kcal', '_ph_allergens', '_ph_tags', '_ph_option_group_ids', '_ph_channels' );
    foreach ( $meta_keys as $mk ) {
        $val = get_post_meta( $pid, $mk, true );
        if ( '' !== $val && null !== $val ) {
            update_post_meta( $new_id, $mk, $val );
        }
    }
    pizza_hub_studio_apply_tax_rate( $new_id, get_post_meta( $pid, '_ph_tax_rate', true ) ?: '10' );
    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'id' => $new_id ) );
}

add_action( 'wp_ajax_pizza_hub_studio_delete_product', 'pizza_hub_ajax_studio_delete_product' );
function pizza_hub_ajax_studio_delete_product() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $pid = absint( $_POST['product_id'] ?? 0 );
    if ( $pid <= 0 || 'product' !== get_post_type( $pid ) ) {
        wp_send_json_error( array( 'message' => 'Produit invalide.' ), 400 );
    }
    wp_trash_post( $pid );
    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'deleted' => $pid ) );
}

add_action( 'wp_ajax_pizza_hub_studio_quick_row_update', 'pizza_hub_ajax_studio_quick_row_update' );
function pizza_hub_ajax_studio_quick_row_update() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $pid = absint( $_POST['product_id'] ?? 0 );
    $p   = ( $pid > 0 && function_exists( 'wc_get_product' ) ) ? wc_get_product( $pid ) : null;
    if ( ! $p ) {
        wp_send_json_error( array( 'message' => 'Produit introuvable.' ), 404 );
    }
    if ( isset( $_POST['name'] ) ) {
        $nm = sanitize_text_field( wp_unslash( $_POST['name'] ) );
        if ( '' !== $nm ) {
            $p->set_name( $nm );
        }
    }
    if ( isset( $_POST['price'] ) ) {
        $pr = max( 0, (float) str_replace( ',', '.', (string) wp_unslash( $_POST['price'] ) ) );
        $p->set_regular_price( number_format( $pr, 2, '.', '' ) );
    }
    if ( isset( $_POST['stock_quantity'] ) ) {
        $qty = max( 0, (int) $_POST['stock_quantity'] );
        $p->set_manage_stock( true );
        $p->set_stock_quantity( $qty );
        $p->set_stock_status( $qty > 0 ? 'instock' : 'outofstock' );
    } elseif ( isset( $_POST['stock_status'] ) ) {
        $st = ( 'outofstock' === sanitize_key( wp_unslash( $_POST['stock_status'] ) ) ) ? 'outofstock' : 'instock';
        $p->set_stock_status( $st );
    }
    if ( isset( $_POST['image_id'] ) ) {
        $img_id = absint( $_POST['image_id'] );
        $p->set_image_id( $img_id );
    }
    if ( isset( $_POST['menu_order'] ) ) {
        $p->set_menu_order( absint( $_POST['menu_order'] ) );
    }
    if ( isset( $_POST['status'] ) ) {
        $st_post = ( 'draft' === sanitize_key( wp_unslash( $_POST['status'] ) ) ) ? 'draft' : 'publish';
        $p->set_status( $st_post );
    }
    if ( isset( $_POST['bestseller'] ) ) {
        $bs = ( '1' === sanitize_text_field( wp_unslash( $_POST['bestseller'] ) ) ) ? '1' : '0';
        update_post_meta( $pid, '_ph_bestseller', $bs );
    }
    if ( isset( $_POST['daily_special'] ) ) {
        $ds = ( '1' === sanitize_text_field( wp_unslash( $_POST['daily_special'] ) ) ) ? '1' : '0';
        update_post_meta( $pid, '_ph_daily_special', $ds );
    }
    $p->save();
    pizza_hub_studio_trigger_sync();
    $new_img_id = $p->get_image_id();
    wp_send_json_success( array(
        'name'           => $p->get_name(),
        'price'          => $p->get_regular_price(),
        'stock_status'   => $p->get_stock_status(),
        'manage_stock'   => (bool) $p->get_manage_stock(),
        'stock_quantity' => $p->get_manage_stock() ? (int) $p->get_stock_quantity() : null,
        'status'         => $p->get_status(),
        'bestseller'     => '1' === (string) get_post_meta( $pid, '_ph_bestseller', true ),
        'daily_special'  => '1' === (string) get_post_meta( $pid, '_ph_daily_special', true ),
        'image_id'       => $new_img_id,
        'image_url'      => $new_img_id ? (string) wp_get_attachment_image_url( $new_img_id, 'thumbnail' ) : '',
        'menu_order'     => $p->get_menu_order(),
    ) );
}

add_action( 'wp_ajax_pizza_hub_studio_restore_product', 'pizza_hub_ajax_studio_restore_product' );
function pizza_hub_ajax_studio_restore_product() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $pid = absint( $_POST['product_id'] ?? 0 );
    if ( $pid <= 0 || 'product' !== get_post_type( $pid ) ) {
        wp_send_json_error( array( 'message' => 'Produit introuvable.' ), 404 );
    }
    wp_untrash_post( $pid );
    wp_update_post( array( 'ID' => $pid, 'post_status' => 'publish' ) );
    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'restored' => $pid, 'message' => 'Plat restauré sur la carte.' ) );
}

add_action( 'wp_ajax_pizza_hub_studio_upload_photo', 'pizza_hub_ajax_studio_upload_photo' );
function pizza_hub_ajax_studio_upload_photo() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'upload_files' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    if ( empty( $_FILES['file'] ) ) {
        wp_send_json_error( array( 'message' => 'Aucun fichier reçu.' ), 400 );
    }
    $allowed = array( 'image/jpeg', 'image/png', 'image/webp', 'image/gif' );
    $ftype   = wp_check_filetype( sanitize_file_name( $_FILES['file']['name'] ?? '' ) );
    if ( empty( $ftype['type'] ) || ! in_array( $ftype['type'], $allowed, true ) ) {
        wp_send_json_error( array( 'message' => 'Format non pris en charge (JPG, PNG ou WebP uniquement).' ), 400 );
    }
    require_once ABSPATH . 'wp-admin/includes/image.php';
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/media.php';

    $att_id = media_handle_upload( 'file', 0 );
    if ( is_wp_error( $att_id ) ) {
        wp_send_json_error( array( 'message' => $att_id->get_error_message() ), 500 );
    }

    $pid = absint( $_POST['product_id'] ?? 0 );
    if ( $pid > 0 && function_exists( 'wc_get_product' ) ) {
        $p = wc_get_product( $pid );
        if ( $p ) {
            $p->set_image_id( $att_id );
            $p->save();
            pizza_hub_studio_trigger_sync();
        }
    }

    $meta = wp_get_attachment_metadata( $att_id );
    wp_send_json_success( array(
        'image_id'  => (int) $att_id,
        'image_url' => (string) wp_get_attachment_image_url( $att_id, 'thumbnail' ),
        'full_url'  => (string) wp_get_attachment_image_url( $att_id, 'medium' ),
        'width'     => is_array( $meta ) && ! empty( $meta['width'] ) ? (int) $meta['width'] : 0,
        'height'    => is_array( $meta ) && ! empty( $meta['height'] ) ? (int) $meta['height'] : 0,
    ) );
}

add_action( 'wp_ajax_pizza_hub_studio_use_demo_photo', 'pizza_hub_ajax_studio_use_demo_photo' );
function pizza_hub_ajax_studio_use_demo_photo() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'upload_files' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $fname = basename( sanitize_file_name( wp_unslash( $_POST['filename'] ?? '' ) ) );
    if ( '' === $fname ) {
        wp_send_json_error( array( 'message' => 'Fichier invalide.' ), 400 );
    }
    $demo_dir  = realpath( dirname( __DIR__ ) . '/assets/demo-images' );
    $src_path  = $demo_dir ? realpath( $demo_dir . '/' . $fname ) : false;
    if ( ! $demo_dir || ! $src_path || 0 !== strpos( $src_path, $demo_dir ) || ! is_file( $src_path ) ) {
        wp_send_json_error( array( 'message' => 'Visuel métier introuvable.' ), 404 );
    }

    // Réutiliser l'image si déjà importée dans la médiathèque
    $existing = get_posts( array(
        'post_type'      => 'attachment',
        'post_status'    => 'inherit',
        'posts_per_page' => 1,
        'fields'         => 'ids',
        'meta_key'       => '_ph_demo_filename',
        'meta_value'     => $fname,
    ) );
    $att_id = ! empty( $existing ) ? (int) $existing[0] : 0;

    if ( $att_id <= 0 ) {
        require_once ABSPATH . 'wp-admin/includes/image.php';
        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/media.php';

        $upload = wp_upload_bits( $fname, null, file_get_contents( $src_path ) );
        if ( ! empty( $upload['error'] ) ) {
            wp_send_json_error( array( 'message' => $upload['error'] ), 500 );
        }
        $wp_filetype = wp_check_filetype( $upload['file'], null );
        $att_id      = wp_insert_attachment( array(
            'post_mime_type' => $wp_filetype['type'] ?: 'image/jpeg',
            'post_title'     => preg_replace( '/\.[^.]+$/', '', $fname ),
            'post_content'   => '',
            'post_status'    => 'inherit',
        ), $upload['file'] );
        if ( is_wp_error( $att_id ) || ! $att_id ) {
            wp_send_json_error( array( 'message' => 'Impossible d\'importer ce visuel.' ), 500 );
        }
        $attach_data = wp_generate_attachment_metadata( $att_id, $upload['file'] );
        wp_update_attachment_metadata( $att_id, $attach_data );
        update_post_meta( $att_id, '_ph_demo_filename', $fname );
    }

    $meta = wp_get_attachment_metadata( $att_id );
    wp_send_json_success( array(
        'image_id'  => $att_id,
        'image_url' => (string) wp_get_attachment_image_url( $att_id, 'thumbnail' ),
        'width'     => is_array( $meta ) && ! empty( $meta['width'] ) ? (int) $meta['width'] : 0,
        'height'    => is_array( $meta ) && ! empty( $meta['height'] ) ? (int) $meta['height'] : 0,
    ) );
}

add_action( 'wp_ajax_pizza_hub_studio_reorder_products', 'pizza_hub_ajax_studio_reorder_products' );
function pizza_hub_ajax_studio_reorder_products() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $raw = isset( $_POST['order'] ) ? (string) wp_unslash( $_POST['order'] ) : '';
    $ids = array_values( array_filter( array_map( 'absint', explode( ',', $raw ) ) ) );
    if ( empty( $ids ) ) {
        wp_send_json_error( array( 'message' => 'Ordre vide.' ), 400 );
    }
    foreach ( $ids as $idx => $pid ) {
        if ( 'product' === get_post_type( $pid ) ) {
            wp_update_post( array(
                'ID'         => $pid,
                'menu_order' => (int) $idx,
            ) );
        }
    }
    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'count' => count( $ids ), 'message' => 'Ordre de la carte enregistré et synchronisé.' ) );
}

/**
 * =========================================================================
 * AJAX 3 — ACTIONS EN MASSE (Prix € / %, Stock, TVA, Catégorie, Statut)
 * =========================================================================
 */
add_action( 'wp_ajax_pizza_hub_studio_bulk_action', 'pizza_hub_ajax_studio_bulk_action' );
function pizza_hub_ajax_studio_bulk_action() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }

    $ids = isset( $_POST['ids'] ) ? array_values( array_filter( array_map( 'absint', explode( ',', (string) wp_unslash( $_POST['ids'] ) ) ) ) ) : array();
    $op  = sanitize_key( wp_unslash( $_POST['op'] ?? '' ) );
    $val = sanitize_text_field( wp_unslash( $_POST['val'] ?? '' ) );

    if ( empty( $ids ) || '' === $op ) {
        wp_send_json_error( array( 'message' => 'Sélectionnez au moins un plat et une action.' ), 400 );
    }

    $count = 0;
    foreach ( $ids as $pid ) {
        $p = function_exists( 'wc_get_product' ) ? wc_get_product( $pid ) : null;
        if ( ! $p ) {
            continue;
        }
        if ( 'price_pct' === $op ) {
            $pct = (float) str_replace( ',', '.', $val );
            $cur = (float) $p->get_regular_price();
            $nxt = max( 0, round( $cur * ( 1 + $pct / 100 ), 2 ) );
            $p->set_regular_price( number_format( $nxt, 2, '.', '' ) );
            $p->save();
            $count++;
        } elseif ( 'price_eur' === $op ) {
            $delta = (float) str_replace( ',', '.', $val );
            $cur   = (float) $p->get_regular_price();
            $nxt   = max( 0, round( $cur + $delta, 2 ) );
            $p->set_regular_price( number_format( $nxt, 2, '.', '' ) );
            $p->save();
            $count++;
        } elseif ( 'stock_in' === $op || 'stock_out' === $op ) {
            $p->set_stock_status( 'stock_in' === $op ? 'instock' : 'outofstock' );
            $p->save();
            $count++;
        } elseif ( 'tax' === $op ) {
            pizza_hub_studio_apply_tax_rate( $pid, $val );
            $count++;
        } elseif ( 'move_cat' === $op ) {
            $cid = absint( $val );
            if ( $cid > 0 ) {
                $p->set_category_ids( array( $cid ) );
                $p->save();
                $count++;
            }
        } elseif ( 'publish' === $op || 'draft' === $op ) {
            $p->set_status( $op );
            $p->save();
            $count++;
        } elseif ( 'round_90' === $op ) {
            $cur = (float) $p->get_regular_price();
            if ( $cur > 0 ) {
                $nxt = floor( $cur ) + 0.90;
                $p->set_regular_price( number_format( $nxt, 2, '.', '' ) );
                $p->save();
                $count++;
            }
        } elseif ( 'round_50' === $op ) {
            $cur = (float) $p->get_regular_price();
            if ( $cur > 0 ) {
                $nxt = round( $cur * 2 ) / 2;
                $p->set_regular_price( number_format( $nxt, 2, '.', '' ) );
                $p->save();
                $count++;
            }
        } elseif ( 'kds_station' === $op ) {
            $st_kds = in_array( $val, array( 'hot', 'fryer', 'cold', 'direct' ), true ) ? $val : 'hot';
            update_post_meta( $pid, '_ph_kds_station', $st_kds );
            $count++;
        } elseif ( 'add_option_group' === $op ) {
            $gid = sanitize_key( $val );
            if ( '' !== $gid ) {
                $cur_og = get_post_meta( $pid, '_ph_option_group_ids', true );
                if ( ! is_array( $cur_og ) ) $cur_og = array();
                if ( ! in_array( $gid, $cur_og, true ) ) {
                    $cur_og[] = $gid;
                    update_post_meta( $pid, '_ph_option_group_ids', array_values( $cur_og ) );
                    $count++;
                }
            }
        } elseif ( 'trash' === $op ) {
            wp_trash_post( $pid );
            $count++;
        }
    }

    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'updated' => $count, 'message' => $count . ' plat(s) mis à jour et synchronisés.' ) );
}

/**
 * =========================================================================
 * AJAX 4 — BIBLIOTHÈQUE DE GROUPES D'OPTIONS & SUPPLÉMENTS RÉUTILISABLES
 * =========================================================================
 */
add_action( 'wp_ajax_pizza_hub_studio_save_option_group', 'pizza_hub_ajax_studio_save_option_group' );
function pizza_hub_ajax_studio_save_option_group() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }

    $raw = isset( $_POST['payload'] ) ? wp_unslash( $_POST['payload'] ) : '';
    $d   = json_decode( $raw, true );
    if ( ! is_array( $d ) || '' === trim( (string) ( $d['name'] ?? '' ) ) ) {
        wp_send_json_error( array( 'message' => 'Le nom du groupe d\'options est obligatoire.' ), 400 );
    }

    $gid       = sanitize_key( (string) ( $d['id'] ?? '' ) );
    $raw_type  = (string) ( $d['type'] ?? 'single' );
    $type      = in_array( $raw_type, array( 'single', 'multiple', 'removal' ), true ) ? $raw_type : 'single';
    $req       = ( 'removal' === $type ) ? 0 : ( ! empty( $d['required'] ) ? 1 : 0 );
    $min       = ( 'multiple' === $type ) ? absint( $d['min'] ?? 0 ) : ( $req ? 1 : 0 );
    $max       = absint( $d['max'] ?? ( 'single' === $type ? 1 : 0 ) );
    $allow_qty = ( 'multiple' === $type && ! empty( $d['allow_qty'] ) ) ? 1 : 0;
    $choices   = array();

    if ( ! empty( $d['choices'] ) && is_array( $d['choices'] ) ) {
        foreach ( $d['choices'] as $ch ) {
            $lbl = sanitize_text_field( (string) ( $ch['label'] ?? '' ) );
            if ( '' === $lbl ) {
                continue;
            }
            $pr        = ( 'removal' === $type ) ? 0 : max( 0, (float) str_replace( ',', '.', (string) ( $ch['price'] ?? '0' ) ) );
            $in_stock  = ! isset( $ch['in_stock'] ) || ! empty( $ch['in_stock'] );
            $choices[] = array(
                'label'    => $lbl,
                'price'    => round( $pr, 2 ),
                'in_stock' => $in_stock ? 1 : 0,
            );
        }
    }

    if ( empty( $choices ) ) {
        wp_send_json_error( array( 'message' => 'Ajoutez au moins un choix dans ce groupe.' ), 400 );
    }

    $entry = array(
        'id'        => '' !== $gid ? $gid : ( 'og_' . substr( md5( uniqid( '', true ) ), 0, 8 ) ),
        'name'      => sanitize_text_field( (string) $d['name'] ),
        'type'      => $type,
        'required'  => $req,
        'min'       => $min,
        'max'       => $max,
        'allow_qty' => $allow_qty,
        'choices'   => $choices,
    );

    $groups  = pizza_hub_studio_get_option_groups();
    $updated = false;
    foreach ( $groups as $i => $g ) {
        if ( ( $g['id'] ?? '' ) === $entry['id'] ) {
            $groups[ $i ] = $entry;
            $updated      = true;
            break;
        }
    }
    if ( ! $updated ) {
        $groups[] = $entry;
    }

    update_option( 'pizza_hub_option_groups', array_values( $groups ), false );
    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'group' => $entry, 'groups' => $groups ) );
}

add_action( 'wp_ajax_pizza_hub_studio_delete_option_group', 'pizza_hub_ajax_studio_delete_option_group' );
function pizza_hub_ajax_studio_delete_option_group() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $gid    = sanitize_key( wp_unslash( $_POST['group_id'] ?? '' ) );
    $groups = array_values( array_filter( pizza_hub_studio_get_option_groups(), function( $g ) use ( $gid ) {
        return ( $g['id'] ?? '' ) !== $gid;
    } ) );
    update_option( 'pizza_hub_option_groups', $groups, false );
    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'groups' => $groups ) );
}

add_action( 'wp_ajax_pizza_hub_studio_duplicate_option_group', 'pizza_hub_ajax_studio_duplicate_option_group' );
function pizza_hub_ajax_studio_duplicate_option_group() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $gid    = sanitize_key( wp_unslash( $_POST['group_id'] ?? '' ) );
    $groups = pizza_hub_studio_get_option_groups();
    foreach ( $groups as $g ) {
        if ( ( $g['id'] ?? '' ) === $gid ) {
            $copy         = $g;
            $copy['id']   = 'og_' . substr( md5( uniqid( '', true ) ), 0, 8 );
            $copy['name'] = ( $g['name'] ?? 'Groupe' ) . ' (Copie)';
            $groups[]     = $copy;
            update_option( 'pizza_hub_option_groups', array_values( $groups ), false );
            pizza_hub_studio_trigger_sync();
            wp_send_json_success( array( 'group' => $copy ) );
        }
    }
    wp_send_json_error( array( 'message' => 'Groupe introuvable.' ), 404 );
}

add_action( 'wp_ajax_pizza_hub_studio_toggle_choice_stock', 'pizza_hub_ajax_studio_toggle_choice_stock' );
function pizza_hub_ajax_studio_toggle_choice_stock() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $gid    = sanitize_key( wp_unslash( $_POST['group_id'] ?? '' ) );
    $cidx   = absint( $_POST['choice_index'] ?? 0 );
    $groups = pizza_hub_studio_get_option_groups();
    foreach ( $groups as $i => $g ) {
        if ( ( $g['id'] ?? '' ) === $gid && isset( $g['choices'][ $cidx ] ) ) {
            $cur = ! isset( $g['choices'][ $cidx ]['in_stock'] ) || ! empty( $g['choices'][ $cidx ]['in_stock'] );
            $nxt = $cur ? 0 : 1;
            $groups[ $i ]['choices'][ $cidx ]['in_stock'] = $nxt;
            update_option( 'pizza_hub_option_groups', array_values( $groups ), false );
            pizza_hub_studio_trigger_sync();
            wp_send_json_success( array( 'in_stock' => $nxt ) );
        }
    }
    wp_send_json_error( array( 'message' => 'Choix introuvable.' ), 404 );
}

add_action( 'wp_ajax_pizza_hub_studio_seed_option_presets', 'pizza_hub_ajax_studio_seed_option_presets' );
function pizza_hub_ajax_studio_seed_option_presets() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }

    $presets = array(
        array(
            'id' => 'og_pizza_size', 'name' => 'Taille de Pizza', 'type' => 'single', 'required' => 1, 'max' => 1,
            'choices' => array(
                array( 'label' => 'Classique (29 cm)', 'price' => 0 ),
                array( 'label' => 'Grande (33 cm)', 'price' => 2.5 ),
                array( 'label' => 'Méga (40 cm)', 'price' => 5.0 ),
            ),
        ),
        array(
            'id' => 'og_pizza_dough', 'name' => 'Choix de Pâte', 'type' => 'single', 'required' => 1, 'max' => 1,
            'choices' => array(
                array( 'label' => 'Fine croustillante', 'price' => 0 ),
                array( 'label' => 'Classique moelleuse', 'price' => 0 ),
                array( 'label' => 'Cheesy Crust (bord fromage)', 'price' => 2.5 ),
            ),
        ),
        array(
            'id' => 'og_meat_cook', 'name' => 'Cuisson de la viande', 'type' => 'single', 'required' => 1, 'max' => 1,
            'choices' => array(
                array( 'label' => 'Saignant', 'price' => 0 ),
                array( 'label' => 'À point', 'price' => 0 ),
                array( 'label' => 'Bien cuit', 'price' => 0 ),
            ),
        ),
        array(
            'id' => 'og_sauces', 'name' => 'Choix de Sauces (2 max)', 'type' => 'multiple', 'required' => 0, 'max' => 2,
            'choices' => array(
                array( 'label' => 'Algérienne', 'price' => 0 ),
                array( 'label' => 'Samouraï', 'price' => 0 ),
                array( 'label' => 'Biggy Burger', 'price' => 0 ),
                array( 'label' => 'Barbecue', 'price' => 0 ),
                array( 'label' => 'Mayonnaise', 'price' => 0 ),
                array( 'label' => 'Ketchup', 'price' => 0 ),
                array( 'label' => 'Sauce Blanche', 'price' => 0 ),
            ),
        ),
        array(
            'id' => 'og_extras', 'name' => 'Suppléments Garnitures', 'type' => 'multiple', 'required' => 0, 'max' => 5,
            'choices' => array(
                array( 'label' => 'Supplément Mozzarella', 'price' => 1.5 ),
                array( 'label' => 'Supplément Cheddar', 'price' => 1.2 ),
                array( 'label' => 'Bacon de bœuf', 'price' => 2.0 ),
                array( 'label' => 'Champignons frais', 'price' => 1.0 ),
                array( 'label' => 'Œuf', 'price' => 1.2 ),
                array( 'label' => 'Burrata fraîche', 'price' => 3.0 ),
            ),
        ),
        array(
            'id' => 'og_menu_side', 'name' => 'Accompagnement Menu', 'type' => 'single', 'required' => 1, 'max' => 1,
            'choices' => array(
                array( 'label' => 'Frites maison', 'price' => 0 ),
                array( 'label' => 'Frites Cheddar', 'price' => 1.5 ),
                array( 'label' => 'Potatoes épicées', 'price' => 0.5 ),
                array( 'label' => 'Salade fraîche', 'price' => 0 ),
            ),
        ),
        array(
            'id' => 'og_menu_drink', 'name' => 'Boisson Menu 33cl', 'type' => 'single', 'required' => 1, 'max' => 1,
            'choices' => array(
                array( 'label' => 'Coca-Cola 33cl', 'price' => 0 ),
                array( 'label' => 'Coca-Cola Zéro 33cl', 'price' => 0 ),
                array( 'label' => 'Ice Tea Pêche 33cl', 'price' => 0 ),
                array( 'label' => 'Oasis Tropical 33cl', 'price' => 0 ),
                array( 'label' => 'Eau plate 50cl', 'price' => 0 ),
                array( 'label' => 'Eau gazeuse 50cl', 'price' => 0 ),
            ),
        ),
        array(
            'id' => 'og_removals', 'name' => 'Ingrédients à retirer (Sans...)', 'type' => 'removal', 'required' => 0, 'min' => 0, 'max' => 0, 'allow_qty' => 0,
            'choices' => array(
                array( 'label' => 'Sans oignons', 'price' => 0, 'in_stock' => 1 ),
                array( 'label' => 'Sans tomates', 'price' => 0, 'in_stock' => 1 ),
                array( 'label' => 'Sans salade', 'price' => 0, 'in_stock' => 1 ),
                array( 'label' => 'Sans cornichons', 'price' => 0, 'in_stock' => 1 ),
                array( 'label' => 'Sans sauce', 'price' => 0, 'in_stock' => 1 ),
            ),
        ),
        array(
            'id' => 'og_tacos_meats', 'name' => 'Choix de Viandes (Tacos)', 'type' => 'multiple', 'required' => 1, 'min' => 1, 'max' => 3, 'allow_qty' => 0,
            'choices' => array(
                array( 'label' => 'Poulet mariné', 'price' => 0, 'in_stock' => 1 ),
                array( 'label' => 'Viande hachée', 'price' => 0, 'in_stock' => 1 ),
                array( 'label' => 'Cordon bleu', 'price' => 0.5, 'in_stock' => 1 ),
                array( 'label' => 'Tenders croustillants', 'price' => 0.5, 'in_stock' => 1 ),
                array( 'label' => 'Merguez', 'price' => 0, 'in_stock' => 1 ),
            ),
        ),
        array(
            'id' => 'og_crepe_toppings', 'name' => 'Garnitures Sucrées (Crêpes / Gaufres)', 'type' => 'multiple', 'required' => 0, 'min' => 0, 'max' => 4, 'allow_qty' => 1,
            'choices' => array(
                array( 'label' => 'Pâte à tartiner noisette', 'price' => 1.0, 'in_stock' => 1 ),
                array( 'label' => 'Caramel beurre salé', 'price' => 1.0, 'in_stock' => 1 ),
                array( 'label' => 'Chantilly maison', 'price' => 1.2, 'in_stock' => 1 ),
                array( 'label' => 'Banane fraîche', 'price' => 1.0, 'in_stock' => 1 ),
                array( 'label' => 'Éclats de spéculoos', 'price' => 0.8, 'in_stock' => 1 ),
            ),
        ),
    );

    $existing     = pizza_hub_studio_get_option_groups();
    $existing_ids = array_column( $existing, 'id' );
    foreach ( $presets as $pr ) {
        if ( ! in_array( $pr['id'], $existing_ids, true ) ) {
            $existing[] = $pr;
        }
    }
    update_option( 'pizza_hub_option_groups', array_values( $existing ), false );
    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'groups' => $existing ) );
}

add_action( 'wp_ajax_pizza_hub_studio_apply_group_to_category', 'pizza_hub_ajax_studio_apply_group_to_category' );
function pizza_hub_ajax_studio_apply_group_to_category() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $gid = sanitize_key( wp_unslash( $_POST['group_id'] ?? '' ) );
    $cid = absint( $_POST['cat_id'] ?? 0 );
    if ( '' === $gid || $cid <= 0 ) {
        wp_send_json_error( array( 'message' => 'Choisissez un groupe et une catégorie.' ), 400 );
    }

    $q = new WP_Query( array(
        'post_type'      => 'product',
        'post_status'    => array( 'publish', 'draft' ),
        'posts_per_page' => 250,
        'fields'         => 'ids',
        'tax_query'      => array(
            array(
                'taxonomy' => 'product_cat',
                'field'    => 'term_id',
                'terms'    => $cid,
            ),
        ),
    ) );

    $updated = 0;
    foreach ( $q->posts as $pid ) {
        $cur = get_post_meta( $pid, '_ph_option_group_ids', true );
        if ( ! is_array( $cur ) ) {
            $cur = array();
        }
        if ( ! in_array( $gid, $cur, true ) ) {
            $cur[] = $gid;
            update_post_meta( $pid, '_ph_option_group_ids', array_values( $cur ) );
            $updated++;
        }
    }
    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array( 'updated' => $updated, 'message' => 'Groupe appliqué à ' . $updated . ' plat(s) de la catégorie.' ) );
}

/**
 * =========================================================================
 * EXPORT CSV COMPLET DE LA CARTE (UTF-8 BOM)
 * =========================================================================
 */
add_action( 'admin_post_pizza_hub_studio_export_csv', 'pizza_hub_handle_studio_export_csv' );
function pizza_hub_handle_studio_export_csv() {
    if ( ! current_user_can( 'manage_options' ) || ! check_admin_referer( 'pizza_hub_export_csv_act' ) ) {
        wp_die( 'Accès refusé.' );
    }
    $products = function_exists( 'wc_get_products' ) ? wc_get_products( array( 'limit' => 500, 'status' => array( 'publish', 'draft' ), 'orderby' => 'menu_order title', 'order' => 'ASC' ) ) : array();

    header( 'Content-Type: text/csv; charset=utf-8' );
    header( 'Content-Disposition: attachment; filename="carte-restaurant-' . gmdate( 'Y-m-d' ) . '.csv"' );
    echo "\xEF\xBB\xBF";
    $out = fopen( 'php://output', 'w' );
    fputcsv( $out, array( 'Nom', 'Categorie', 'Prix_TTC', 'Prix_Promo', 'TVA', 'Statut', 'Stock', 'Description' ), ';' );
    foreach ( $products as $p ) {
        $cats = wp_get_post_terms( $p->get_id(), 'product_cat', array( 'fields' => 'names' ) );
        $cat  = ( ! is_wp_error( $cats ) && ! empty( $cats ) ) ? $cats[0] : '';
        $safe = function( $s ) {
            $s = (string) $s;
            return preg_match( '/^[=+\-@]/', ltrim( $s ) ) ? "'" . $s : $s;
        };
        fputcsv( $out, array(
            $safe( $p->get_name() ),
            $safe( $cat ),
            $p->get_regular_price(),
            $p->get_sale_price(),
            get_post_meta( $p->get_id(), '_ph_tax_rate', true ) ?: '10',
            $p->get_status(),
            $p->get_stock_status(),
            $safe( wp_strip_all_tags( $p->get_short_description() ) ),
        ), ';' );
    }
    fclose( $out );
    exit;
}

/**
 * =========================================================================
 * PAUSE CUISINE PAR CATÉGORIE (COUPER / RÉACTIVER TOUTE UNE CATÉGORIE)
 * =========================================================================
 */
add_action( 'wp_ajax_pizza_hub_studio_category_stock', 'pizza_hub_ajax_studio_category_stock' );
function pizza_hub_ajax_studio_category_stock() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $cid = absint( $_POST['cat_id'] ?? 0 );
    $st  = ( 'outofstock' === sanitize_key( wp_unslash( $_POST['stock_status'] ?? 'instock' ) ) ) ? 'outofstock' : 'instock';
    if ( $cid <= 0 ) {
        wp_send_json_error( array( 'message' => 'Catégorie invalide.' ), 400 );
    }
    $q = new WP_Query( array(
        'post_type'      => 'product',
        'post_status'    => array( 'publish', 'draft' ),
        'posts_per_page' => 250,
        'fields'         => 'ids',
        'tax_query'      => array( array( 'taxonomy' => 'product_cat', 'field' => 'term_id', 'terms' => $cid ) ),
    ) );
    $cnt = 0;
    foreach ( $q->posts as $pid ) {
        $p = function_exists( 'wc_get_product' ) ? wc_get_product( $pid ) : null;
        if ( $p ) {
            $p->set_stock_status( $st );
            $p->save();
            $cnt++;
        }
    }
    pizza_hub_studio_trigger_sync();
    $msg = ( 'outofstock' === $st )
        ? ( 'Pause cuisine activée : ' . $cnt . ' plat(s) mis en rupture.' )
        : ( 'Catégorie réactivée : ' . $cnt . ' plat(s) remis en stock.' );
    wp_send_json_success( array( 'updated' => $cnt, 'message' => $msg ) );
}

/**
 * =========================================================================
 * CORBEILLE INTÉGRÉE : SUPPRESSION DÉFINITIVE D'UN PLAT
 * =========================================================================
 */
add_action( 'wp_ajax_pizza_hub_studio_purge_product', 'pizza_hub_ajax_studio_purge_product' );
function pizza_hub_ajax_studio_purge_product() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $pid = absint( $_POST['product_id'] ?? 0 );
    if ( $pid <= 0 || 'product' !== get_post_type( $pid ) ) {
        wp_send_json_error( array( 'message' => 'Produit introuvable.' ), 404 );
    }
    wp_delete_post( $pid, true );
    wp_send_json_success( array( 'purged' => $pid, 'message' => 'Plat supprimé définitivement.' ) );
}

/**
 * =========================================================================
 * EXPORT JSON COMPLET DE LA CARTE (CLONAGE REVENDEUR / SAUVEGARDE)
 * =========================================================================
 */
add_action( 'admin_post_pizza_hub_studio_export_json', 'pizza_hub_handle_studio_export_json' );
function pizza_hub_handle_studio_export_json() {
    if ( ! current_user_can( 'manage_options' ) || ! check_admin_referer( 'pizza_hub_export_json_act' ) ) {
        wp_die( 'Accès refusé.' );
    }
    $cats     = get_terms( array( 'taxonomy' => 'product_cat', 'hide_empty' => false ) );
    $products = function_exists( 'wc_get_products' ) ? wc_get_products( array( 'limit' => 500, 'status' => array( 'publish', 'draft' ), 'orderby' => 'menu_order title', 'order' => 'ASC' ) ) : array();
    $export   = array(
        'schema'        => 'pizza-hub-menu-v1',
        'exported_at'   => gmdate( 'c' ),
        'site_name'     => get_bloginfo( 'name' ),
        'categories'    => array(),
        'option_groups' => pizza_hub_studio_get_option_groups(),
        'products'      => array(),
    );
    if ( ! is_wp_error( $cats ) && is_array( $cats ) ) {
        foreach ( $cats as $c ) {
            if ( 'uncategorized' === $c->slug ) continue;
            $export['categories'][] = array( 'name' => $c->name, 'slug' => $c->slug, 'description' => $c->description );
        }
    }
    foreach ( $products as $p ) {
        $pid  = $p->get_id();
        $cns  = wp_get_post_terms( $pid, 'product_cat', array( 'fields' => 'names' ) );
        $export['products'][] = array(
            'name'             => $p->get_name(),
            'description'      => wp_strip_all_tags( (string) $p->get_short_description() ),
            'regular_price'    => $p->get_regular_price(),
            'sale_price'       => $p->get_sale_price(),
            'delivery_price'   => (string) get_post_meta( $pid, '_ph_delivery_price', true ),
            'tax_rate'         => (string) ( get_post_meta( $pid, '_ph_tax_rate', true ) ?: '10' ),
            'food_cost'        => (string) get_post_meta( $pid, '_ph_food_cost', true ),
            'status'           => $p->get_status(),
            'stock_status'     => $p->get_stock_status(),
            'categories'       => is_wp_error( $cns ) ? array() : array_values( $cns ),
            'allergens'        => (array) get_post_meta( $pid, '_ph_allergens', true ),
            'option_group_ids' => (array) get_post_meta( $pid, '_ph_option_group_ids', true ),
            'bestseller'       => '1' === (string) get_post_meta( $pid, '_ph_bestseller', true ),
            'is_formula'       => '1' === (string) get_post_meta( $pid, '_ph_is_formula', true ),
            'no_photo'         => '1' === (string) get_post_meta( $pid, '_ph_no_photo', true ),
            'kds_station'      => (string) ( get_post_meta( $pid, '_ph_kds_station', true ) ?: 'hot' ),
        );
    }
    header( 'Content-Type: application/json; charset=utf-8' );
    header( 'Content-Disposition: attachment; filename="carte-pizzahub-' . gmdate( 'Y-m-d' ) . '.json"' );
    echo wp_json_encode( $export, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
    exit;
}

/**
 * =========================================================================
 * IMPORT / CLONAGE JSON COMPLET DE CARTE (REVENDEURS & FRANCHISES)
 * =========================================================================
 */
add_action( 'wp_ajax_pizza_hub_studio_import_json', 'pizza_hub_ajax_studio_import_json' );
function pizza_hub_ajax_studio_import_json() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    if ( ! class_exists( 'WC_Product_Simple' ) ) {
        wp_send_json_error( array( 'message' => 'WooCommerce doit être actif.' ), 400 );
    }
    $raw = isset( $_POST['json'] ) ? (string) wp_unslash( $_POST['json'] ) : '';
    $d   = json_decode( $raw, true );
    if ( ! is_array( $d ) || 'pizza-hub-menu-v1' !== ( $d['schema'] ?? '' ) ) {
        wp_send_json_error( array( 'message' => 'Fichier JSON invalide (format Pizza Hub attendu).' ), 400 );
    }

    // 1. Catégories
    $cat_map = array();
    foreach ( (array) ( $d['categories'] ?? array() ) as $c ) {
        $cname = sanitize_text_field( (string) ( $c['name'] ?? '' ) );
        if ( '' === $cname ) continue;
        $term = term_exists( $cname, 'product_cat' );
        if ( ! $term ) {
            $term = wp_insert_term( $cname, 'product_cat', array( 'description' => sanitize_textarea_field( (string) ( $c['description'] ?? '' ) ) ) );
        }
        if ( ! is_wp_error( $term ) && ! empty( $term['term_id'] ) ) {
            $cat_map[ $cname ] = (int) $term['term_id'];
        }
    }

    // 2. Groupes d'options (fusion sans doublon d'ID)
    $existing_ogs = pizza_hub_studio_get_option_groups();
    $existing_ids = array_column( $existing_ogs, 'id' );
    $og_added     = 0;
    foreach ( (array) ( $d['option_groups'] ?? array() ) as $og ) {
        $ogid = sanitize_key( (string) ( $og['id'] ?? '' ) );
        if ( '' !== $ogid && ! in_array( $ogid, $existing_ids, true ) && ! empty( $og['name'] ) && ! empty( $og['choices'] ) ) {
            $existing_ogs[] = $og;
            $existing_ids[] = $ogid;
            $og_added++;
        }
    }
    update_option( 'pizza_hub_option_groups', array_values( $existing_ogs ), false );

    // 3. Plats (mise à jour par nom exact si déjà présent, sinon création)
    $created = 0;
    $updated = 0;
    foreach ( (array) ( $d['products'] ?? array() ) as $item ) {
        $name = sanitize_text_field( (string) ( $item['name'] ?? '' ) );
        if ( '' === $name ) continue;

        $found = get_posts( array(
            'post_type'      => 'product',
            'post_status'    => array( 'publish', 'draft' ),
            'title'          => $name,
            'posts_per_page' => 1,
            'fields'         => 'ids',
        ) );
        $prod = ! empty( $found ) ? wc_get_product( (int) $found[0] ) : null;
        if ( ! $prod ) {
            $prod = new WC_Product_Simple();
            $created++;
        } else {
            $updated++;
        }

        $prod->set_name( $name );
        $prod->set_short_description( sanitize_textarea_field( (string) ( $item['description'] ?? '' ) ) );
        $prod->set_regular_price( number_format( max( 0, (float) str_replace( ',', '.', (string) ( $item['regular_price'] ?? '0' ) ) ), 2, '.', '' ) );
        $sp = (float) str_replace( ',', '.', (string) ( $item['sale_price'] ?? '' ) );
        $prod->set_sale_price( $sp > 0 ? number_format( $sp, 2, '.', '' ) : '' );
        $prod->set_status( 'draft' === ( $item['status'] ?? '' ) ? 'draft' : 'publish' );
        $prod->set_stock_status( 'outofstock' === ( $item['stock_status'] ?? '' ) ? 'outofstock' : 'instock' );

        $cids = array();
        foreach ( (array) ( $item['categories'] ?? array() ) as $cn ) {
            $cn = sanitize_text_field( (string) $cn );
            if ( isset( $cat_map[ $cn ] ) ) {
                $cids[] = $cat_map[ $cn ];
            } else {
                $t = term_exists( $cn, 'product_cat' );
                if ( ! $t ) $t = wp_insert_term( $cn, 'product_cat' );
                if ( ! is_wp_error( $t ) && ! empty( $t['term_id'] ) ) {
                    $cat_map[ $cn ] = (int) $t['term_id'];
                    $cids[]         = (int) $t['term_id'];
                }
            }
        }
        $prod->set_category_ids( array_values( array_unique( $cids ) ) );
        $pid = $prod->save();

        if ( $pid ) {
            pizza_hub_studio_apply_tax_rate( $pid, $item['tax_rate'] ?? '10' );
            if ( isset( $item['food_cost'] ) && '' !== (string) $item['food_cost'] ) {
                update_post_meta( $pid, '_ph_food_cost', number_format( max( 0, (float) $item['food_cost'] ), 2, '.', '' ) );
            }
            if ( isset( $item['delivery_price'] ) && '' !== (string) $item['delivery_price'] ) {
                update_post_meta( $pid, '_ph_delivery_price', number_format( max( 0, (float) $item['delivery_price'] ), 2, '.', '' ) );
            }
            update_post_meta( $pid, '_ph_allergens', array_values( array_map( 'sanitize_key', (array) ( $item['allergens'] ?? array() ) ) ) );
            update_post_meta( $pid, '_ph_option_group_ids', array_values( array_map( 'sanitize_key', (array) ( $item['option_group_ids'] ?? array() ) ) ) );
            update_post_meta( $pid, '_ph_bestseller', ! empty( $item['bestseller'] ) ? '1' : '0' );
            update_post_meta( $pid, '_ph_is_formula', ! empty( $item['is_formula'] ) ? '1' : '0' );
            update_post_meta( $pid, '_ph_no_photo', ! empty( $item['no_photo'] ) ? '1' : '0' );
            $st_kds = in_array( (string) ( $item['kds_station'] ?? 'hot' ), array( 'hot', 'fryer', 'cold', 'direct' ), true ) ? (string) $item['kds_station'] : 'hot';
            update_post_meta( $pid, '_ph_kds_station', $st_kds );
        }
    }

    pizza_hub_studio_trigger_sync();
    wp_send_json_success( array(
        'message' => 'Import JSON terminé : ' . $created . ' plat(s) créé(s), ' . $updated . ' mis à jour, ' . $og_added . ' groupe(s) d\'options ajouté(s).',
    ) );
}

add_action( 'wp_ajax_pizza_hub_studio_force_sync', 'pizza_hub_ajax_studio_force_sync' );
function pizza_hub_ajax_studio_force_sync() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    pizza_hub_studio_trigger_sync();
    update_option( 'pizza_hub_last_catalog_sync', wp_date( 'd/m/Y à H:i' ), false );
    wp_send_json_success( array(
        'synced_at' => wp_date( 'd/m/Y à H:i' ),
        'message'   => 'Catalogue synchronisé sur votre site, vos bornes, la caisse et vos écrans TV.',
    ) );
}

/**
 * =========================================================================
 * REGISTRE OFFICIEL DES 14 ALLERGÈNES UE (IMPRIMABLE / PDF — RÈGLEMENT INCO)
 * =========================================================================
 */
add_action( 'admin_post_pizza_hub_studio_allergens_pdf', 'pizza_hub_handle_studio_allergens_pdf' );
function pizza_hub_handle_studio_allergens_pdf() {
    if ( ! current_user_can( 'manage_options' ) || ! check_admin_referer( 'pizza_hub_allergens_pdf_act' ) ) {
        wp_die( 'Accès refusé.' );
    }
    $allergens = pizza_hub_studio_get_eu_allergens();
    $products  = function_exists( 'wc_get_products' ) ? wc_get_products( array( 'limit' => 500, 'status' => 'publish', 'orderby' => 'menu_order title', 'order' => 'ASC' ) ) : array();
    $site_name = get_bloginfo( 'name' );
    header( 'Content-Type: text/html; charset=utf-8' );
    ?>
    <!DOCTYPE html>
    <html lang="fr">
    <head>
        <meta charset="utf-8" />
        <title>Registre des 14 Allergènes — <?php echo esc_html( $site_name ); ?></title>
        <style>
            @page { size: A4 landscape; margin: 12mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color:#1C1917; margin:0; padding:20px; background:#FFFFFF; }
            .head { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid #1C1917; padding-bottom:10px; margin-bottom:14px; }
            h1 { margin:0; font-size:20px; }
            .sub { font-size:12px; color:#57534E; margin-top:3px; }
            .no-print { display:flex; gap:8px; }
            .btn { padding:8px 14px; border-radius:8px; border:1px solid #1C1917; background:#1C1917; color:#FFFFFF; font-size:12.5px; font-weight:700; cursor:pointer; }
            table { width:100%; border-collapse:collapse; font-size:11px; }
            th, td { border:1px solid #D6D3D1; padding:5px 6px; text-align:center; }
            th { background:#F4F4F5; font-weight:800; }
            td.dish { text-align:left; font-weight:700; min-width:170px; }
            td.cat { text-align:left; color:#57534E; }
            .mark { font-weight:900; font-size:13px; color:#1C1917; }
            .foot { margin-top:12px; font-size:10.5px; color:#57534E; }
            @media print { .no-print { display:none; } body { padding:0; } }
        </style>
    </head>
    <body>
        <div class="head">
            <div>
                <h1>Registre officiel des 14 allergènes — <?php echo esc_html( $site_name ); ?></h1>
                <div class="sub">Conforme au Règlement européen INCO (UE) n° 1169/2011 — Mis à jour le <?php echo esc_html( wp_date( 'd/m/Y' ) ); ?></div>
            </div>
            <div class="no-print">
                <button type="button" class="btn" onclick="window.print()">Imprimer / Enregistrer en PDF</button>
            </div>
        </div>
        <table>
            <thead>
                <tr>
                    <th style="text-align:left;">Plat</th>
                    <th style="text-align:left;">Catégorie</th>
                    <?php foreach ( $allergens as $alabel ) : ?>
                        <th><?php echo esc_html( $alabel ); ?></th>
                    <?php endforeach; ?>
                </tr>
            </thead>
            <tbody>
                <?php foreach ( $products as $p ) :
                    $pid  = $p->get_id();
                    $algs = get_post_meta( $pid, '_ph_allergens', true );
                    if ( ! is_array( $algs ) ) $algs = array();
                    $cns  = wp_get_post_terms( $pid, 'product_cat', array( 'fields' => 'names' ) );
                    $cat  = ( ! is_wp_error( $cns ) && ! empty( $cns ) ) ? $cns[0] : '';
                    ?>
                    <tr>
                        <td class="dish"><?php echo esc_html( $p->get_name() ); ?></td>
                        <td class="cat"><?php echo esc_html( $cat ); ?></td>
                        <?php foreach ( $allergens as $ak => $alabel ) : ?>
                            <td><?php echo in_array( $ak, $algs, true ) ? '<span class="mark">X</span>' : ''; ?></td>
                        <?php endforeach; ?>
                    </tr>
                <?php endforeach; ?>
            </tbody>
        </table>
        <div class="foot">Ce registre est tenu à la disposition des clients sur demande. En cas d'allergie sévère, veuillez informer notre équipe avant toute commande (risque possible de traces croisées en cuisine).</div>
    </body>
    </html>
    <?php
    exit;
}

require_once __DIR__ . '/admin-menu-studio-ui.php';
