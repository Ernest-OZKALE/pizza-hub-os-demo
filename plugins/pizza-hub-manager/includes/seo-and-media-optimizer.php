<?php
/**
 * Pizza Hub OS — SEO Local Restaurant (Schema.org Restaurant + Menu) & Optimiseur Automatique de Photos
 *
 * - Génère un balisage JSON-LD Schema.org Restaurant + Menu complet à partir des réglages et produits WooCommerce.
 * - Fournit les balises OpenGraph / Meta Description uniquement si aucun plugin SEO (Rank Math, Yoast, SEOPress, AIOSEO) n'est actif.
 * - Redimensionne et compresse automatiquement les photos de plats trop lourdes à l'envoi via l'éditeur d'images natif WordPress.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Retourne les réglages SEO Local & Optimisation Photos fusionnés avec les valeurs par défaut.
 */
function pizza_hub_get_seo_media_settings() {
    $defaults = array(
        'enable_local_schema'   => 1,
        'enable_og_fallback'    => 1,
        'cuisine_type'          => 'Pizzeria & Restauration rapide',
        'price_range'           => '€€',
        'city'                  => '',
        'postal_code'           => '',
        'seo_description'       => '',
        'enable_auto_image_opt' => 1,
        'image_max_dim'         => 1600,
        'image_quality'         => 82,
    );
    $saved = get_option( 'pizza_hub_seo_media', array() );
    if ( ! is_array( $saved ) ) {
        $saved = array();
    }
    return wp_parse_args( $saved, $defaults );
}

/**
 * Détecte si un plugin SEO majeur (Rank Math, Yoast, SEOPress, AIOSEO) est déjà actif.
 */
function pizza_hub_detect_external_seo_plugin() {
    if ( class_exists( 'RankMath' ) || defined( 'RANK_MATH_VERSION' ) ) {
        return 'Rank Math SEO';
    }
    if ( defined( 'WPSEO_VERSION' ) ) {
        return 'Yoast SEO';
    }
    if ( defined( 'SEOPRESS_VERSION' ) ) {
        return 'SEOPress';
    }
    if ( defined( 'AIOSEO_VERSION' ) ) {
        return 'All in One SEO';
    }
    return '';
}

/**
 * Invalide le cache du Schema.org Menu dès qu'un produit est modifié.
 */
add_action( 'save_post_product', 'pizza_hub_flush_seo_schema_cache' );
add_action( 'woocommerce_update_product', 'pizza_hub_flush_seo_schema_cache' );
function pizza_hub_flush_seo_schema_cache() {
    delete_transient( 'pizza_hub_schema_restaurant_v1' );
}

/**
 * Construit le tableau JSON-LD Schema.org Restaurant + Menu.
 */
