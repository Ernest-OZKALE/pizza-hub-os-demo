<?php
/**
 * Module 9 — Assistant d'Installation Guidé (Onboarding 1-Clic en 3 Étapes).
 * Étape 1 : Connexion Cloud (Clé licence + Tenant ID + Test Live)
 * Étape 2 : Contenu & Menu (Importer menu démo + 14 allergènes, Pré-remplir fiches recettes KDS, Créer pages)
 * Étape 3 : Identité & Thème (Nom/Logo, Choix parmi les 4 Thèmes ThemeForest, Lancement direct)
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Active automatiquement la passerelle WooCommerce `cod` (Paiement au comptoir / livraison)
 * si aucune passerelle de paiement WooCommerce n'est encore activée.
 */
function pizza_hub_ensure_cod_gateway_enabled() {
    if ( ! function_exists( 'WC' ) || ! WC() || ! method_exists( WC(), 'payment_gateways' ) ) {
        $cod = get_option( 'woocommerce_cod_settings', array() );
        if ( ! is_array( $cod ) || ( $cod['enabled'] ?? '' ) !== 'yes' ) {
            $cod = is_array( $cod ) ? $cod : array();
            $cod['enabled']      = 'yes';
            $cod['title']        = $cod['title'] ?? 'Paiement au comptoir / à la livraison';
            $cod['description']  = $cod['description'] ?? 'Réglez en espèces, CB ou Ticket Resto lors du retrait ou de la livraison.';
            $cod['instructions'] = $cod['instructions'] ?? 'Paiement au comptoir ou à la livraison.';
            update_option( 'woocommerce_cod_settings', $cod );
        }
        return true;
    }
    $gateways = WC()->payment_gateways();
    $available = $gateways ? $gateways->get_available_payment_gateways() : array();
    if ( empty( $available ) ) {
        $cod = get_option( 'woocommerce_cod_settings', array() );
        $cod = is_array( $cod ) ? $cod : array();
        $cod['enabled']      = 'yes';
        $cod['title']        = $cod['title'] ?? 'Paiement au comptoir / à la livraison';
        $cod['description']  = $cod['description'] ?? 'Réglez en espèces, CB ou Ticket Resto lors du retrait ou de la livraison.';
        $cod['instructions'] = $cod['instructions'] ?? 'Paiement au comptoir ou à la livraison.';
        update_option( 'woocommerce_cod_settings', $cod );
        return true;
    }
    return false;
}

add_action( 'wp_ajax_pizza_hub_onboarding_step1', 'pizza_hub_ajax_onboarding_step1' );
function pizza_hub_ajax_onboarding_step1() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    pizza_hub_ensure_cod_gateway_enabled();
    $cur         = get_option( 'pizza_hub_hardware', array() );
    $node_url    = esc_url_raw( rtrim( wp_unslash( $_POST['node_endpoint'] ?? ( $cur['node_endpoint'] ?? '' ) ), '/' ) );
    $tenant_id   = sanitize_key( wp_unslash( $_POST['tenant_id'] ?? 'default' ) ) ?: 'default';
    $license_key = sanitize_text_field( wp_unslash( $_POST['license_key'] ?? '' ) );

    if ( '' === $node_url || '' === $license_key ) {
        wp_send_json_error( array( 'message' => 'Veuillez renseigner l\'URL serveur et votre clé de licence PH-XXXX-XXXX.' ), 400 );
    }

    $hardware = array_merge( $cur, array(
        'node_endpoint' => $node_url,
        'tenant_id'     => $tenant_id,
        'license_key'   => $license_key,
    ) );
    update_option( 'pizza_hub_hardware', $hardware );

    $start = microtime( true );
    $res   = wp_remote_get( $node_url . '/api/license/verify?tenant=' . rawurlencode( $tenant_id ), array(
        'timeout'   => 5,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        'headers'   => array(
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
    ) );
    $ms = round( ( microtime( true ) - $start ) * 1000 );

    if ( is_wp_error( $res ) ) {
        wp_send_json_error( array( 'message' => 'Connexion échouée : ' . $res->get_error_message() ), 502 );
    }
    $code = (int) wp_remote_retrieve_response_code( $res );
    $body = json_decode( wp_remote_retrieve_body( $res ), true );
    if ( 200 !== $code || empty( $body['valid'] ) ) {
        wp_send_json_error( array( 'message' => $body['error'] ?? ( 'Licence refusée (HTTP ' . $code . ')' ) ), 402 );
    }

    wp_send_json_success( array(
        'latency_ms' => $ms,
        'tenant_id'  => $body['tenant_id'] ?? $tenant_id,
        'plan'       => $body['plan'] ?? 'pro',
        'name'       => $body['name'] ?? $tenant_id,
    ) );
}

/**
 * Importe de façon idempotente une image locale de `assets/demo-images/` dans la médiathèque WordPress.
 */
