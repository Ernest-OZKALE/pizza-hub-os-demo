<?php
/**
 * Pizza Hub Storefront v6.0 — Startup Food-Tech Design System 2026 & Interactive 3D Studio.
 * 4 Palettes Lumineuses : coral-smash | parisian-pizza | fresh-emerald | amber-grill.
 * Zéro balisage ni feuille de style générique WooCommerce / Gutenberg sur le front-end.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

add_action( 'after_setup_theme', 'ph_sf_setup_theme' );
function ph_sf_setup_theme() {
    add_theme_support( 'title-tag' );
    add_theme_support( 'post-thumbnails' );
    add_theme_support( 'woocommerce' );
    register_nav_menus( array(
        'primary_menu' => 'Menu Principal (Header)',
        'footer_menu'  => 'Menu Pied de Page (Footer)',
    ) );
}

/**
 * Purge totale des feuilles de style par défaut de WooCommerce et Gutenberg sur le front-end.
 */
add_filter( 'woocommerce_enqueue_styles', '__return_empty_array' );

add_filter( 'woocommerce_checkout_redirect_empty_cart', '__return_false', 999 );
add_filter( 'woocommerce_checkout_update_order_review_expired', '__return_false', 999 );
add_filter( 'woocommerce_is_checkout', function ( $is_checkout ) {
    $req_path = trim( (string) wp_parse_url( $_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH ), '/' );
    if ( in_array( $req_path, array( 'commander', 'la-carte', 'suivi-commande', 'suivi' ), true ) ) {
        return false;
    }
    return $is_checkout;
}, 999 );

add_action( 'template_redirect', 'ph_sf_prevent_wc_commander_redirect', 0 );
function ph_sf_prevent_wc_commander_redirect() {
    $req_path = trim( (string) wp_parse_url( $_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH ), '/' );
    if ( in_array( $req_path, array( 'commander', 'la-carte', 'suivi-commande', 'suivi' ), true ) ) {
        remove_action( 'template_redirect', 'wc_template_redirect', 10 );
        // Stoppe aussi WooCommerce Blocks Checkout::maybe_redirect (prio 1) sur /commander/
        global $wp_filter;
        if ( ! empty( $wp_filter['template_redirect'] ) && isset( $wp_filter['template_redirect']->callbacks[1] ) ) {
            foreach ( $wp_filter['template_redirect']->callbacks[1] as $cb_key => $cb_data ) {
                if ( false !== stripos( (string) $cb_key, 'maybe_redirect' ) ) {
                    unset( $wp_filter['template_redirect']->callbacks[1][ $cb_key ] );
                }
            }
        }
    }
}

add_filter( 'template_include', 'ph_sf_force_custom_storefront_template', 999 );
function ph_sf_force_custom_storefront_template( $template ) {
    $req_path = trim( (string) wp_parse_url( $_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH ), '/' );
    if ( is_page( array( 'suivi-commande', 'suivi' ) ) || in_array( $req_path, array( 'suivi-commande', 'suivi' ), true ) ) {
        $tp = get_stylesheet_directory() . '/page-suivi-commande.php';
        if ( file_exists( $tp ) ) {
            return $tp;
        }
    }
    if ( is_page( array( 'commander', 'la-carte' ) ) || in_array( $req_path, array( 'commander', 'la-carte' ), true ) || ( function_exists( 'is_shop' ) && is_shop() ) || ( function_exists( 'is_product_taxonomy' ) && is_product_taxonomy() ) ) {
        $cp = get_stylesheet_directory() . '/page-commander.php';
        if ( file_exists( $cp ) ) {
            return $cp;
        }
    }
    if ( is_front_page() || is_home() ) {
        $fp = get_stylesheet_directory() . '/front-page.php';
        if ( file_exists( $fp ) ) {
            return $fp;
        }
    }
    return $template;
}

add_action( 'init', 'ph_sf_disable_wp_bloat_styles' );
function ph_sf_disable_wp_bloat_styles() {
    if ( ! is_admin() ) {
        remove_action( 'wp_enqueue_scripts', 'wp_enqueue_global_styles' );
        remove_action( 'wp_footer', 'wp_enqueue_global_styles', 1 );
        remove_action( 'wp_body_open', 'wp_global_styles_render_svg_filters' );
        remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
        remove_action( 'wp_print_styles', 'print_emoji_styles' );
    }
}

add_action( 'wp_enqueue_scripts', 'ph_sf_dequeue_woocommerce_block_styles', 999 );
function ph_sf_dequeue_woocommerce_block_styles() {
    if ( ! is_admin() ) {
        wp_dequeue_style( 'wp-block-library' );
        wp_deregister_style( 'wp-block-library' );
        wp_dequeue_style( 'wp-block-library-theme' );
        wp_deregister_style( 'wp-block-library-theme' );
        wp_dequeue_style( 'wc-blocks-style' );
        wp_deregister_style( 'wc-blocks-style' );
        wp_dequeue_style( 'wc-blocks-vendors-style' );
        wp_deregister_style( 'wc-blocks-vendors-style' );
        wp_dequeue_style( 'wc-blocks-packages-style' );
        wp_deregister_style( 'wc-blocks-packages-style' );
        wp_dequeue_style( 'global-styles' );
        wp_deregister_style( 'global-styles' );
        wp_dequeue_style( 'classic-theme-styles' );
        wp_deregister_style( 'classic-theme-styles' );
        wp_dequeue_style( 'woocommerce-inline' );
        wp_dequeue_style( 'woocommerce-general' );
        wp_dequeue_style( 'woocommerce-layout' );
        wp_dequeue_style( 'woocommerce-smallscreen' );
    }
}

/**
 * Normalise tout slug vers l'un des 10 thèmes Fast-Food v8.0 (avec rétro-compatibilité).
 */
function ph_sf_normalize_palette_slug( $raw ) {
    $slug  = sanitize_key( (string) $raw );
    $valid = array(
        'american-diner',
        'cheesy-grill',
        'flame-express',
        'soft-clay-3d',
        'sweet-scoop',
        'coral-bento',
        'parisian-pizza',
        'crispy-tacos',
        'fresh-poke',
        'midnight-bucket',
    );
    if ( in_array( $slug, $valid, true ) ) {
        return $slug;
    }
    $legacy_map = array(
        'coral-smash'         => 'coral-bento',
        'street-smash'        => 'american-diner',
        'brooklyn-street'     => 'american-diner',
        'pop-diner'           => 'american-diner',
        'retro-diner'         => 'american-diner',
        'cantina-viva'        => 'cheesy-grill',
        'lafka-fast'          => 'flame-express',
        'trattoria-editorial' => 'parisian-pizza',
        'napoli-trattoria'    => 'parisian-pizza',
        'trattoria-chic'      => 'parisian-pizza',
        'bistro-parisien'     => 'parisian-pizza',
        'maison-sucre'        => 'sweet-scoop',
        'flagship-urban'      => 'coral-bento',
        'express-app'         => 'soft-clay-3d',
        'app-order'           => 'soft-clay-3d',
        'swiss-grid'          => 'soft-clay-3d',
        'fresh-emerald'       => 'fresh-poke',
        'fresh-casual'        => 'fresh-poke',
        'green-kitchen'       => 'fresh-poke',
        'fresh-mediterranean' => 'fresh-poke',
        'amber-grill'         => 'crispy-tacos',
        'midnight-grill'      => 'midnight-bucket',
        'midnight-smoke'      => 'midnight-bucket',
        'dark-atelier'        => 'midnight-bucket',
        'tokyo-izakaya'       => 'midnight-bucket',
    );
    return $legacy_map[ $slug ] ?? 'american-diner';
}

/**
 * Définitions des 4 Palettes Startup Food-Tech 2026.
 */