function pizza_hub_build_restaurant_schema() {
    $cached = get_transient( 'pizza_hub_schema_restaurant_v1' );
    if ( is_array( $cached ) && ! empty( $cached['@type'] ) ) {
        return $cached;
    }

    $branding = function_exists( 'pizza_hub_get_branding' ) ? pizza_hub_get_branding() : array();
    $seo      = pizza_hub_get_seo_media_settings();

    $brand_name = ! empty( $branding['brand_name'] ) ? $branding['brand_name'] : get_bloginfo( 'name' );
    $desc       = ! empty( $seo['seo_description'] )
        ? $seo['seo_description']
        : ( ! empty( $branding['hero_subtitle'] ) ? $branding['hero_subtitle'] : get_bloginfo( 'description' ) );
    $site_url   = home_url( '/' );
    $order_url  = home_url( '/commander/' );

    $schema = array(
        '@context'            => 'https://schema.org',
        '@type'               => 'Restaurant',
        '@id'                 => trailingslashit( $site_url ) . '#restaurant',
        'name'                => wp_strip_all_tags( (string) $brand_name ),
        'description'         => wp_strip_all_tags( (string) $desc ),
        'url'                 => esc_url_raw( $site_url ),
        'servesCuisine'       => wp_strip_all_tags( (string) $seo['cuisine_type'] ),
        'priceRange'          => in_array( $seo['price_range'], array( '€', '€€', '€€€', '€€€€' ), true ) ? $seo['price_range'] : '€€',
        'acceptsReservations' => false,
    );

    if ( ! empty( $branding['phone'] ) ) {
        $schema['telephone'] = sanitize_text_field( (string) $branding['phone'] );
    }

    $logo_url = ! empty( $branding['logo_url'] ) ? $branding['logo_url'] : '';
    $hero_url = ! empty( $branding['hero_image_url'] ) ? $branding['hero_image_url'] : '';
    if ( $logo_url ) {
        $schema['logo'] = esc_url_raw( $logo_url );
    }
    if ( $hero_url ) {
        $schema['image'] = esc_url_raw( $hero_url );
    } elseif ( $logo_url ) {
        $schema['image'] = esc_url_raw( $logo_url );
    }

    // Adresse postale structurée
    $address_raw = trim( (string) ( $branding['address'] ?? '' ) );
    $postal      = trim( (string) ( $seo['postal_code'] ?? '' ) );
    $city        = trim( (string) ( $seo['city'] ?? '' ) );

    if ( '' === $postal && preg_match( '/\b(\d{5})\b/', $address_raw, $m ) ) {
        $postal = $m[1];
    }
    if ( '' === $city && '' !== $postal && preg_match( '/\b' . preg_quote( $postal, '/' ) . '\s+([A-Za-zÀ-ÿ\-\s]{2,40})/', $address_raw, $m2 ) ) {
        $city = trim( $m2[1] );
    }

    if ( '' !== $address_raw || '' !== $city ) {
        $addr = array(
            '@type'          => 'PostalAddress',
            'addressCountry' => 'FR',
        );
        if ( '' !== $address_raw ) {
            $addr['streetAddress'] = $address_raw;
        }
        if ( '' !== $city ) {
            $addr['addressLocality'] = $city;
        }
        if ( '' !== $postal ) {
            $addr['postalCode'] = $postal;
        }
        $schema['address'] = $addr;
    }

    // Réseaux sociaux
    $same_as = array();
    foreach ( array( 'social_instagram', 'social_facebook', 'social_tiktok', 'maps_url' ) as $sk ) {
        if ( ! empty( $branding[ $sk ] ) && filter_var( $branding[ $sk ], FILTER_VALIDATE_URL ) ) {
            $same_as[] = esc_url_raw( $branding[ $sk ] );
        }
    }
    if ( ! empty( $same_as ) ) {
        $schema['sameAs'] = array_values( array_unique( $same_as ) );
    }

    // Action de commande en ligne directe
    $schema['potentialAction'] = array(
        '@type'  => 'OrderAction',
        'target' => array(
            '@type'          => 'EntryPoint',
            'urlTemplate'    => esc_url_raw( $order_url ),
            'actionPlatform' => array(
                'http://schema.org/DesktopWebPlatform',
                'http://schema.org/MobileWebPlatform',
            ),
        ),
        'deliveryMethod' => array(
            'http://purl.org/goodrelations/v1#DeliveryModePickUp',
            'http://purl.org/goodrelations/v1#DeliveryModeOwnFleet',
        ),
    );

    // Carte structurée depuis WooCommerce (jusqu'à 40 plats actifs)
    if ( function_exists( 'wc_get_products' ) ) {
        $products = wc_get_products( array(
            'status'  => 'publish',
            'limit'   => 40,
            'orderby' => 'menu_order title',
            'order'   => 'ASC',
        ) );

        if ( ! empty( $products ) ) {
            $sections = array();
            foreach ( $products as $prod ) {
                if ( ! is_a( $prod, 'WC_Product' ) ) {
                    continue;
                }
                $cat_names = wp_get_post_terms( $prod->get_id(), 'product_cat', array( 'fields' => 'names' ) );
                $sec_name  = ( ! is_wp_error( $cat_names ) && ! empty( $cat_names ) ) ? (string) $cat_names[0] : 'La Carte';
                if ( ! isset( $sections[ $sec_name ] ) ) {
                    $sections[ $sec_name ] = array(
                        '@type'       => 'MenuSection',
                        'name'        => wp_strip_all_tags( $sec_name ),
                        'hasMenuItem' => array(),
                    );
                }

                $price_val = (float) $prod->get_price();
                $item      = array(
                    '@type' => 'MenuItem',
                    'name'  => wp_strip_all_tags( (string) $prod->get_name() ),
                );
                $short_desc = wp_strip_all_tags( (string) ( $prod->get_short_description() ?: $prod->get_description() ) );
                if ( '' !== $short_desc ) {
                    $item['description'] = wp_trim_words( $short_desc, 22, '...' );
                }
                if ( $price_val > 0 ) {
                    $item['offers'] = array(
                        '@type'         => 'Offer',
                        'price'         => number_format( $price_val, 2, '.', '' ),
                        'priceCurrency' => function_exists( 'get_woocommerce_currency' ) ? get_woocommerce_currency() : 'EUR',
                    );
                }
                $img_id = $prod->get_image_id();
                if ( $img_id ) {
                    $img_url = wp_get_attachment_image_url( $img_id, 'medium_large' );
                    if ( $img_url ) {
                        $item['image'] = esc_url_raw( $img_url );
                    }
                }
                $sections[ $sec_name ]['hasMenuItem'][] = $item;
            }

            if ( ! empty( $sections ) ) {
                $schema['hasMenu'] = array(
                    '@type'          => 'Menu',
                    'name'           => 'Carte ' . wp_strip_all_tags( (string) $brand_name ),
                    'url'            => esc_url_raw( $order_url ),
                    'hasMenuSection' => array_values( $sections ),
                );
            }
        }
    }

    set_transient( 'pizza_hub_schema_restaurant_v1', $schema, 15 * MINUTE_IN_SECONDS );
    return $schema;
}