function pizza_hub_import_demo_image( $filename, $title = '', &$errors = array() ) {
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/media.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';

    $safe_file = basename( (string) $filename );
    if ( '' === $safe_file ) {
        return 0;
    }

    $base_dir = defined( 'PIZZA_HUB_PLUGIN_DIR' ) ? PIZZA_HUB_PLUGIN_DIR : dirname( plugin_dir_path( __FILE__ ) ) . '/';
    $src_path = trailingslashit( $base_dir ) . 'assets/demo-images/' . $safe_file;
    if ( ! file_exists( $src_path ) || ! is_readable( $src_path ) ) {
        $errors[] = 'Fichier introuvable : ' . $safe_file;
        return 0;
    }

    // Réutiliser l'attachement existant si déjà importé en médiathèque
    $existing = get_posts( array(
        'post_type'      => 'attachment',
        'post_status'    => 'inherit',
        'meta_key'       => '_pizza_hub_demo_image',
        'meta_value'     => $safe_file,
        'posts_per_page' => 1,
        'fields'         => 'ids',
    ) );
    if ( ! empty( $existing ) ) {
        $existing_id = (int) $existing[0];
        $attached    = get_attached_file( $existing_id );
        if ( $attached && file_exists( $attached ) ) {
            return $existing_id;
        }
    }

    $bytes = file_get_contents( $src_path );
    if ( false === $bytes || '' === $bytes ) {
        $errors[] = 'Lecture impossible : ' . $safe_file;
        return 0;
    }

    $upload = wp_upload_bits( 'ph-demo-' . $safe_file, null, $bytes );
    if ( ! empty( $upload['error'] ) || empty( $upload['file'] ) ) {
        $errors[] = 'Upload (' . $safe_file . ') : ' . ( $upload['error'] ?? 'erreur inconnue' );
        return 0;
    }

    $filetype  = wp_check_filetype( $upload['file'], null );
    $mime_type = ! empty( $filetype['type'] ) ? $filetype['type'] : 'image/jpeg';
    $label     = '' !== trim( (string) $title ) ? sanitize_text_field( $title ) : preg_replace( '/\.[^.]+$/', '', $safe_file );

    $attach_id = wp_insert_attachment( array(
        'post_mime_type' => $mime_type,
        'post_title'     => $label,
        'post_content'   => '',
        'post_status'    => 'inherit',
    ), $upload['file'] );

    if ( is_wp_error( $attach_id ) || ! $attach_id ) {
        $errors[] = 'Médiathèque (' . $safe_file . ') : ' . ( is_wp_error( $attach_id ) ? $attach_id->get_error_message() : 'échec insert' );
        return 0;
    }

    $metadata = wp_generate_attachment_metadata( $attach_id, $upload['file'] );
    if ( is_array( $metadata ) && ! empty( $metadata ) ) {
        wp_update_attachment_metadata( $attach_id, $metadata );
    }
    update_post_meta( $attach_id, '_pizza_hub_demo_image', $safe_file );

    return (int) $attach_id;
}

/**
 * Purge intégralement les anciens produits démo WooCommerce, leurs variations,
 * leurs images démo en médiathèque et les anciennes catégories démo obsolètes.
 */