function ph_sf_get_template_definitions() {
    if ( function_exists( 'pizza_hub_get_theme_presets' ) ) {
        $presets = pizza_hub_get_theme_presets();
        if ( isset( $presets['coral-smash'] ) ) {
            return $presets;
        }
    }
    return array(
        'coral-smash' => array(
            'id'              => 'coral-smash',
            'name'            => 'Coral Smash',
            'subtitle'        => 'Smash Burger & Street-Tech — Albâtre #FAFAFA, Corail #FF4D1C & Studio 3D Smash',
            'badge'           => 'Smash Burger & Street-Tech',
            'bg_color'        => '#FAFAFA',
            'surface_color'   => '#FFFFFF',
            'text_color'      => '#141416',
            'muted_color'     => '#636773',
            'border_color'    => '#ECEEF2',
            'primary_color'   => '#FF4D1C',
            'secondary_color' => '#141416',
            'palette'         => array( '#FAFAFA', '#FF4D1C', '#141416' ),
            'heading_font'    => 'Space Grotesk',
            'body_font'       => 'Plus Jakarta Sans',
            'card_radius'     => 14,
            'theme_mode'      => 'light',
        ),
        'parisian-pizza' => array(
            'id'              => 'parisian-pizza',
            'name'            => 'Parisian Pizza',
            'subtitle'        => 'Pizzeria Artisanale 450°C — Blanc Chaud #FDFCFB, Rouge Tomate #E12D2D & Basilic #1E7E48',
            'badge'           => 'Pizzeria Artisanale 450°C',
            'bg_color'        => '#FDFCFB',
            'surface_color'   => '#FFFFFF',
            'text_color'      => '#171615',
            'muted_color'     => '#68635E',
            'border_color'    => '#EAE6DF',
            'primary_color'   => '#E12D2D',
            'secondary_color' => '#1E7E48',
            'palette'         => array( '#FDFCFB', '#E12D2D', '#1E7E48' ),
            'heading_font'    => 'Space Grotesk',
            'body_font'       => 'Plus Jakarta Sans',
            'card_radius'     => 14,
            'theme_mode'      => 'light',
        ),
        'fresh-emerald' => array(
            'id'              => 'fresh-emerald',
            'name'            => 'Fresh Emerald',
            'subtitle'        => 'Poké, Salades & Cuisine Fraîche — Menthe Claire #F8FAF9, Émeraude #16A34A & #DCFCE7',
            'badge'           => 'Healthy & Cuisine Fraîche',
            'bg_color'        => '#F8FAF9',
            'surface_color'   => '#FFFFFF',
            'text_color'      => '#102019',
            'muted_color'     => '#566B61',
            'border_color'    => '#E3ECE7',
            'primary_color'   => '#16A34A',
            'secondary_color' => '#0F3D28',
            'palette'         => array( '#F8FAF9', '#16A34A', '#DCFCE7' ),
            'heading_font'    => 'Space Grotesk',
            'body_font'       => 'Plus Jakarta Sans',
            'card_radius'     => 14,
            'theme_mode'      => 'light',
        ),
        'amber-grill' => array(
            'id'              => 'amber-grill',
            'name'            => 'Amber Grill',
            'subtitle'        => 'Crispy Tenders, Tacos & Grill — Blanc Pur #FFFFFF, Ambre #F59E0B & Obsidienne #18181B',
            'badge'           => 'Tenders, Tacos & Grill',
            'bg_color'        => '#FFFFFF',
            'surface_color'   => '#FFFFFF',
            'text_color'      => '#18181B',
            'muted_color'     => '#656873',
            'border_color'    => '#ECEEF2',
            'primary_color'   => '#F59E0B',
            'secondary_color' => '#18181B',
            'palette'         => array( '#FFFFFF', '#F59E0B', '#18181B' ),
            'heading_font'    => 'Space Grotesk',
            'body_font'       => 'Plus Jakarta Sans',
            'card_radius'     => 14,
            'theme_mode'      => 'light',
        ),
    );
}

/**
 * Détermine la palette active parmi les 4 univers Startup Food-Tech 2026.
 */
function ph_sf_get_active_skin_slug() {
    $preview_param = '';
    if ( ! empty( $_GET['palette'] ) ) {
        $preview_param = wp_unslash( $_GET['palette'] );
    } elseif ( ! empty( $_GET['ph_preview_template'] ) ) {
        $preview_param = wp_unslash( $_GET['ph_preview_template'] );
    } elseif ( ! empty( $_GET['theme'] ) ) {
        $preview_param = wp_unslash( $_GET['theme'] );
    }

    if ( '' !== $preview_param ) {
        return ph_sf_normalize_palette_slug( $preview_param );
    }

    $saved = get_option( 'pizza_hub_branding', array() );
    $raw   = is_array( $saved ) ? ( $saved['active_template'] ?? ( $saved['theme_preset'] ?? 'coral-smash' ) ) : 'coral-smash';
    return ph_sf_normalize_palette_slug( $raw );
}

function ph_sf_get_active_template_slug() {
    return ph_sf_get_active_skin_slug();
}

function ph_sf_url( $path = '/' ) {
    $url = home_url( $path );
    if ( ! empty( $_GET['ph_preview_template'] ) || ! empty( $_GET['palette'] ) || ! empty( $_GET['theme'] ) ) {
        $slug = ph_sf_get_active_skin_slug();
        $url  = add_query_arg( 'ph_preview_template', $slug, $url );
    }
    return $url;
}

/**
 * Configuration Bento & Studio 3D dédiée par palette.
 */
function ph_sf_get_bento_preset( $skin_slug ) {
    $base_3d = trailingslashit( get_stylesheet_directory_uri() ) . 'assets/studio-3d/';
    $is_pizza_theme = ( 'parisian-pizza' === $skin_slug );
    $is_fresh_theme = ( 'fresh-poke' === $skin_slug );
    $is_tacos_theme = ( 'crispy-tacos' === $skin_slug || 'midnight-bucket' === $skin_slug );

    $hero_png = $base_3d . 'hero-coral-smash.png';
    $hero_role = 'burger';
    $title_html = 'CUISINÉ MINUTE,<br />SERVI CHAUD.';
    $sub = 'Recettes généreuses préparées à la commande avec des produits frais du jour.';

    if ( $is_pizza_theme ) {
        $hero_png = $base_3d . 'hero-parisian-pizza.png';
        $hero_role = 'pizza';
        $title_html = 'CUITE MINUTE<br />À 450°C.';
        $sub = 'Pâte maturée 48h, tomates San Marzano DOP, Fior di Latte filante et basilic frais.';
    } elseif ( $is_fresh_theme ) {
        $hero_png = $base_3d . 'hero-fresh-emerald.png';
        $hero_role = 'pizza';
        $title_html = 'FRAIS DU JOUR,<br />PRÊT MINUTE.';
        $sub = 'Ingrédients tranchés chaque matin, sauces maison et équilibre gourmand.';
    } elseif ( $is_tacos_theme ) {
        $hero_png = $base_3d . 'hero-amber-grill.png';
        $hero_role = 'side';
        $title_html = 'CROUSTILLANT<br />&amp; GÉNÉREUX.';
        $sub = 'Tenders pur filet dorés minute, sauces chaudes maison et portions généreuses.';
    }

    return array(
        'hero_role'  => $hero_role,
        'hero_png'   => $hero_png,
        'title_html' => $title_html,
        'sub'        => $sub,
    );
}

/**
 * Retourne le nom dynamique 100 % Marque Blanche de l'enseigne (zéro nom d'exemple codé en dur).
 */
function ph_sf_get_brand_display_name( $branding = array() ) {
    $raw = trim( (string) ( $branding['brand_name'] ?? '' ) );
    if ( '' === $raw || 'wordpress' === strtolower( $raw ) ) {
        $blog = trim( (string) get_bloginfo( 'name' ) );
        $raw  = ( '' !== $blog && 'wordpress' !== strtolower( $blog ) ) ? $blog : 'Mon Restaurant';
    }
    return $raw;
}

/**
 * Retourne la configuration Marque Blanche fusionnée avec la palette active.
 */
function ph_sf_get_branding() {
    $base = function_exists( 'pizza_hub_get_branding' ) ? pizza_hub_get_branding() : array(
        'brand_name'    => 'Pizza Hub',
        'tagline'       => 'Fait Minute • Ingrédients Frais • Four Pierre 450°C',
        'logo_url'      => '',
        'address'       => '48 Avenue de la République, 93170 Bagnolet',
        'hours'         => 'Lun - Dim : 11h30 - 14h30 • 18h00 - 23h00',
        'phone'         => '01 48 55 12 34',
        'primary_color' => '#FF4D1C',
    );

    $defs      = ph_sf_get_template_definitions();
    $skin_slug = ph_sf_get_active_skin_slug();
    $skin      = $defs[ $skin_slug ] ?? $defs['coral-smash'];
    $is_prev   = ! empty( $_GET['ph_preview_template'] ) || ! empty( $_GET['palette'] ) || ! empty( $_GET['theme'] );

    $branding                    = array_merge( $base, $skin );
    $branding['active_template'] = $skin_slug;
    $branding['theme_preset']    = $skin_slug;

    // Préserve la couleur de la palette sauf personnalisation volontaire hors mode aperçu
    $legacy_defaults = array( '#FFD23F', '#D62828', '#D92B2B', '#264E36', '#E59A3C', '#1F5143' );
    if ( ! $is_prev && ! empty( $base['primary_color'] ) && ! in_array( strtoupper( $base['primary_color'] ), $legacy_defaults, true ) ) {
        $branding['primary_color'] = $base['primary_color'];
    } else {
        $branding['primary_color'] = $skin['primary_color'];
    }

    return $branding;
}