/**
 * Injection dans <head> : Schema.org Restaurant + OpenGraph intelligent (sans conflit Rank Math / Yoast).
 */
add_action( 'wp_head', 'pizza_hub_output_local_seo_head', 5 );
function pizza_hub_output_local_seo_head() {
    if ( is_admin() ) {
        return;
    }

    $seo = pizza_hub_get_seo_media_settings();

    // Évite tout doublon avec le fallback SEO du thème Storefront (priorité 6)
    if ( ! empty( $seo['enable_local_schema'] ) || '' !== pizza_hub_detect_external_seo_plugin() ) {
        remove_action( 'wp_head', 'ph_sf_inject_local_seo_and_schema', 6 );
    }

    if ( ! empty( $seo['enable_local_schema'] ) ) {
        $schema = pizza_hub_build_restaurant_schema();
        if ( ! empty( $schema ) ) {
            echo "\n<!-- Pizza Hub OS : SEO Local Restaurant (Schema.org) -->\n";
            echo '<script type="application/ld+json">' . wp_json_encode( $schema, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . "</script>\n";
        }
    }

    // Fallback Meta Description + OpenGraph uniquement si aucun plugin SEO externe n'est actif
    if ( ! empty( $seo['enable_og_fallback'] ) && '' === pizza_hub_detect_external_seo_plugin() ) {
        $branding   = function_exists( 'pizza_hub_get_branding' ) ? pizza_hub_get_branding() : array();
        $brand_name = ! empty( $branding['brand_name'] ) ? $branding['brand_name'] : get_bloginfo( 'name' );
        $title      = is_front_page()
            ? $brand_name . ( ! empty( $seo['city'] ) ? ' — ' . $seo['city'] : '' )
            : wp_get_document_title();
        $desc       = ! empty( $seo['seo_description'] )
            ? $seo['seo_description']
            : ( ! empty( $branding['hero_subtitle'] ) ? $branding['hero_subtitle'] : get_bloginfo( 'description' ) );
        $og_img     = ! empty( $branding['hero_image_url'] ) ? $branding['hero_image_url'] : ( $branding['logo_url'] ?? '' );
        $cur_url    = ( is_front_page() || is_home() ) ? home_url( '/' ) : get_permalink();

        if ( ! empty( $desc ) ) {
            echo '<meta name="description" content="' . esc_attr( wp_trim_words( wp_strip_all_tags( (string) $desc ), 28, '' ) ) . "\" />\n";
        }
        echo '<meta property="og:type" content="restaurant" />' . "\n";
        echo '<meta property="og:site_name" content="' . esc_attr( (string) $brand_name ) . '" />' . "\n";
        echo '<meta property="og:title" content="' . esc_attr( wp_strip_all_tags( (string) $title ) ) . '" />' . "\n";
        if ( ! empty( $desc ) ) {
            echo '<meta property="og:description" content="' . esc_attr( wp_trim_words( wp_strip_all_tags( (string) $desc ), 28, '' ) ) . '" />' . "\n";
        }
        if ( ! empty( $cur_url ) ) {
            echo '<meta property="og:url" content="' . esc_url( $cur_url ) . '" />' . "\n";
        }
        if ( ! empty( $og_img ) ) {
            echo '<meta property="og:image" content="' . esc_url( $og_img ) . '" />' . "\n";
        }
        echo '<meta name="twitter:card" content="summary_large_image" />' . "\n";
    }
}

/**
 * Optimisation automatique des photos de plats à l'envoi dans WordPress.
 * Redimensionne les images surdimensionnées (smartphones 4000x3000 px) et compresse proprement sans plugin tiers.
 */
add_filter( 'wp_handle_upload', 'pizza_hub_auto_optimize_uploaded_image', 20 );
function pizza_hub_auto_optimize_uploaded_image( $upload ) {
    if ( ! is_array( $upload ) || empty( $upload['file'] ) || empty( $upload['type'] ) ) {
        return $upload;
    }

    $seo = pizza_hub_get_seo_media_settings();
    if ( empty( $seo['enable_auto_image_opt'] ) ) {
        return $upload;
    }

    $allowed_mimes = array( 'image/jpeg', 'image/jpg', 'image/png', 'image/webp' );
    if ( ! in_array( strtolower( (string) $upload['type'] ), $allowed_mimes, true ) ) {
        return $upload;
    }

    $file_path = $upload['file'];
    if ( ! file_exists( $file_path ) || ! is_writable( $file_path ) ) {
        return $upload;
    }

    $size_before = @filesize( $file_path );
    if ( ! $size_before || $size_before < 45000 ) {
        // Déjà légère (< 45 Ko) : inutile de retraiter
        return $upload;
    }

    $max_dim = max( 800, min( 2560, absint( $seo['image_max_dim'] ?? 1600 ) ) );
    $quality = max( 65, min( 95, absint( $seo['image_quality'] ?? 82 ) ) );

    $editor = wp_get_image_editor( $file_path );
    if ( is_wp_error( $editor ) ) {
        return $upload;
    }

    $dims = $editor->get_size();
    $w    = isset( $dims['width'] ) ? (int) $dims['width'] : 0;
    $h    = isset( $dims['height'] ) ? (int) $dims['height'] : 0;

    $needs_resize = ( $w > $max_dim || $h > $max_dim );
    if ( $needs_resize ) {
        $editor->resize( $max_dim, $max_dim, false );
    }

    // Ne ré-enregistrer un PNG que s'il dépassait réellement la dimension maximale (évite d'alourdir les PNG transparents)
    if ( 'image/png' === strtolower( (string) $upload['type'] ) && ! $needs_resize ) {
        return $upload;
    }

    $editor->set_quality( $quality );
    $saved = $editor->save( $file_path );
    if ( ! is_wp_error( $saved ) ) {
        clearstatcache( true, $file_path );
        $size_after = @filesize( $file_path );
        if ( $size_after && $size_after < $size_before ) {
            $stats = get_option( 'pizza_hub_media_opt_stats', array( 'count' => 0, 'saved_bytes' => 0 ) );
            if ( ! is_array( $stats ) ) {
                $stats = array( 'count' => 0, 'saved_bytes' => 0 );
            }
            $stats['count']       = absint( $stats['count'] ?? 0 ) + 1;
            $stats['saved_bytes'] = absint( $stats['saved_bytes'] ?? 0 ) + ( $size_before - $size_after );
            update_option( 'pizza_hub_media_opt_stats', $stats, false );
        }
    }

    return $upload;
}

/**
 * Qualité homogène des miniatures générées par WordPress quand l'optimiseur est actif.
 */
add_filter( 'wp_editor_set_quality', 'pizza_hub_filter_wp_editor_quality', 10, 2 );
function pizza_hub_filter_wp_editor_quality( $quality, $mime_type = '' ) {
    $seo = pizza_hub_get_seo_media_settings();
    if ( empty( $seo['enable_auto_image_opt'] ) ) {
        return $quality;
    }
    if ( in_array( strtolower( (string) $mime_type ), array( 'image/jpeg', 'image/webp' ), true ) ) {
        return max( 65, min( 95, absint( $seo['image_quality'] ?? 82 ) ) );
    }
    return $quality;
}