function pizza_hub_purge_demo_catalog() {
    if ( function_exists( 'set_time_limit' ) ) {
        @set_time_limit( 180 );
    }
    global $wpdb;

    // 1. Collecter tous les produits démo (SKU PH-*, meta _pizza_hub_demo_seeded / _pizza_hub_variation_type, ou anciens titres démo)
    $ph_sku_ids  = $wpdb->get_col( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_sku' AND meta_value LIKE 'PH-%'" );
    $ph_meta_ids = $wpdb->get_col( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key IN ('_pizza_hub_demo_seeded', '_pizza_hub_variation_type')" );

    $old_titles = array(
        'Menu Solo', 'Menu Duo Partage', 'Menu Famille XXL', 'Menu Midi Express', 'Menu Étudiant', 'Box Chicken & Cheese',
        'Menu Duo Margherita + Boisson', 'Box Smash & Frites Cheddar', 'Margherita Fior di Latte', 'Margherita DOP',
        'Diavola Pepperoni', '4 Fromages Truffée', 'Regina Champignons & Jambon', 'Reine Bœuf', '4 Fromages',
        'Pepperoni Bœuf', 'Chèvre Miel', 'Truffe & Burrata', 'Poulet Tandoori', 'Tex-Mex Bœuf & Jalapeños',
        'Raclette Bresaola', 'Calzone Ricotta Épinards', 'Double Smash Cheddar', 'Double Smash Cheddar & Oignons Caramélisés',
        'Crispy Chicken Brioché', 'Crispy Chicken Suprême', 'Montagnard Bœuf & Raclette', 'Veggie Galette de Légumes & Avocat',
        'Panuozzo Poulet Boursin', 'Panuozzo Bresaola Burrata', 'Panuozzo Steak Cheddar Algérienne', 'Wrap Crispy Chicken',
        'Pâtes Fraîches Crème de Truffe', 'Lasagnes au Bœuf Maison', 'Salade César Poulet Croustillant',
        'Burrata des Pouilles & Tomates Confites', 'Frites Maison Croustillantes', 'Frites Cheddar & Oignons Frits',
        'Potatoes Épicées', 'Chicken Tenders x5', 'Spicy Wings x6', 'Mozzarella Sticks x6', 'Onion Rings x8',
        'Pain à l\'Ail Gratiné', 'Tiramisu Classique', 'Tiramisu Maison au Mascarpone', 'Tiramisu Spéculoos',
        'Tiramisu Kinder Bueno', 'Cookie Géant Tiède', 'Fondant au Chocolat', 'Pizza Nutella Banane',
        'Pizza Nutella & Noisettes', 'Sundae Caramel / Chocolat', 'Milkshake Vanille / Oreo / Fraise',
        'Coca-Cola 33cl', 'Coca-Cola Zero 33cl', 'Coca-Cola Zéro 33cl', 'Fanta Orange 33cl', 'Sprite 33cl',
        'Oasis Tropical 33cl', 'Ice Tea Pêche 33cl', 'Eau Plate 50cl', 'Eau Gazeuse 50cl', 'San Pellegrino 50cl',
        'Red Bull 25cl', 'Jus de Mangue Artisanal', 'Coca-Cola 1.25L', 'Oasis Tropical 1.25L', 'Ice Tea Pêche 1.25L',
        'Sauce Blanche', 'Sauce Algérienne', 'Sauce Samouraï', 'Sauce Biggy Burger', 'Sauce Barbecue',
        'Ketchup', 'Mayonnaise', 'Huile Pimentée Maison', 'Sauce Cheddar Chaude',
        'Menu Solo Smash + Frites + Boisson', 'Menu Pizza M + Boisson', 'Menu Duo Pizzas + 2 Boissons',
        'Menu Famille 3 Pizzas + Boisson 1.25L', 'Reine Poulet Champignons', 'Orientale Merguez', 'Cannibale Bœuf',
        'Classic Smash Cheddar', 'Double Smash Bacon Bœuf', 'Chicken Crispy Smash', 'Truffle Smash',
        'Frites Maison', 'Frites Cheddar Fondu', 'Tenders de Poulet x5', 'Onion Rings x6',
        'Tiramisu Maison', 'Cookie Pépites', 'Mousse au Chocolat', 'Eau Minérale 50cl'
    );
    $placeholders = implode( ',', array_fill( 0, count( $old_titles ), '%s' ) );
    $legacy_ids   = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_type = 'product' AND post_title IN ($placeholders)", $old_titles ) );

    $product_ids = array_unique( array_filter( array_map( 'intval', array_merge( (array) $ph_sku_ids, (array) $ph_meta_ids, (array) $legacy_ids ) ) ) );

    $deleted_products   = 0;
    $deleted_variations = 0;
    $thumb_ids          = array();

    foreach ( $product_ids as $pid ) {
        $thumb = (int) get_post_thumbnail_id( $pid );
        if ( $thumb > 0 ) {
            $thumb_ids[] = $thumb;
        }
        $var_ids = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_type = 'product_variation' AND post_parent = %d", $pid ) );
        foreach ( (array) $var_ids as $vid ) {
            if ( wp_delete_post( (int) $vid, true ) ) {
                $deleted_variations++;
            }
        }
        if ( wp_delete_post( $pid, true ) ) {
            $deleted_products++;
        }
    }

    // 2. Supprimer toutes les anciennes images démo en médiathèque (_pizza_hub_demo_image ou ph-demo-*)
    $demo_att_ids = $wpdb->get_col( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_pizza_hub_demo_image'" );
    $file_att_ids = $wpdb->get_col( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_wp_attached_file' AND meta_value LIKE '%ph-demo-%'" );
    $all_att_ids  = array_unique( array_filter( array_map( 'intval', array_merge( (array) $demo_att_ids, (array) $file_att_ids, $thumb_ids ) ) ) );

    $deleted_images = 0;
    foreach ( $all_att_ids as $att_id ) {
        if ( 'attachment' === get_post_type( $att_id ) && wp_delete_attachment( $att_id, true ) ) {
            $deleted_images++;
        }
    }

    // 3. Nettoyer les anciennes catégories démo obsolètes (hors des 6 catégories officielles)
    $legacy_cat_slugs = array( 'panuozzos-wraps', 'bistrot-bowls', 'sides-tapas', 'sauces', 'sauces-supplements', 'pizzas-450', 'frites-sides', 'entrees-sides', 'formules' );
    foreach ( $legacy_cat_slugs as $lslug ) {
        $term = get_term_by( 'slug', $lslug, 'product_cat' );
        if ( $term && ! is_wp_error( $term ) ) {
            wp_delete_term( (int) $term->term_id, 'product_cat' );
        }
    }

    if ( function_exists( 'wc_delete_product_transients' ) ) {
        wc_delete_product_transients();
    }
    wp_cache_flush();

    return array(
        'deleted_products'   => $deleted_products,
        'deleted_variations' => $deleted_variations,
        'deleted_images'     => $deleted_images,
    );
}

/**
 * Crée de façon idempotente le catalogue démo WooCommerce complet depuis `assets/demo-catalog.json`
 * (toutes les catégories + tous les produits + images locales + allergènes UE).
 */
function pizza_hub_seed_demo_catalog() {
    if ( function_exists( 'set_time_limit' ) ) {
        @set_time_limit( 180 );
    }
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/media.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';

    if ( ! class_exists( 'WC_Product_Simple' ) || ! taxonomy_exists( 'product_cat' ) ) {
        return new WP_Error( 'woocommerce_missing', 'WooCommerce doit être activé pour importer le catalogue démo.' );
    }

    global $wpdb;

    $base_dir  = defined( 'PIZZA_HUB_PLUGIN_DIR' ) ? PIZZA_HUB_PLUGIN_DIR : dirname( plugin_dir_path( __FILE__ ) ) . '/';
    $json_path = trailingslashit( $base_dir ) . 'assets/demo-catalog.json';
    if ( ! file_exists( $json_path ) || ! is_readable( $json_path ) ) {
        return new WP_Error( 'demo_catalog_missing', 'Fichier assets/demo-catalog.json introuvable dans le plugin.' );
    }

    $raw_catalog = json_decode( file_get_contents( $json_path ), true );
    if ( ! is_array( $raw_catalog ) || empty( $raw_catalog['products'] ) ) {
        return new WP_Error( 'demo_catalog_invalid', 'Le fichier assets/demo-catalog.json est invalide ou vide.' );
    }

    $categories = is_array( $raw_catalog['categories'] ?? null ) ? $raw_catalog['categories'] : array();
    $products   = is_array( $raw_catalog['products'] ?? null ) ? $raw_catalog['products'] : array();

    $cat_term_ids             = array();
    $categories_created       = 0;
    $product_images_attached  = 0;
    $category_images_attached = 0;
    $image_errors             = array();

    foreach ( $categories as $idx => $cfg ) {
        $slug = sanitize_title( $cfg['slug'] ?? ( $cfg['name'] ?? '' ) );
        $name = sanitize_text_field( $cfg['name'] ?? $slug );
        if ( '' === $slug || '' === $name ) {
            continue;
        }
        $existing = term_exists( $slug, 'product_cat' );
        if ( ! $existing ) {
            $existing = term_exists( $name, 'product_cat' );
        }
        if ( $existing && ! is_wp_error( $existing ) ) {
            $term_id = is_array( $existing ) ? (int) $existing['term_id'] : (int) $existing;
        } else {
            $inserted = wp_insert_term( $name, 'product_cat', array( 'slug' => $slug ) );
            if ( is_wp_error( $inserted ) ) {
                continue;
            }
            $term_id = (int) $inserted['term_id'];
            $categories_created++;
        }
        $order_val = isset( $cfg['order'] ) ? (int) $cfg['order'] : ( $idx + 1 );
        update_term_meta( $term_id, 'order', $order_val );
        if ( ! get_term_meta( $term_id, 'thumbnail_id', true ) && ! empty( $cfg['image'] ) ) {
            $cat_img_id = pizza_hub_import_demo_image( $cfg['image'], $name, $image_errors );
            if ( $cat_img_id > 0 ) {
                update_term_meta( $term_id, 'thumbnail_id', $cat_img_id );
                $category_images_attached++;
            }
        }
        $cat_term_ids[ $slug ] = $term_id;
    }

    $products_created = 0;
    $products_updated = 0;

    foreach ( $products as $idx => $item ) {
        $name = sanitize_text_field( $item['name'] ?? '' );
        if ( '' === $name ) {
            continue;
        }
        $slug      = sanitize_title( $item['slug'] ?? $name );
        $sku       = sanitize_text_field( $item['sku'] ?? ( 'PH-' . str_pad( (string) ( $idx + 1 ), 3, '0', STR_PAD_LEFT ) . '-' . strtoupper( substr( $slug, 0, 18 ) ) ) );
        $price     = isset( $item['price'] ) && is_numeric( $item['price'] ) ? number_format( (float) $item['price'], 2, '.', '' ) : '0.00';
        $short_d   = (string) ( $item['short_description'] ?? '' );
        $full_d    = (string) ( $item['description'] ?? $short_d );
        $allergens = is_array( $item['allergens'] ?? null ) ? array_values( array_map( 'sanitize_key', $item['allergens'] ) ) : array();
        $options   = is_array( $item['options'] ?? null ) ? $item['options'] : null;
        $var_type  = sanitize_key( $item['variation_type'] ?? 'simple' );
        $img_file  = (string) ( $item['image'] ?? '' );
        $cat_slugs = is_array( $item['categories'] ?? null ) ? $item['categories'] : array();

        $prod_cat_ids = array();
        foreach ( $cat_slugs as $cs ) {
            $cs_clean = sanitize_title( $cs );
            if ( ! empty( $cat_term_ids[ $cs_clean ] ) ) {
                $prod_cat_ids[] = $cat_term_ids[ $cs_clean ];
            }
        }

        // Recherche idempotente : d'abord par SKU unique (PH-...), puis par titre/slug
        $existing_id = ( '' !== $sku && function_exists( 'wc_get_product_id_by_sku' ) ) ? (int) wc_get_product_id_by_sku( $sku ) : 0;
        if ( $existing_id <= 0 ) {
            $existing_id = (int) $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT ID FROM {$wpdb->posts} WHERE post_type = 'product' AND post_status IN ('publish','draft','private') AND (post_title = %s OR post_name = %s) LIMIT 1",
                    $name,
                    $slug
                )
            );
        }

        if ( $existing_id > 0 ) {
            $existing_prod = function_exists( 'wc_get_product' ) ? wc_get_product( $existing_id ) : null;
            if ( $existing_prod ) {
                try {
                    if ( '' !== $sku && $existing_prod->get_sku() !== $sku ) {
                        $existing_prod->set_sku( $sku );
                    }
                } catch ( Exception $e ) {}
                $existing_prod->set_regular_price( $price );
                $existing_prod->set_price( $price );
                if ( ! empty( $prod_cat_ids ) ) {
                    $existing_prod->set_category_ids( $prod_cat_ids );
                }
                if ( ! $existing_prod->get_image_id() && '' !== $img_file ) {
                    $img_id = pizza_hub_import_demo_image( $img_file, $name, $image_errors );
                    if ( $img_id > 0 ) {
                        $existing_prod->set_image_id( $img_id );
                        $product_images_attached++;
                    }
                }
                $existing_prod->save();
                $products_updated++;
            }
            if ( ! empty( $allergens ) ) {
                update_post_meta( $existing_id, '_pizza_hub_allergens', $allergens );
            }
            update_post_meta( $existing_id, '_pizza_hub_variation_type', $var_type );
            if ( is_array( $options ) ) {
                update_post_meta( $existing_id, '_pizza_hub_options', $options );
            } else {
                delete_post_meta( $existing_id, '_pizza_hub_options' );
            }
            continue;
        }

        $product = new WC_Product_Simple();
        $product->set_name( $name );
        if ( '' !== $slug ) {
            $product->set_slug( $slug );
        }
        try {
            if ( '' !== $sku ) {
                $product->set_sku( $sku );
            }
        } catch ( Exception $e ) {}
        $product->set_status( 'publish' );
        $product->set_catalog_visibility( 'visible' );
        $product->set_short_description( $short_d );
        $product->set_description( $full_d );
        $product->set_regular_price( $price );
        $product->set_price( $price );
        $product->set_manage_stock( false );
        $product->set_stock_status( 'instock' );

        if ( ! empty( $prod_cat_ids ) ) {
            $product->set_category_ids( $prod_cat_ids );
        }
        if ( '' !== $img_file ) {
            $img_id = pizza_hub_import_demo_image( $img_file, $name, $image_errors );
            if ( $img_id > 0 ) {
                $product->set_image_id( $img_id );
                $product_images_attached++;
            }
        }

        $new_id = $product->save();
        if ( $new_id > 0 ) {
            update_post_meta( $new_id, '_pizza_hub_demo_seeded', 1 );
            update_post_meta( $new_id, '_pizza_hub_allergens', $allergens );
            update_post_meta( $new_id, '_pizza_hub_variation_type', $var_type );
            if ( isset( $item['savings_label'] ) && '' !== (string) $item['savings_label'] ) {
                update_post_meta( $new_id, '_pizza_hub_savings_label', sanitize_text_field( (string) $item['savings_label'] ) );
            }
            if ( isset( $item['savings_amount'] ) && is_numeric( $item['savings_amount'] ) ) {
                update_post_meta( $new_id, '_pizza_hub_savings_amount', (float) $item['savings_amount'] );
            }
            if ( is_array( $options ) ) {
                update_post_meta( $new_id, '_pizza_hub_options', $options );
            }
            $products_created++;
        }
    }

    return array(
        'categories_created'       => $categories_created,
        'categories_total'         => count( $cat_term_ids ),
        'products_created'         => $products_created,
        'products_updated'         => $products_updated,
        'demo_products_total'      => count( $products ),
        'images_attached'          => $product_images_attached,
        'category_images_attached' => $category_images_attached,
        'image_errors'             => $image_errors,
    );
}

add_action( 'wp_ajax_pizza_hub_onboarding_step2', 'pizza_hub_ajax_onboarding_step2' );
function pizza_hub_ajax_onboarding_step2() {
    if ( function_exists( 'set_time_limit' ) ) {
        @set_time_limit( 180 );
    }
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/media.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';

    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $task = sanitize_key( $_POST['task'] ?? '' );

    if ( 'pages' === $task ) {
        $created = function_exists( 'pizza_hub_install_demo_site_pages' ) ? (int) pizza_hub_install_demo_site_pages() : 0;
        wp_send_json_success( array( 'message' => '✓ Pages du site vérifiées/créées (' . $created . ' nouvelle(s) page(s) installée(s)).' ) );
    }

    if ( 'recipes' === $task ) {
        if ( function_exists( 'pizza_hub_prefill_all_allergens' ) ) {
            pizza_hub_prefill_all_allergens( false );
        }
        $res = function_exists( 'pizza_hub_prefill_default_recipes' ) ? pizza_hub_prefill_default_recipes( false ) : array( 'filled' => 0, 'total' => 0 );
        $cnt = (int) ( $res['sync']['count'] ?? $res['total'] ?? 0 );
        wp_send_json_success( array( 'message' => '✓ Fiches Recettes Express prêtes et synchronisées sur le KDS (' . $cnt . ' fiches actives).' ) );
    }

    if ( 'menu_allergens' === $task || 'seed_demo' === $task || 'reset_demo' === $task || 'purge_reimport_demo' === $task ) {
        if ( ! defined( 'PIZZA_HUB_BULK_SEEDING' ) ) {
            define( 'PIZZA_HUB_BULK_SEEDING', true );
        }
        $purged = pizza_hub_purge_demo_catalog();
        $deleted_cnt     = (int) ( $purged['deleted_products'] ?? 0 );
        $deleted_img_cnt = (int) ( $purged['deleted_images'] ?? 0 );

        pizza_hub_ensure_cod_gateway_enabled();
        $seeded = pizza_hub_seed_demo_catalog();
        if ( is_wp_error( $seeded ) ) {
            wp_send_json_error( array( 'message' => $seeded->get_error_message() ), 400 );
        }

        $updated    = function_exists( 'pizza_hub_prefill_all_allergens' ) ? (int) pizza_hub_prefill_all_allergens( false ) : 0;
        $prod_count = function_exists( 'wc_get_products' ) ? count( wc_get_products( array( 'status' => 'publish', 'limit' => -1, 'return' => 'ids' ) ) ) : 0;
        if ( function_exists( 'pizza_hub_sync_recipes_to_node' ) ) {
            pizza_hub_sync_recipes_to_node();
        }
        $cat_sync = function_exists( 'pizza_hub_sync_catalog_to_node' ) ? pizza_hub_sync_catalog_to_node() : array( 'ok' => false, 'count' => 0 );

        $imgs_cnt    = (int) ( $seeded['images_attached'] ?? 0 );
        $cat_img_cnt = (int) ( $seeded['category_images_attached'] ?? 0 );
        $img_errors  = is_array( $seeded['image_errors'] ?? null ) ? $seeded['image_errors'] : array();
        $err_suffix  = ! empty( $img_errors ) ? ( ' (Alerte images : ' . implode( ' ; ', array_slice( $img_errors, 0, 3 ) ) . ')' ) : '';
        $sync_txt    = ! empty( $cat_sync['ok'] ) ? ( ' • ' . (int) $cat_sync['count'] . ' produits synchronisés vers le Cloud' ) : '';
        $reset_txt   = ( $deleted_cnt > 0 || $deleted_img_cnt > 0 ) ? ( $deleted_cnt . ' ancien(s) produit(s) et ' . $deleted_img_cnt . ' ancienne(s) image(s) purgés • ' ) : '';

        $msg = '✓ ' . $reset_txt . $prod_count . ' produits démo prêts (' . (int) $seeded['products_created'] . ' créé(s), 6 catégories), ' . $imgs_cnt . ' image(s) 1-pour-1 attachée(s) + 14 allergènes UE appliqués' . $sync_txt . '.' . $err_suffix;

        wp_send_json_success( array(
            'message'                  => $msg,
            'deleted_products'         => $deleted_cnt,
            'deleted_images'           => $deleted_img_cnt,
            'categories_created'       => (int) $seeded['categories_created'],
            'products_created'         => (int) $seeded['products_created'],
            'products_total'           => $prod_count,
            'images_attached'          => $imgs_cnt,
            'category_images_attached' => $cat_img_cnt,
            'image_errors'             => $img_errors,
            'allergens_updated'        => $updated,
        ) );
    }

    wp_send_json_error( array( 'message' => 'Action inconnue.' ), 400 );
}

add_action( 'wp_ajax_pizza_hub_onboarding_step3', 'pizza_hub_ajax_onboarding_step3' );
function pizza_hub_ajax_onboarding_step3() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $brand_name = sanitize_text_field( wp_unslash( $_POST['brand_name'] ?? '' ) );
    $phone      = sanitize_text_field( wp_unslash( $_POST['phone'] ?? '' ) );
    $address    = sanitize_text_field( wp_unslash( $_POST['address'] ?? '' ) );
    $theme      = sanitize_key( wp_unslash( $_POST['active_template'] ?? 'flagship-urban' ) );

    if ( function_exists( 'pizza_hub_apply_theme_preset' ) ) {
        pizza_hub_apply_theme_preset( $theme );
    }
    $branding = pizza_hub_get_branding();
    if ( '' !== $brand_name ) {
        $branding['brand_name'] = $brand_name;
        $branding['hero_title'] = $brand_name;
    }
    if ( '' !== $phone ) {
        $branding['phone'] = $phone;
    }
    if ( '' !== $address ) {
        $branding['address'] = $address;
    }
    if ( function_exists( 'pizza_hub_sync_branding_and_save' ) ) {
        pizza_hub_sync_branding_and_save( $branding );
    } else {
        update_option( 'pizza_hub_branding', $branding );
    }
    update_option( 'pizza_hub_onboarding_done', 1 );

    wp_send_json_success( array(
        'message'  => '✓ Identité & thème « ' . $theme . ' » activés et synchronisés en temps réel !',
        'branding' => $branding,
    ) );
}

function pizza_hub_render_onboarding_tab( $ajax_nonce, $branding, $hardware, $node_url ) {
    $tenant_id   = $hardware['tenant_id'] ?? 'default';
    $license_key = $hardware['license_key'] ?? '';
    $active_tpl  = pizza_hub_normalize_template_slug( $branding['active_template'] ?? ( $branding['theme_preset'] ?? 'street-smash' ) );
    $q_tenant    = '?tenant=' . rawurlencode( $tenant_id );
    $themes      = pizza_hub_get_theme_presets();
    ?>
    <style>
        .pho-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 20px; }
        .pho-step-pill { background: #FFFFFF; border: 2px solid #E5E7EB; border-radius: 12px; padding: 12px 16px; font-weight: 800; font-size: 13px; color: #6B7280; cursor: pointer; text-align: left; }
        .pho-step-pill.active { border-color: #D62828; background: #FEF2F2; color: #D62828; }
        .pho-step-pill.done { border-color: #16A34A; background: #ECFDF5; color: #166534; }
        .pho-pane { display: none; }
        .pho-pane.active { display: block; }
        .pho-tpl-card { border: 2px solid #E5E7EB; border-radius: 14px; padding: 14px; cursor: pointer; background: #FFFFFF; transition: all 0.14s ease; }
        .pho-tpl-card.selected { border-color: #D62828; background: #FEF2F2; }
    </style>

    <div class="ph-card">
        <div style="margin-bottom:18px;">
            <span class="ph-badge">Assistant Express 1-Clic</span>
            <h2 class="ph-card-title" style="margin:8px 0 4px;font-size:22px;">Installation Guidée Pizza Hub OS v4.0</h2>
            <p style="margin:0;color:#6B7280;font-size:13px;">Configurez votre restaurant en 3 étapes rapides : connexion Cloud, catalogue &amp; fiches KDS, puis choix du thème.</p>
        </div>

        <div class="pho-steps">
            <button type="button" class="pho-step-pill active" id="pho-pill-1" onclick="phoGoStep(1)">1. Connexion Cloud &amp; Licence</button>
            <button type="button" class="pho-step-pill" id="pho-pill-2" onclick="phoGoStep(2)">2. Catalogue, Allergènes &amp; KDS</button>
            <button type="button" class="pho-step-pill" id="pho-pill-3" onclick="phoGoStep(3)">3. Identité, Thème &amp; Lancement</button>
        </div>

        <div id="pho-feedback" style="display:none;padding:12px 16px;border-radius:12px;font-weight:700;font-size:13px;margin-bottom:16px;"></div>

        <!-- ÉTAPE 1 -->
        <div id="pho-pane-1" class="pho-pane active">
            <div style="max-width:560px;display:flex;flex-direction:column;gap:14px;">
                <div>
                    <label class="ph-label">URL Serveur Cloud Pizza Hub (Node.js)</label>
                    <input type="url" id="pho-node-url" class="ph-input" value="<?php echo esc_attr( $node_url ); ?>">
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                    <div>
                        <label class="ph-label">ID Tenant (Restaurant)</label>
                        <input type="text" id="pho-tenant" class="ph-input" value="<?php echo esc_attr( $tenant_id ); ?>" placeholder="ex: napoli-paris">
                    </div>
                    <div>
                        <label class="ph-label">Clé de licence (PH-XXXX-XXXX)</label>
                        <input type="text" id="pho-license" class="ph-input" style="font-family:monospace;" value="<?php echo esc_attr( $license_key ); ?>" placeholder="PH-XXXX-XXXX">
                    </div>
                </div>
                <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;">
                    <button type="button" id="pho-btn-s1" onclick="phoRunStep1()" class="ph-btn" style="background:#D62828;color:#FFFFFF;">
                        Tester &amp; Valider la connexion
                    </button>
                </div>
            </div>
        </div>

        <!-- ÉTAPE 2 -->
        <div id="pho-pane-2" class="pho-pane">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin-bottom:18px;">
                <div style="background:#F7F7F8;border:1px solid #E5E7EB;border-radius:14px;padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                    <div>
                        <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;">1. Menu Démo + 14 Allergènes UE</h3>
                        <p style="margin:0;color:#6B7280;font-size:12.5px;">Purge les anciens produits/images démo puis recrée le catalogue démo propre (6 catégories, 30 produits avec images dédiées) et applique les 14 allergènes UE.</p>
                    </div>
                    <div style="display:flex;flex-direction:column;gap:8px;">
                        <button type="button" onclick="phoRunStep2('purge_reimport_demo', this)" class="ph-btn" style="background:#D62828;color:#FFFFFF;">Purger et réimporter le catalogue démo propre</button>
                        <button type="button" onclick="phoRunStep2('seed_demo', this)" class="ph-btn" style="background:#1A1A1A;color:#FFFFFF;font-size:12px;padding:7px 10px;">Importer le menu démo &amp; Allergènes UE</button>
                    </div>
                </div>

                <div style="background:#F7F7F8;border:1px solid #E5E7EB;border-radius:14px;padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                    <div>
                        <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;">2. Fiches Recettes KDS</h3>
                        <p style="margin:0;color:#6B7280;font-size:12.5px;">Pré-remplit les fiches techniques express (dosages, poste, astuces) et synchronise immédiatement l'écran cuisine.</p>
                    </div>
                    <button type="button" onclick="phoRunStep2('recipes', this)" class="ph-btn" style="background:#1A1A1A;color:#FFFFFF;">Pré-remplir les fiches recettes KDS</button>
                </div>

                <div style="background:#F7F7F8;border:1px solid #E5E7EB;border-radius:14px;padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                    <div>
                        <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;">3. Pages du Site Restaurant</h3>
                        <p style="margin:0;color:#6B7280;font-size:12.5px;">Crée automatiquement La Carte, Formules, Suivi Live, FAQ &amp; Allergènes, Contact, Infos &amp; Mentions Légales.</p>
                    </div>
                    <button type="button" onclick="phoRunStep2('pages', this)" class="ph-btn" style="background:#1A1A1A;color:#FFFFFF;">Créer toutes les pages du site</button>
                </div>
            </div>

            <div style="display:flex;justify-content:space-between;">
                <button type="button" onclick="phoGoStep(1)" class="ph-btn" style="background:#F3F4F6;color:#1A1A1A;">Retour</button>
                <button type="button" onclick="phoGoStep(3)" class="ph-btn" style="background:#D62828;color:#FFFFFF;">Passer à l'Identité &amp; Thème</button>
            </div>
        </div>

        <!-- ÉTAPE 3 -->
        <div id="pho-pane-3" class="pho-pane">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:16px;">
                <div><label class="ph-label">Nom de votre restaurant</label><input type="text" id="pho-brand" class="ph-input" value="<?php echo esc_attr( $branding['brand_name'] ); ?>"></div>
                <div><label class="ph-label">Téléphone</label><input type="text" id="pho-phone" class="ph-input" value="<?php echo esc_attr( $branding['phone'] ); ?>"></div>
                <div><label class="ph-label">Adresse</label><input type="text" id="pho-addr" class="ph-input" value="<?php echo esc_attr( $branding['address'] ); ?>"></div>
            </div>

            <label class="ph-label" style="font-size:15px;font-weight:800;margin-bottom:8px;">Choisissez votre Thème parmi les 5 Architectures Best-Sellers Envato</label>
            <input type="hidden" id="pho-theme" value="<?php echo esc_attr( $active_tpl ); ?>">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin-bottom:18px;">
                <?php foreach ( $themes as $slug => $t ) :
                    $swatches = ! empty( $t['palette'] ) && is_array( $t['palette'] ) ? $t['palette'] : array( $t['bg_color'], $t['primary_color'], $t['secondary_color'] );
                    ?>
                <div class="pho-tpl-card <?php echo ( $slug === $active_tpl ) ? 'selected' : ''; ?>" onclick="phoPickTheme('<?php echo esc_js( $slug ); ?>', this)" style="border-radius:14px;position:relative;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <?php foreach ( $swatches as $hex ) : ?>
                                <span style="width:16px;height:16px;border-radius:999px;background:<?php echo esc_attr( $hex ); ?>;border:1px solid rgba(0,0,0,0.22);display:inline-block;" title="<?php echo esc_attr( $hex ); ?>"></span>
                            <?php endforeach; ?>
                        </div>
                        <span style="font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:6px;background:#F3F4F6;color:#374151;text-transform:uppercase;"><?php echo esc_html( $t['badge'] ); ?></span>
                    </div>
                    <strong style="display:block;font-size:15px;margin-bottom:3px;color:#111827;"><?php echo esc_html( $t['name'] ); ?></strong>
                    <div style="font-size:11.5px;font-weight:700;color:#374151;margin-bottom:4px;"><?php echo esc_html( $t['heading_font'] . ' + ' . $t['body_font'] ); ?></div>
                    <p style="margin:0;font-size:12px;color:#6B7280;line-height:1.45;"><?php echo esc_html( $t['description'] ); ?></p>
                </div>
                <?php endforeach; ?>
            </div>

            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:20px;">
                <button type="button" onclick="phoGoStep(2)" class="ph-btn" style="background:#F3F4F6;color:#1A1A1A;">Retour</button>
                <button type="button" id="pho-btn-s3" onclick="phoRunStep3()" class="ph-btn" style="background:#16A34A;color:#FFFFFF;padding:12px 22px;">
                    ✓ Finaliser l'installation &amp; Appliquer le thème
                </button>
            </div>

            <div id="pho-launch-box" style="background:#F7F7F8;border:1px solid #E5E7EB;border-radius:14px;padding:18px;">
                <strong style="display:block;font-size:14px;margin-bottom:10px;">🚀 Vos écrans prêts à l'emploi (Tenant : <code id="pho-launch-tenant"><?php echo esc_html( $tenant_id ); ?></code>) :</strong>
                <div style="display:flex;flex-wrap:wrap;gap:10px;">
                    <a href="<?php echo esc_url( home_url( '/' ) ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#1A1A1A;color:#FFFFFF;">Site Vitrine &amp; Commande</a>
                    <a data-ph-app="kiosk.html" href="<?php echo esc_url( $node_url . '/kiosk.html' . $q_tenant ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#D62828;color:#FFFFFF;">Borne Tactile</a>
                    <a data-ph-app="pos.html" href="<?php echo esc_url( $node_url . '/pos.html' . $q_tenant ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#2563EB;color:#FFFFFF;">Caisse POS</a>
                    <a data-ph-app="kitchen.kds2.html" href="<?php echo esc_url( $node_url . '/kitchen.kds2.html' . $q_tenant ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#D97706;color:#FFFFFF;">KDS Cuisine</a>
                    <a data-ph-app="pickup.kds2.html" href="<?php echo esc_url( $node_url . '/pickup.kds2.html' . $q_tenant ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#16A34A;color:#FFFFFF;">Écran Retrait</a>
                    <a data-ph-app="tv-menu.html" href="<?php echo esc_url( $node_url . '/tv-menu.html' . $q_tenant ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#7C3AED;color:#FFFFFF;">Écran TV Menu</a>
                    <a data-ph-app="app.html" href="<?php echo esc_url( $node_url . '/app.html' . $q_tenant ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#059669;color:#FFFFFF;">App Mobile / Table</a>
                </div>
            </div>
        </div>
    </div>

    <script>
    (function() {
        const AJAX_URL = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
        const NONCE    = "<?php echo esc_js( $ajax_nonce ); ?>";

        function showPhoMsg(msg, ok) {
            const b = document.getElementById('pho-feedback');
            b.textContent = msg;
            b.style.display = 'block';
            b.style.background = ok ? '#ECFDF5' : '#FEF2F2';
            b.style.color = ok ? '#065F46' : '#991B1B';
            b.style.border = ok ? '1px solid #A7F3D0' : '1px solid #FECACA';
        }

        window.phoGoStep = function(n) {
            [1, 2, 3].forEach(i => {
                document.getElementById('pho-pane-' + i).classList.toggle('active', i === n);
                const pill = document.getElementById('pho-pill-' + i);
                pill.classList.toggle('active', i === n);
            });
        };

        window.phoPickTheme = function(slug, card) {
            document.getElementById('pho-theme').value = slug;
            document.querySelectorAll('.pho-tpl-card').forEach(c => c.classList.remove('selected'));
            if (card) card.classList.add('selected');
        };

        window.phoRunStep1 = function() {
            const btn = document.getElementById('pho-btn-s1');
            btn.disabled = true;
            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    action: 'pizza_hub_onboarding_step1',
                    nonce: NONCE,
                    node_endpoint: document.getElementById('pho-node-url').value,
                    tenant_id: document.getElementById('pho-tenant').value,
                    license_key: document.getElementById('pho-license').value
                })
            }).then(r => r.json()).then(res => {
                btn.disabled = false;
                if (res.success) {
                    document.getElementById('pho-pill-1').classList.add('done');
                    const base = String(document.getElementById('pho-node-url').value || '').replace(/\/+$/, '');
                    const tid = String(res.data.tenant_id || document.getElementById('pho-tenant').value || 'default').trim();
                    const lbl = document.getElementById('pho-launch-tenant');
                    if (lbl) lbl.textContent = tid;
                    document.querySelectorAll('#pho-launch-box a[data-ph-app]').forEach(a => {
                        a.href = base + '/' + a.getAttribute('data-ph-app') + '?tenant=' + encodeURIComponent(tid);
                    });
                    showPhoMsg('✓ Connexion Cloud validée (' + res.data.latency_ms + ' ms) — Tenant : ' + tid + ' (Plan ' + res.data.plan + ').', true);
                    setTimeout(() => phoGoStep(2), 500);
                } else {
                    showPhoMsg('Erreur connexion : ' + (res.data?.message || 'Vérifiez vos identifiants.'), false);
                }
            }).catch(() => { btn.disabled = false; showPhoMsg('Erreur réseau.', false); });
        };

        window.phoRunStep2 = function(task, btn) {
            const orig = btn.textContent;
            btn.disabled = true;
            btn.textContent = '⏳ En cours...';
            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({ action: 'pizza_hub_onboarding_step2', nonce: NONCE, task: task })
            }).then(r => r.json()).then(res => {
                btn.disabled = false;
                if (res.success) {
                    btn.textContent = '✓ Terminé';
                    btn.style.background = '#16A34A';
                    document.getElementById('pho-pill-2').classList.add('done');
                    showPhoMsg(res.data.message, true);
                } else {
                    btn.textContent = orig;
                    showPhoMsg('Erreur : ' + (res.data?.message || 'Échec'), false);
                }
            }).catch(() => { btn.disabled = false; btn.textContent = orig; showPhoMsg('Erreur réseau.', false); });
        };

        window.phoRunStep3 = function() {
            const btn = document.getElementById('pho-btn-s3');
            btn.disabled = true;
            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    action: 'pizza_hub_onboarding_step3',
                    nonce: NONCE,
                    brand_name: document.getElementById('pho-brand').value,
                    phone: document.getElementById('pho-phone').value,
                    address: document.getElementById('pho-addr').value,
                    active_template: document.getElementById('pho-theme').value
                })
            }).then(r => r.json()).then(res => {
                btn.disabled = false;
                if (res.success) {
                    document.getElementById('pho-pill-3').classList.add('done');
                    showPhoMsg(res.data.message, true);
                } else {
                    showPhoMsg('Erreur : ' + (res.data?.message || 'Échec'), false);
                }
            }).catch(() => { btn.disabled = false; showPhoMsg('Erreur réseau.', false); });
        };
    })();
    </script>
    <?php
}