/**
 * Preconnect Google Fonts (zéro Three.js, zéro importmap lourd).
 */
add_action( 'wp_head', 'ph_sf_head_preconnect_and_importmap', 1 );
function ph_sf_head_preconnect_and_importmap() {
    echo '<link rel="preconnect" href="https://fonts.googleapis.com">' . "\n";
    echo '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' . "\n";
    if ( function_exists( 'pizza_hub_get_modular_config' ) ) {
        $cfg   = pizza_hub_get_modular_config();
        $des   = $cfg['design'] ?? array();
        $fonts = array_values( array_unique( array_filter( array(
            trim( (string) ( $des['fontDisplay'] ?? '' ) ),
            trim( (string) ( $des['fontBody'] ?? '' ) ),
        ) ) ) );
        if ( ! empty( $fonts ) ) {
            $qs = array();
            foreach ( $fonts as $f ) {
                $clean = preg_replace( '/[^A-Za-z0-9 \-]/', '', $f );
                if ( '' !== $clean ) {
                    $qs[] = 'family=' . rawurlencode( $clean ) . ':wght@400;500;600;700;800;900';
                }
            }
            if ( ! empty( $qs ) ) {
                echo '<link rel="stylesheet" href="' . esc_url( 'https://fonts.googleapis.com/css2?' . implode( '&', $qs ) . '&display=swap' ) . '">' . "\n";
            }
        }
        echo '<script>window.PH_MODULAR_CONFIG=' . wp_json_encode( $cfg ) . ';</script>' . "\n";
    }
}

/**
 * Chargement v8.0.0 : ph-themes-core.css (10 thèmes + Google Fonts) + storefront-v8.css + moteur commande.
 */
add_action( 'wp_enqueue_scripts', 'ph_sf_enqueue_assets', 20 );
function ph_sf_enqueue_assets() {
    $ver_hash = function ( $abs_path ) {
        $hash = @md5_file( $abs_path );
        return '800-' . ( $hash ? substr( $hash, 0, 8 ) : (string) @filemtime( $abs_path ) );
    };

    $core_rel = '/assets/css/ph-themes-core.css';
    $core_abs = get_stylesheet_directory() . $core_rel;
    $css_deps = array();
    if ( file_exists( $core_abs ) ) {
        wp_enqueue_style(
            'pizza-hub-themes-core',
            get_stylesheet_directory_uri() . $core_rel,
            array(),
            $ver_hash( $core_abs )
        );
        $css_deps[] = 'pizza-hub-themes-core';
    }

    $v8_css_rel = '/assets/css/storefront-v8.css';
    $v8_css_abs = get_stylesheet_directory() . $v8_css_rel;
    if ( file_exists( $v8_css_abs ) ) {
        wp_enqueue_style(
            'pizza-hub-storefront-v8',
            get_stylesheet_directory_uri() . $v8_css_rel,
            $css_deps,
            $ver_hash( $v8_css_abs )
        );
    }

    $engine_deps  = array();
    $merch_js_rel = '/assets/js/merchandising-engine.js';
    $merch_js_abs = get_stylesheet_directory() . $merch_js_rel;
    if ( file_exists( $merch_js_abs ) ) {
        wp_enqueue_script(
            'pizza-hub-merchandising-engine',
            get_stylesheet_directory_uri() . $merch_js_rel,
            array(),
            $ver_hash( $merch_js_abs ),
            true
        );
        $engine_deps[] = 'pizza-hub-merchandising-engine';
    }

    $engine_js_rel = '/assets/js/pizza-hub-order-engine.js';
    $engine_js_abs = get_stylesheet_directory() . $engine_js_rel;
    if ( file_exists( $engine_js_abs ) ) {
        wp_enqueue_script(
            'pizza-hub-order-engine',
            get_stylesheet_directory_uri() . $engine_js_rel,
            $engine_deps,
            $ver_hash( $engine_js_abs ),
            true
        );
    }
}

/**
 * Icônes vectorielles monoline (1.6px stroke) par catégorie.
 */
function ph_sf_get_category_svg( $slug ) {
    switch ( $slug ) {
        case 'all':
        case 'popular':
            return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>';
        case 'menus-box':
        case 'formules':
            return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2L5 8z"/><path d="M8 8V5a4 4 0 0 1 8 0v3"/></svg>';
        case 'burgers-smash':
            return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11h16a1 1 0 0 0 1-1C21 6.5 17 4 12 4S3 6.5 3 10a1 1 0 0 0 1 1z"/><line x1="3" y1="14" x2="21" y2="14"/><path d="M4 17h16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/></svg>';
        case 'pizzas':
            return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2L3 20a19 19 0 0 0 18 0L12 2z"/><circle cx="12" cy="12" r="1.3"/><circle cx="9.5" cy="16.5" r="1.2"/><circle cx="14.5" cy="16" r="1.2"/></svg>';
        case 'sides-entrees':
        case 'sides-tapas':
            return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 10l1.6 10h8.8L18 10H6z"/><path d="M8.5 10V4"/><path d="M12 10V3"/><path d="M15.5 10V5"/></svg>';
        case 'desserts':
            return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 13h12l-1.5 7h-9L6 13z"/><path d="M5 13a4 4 0 0 1 3-3.8A4.5 4.5 0 0 1 16 9.2 4 4 0 0 1 19 13H5z"/><circle cx="12" cy="4.5" r="1.5"/></svg>';
        case 'boissons':
            return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h10l-1.4 13H8.4L7 7z"/><path d="M6 7h12"/><path d="M12 7V3l3-1"/></svg>';
        default:
            return '';
    }
}

function ph_sf_get_catalog_categories() {
    return array(
        'menus-box' => array(
            'slug'  => 'menus-box',
            'label' => 'Menus & Box',
            'short' => 'Menus & Box',
            'svg'   => ph_sf_get_category_svg( 'menus-box' ),
            'sub'   => 'Formules & Box à partager',
        ),
        'burgers-smash' => array(
            'slug'  => 'burgers-smash',
            'label' => 'Burgers',
            'short' => 'Burgers',
            'svg'   => ph_sf_get_category_svg( 'burgers-smash' ),
            'sub'   => '100 % Bœuf & Volaille',
        ),
        'pizzas' => array(
            'slug'  => 'pizzas',
            'label' => 'Pizzas',
            'short' => 'Pizzas',
            'svg'   => ph_sf_get_category_svg( 'pizzas' ),
            'sub'   => 'Pâte 48h • Four 450°C',
        ),
        'sides-entrees' => array(
            'slug'  => 'sides-entrees',
            'label' => 'Sides & Tenders',
            'short' => 'Sides & Tenders',
            'svg'   => ph_sf_get_category_svg( 'sides-entrees' ),
            'sub'   => 'Frites Maison, Tenders & Sticks',
        ),
        'desserts' => array(
            'slug'  => 'desserts',
            'label' => 'Desserts',
            'short' => 'Desserts',
            'svg'   => ph_sf_get_category_svg( 'desserts' ),
            'sub'   => 'Tiramisu, Fondant & Cookie',
        ),
        'boissons' => array(
            'slug'  => 'boissons',
            'label' => 'Boissons',
            'short' => 'Boissons',
            'svg'   => ph_sf_get_category_svg( 'boissons' ),
            'sub'   => 'Boissons fraîches 33cl & 50cl',
        ),
    );
}

function ph_sf_get_product_cat_slugs( $product ) {
    $terms = get_the_terms( $product->get_id(), 'product_cat' );
    if ( empty( $terms ) || is_wp_error( $terms ) ) {
        return array();
    }
    return array_values( array_map( function ( $t ) {
        return $t->slug;
    }, $terms ) );
}

function ph_sf_get_product_tag_slugs( $product ) {
    $terms = get_the_terms( $product->get_id(), 'product_tag' );
    if ( empty( $terms ) || is_wp_error( $terms ) ) {
        return array();
    }
    return array_values( array_map( function ( $t ) {
        return $t->slug;
    }, $terms ) );
}

function ph_sf_get_product_action( $product ) {
    if ( ! $product ) {
        return 'direct';
    }
    $role     = sanitize_key( (string) $product->get_meta( '_pizza_hub_role' ) );
    $var_type = sanitize_key( (string) $product->get_meta( '_pizza_hub_variation_type' ) );
    $slugs    = ph_sf_get_product_cat_slugs( $product );
    $name     = strtolower( $product->get_name() );

    if ( 'box_chicken' === $var_type ) return 'side';
    if ( in_array( $var_type, array( 'menu', 'menu_smash', 'menu_pizza_solo', 'menu_pizza_duo', 'menu_pizza_famille' ), true ) ) return 'formula';
    if ( 'pizza' === $var_type ) return 'pizza';
    if ( 'burger' === $var_type ) return 'burger';
    if ( 'simple' === $var_type ) return 'direct';

    if ( 'bundle' === $role ) return 'formula';
    if ( 'pizza' === $role ) return 'pizza';
    if ( 'burger' === $role ) return 'burger';
    if ( 'side' === $role || 'box' === $role ) return ( false !== strpos( $name, 'box ' ) ) ? 'side' : 'direct';
    if ( 'drink' === $role || 'sauce' === $role || 'dessert' === $role ) return 'direct';

    if ( in_array( 'menus-box', $slugs, true ) || in_array( 'formules', $slugs, true ) ) {
        if ( false !== strpos( $name, 'box ' ) ) {
            return 'side';
        }
        return 'formula';
    }
    if ( in_array( 'burgers-smash', $slugs, true ) || false !== strpos( $name, 'burger' ) || false !== strpos( $name, 'smash' ) ) {
        return 'burger';
    }
    if ( in_array( 'sides-entrees', $slugs, true ) || in_array( 'sides-tapas', $slugs, true ) || in_array( 'boissons', $slugs, true ) || in_array( 'desserts', $slugs, true ) ) {
        return 'direct';
    }
    if ( array_intersect( $slugs, array( 'pizzas', 'pizzas-rouges', 'pizzas-blanches', 'pizzas-signatures', 'calzones' ) ) ) {
        return 'pizza';
    }
    if ( false !== strpos( $name, 'pizza' ) || false !== strpos( $name, 'calzone' ) ) {
        return 'pizza';
    }
    return 'direct';
}

function ph_sf_is_skip_oven( $product ) {
    $meta_flag = $product->get_meta( '_pizza_hub_skip_oven' );
    if ( '' === (string) $meta_flag ) {
        $meta_flag = $product->get_meta( '_skip_oven' );
    }
    if ( '1' === (string) $meta_flag || 'true' === strtolower( (string) $meta_flag ) ) {
        return true;
    }
    if ( '0' === (string) $meta_flag || 'false' === strtolower( (string) $meta_flag ) ) {
        return false;
    }

    $slugs = ph_sf_get_product_cat_slugs( $product );
    $name  = strtolower( $product->get_name() );

    if ( in_array( 'boissons', $slugs, true ) || in_array( 'sauces', $slugs, true ) || in_array( 'sauces-supplements', $slugs, true ) ) {
        return true;
    }
    if ( in_array( 'desserts', $slugs, true ) ) {
        if ( false !== strpos( $name, 'pizza' ) || false !== strpos( $name, 'cookie' ) || false !== strpos( $name, 'fondant' ) ) {
            return false;
        }
        return true;
    }
    if ( false !== strpos( $name, 'tiramisu' ) || false !== strpos( $name, 'sundae' ) || false !== strpos( $name, 'milkshake' ) ) {
        return true;
    }
    return false;
}

function ph_sf_product_filter_key( $product ) {
    $slugs = ph_sf_get_product_cat_slugs( $product );
    if ( in_array( 'menus-box', $slugs, true ) || in_array( 'formules', $slugs, true ) ) {
        return 'menus-box';
    }
    if ( in_array( 'burgers-smash', $slugs, true ) ) {
        return 'burgers-smash';
    }
    if ( in_array( 'sides-entrees', $slugs, true ) || in_array( 'sides-tapas', $slugs, true ) || in_array( 'entrees-sides', $slugs, true ) || in_array( 'accompagnements', $slugs, true ) ) {
        return 'sides-entrees';
    }
    if ( in_array( 'boissons', $slugs, true ) ) {
        return 'boissons';
    }
    if ( in_array( 'desserts', $slugs, true ) ) {
        return 'desserts';
    }
    return 'pizzas';
}

function ph_sf_serialize_product( $product ) {
    $id      = $product->get_id();
    $img_url = get_the_post_thumbnail_url( $id, 'medium_large' );
    if ( ! $img_url && function_exists( 'wc_placeholder_img_src' ) ) {
        $img_url = wc_placeholder_img_src( 'medium_large' );
    }
    $name   = html_entity_decode( wp_strip_all_tags( $product->get_name() ), ENT_QUOTES, 'UTF-8' );
    $desc   = html_entity_decode( wp_strip_all_tags( $product->get_short_description() ?: $product->get_description() ), ENT_QUOTES, 'UTF-8' );
    $desc   = trim( preg_replace( '/\s{2,}/', ' ', preg_replace( '/[,•\-\s]*\b(100\s*%\s*)?sans\s+porc\b[.\s]*/iu', ' ', $desc ) ) );
    $low    = mb_strtolower( $name . ' ' . $desc, 'UTF-8' );
    $role   = sanitize_key( (string) $product->get_meta( '_pizza_hub_role' ) );
    $action = ph_sf_get_product_action( $product );
    $tags   = ph_sf_get_product_tag_slugs( $product );

    $has_beef = (
        ( 'burger' === $action || 'panuozzo' === $action )
        && ( false !== strpos( $low, 'steak' ) || false !== strpos( $low, 'smash' ) || false !== strpos( $low, 'bœuf' ) || false !== strpos( $low, 'boeuf' ) )
        && false === strpos( $low, 'veggie' )
        && false === strpos( $low, 'chicken' )
    );

    $is_veggie = (
        in_array( 'veggie', $tags, true )
        || in_array( 'vegetarien', $tags, true )
        || in_array( ph_sf_product_filter_key( $product ), array( 'desserts', 'boissons' ), true )
        || ( false === strpos( $low, 'bœuf' ) && false === strpos( $low, 'boeuf' ) && false === strpos( $low, 'poulet' ) && false === strpos( $low, 'chicken' ) && false === strpos( $low, 'tenders' ) && false === strpos( $low, 'merguez' ) && false === strpos( $low, 'steak' ) && false === strpos( $low, 'bacon' ) && false === strpos( $low, 'smash' ) )
    );

    $is_popular = (
        $product->is_featured()
        || in_array( 'bestseller', $tags, true )
        || in_array( 'populaire', $tags, true )
        || false !== strpos( $low, 'classic smash' )
        || false !== strpos( $low, 'double smash' )
        || false !== strpos( $low, 'truff' )
        || false !== strpos( $low, 'margherita' )
        || false !== strpos( $low, 'menu solo' )
        || false !== strpos( $low, 'box chicken' )
    );

    $savings_lbl = (string) $product->get_meta( '_pizza_hub_savings_label' );
    $badge_lbl   = '';
    if ( '' !== $savings_lbl ) {
        $badge_lbl = $savings_lbl;
    } elseif ( $product->is_featured() || in_array( 'bestseller', $tags, true ) ) {
        $badge_lbl = 'Best-seller';
    } elseif ( 'menus-box' === ph_sf_product_filter_key( $product ) ) {
        $badge_lbl = 'Formule';
    }

    $is_creme_default = ( false !== strpos( $low, 'crème' ) || false !== strpos( $low, 'creme' ) || false !== strpos( $low, 'chèvre' ) || false !== strpos( $low, 'chevre' ) || false !== strpos( $low, 'truffe' ) );
    $sauces_included  = ( false !== strpos( $low, 'box ' ) || false !== strpos( $low, '3 sauces' ) ) ? 3 : 1;
    $allergen_keys    = function_exists( 'pizza_hub_get_product_allergens' ) ? pizza_hub_get_product_allergens( $id ) : array();
    $allergen_labels  = function_exists( 'pizza_hub_get_product_allergen_labels' ) ? pizza_hub_get_product_allergen_labels( $id ) : array();

    return array(
        'id'              => $id,
        'name'            => $name,
        'desc'            => $desc,
        'price'           => (float) $product->get_price(),
        'image'           => $img_url,
        'stock_status'    => $product->get_stock_status(),
        'categories'      => ph_sf_get_product_cat_slugs( $product ),
        'tags'            => $tags,
        'filter_group'    => ph_sf_product_filter_key( $product ),
        'role'            => $role ?: $action,
        'action'          => $action,
        'skip_oven'       => ph_sf_is_skip_oven( $product ),
        'has_beef'        => $has_beef,
        'is_veggie'       => $is_veggie,
        'is_popular'      => $is_popular,
        'badge'           => $badge_lbl,
        'default_base'    => $is_creme_default ? 'Crème' : 'Tomate',
        'sauces_included' => $sauces_included,
        'is_large'        => ( false !== strpos( $name, '1L' ) || false !== strpos( $name, '1.25L' ) ),
        'allergens'       => $allergen_keys,
        'allergen_labels' => $allergen_labels,
    );
}

/**
 * Plan éditorial et ordre des catégories propre à chacun des 4 univers Startup Food-Tech 2026.
 */
function ph_sf_get_theme_catalog_plan( $skin ) {
    $plans = array(
        'coral-smash' => array(
            'menu_title'  => 'Formules & Menus Smash',
            'menu_sub'    => 'Nos burgers signatures servis avec frites maison double cuisson & boisson fraîche.',
            'default_cat' => 'burgers-smash',
            'order'       => array( 'burgers-smash' => 10, 'sides-entrees' => 20, 'sides-tapas' => 25, 'pizzas' => 30, 'desserts' => 40, 'boissons' => 50 ),
            'labels'      => array(
                'burgers-smash' => 'Nos Smash Burgers',
                'sides-entrees' => 'Sides & Tenders Crispy',
                'pizzas'        => 'Pizzas Artisanales',
                'desserts'      => 'Desserts Gourmands',
                'boissons'      => 'Boissons Glacées',
            ),
            'subtitles'   => array(
                'burgers-smash' => 'Potato bun toasté minute, steak saisi à 240°C & cheddar affiné',
                'sides-entrees' => 'Frites maison dorées, tenders pur filet & sauces smash',
                'pizzas'        => 'Pâte maturée 48h & cuisson haute température',
                'desserts'      => 'Douceurs pâtissières préparées sur place',
                'boissons'      => 'Canettes 33cl et formats à partager bien frais',
            ),
        ),
        'parisian-pizza' => array(
            'menu_title'  => 'Formules Four 450°C',
            'menu_sub'    => 'Menus Midi, Duo et Famille cuits sur pierre volcanique avec pâte maturée 48h.',
            'default_cat' => 'pizzas',
            'order'       => array( 'pizzas' => 10, 'sides-entrees' => 20, 'sides-tapas' => 25, 'burgers-smash' => 30, 'desserts' => 40, 'boissons' => 50 ),
            'labels'      => array(
                'pizzas'        => 'Pizzas Napolitaines 450°C',
                'sides-entrees' => 'Antipasti & Sides',
                'burgers-smash' => 'Burgers au Four',
                'desserts'      => 'Dolci & Tiramisu',
                'boissons'      => 'Boissons Italiennes & Fraîches',
            ),
            'subtitles'   => array(
                'pizzas'        => 'Pâte maturée 48h, tomate San Marzano DOP & Fior di Latte',
                'sides-entrees' => 'Accompagnements chauds et spécialités à partager',
                'burgers-smash' => 'Steaks saisis minute & pain brioché doré',
                'desserts'      => 'Tiramisu maison et pâtisseries tièdes',
                'boissons'      => 'Canettes 33cl et bouteilles fraîches',
            ),
        ),
        'fresh-emerald' => array(
            'menu_title'  => 'Formules Fresh & Équilibre',
            'menu_sub'    => 'Combinaisons fraîches du jour composées minute avec boissons désaltérantes.',
            'default_cat' => 'pizzas',
            'order'       => array( 'pizzas' => 10, 'sides-entrees' => 20, 'sides-tapas' => 25, 'burgers-smash' => 30, 'desserts' => 40, 'boissons' => 50 ),
            'labels'      => array(
                'pizzas'        => 'Recettes & Pizzas Fraîches',
                'sides-entrees' => 'Sides & Salades Crispy',
                'burgers-smash' => 'Burgers Fresh',
                'desserts'      => 'Desserts Légers',
                'boissons'      => 'Boissons & Eaux Fraîches',
            ),
            'subtitles'   => array(
                'pizzas'        => 'Ingrédients frais du matin, herbes ciselées & cuissons minute',
                'sides-entrees' => 'Accompagnements préparés à la commande',
                'burgers-smash' => 'Garnitures croquantes et sauces fraîches maison',
                'desserts'      => 'Fin de repas tout en fraîcheur',
                'boissons'      => 'Sélection fraîche servie à température idéale',
            ),
        ),
        'amber-grill' => array(
            'menu_title'  => 'Box & Formules Grill',
            'menu_sub'    => 'Box généreuses à partager, menus tenders croustillants et sauces fromagères chaudes.',
            'default_cat' => 'sides-entrees',
            'order'       => array( 'sides-entrees' => 10, 'sides-tapas' => 15, 'burgers-smash' => 20, 'pizzas' => 30, 'desserts' => 40, 'boissons' => 50 ),
            'labels'      => array(
                'sides-entrees' => 'Tenders, Sides & Grill',
                'burgers-smash' => 'Burgers Grillés',
                'pizzas'        => 'Pizzas Croustillantes',
                'desserts'      => 'Desserts Gourmands',
                'boissons'      => 'Boissons Ultra Fraîches',
            ),
            'subtitles'   => array(
                'sides-entrees' => 'Double panure croustillante, frites dorées & sauces maison',
                'burgers-smash' => 'Recettes grillées généreuses et cheddar coulant',
                'pizzas'        => 'Pâte fine dorée et garnitures savoureuses',
                'desserts'      => 'Cookies mi-cuits et douceurs chocolatées',
                'boissons'      => 'Formats individuels et bouteilles glacées',
            ),
        ),
    );

    return $plans[ $skin ] ?? $plans['coral-smash'];
}

/**
 * Carte horizontale premium pour la vitrine Formules & Menus (2 colonnes).
 */
function ph_sf_render_menu_combo_card( $product ) {
    if ( ! $product || ! is_object( $product ) ) {
        return;
    }
    $data   = ph_sf_serialize_product( $product );
    $pid    = (int) $data['id'];
    $is_oos = ( 'outofstock' === $data['stock_status'] );
    $fgroup = $data['filter_group'];
    $action = $data['action'];
    ?>
    <article
        class="menu-combo-card ph-card <?php echo $is_oos ? 'is-outofstock' : ''; ?>"
        data-ph-id="<?php echo esc_attr( $pid ); ?>"
        data-ph-category="<?php echo esc_attr( $fgroup ); ?>"
        data-ph-name="<?php echo esc_attr( mb_strtolower( $data['name'] . ' ' . $data['desc'], 'UTF-8' ) ); ?>"
        data-ph-popular="<?php echo $data['is_popular'] ? '1' : '0'; ?>"
        data-ph-veggie="<?php echo $data['is_veggie'] ? '1' : '0'; ?>"
        data-inline-kind="fixed"
        data-base-price="<?php echo esc_attr( number_format( $data['price'], 2, '.', '' ) ); ?>"
        data-extra-price="0"
        data-inline-tier="0"
        <?php if ( ! $is_oos ) : ?>
            onclick="window.phOpenCardDetail && window.phOpenCardDetail(<?php echo esc_attr( $pid ); ?>, this)"
        <?php endif; ?>
    >
        <div class="menu-combo-media">
            <?php if ( ! empty( $data['badge'] ) ) : ?>
                <span class="prod-tag <?php echo $data['is_popular'] ? 'is-accent' : ''; ?>">
                    <?php echo esc_html( $data['badge'] ); ?>
                </span>
            <?php endif; ?>
            <img src="<?php echo esc_url( $data['image'] ); ?>" alt="<?php echo esc_attr( $data['name'] ); ?>" loading="lazy" />
        </div>

        <div class="menu-combo-body">
            <div>
                <div class="menu-combo-kicker"><?php echo ( 'side' === $action ) ? 'BOX À PARTAGER' : 'FORMULE COMPLÈTE'; ?></div>
                <h3 class="prod-title"><?php echo esc_html( $data['name'] ); ?></h3>
                <p class="prod-desc"><?php echo esc_html( $data['desc'] ); ?></p>
            </div>

            <div class="prod-footer">
                <span class="prod-price" data-price-id="<?php echo esc_attr( $pid ); ?>">
                    <?php echo esc_html( number_format( $data['price'], 2, ',', ' ' ) ); ?> &euro;
                </span>

                <div class="menu-combo-actions">
                    <?php if ( $is_oos ) : ?>
                        <button type="button" class="static-chip" disabled onclick="event.stopPropagation()">Épuisé</button>
                    <?php else : ?>
                        <button
                            type="button"
                            class="menu-combo-cta"
                            onclick="event.stopPropagation(); window.phOpenCardDetail && window.phOpenCardDetail(<?php echo esc_attr( $pid ); ?>, this)"
                        >Choisir</button>
                        <button
                            type="button"
                            class="add-circle-btn"
                            onclick="event.stopPropagation(); window.phQuickAddFromCard && window.phQuickAddFromCard(this, <?php echo esc_attr( $pid ); ?>)"
                            aria-label="Ajouter <?php echo esc_attr( $data['name'] ); ?>"
                        >
                            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                <line x1="12" y1="5" x2="12" y2="19"></line>
                                <line x1="5" y1="12" x2="19" y2="12"></line>
                            </svg>
                        </button>
                    <?php endif; ?>
                </div>
            </div>
        </div>
    </article>
    <?php
}

/**
 * Carte Produit Startup Food-Tech 2026 avec Sélecteurs de Variantes Inline et Bouton Tactile +.
 */
function ph_sf_render_product_card( $product ) {
    if ( ! $product || ! is_object( $product ) ) {
        return;
    }
    $data         = ph_sf_serialize_product( $product );
    $pid          = (int) $data['id'];
    $is_oos       = ( 'outofstock' === $data['stock_status'] );
    $action       = $data['action'];
    $fgroup       = $data['filter_group'];
    $default_base = $data['default_base'] ?? 'Tomate';
    $low_name     = mb_strtolower( $data['name'], 'UTF-8' );
    $is_compact   = in_array( $fgroup, array( 'boissons', 'desserts' ), true );

    // Détermine le type de sélecteur inline affiché directement sur la carte
    $inline_kind = 'fixed';
    $opt_a       = '';
    $opt_b       = '';
    $extra_b     = 0.0;

    if ( 'burger' === $action ) {
        $inline_kind = 'burger';
        $opt_a       = 'Seul';
        $opt_b       = 'Menu';
        $extra_b     = 3.50;
    } elseif ( 'pizza' === $action ) {
        $inline_kind = 'pizza';
        $opt_a       = 'M 31cm';
        $opt_b       = 'L 36cm';
        $extra_b     = 3.00;
    } elseif ( 'sides-entrees' === $fgroup || 'sides-tapas' === $fgroup ) {
        if ( false !== strpos( $low_name, 'tenders' ) ) {
            $inline_kind = 'portion';
            $opt_a       = '5 pcs';
            $opt_b       = '8 pcs';
            $extra_b     = 3.00;
        } elseif ( false !== strpos( $low_name, 'stick' ) || false !== strpos( $low_name, 'ring' ) ) {
            $inline_kind = 'portion';
            $opt_a       = '6 pcs';
            $opt_b       = '9 pcs';
            $extra_b     = 2.50;
        } else {
            $inline_kind = 'portion';
            $opt_a       = 'Normale';
            $opt_b       = 'Grande';
            $extra_b     = 1.50;
        }
    }
    $moods = array();
    if ( $data['is_popular'] ) $moods[] = 'bestseller';
    if ( $data['is_veggie'] ) $moods[] = 'veggie';
    if ( false !== strpos( $low_name . ' ' . mb_strtolower( $data['desc'], 'UTF-8' ), 'fromag' ) || false !== strpos( $low_name, 'cheddar' ) || false !== strpos( $low_name, 'mozza' ) || false !== strpos( $low_name, 'chèvre' ) || false !== strpos( $low_name, 'burrata' ) ) {
        $moods[] = 'cheesy';
    }
    if ( false !== strpos( $low_name . ' ' . mb_strtolower( $data['desc'], 'UTF-8' ), 'épic' ) || false !== strpos( $low_name, 'merguez' ) || false !== strpos( $low_name, 'oriental' ) || false !== strpos( $low_name, 'spicy' ) || false !== strpos( $low_name, 'samoura' ) ) {
        $moods[] = 'spicy';
    }
    if ( 'menus-box' === $fgroup || 'formula' === $action || 'side' === $action || (float) $data['price'] <= 9.0 ) {
        $moods[] = 'deals';
    }
    $is_complex = ( 'formula' === $action || 'side' === $action );
    ?>
    <article
        class="prod-card ph-card <?php echo $is_compact ? 'is-compact' : ''; ?> <?php echo $is_oos ? 'is-outofstock' : ''; ?>"
        data-ph-id="<?php echo esc_attr( $pid ); ?>"
        data-ph-category="<?php echo esc_attr( $fgroup ); ?>"
        data-ph-name="<?php echo esc_attr( mb_strtolower( $data['name'] . ' ' . $data['desc'], 'UTF-8' ) ); ?>"
        data-ph-popular="<?php echo $data['is_popular'] ? '1' : '0'; ?>"
        data-ph-veggie="<?php echo $data['is_veggie'] ? '1' : '0'; ?>"
        data-ph-moods="<?php echo esc_attr( implode( ',', array_unique( $moods ) ) ); ?>"
        data-ph-complex="<?php echo $is_complex ? '1' : '0'; ?>"
        data-inline-kind="<?php echo esc_attr( $inline_kind ); ?>"
        data-base-price="<?php echo esc_attr( number_format( $data['price'], 2, '.', '' ) ); ?>"
        data-extra-price="<?php echo esc_attr( number_format( $extra_b, 2, '.', '' ) ); ?>"
        data-opt-a="<?php echo esc_attr( $opt_a ); ?>"
        data-opt-b="<?php echo esc_attr( $opt_b ); ?>"
        data-inline-tier="0"
        data-inline-base="<?php echo esc_attr( $default_base ); ?>"
    >
        <div
            class="prod-media ph-card-media"
            <?php if ( ! $is_oos ) : ?>
                onclick="window.phOpenCardDetail && window.phOpenCardDetail(<?php echo esc_attr( $pid ); ?>, this)"
            <?php endif; ?>
        >
            <?php if ( ! empty( $data['badge'] ) ) : ?>
                <span class="prod-tag <?php echo $data['is_popular'] ? 'is-accent' : ''; ?>">
                    <?php echo esc_html( $data['badge'] ); ?>
                </span>
            <?php endif; ?>
            <span class="v8-in-cart-badge" aria-live="polite"></span>

            <img src="<?php echo esc_url( $data['image'] ); ?>" alt="<?php echo esc_attr( $data['name'] ); ?>" loading="lazy" />
        </div>

        <div class="prod-body">
            <h3
                class="prod-title"
                <?php if ( ! $is_oos ) : ?>
                    onclick="window.phOpenCardDetail && window.phOpenCardDetail(<?php echo esc_attr( $pid ); ?>, this)"
                <?php endif; ?>
            >
                <?php echo esc_html( $data['name'] ); ?>
            </h3>

            <?php if ( '' !== trim( (string) $data['desc'] ) ) : ?>
                <p class="prod-desc"><?php echo esc_html( $data['desc'] ); ?></p>
            <?php endif; ?>

            <?php if ( ! empty( $data['allergen_labels'] ) && is_array( $data['allergen_labels'] ) ) : ?>
                <div class="prod-allergens" aria-label="Allergènes">
                    <?php foreach ( array_slice( $data['allergen_labels'], 0, 3 ) as $al_lbl ) : ?>
                        <span class="prod-allergen-pill"><?php echo esc_html( $al_lbl ); ?></span>
                    <?php endforeach; ?>
                </div>
            <?php endif; ?>

            <?php if ( 'pizza' === $inline_kind ) : ?>
                <div class="inline-variants" onclick="event.stopPropagation()">
                    <div class="seg-group" role="group" aria-label="Taille Pizza">
                        <button type="button" class="seg-opt is-selected" data-role="tier" data-val="0" onclick="window.phSetInlineCardTier(<?php echo esc_attr( $pid ); ?>, 0)"><?php echo esc_html( $opt_a ); ?></button>
                        <button type="button" class="seg-opt" data-role="tier" data-val="1" onclick="window.phSetInlineCardTier(<?php echo esc_attr( $pid ); ?>, 1)"><?php echo esc_html( $opt_b ); ?></button>
                    </div>
                    <div class="seg-group" role="group" aria-label="Base Pizza">
                        <button type="button" class="seg-opt <?php echo 'Tomate' === $default_base ? 'is-selected' : ''; ?>" data-role="base" data-val="Tomate" onclick="window.phSetInlineCardBase(<?php echo esc_attr( $pid ); ?>, 'Tomate')">Tomate</button>
                        <button type="button" class="seg-opt <?php echo 'Crème' === $default_base ? 'is-selected' : ''; ?>" data-role="base" data-val="Crème" onclick="window.phSetInlineCardBase(<?php echo esc_attr( $pid ); ?>, 'Crème')">Crème</button>
                    </div>
                </div>
            <?php elseif ( 'burger' === $inline_kind || 'portion' === $inline_kind ) : ?>
                <div class="inline-variants" onclick="event.stopPropagation()">
                    <div class="seg-group" role="group" aria-label="Format">
                        <button type="button" class="seg-opt is-selected" data-role="tier" data-val="0" onclick="window.phSetInlineCardTier(<?php echo esc_attr( $pid ); ?>, 0)"><?php echo esc_html( $opt_a ); ?></button>
                        <button type="button" class="seg-opt" data-role="tier" data-val="1" onclick="window.phSetInlineCardTier(<?php echo esc_attr( $pid ); ?>, 1)"><?php echo esc_html( $opt_b ); ?></button>
                    </div>
                </div>
            <?php endif; ?>

            <div class="prod-footer">
                <span class="prod-price" data-price-id="<?php echo esc_attr( $pid ); ?>">
                    <?php echo esc_html( number_format( $data['price'], 2, ',', ' ' ) ); ?> &euro;
                </span>

                <?php if ( $is_oos ) : ?>
                    <button type="button" class="static-chip" disabled onclick="event.stopPropagation()">Épuisé</button>
                <?php else : ?>
                    <button
                        type="button"
                        class="v8-card-add-btn"
                        onclick="event.stopPropagation(); window.phQuickAddFromCard && window.phQuickAddFromCard(this, <?php echo esc_attr( $pid ); ?>)"
                        aria-label="<?php echo $is_complex ? 'Composer ' : 'Ajouter '; ?><?php echo esc_attr( $data['name'] ); ?>"
                    >
                        <span><?php echo $is_complex ? 'COMPOSER' : '+ AJOUTER'; ?></span>
                    </button>
                    <div class="v8-card-stepper" onclick="event.stopPropagation()" aria-label="Quantité dans le panier">
                        <button type="button" class="v8-step-btn" onclick="window.phV8CardDelta && window.phV8CardDelta(<?php echo esc_attr( $pid ); ?>, -1)" aria-label="Retirer un article">&minus;</button>
                        <span class="v8-step-qty">1</span>
                        <button type="button" class="v8-step-btn" onclick="window.phV8CardDelta && window.phV8CardDelta(<?php echo esc_attr( $pid ); ?>, 1)" aria-label="Ajouter un article">+</button>
                    </div>
                <?php endif; ?>
            </div>
        </div>
    </article>
    <?php
}

/**
 * Auto-updater natif 1-clic du thème Pizza Hub Storefront via updates.json.
 */
add_filter( 'pre_set_site_transient_update_themes', 'ph_sf_check_theme_update' );
function ph_sf_check_theme_update( $transient ) {
    if ( empty( $transient->checked ) || ! is_object( $transient ) ) {
        return $transient;
    }

    $cache_key = 'pizza_hub_updates_manifest_v1';
    $manifest  = get_transient( $cache_key );
    if ( ! is_array( $manifest ) ) {
        $hardware = get_option( 'pizza_hub_hardware', array() );
        $node_url = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
        $parsed_n = wp_parse_url( $node_url );
        $host_n   = strtolower( (string) ( $parsed_n['host'] ?? '' ) );
        $scheme_n = strtolower( (string) ( $parsed_n['scheme'] ?? '' ) );
        if ( 'https' !== $scheme_n || ( 'nodecore.dev' !== $host_n && '.nodecore.dev' !== substr( $host_n, -13 ) ) ) {
            $node_url = 'https://pizza.nodecore.dev';
        }
        $res = wp_remote_get( $node_url . '/downloads/updates.json', array(
            'timeout'   => 8,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
            'headers'   => array( 'Accept' => 'application/json' ),
        ) );
        if ( ! is_wp_error( $res ) && 200 === (int) wp_remote_retrieve_response_code( $res ) ) {
            $decoded = json_decode( wp_remote_retrieve_body( $res ), true );
            if ( is_array( $decoded ) ) {
                $manifest = $decoded;
                set_transient( $cache_key, $manifest, 6 * HOUR_IN_SECONDS );
            }
        }
    }

    $info = is_array( $manifest['pizza-hub-storefront'] ?? null ) ? $manifest['pizza-hub-storefront'] : null;
    if ( ! $info || empty( $info['version'] ) || empty( $info['download_url'] ) ) {
        return $transient;
    }

    $slug        = 'pizza-hub-storefront';
    $theme_obj   = wp_get_theme( $slug );
    $current_ver = $theme_obj->exists() ? (string) $theme_obj->get( 'Version' ) : (string) ( $transient->checked[ $slug ] ?? '0.0.0' );

    if ( version_compare( (string) $info['version'], $current_ver, '>' ) ) {
        $pkg_url = (string) $info['download_url'];
        $p_url   = wp_parse_url( $pkg_url );
        $p_host  = strtolower( (string) ( $p_url['host'] ?? '' ) );
        $p_sch   = strtolower( (string) ( $p_url['scheme'] ?? '' ) );
        $p_hash  = (string) ( $info['sha256'] ?? '' );
        if ( 'https' !== $p_sch || ( 'nodecore.dev' !== $p_host && '.nodecore.dev' !== substr( $p_host, -13 ) ) || ! preg_match( '/^[a-f0-9]{64}$/i', $p_hash ) ) {
            return $transient;
        }
        if ( function_exists( 'pizza_hub_record_package_hash' ) ) {
            pizza_hub_record_package_hash( $pkg_url, $p_hash );
        }
        $transient->response[ $slug ] = array(
            'theme'       => $slug,
            'new_version' => (string) $info['version'],
            'url'         => 'https://pizza.nodecore.dev/',
            'package'     => $pkg_url,
        );
    } else {
        unset( $transient->response[ $slug ] );
    }

    return $transient;
}

add_action( 'wp_head', 'ph_sf_inject_default_favicon', 5 );
function ph_sf_inject_default_favicon() {
    if ( function_exists( 'has_site_icon' ) && has_site_icon() ) {
        return;
    }
    $base = trailingslashit( get_template_directory_uri() ) . 'assets/';
    echo '<link rel="icon" type="image/svg+xml" href="' . esc_url( $base . 'favicon.svg' ) . '">' . "\n";
    echo '<link rel="icon" type="image/x-icon" href="' . esc_url( $base . 'favicon.ico' ) . '">' . "\n";
    echo '<link rel="apple-touch-icon" sizes="180x180" href="' . esc_url( $base . 'apple-touch-icon.png' ) . '">' . "\n";
}


/**
 * SEO Local, OpenGraph & Schema.org Restaurant + Menu (actif sur les 10 thèmes).
 */
add_action( 'wp_head', 'ph_sf_inject_local_seo_and_schema', 6 );
function ph_sf_inject_local_seo_and_schema() {
    if ( is_admin() ) {
        return;
    }
    $branding   = function_exists( 'ph_sf_get_branding' ) ? ph_sf_get_branding() : array();
    $brand_name = function_exists( 'ph_sf_get_brand_display_name' ) ? ph_sf_get_brand_display_name( $branding ) : ( get_bloginfo( 'name' ) ?: 'Mon Restaurant' );
    $desc       = ! empty( $branding['hero_subheadline'] ) ? wp_strip_all_tags( (string) $branding['hero_subheadline'] ) : ( get_bloginfo( 'description' ) ?: ( $brand_name . ' — Commande en ligne directe sur place, à emporter et en livraison.' ) );
    $home_u     = home_url( '/' );
    $order_u    = function_exists( 'ph_sf_url' ) ? ph_sf_url( '/commander/' ) : home_url( '/commander/' );
    $req_path   = trim( (string) wp_parse_url( $_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH ), '/' );
    $canon_u    = $req_path ? home_url( '/' . $req_path . '/' ) : $home_u;
    $og_img     = ! empty( $branding['hero_image_url'] ) ? $branding['hero_image_url'] : ( ! empty( $branding['logo_url'] ) ? $branding['logo_url'] : ( trailingslashit( get_template_directory_uri() ) . 'assets/apple-touch-icon.png' ) );
    $address    = trim( (string) ( $branding['address'] ?? '' ) );
    $phone      = trim( (string) ( $branding['phone'] ?? '' ) );
    $hours      = trim( (string) ( $branding['hours'] ?? '' ) );

    echo '<meta name="description" content="' . esc_attr( $desc ) . '">' . "\n";
    if ( ! has_action( 'wp_head', 'rel_canonical' ) || in_array( $req_path, array( 'commander', 'la-carte', 'suivi-commande', 'suivi' ), true ) ) {
        echo '<link rel="canonical" href="' . esc_url( $canon_u ) . '">' . "\n";
    }
    echo '<meta property="og:type" content="website">' . "\n";
    echo '<meta property="og:locale" content="fr_FR">' . "\n";
    echo '<meta property="og:site_name" content="' . esc_attr( $brand_name ) . '">' . "\n";
    echo '<meta property="og:title" content="' . esc_attr( $brand_name ) . '">' . "\n";
    echo '<meta property="og:description" content="' . esc_attr( $desc ) . '">' . "\n";
    echo '<meta property="og:url" content="' . esc_url( $canon_u ) . '">' . "\n";
    echo '<meta property="og:image" content="' . esc_url( $og_img ) . '">' . "\n";
    echo '<meta name="twitter:card" content="summary_large_image">' . "\n";

    $schema = array(
        '@context'        => 'https://schema.org',
        '@type'           => 'Restaurant',
        'name'            => $brand_name,
        'description'     => $desc,
        'url'             => $home_u,
        'image'           => $og_img,
        'hasMenu'         => $order_u,
        'acceptsReservations' => 'False',
        'potentialAction' => array(
            '@type'  => 'OrderAction',
            'target' => array(
                '@type'       => 'EntryPoint',
                'urlTemplate' => $order_u,
            ),
        ),
    );
    if ( '' !== $phone ) {
        $schema['telephone'] = $phone;
    }
    if ( '' !== $address ) {
        $schema['address'] = array(
            '@type'         => 'PostalAddress',
            'streetAddress' => $address,
            'addressCountry'=> 'FR',
        );
    }
    if ( '' !== $hours ) {
        $schema['openingHours'] = $hours;
    }
    echo '<script type="application/ld+json">' . wp_json_encode( $schema, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . '</script>' . "\n";
}

/**
 * Fichier /llms.txt marque blanche pour moteurs de recherche IA (AI-SEO / GEO).
 */
add_action( 'template_redirect', 'ph_sf_serve_restaurant_llms_txt', 1 );
function ph_sf_serve_restaurant_llms_txt() {
    $req_path = trim( (string) wp_parse_url( $_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH ), '/' );
    if ( 'llms.txt' !== $req_path ) {
        return;
    }
    $branding   = function_exists( 'ph_sf_get_branding' ) ? ph_sf_get_branding() : array();
    $brand_name = function_exists( 'ph_sf_get_brand_display_name' ) ? ph_sf_get_brand_display_name( $branding ) : ( get_bloginfo( 'name' ) ?: 'Mon Restaurant' );
    $address    = trim( (string) ( $branding['address'] ?? '' ) );
    $phone      = trim( (string) ( $branding['phone'] ?? '' ) );
    $hours      = trim( (string) ( $branding['hours'] ?? '' ) );
    $order_u    = function_exists( 'ph_sf_url' ) ? ph_sf_url( '/commander/' ) : home_url( '/commander/' );
    $track_u    = function_exists( 'ph_sf_url' ) ? ph_sf_url( '/suivi-commande/' ) : home_url( '/suivi-commande/' );

    status_header( 200 );
    header( 'Content-Type: text/plain; charset=utf-8' );
    echo '# ' . $brand_name . "\n\n";
    echo '> Commande en ligne directe sans intermédiaire sur place, à emporter et en livraison.' . "\n\n";
    if ( '' !== $address ) echo '- Adresse : ' . $address . "\n";
    if ( '' !== $phone )   echo '- Téléphone : ' . $phone . "\n";
    if ( '' !== $hours )   echo '- Horaires : ' . $hours . "\n";
    echo '- Commander en ligne : ' . $order_u . "\n";
    echo '- Suivre une commande : ' . $track_u . "\n";
    exit;
}

/**
 * Mise en route automatique à l'activation du thème : crée /commander/ et /suivi-commande/ si absentes.
 */
add_action( 'after_switch_theme', 'ph_sf_auto_setup_on_activation' );
function ph_sf_auto_setup_on_activation() {
    $pages = array(
        array( 'slug' => 'commander', 'title' => 'Commander' ),
        array( 'slug' => 'suivi-commande', 'title' => 'Suivi de commande' ),
    );
    foreach ( $pages as $p ) {
        if ( ! get_page_by_path( $p['slug'] ) ) {
            wp_insert_post( array(
                'post_title'   => $p['title'],
                'post_name'    => $p['slug'],
                'post_content' => '<!-- Page gérée automatiquement par Pizza Hub Storefront -->',
                'post_status'  => 'publish',
                'post_type'    => 'page',
            ) );
        }
    }
    flush_rewrite_rules();
}

/**
 * Barre d'édition rapide flottante réservée à l'administrateur connecté sur la vitrine.
 */
add_action( 'wp_footer', 'ph_sf_render_admin_quick_bar', 99 );
function ph_sf_render_admin_quick_bar() {
    if ( is_admin() || is_customize_preview() || ! current_user_can( 'manage_options' ) || isset( $_GET['ph_preview_skin'] ) ) {
        return;
    }
    $url_site = admin_url( 'admin.php?page=pizza-hub-os&tab=whitelabel' );
    $url_menu = admin_url( 'admin.php?page=pizza-hub-os&tab=menu_editor' );
    $url_dash = admin_url( 'admin.php?page=pizza-hub-os&tab=dashboard' );
    $has_prod = function_exists( 'wc_get_products' ) ? count( wc_get_products( array( 'status' => 'publish', 'limit' => 1, 'return' => 'ids' ) ) ) > 0 : true;
    ?>
    <?php if ( ! $has_prod ) : ?>
        <div style="position:fixed;right:16px;bottom:16px;z-index:99990;max-width:340px;padding:16px 18px;border-radius:14px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.14);box-shadow:0 16px 36px rgba(0,0,0,0.16);font-family:'Plus Jakarta Sans',-apple-system,sans-serif;color:#1C1917;">
            <strong style="display:block;font-size:14px;margin-bottom:4px;">Votre site vitrine est prêt</strong>
            <p style="margin:0 0 12px;font-size:12.5px;color:#57534E;line-height:1.45;">Votre carte ne contient encore aucun plat. Ajoutez vos premiers produits ou chargez un pack métier prêt à l'emploi en 30 secondes.</p>
            <a href="<?php echo esc_url( $url_menu ); ?>" style="display:inline-block;padding:8px 14px;border-radius:9px;background:#1C1917;color:#FFFFFF;font-size:12.5px;font-weight:600;text-decoration:none;">Créer ma carte maintenant</a>
        </div>
    <?php endif; ?>
    <div id="ph-sf-admin-dock" style="position:fixed;left:16px;bottom:16px;z-index:99990;display:flex;align-items:center;gap:6px;padding:7px 10px;border-radius:12px;background:rgba(28,25,23,0.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.14);box-shadow:0 12px 30px rgba(0,0,0,0.22);font-family:'Plus Jakarta Sans',-apple-system,sans-serif;font-size:12px;color:#FFFFFF;">
        <a href="<?php echo esc_url( $url_site ); ?>" style="color:#FFFFFF;text-decoration:none;font-weight:600;padding:5px 9px;border-radius:8px;background:rgba(255,255,255,0.12);">Modifier ce site</a>
        <a href="<?php echo esc_url( $url_menu ); ?>" style="color:#E7E5E4;text-decoration:none;font-weight:600;padding:5px 8px;border-radius:8px;">Prix &amp; stocks</a>
        <a href="<?php echo esc_url( $url_dash ); ?>" style="color:#E7E5E4;text-decoration:none;font-weight:600;padding:5px 8px;border-radius:8px;">Tableau de bord</a>
        <button type="button" onclick="document.getElementById('ph-sf-admin-dock').style.display='none';" style="background:transparent;border:none;color:#A8A29E;cursor:pointer;padding:4px 6px;font-size:14px;line-height:1;" aria-label="Masquer la barre">&times;</button>
    </div>
    <?php
}

/**
 * Intégration native du Personnalisateur WordPress (Apparence > Personnaliser) synchronisée avec pizza_hub_branding.
 */
add_action( 'customize_register', 'ph_sf_register_customizer' );
function ph_sf_register_customizer( $wp_customize ) {
    $wp_customize->add_section( 'ph_sf_restaurant_section', array(
        'title'       => 'Mon Restaurant (Pizza Hub)',
        'priority'    => 10,
        'description' => 'Modifiez le nom, la couleur et les coordonnées de votre restaurant en direct. Pour choisir parmi les 10 ambiances complètes, ouvrez Pizza Hub > Mon Site Web.',
    ) );

    $text_fields = array(
        'brand_name'    => 'Nom du restaurant',
        'tagline'       => 'Courte phrase sous le nom',
        'hero_headline' => 'Grand titre d\'accueil',
        'address'       => 'Adresse',
        'hours'         => 'Horaires d\'ouverture',
        'phone'         => 'Téléphone',
    );
    foreach ( $text_fields as $key => $label ) {
        $setting_id = 'pizza_hub_branding[' . $key . ']';
        $wp_customize->add_setting( $setting_id, array(
            'type'              => 'option',
            'capability'        => 'manage_options',
            'sanitize_callback' => 'sanitize_text_field',
        ) );
        $wp_customize->add_control( $setting_id, array(
            'label'   => $label,
            'section' => 'ph_sf_restaurant_section',
            'type'    => 'text',
        ) );
    }

    $wp_customize->add_setting( 'pizza_hub_branding[primary_color_override]', array(
        'type'              => 'option',
        'capability'        => 'manage_options',
        'sanitize_callback' => 'sanitize_hex_color',
    ) );
    $wp_customize->add_control( new WP_Customize_Color_Control( $wp_customize, 'pizza_hub_branding[primary_color_override]', array(
        'label'   => 'Couleur principale du site',
        'section' => 'ph_sf_restaurant_section',
    ) ) );
}
