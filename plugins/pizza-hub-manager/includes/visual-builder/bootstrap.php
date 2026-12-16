<?php
/**
 * Pizza Hub OS — Visual Builder : Bootstrap (WP Admin Bar, Mode Preview & Shell Plein Écran).
 *
 * 100 % Additif : aucun menu ni réglage existant n'est déplacé ou supprimé.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

require_once __DIR__ . '/state-store.php';
require_once __DIR__ . '/block-registry.php';
require_once __DIR__ . '/block-renderer.php';
require_once __DIR__ . '/rest-api.php';
require_once __DIR__ . '/editor-shell.php';

/**
 * 1. Bouton dédié dans la barre d'administration WordPress (WP Admin Bar).
 */
add_action( 'admin_bar_menu', 'pizza_hub_vb_add_admin_bar_button', 999 );
function pizza_hub_vb_add_admin_bar_button( $wp_admin_bar ) {
    if ( ! current_user_can( 'manage_options' ) || ! is_object( $wp_admin_bar ) ) {
        return;
    }
    $page_key = 'front';
    if ( ! is_admin() ) {
        if ( is_front_page() || is_home() ) {
            $page_key = 'front';
        } elseif ( is_page() ) {
            $page_key = pizza_hub_vb_normalize_page_key( get_queried_object_id() );
        }
    }
    $builder_url = add_query_arg( array(
        'ph_visual_builder' => '1',
        'ph_page'           => $page_key,
    ), home_url( '/' ) );

    $icon = '<span style="display:inline-flex;align-items:center;gap:6px;vertical-align:middle;">'
        . '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><rect x="3" y="3" width="18" height="18" rx="3"></rect><line x1="9" y1="3" x2="9" y2="21"></line><line x1="9" y1="12" x2="21" y2="12"></line></svg>'
        . '<span>Éditeur Visuel</span></span>';

    $wp_admin_bar->add_node( array(
        'id'    => 'pizza-hub-visual-builder',
        'title' => $icon,
        'href'  => $builder_url,
        'meta'  => array(
            'class' => 'ph-ab-visual-builder-btn',
            'title' => 'Ouvrir l\'Éditeur Visuel complet Pizza Hub OS (en direct)',
        ),
    ) );
}

add_action( 'wp_head', 'pizza_hub_vb_admin_bar_css', 99 );
add_action( 'admin_head', 'pizza_hub_vb_admin_bar_css', 99 );
function pizza_hub_vb_admin_bar_css() {
    if ( ! is_admin_bar_showing() || ! current_user_can( 'manage_options' ) ) {
        return;
    }
    echo '<style>#wpadminbar #wp-admin-bar-pizza-hub-visual-builder > a.ab-item{background:#FFFFFF !important;color:#141416 !important;font-weight:700 !important;border-radius:6px;margin:4px 6px !important;height:24px !important;line-height:24px !important;padding:0 11px !important;}#wpadminbar #wp-admin-bar-pizza-hub-visual-builder > a.ab-item:hover{background:#F4F4F5 !important;color:#000000 !important;}</style>';
}

/**
 * 2. Intercepte `?ph_visual_builder=1` et sert l'interface plein écran de l'Éditeur Visuel.
 */
add_action( 'template_redirect', 'pizza_hub_vb_maybe_render_editor_shell', 1 );
function pizza_hub_vb_maybe_render_editor_shell() {
    if ( empty( $_GET['ph_visual_builder'] ) ) {
        return;
    }
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_safe_redirect( wp_login_url( home_url( add_query_arg( array() ) ) ) );
        exit;
    }
    pizza_hub_vb_render_editor_shell();
    exit;
}

/**
 * 3. En mode prévisualisation dans l'iframe (`?ph_vb_preview=1`), masque l'Admin Bar
 *    et injecte le pont `postMessage` + classes d'interaction directe sur le canvas.
 */
add_action( 'after_setup_theme', function() {
    if ( pizza_hub_vb_is_preview_request() ) {
        show_admin_bar( false );
    }
}, 20 );

add_filter( 'body_class', function( $classes ) {
    if ( pizza_hub_vb_is_preview_request() ) {
        $classes[] = 'ph-vb-preview-mode';
    }
    return $classes;
} );

/**
 * 4. Charge `vb-blocks.css` sur le front-end + le bridge JS uniquement en mode preview.
 */
add_action( 'wp_enqueue_scripts', 'pizza_hub_vb_enqueue_frontend_assets', 25 );
function pizza_hub_vb_enqueue_frontend_assets() {
    $base_url = plugins_url( 'assets/visual-builder/', dirname( __DIR__ ) );
    $base_dir = dirname( __DIR__, 2 ) . '/assets/visual-builder/';

    if ( file_exists( $base_dir . 'vb-blocks.css' ) ) {
        wp_enqueue_style(
            'pizza-hub-vb-blocks',
            $base_url . 'vb-blocks.css',
            array(),
            (string) filemtime( $base_dir . 'vb-blocks.css' )
        );
    }

    // Chargement dynamique Google Fonts pour toutes les polices choisies (site + blocs)
    $mod_cfg = function_exists( 'pizza_hub_get_modular_config' ) ? pizza_hub_get_modular_config() : array();
    $site_ov = pizza_hub_vb_get_runtime_site_overrides();
    $fonts_needed = array();
    $f_disp = (string) ( $site_ov['fontDisplay'] ?? ( $mod_cfg['design']['fontDisplay'] ?? '' ) );
    $f_body = (string) ( $site_ov['fontBody'] ?? ( $mod_cfg['design']['fontBody'] ?? '' ) );
    if ( '' !== $f_disp ) $fonts_needed[ $f_disp ] = true;
    if ( '' !== $f_body ) $fonts_needed[ $f_body ] = true;
    $cur_key = ( is_front_page() || is_home() ) ? 'front' : ( is_page() ? (string) get_queried_object_id() : '' );
    if ( '' !== $cur_key ) {
        $lay = pizza_hub_vb_get_page_layout( $cur_key, pizza_hub_vb_is_preview_request(), false );
        foreach ( (array) ( $lay['blocks'] ?? array() ) as $b ) {
            if ( ! empty( $b['style']['title_font'] ) ) {
                $fonts_needed[ (string) $b['style']['title_font'] ] = true;
            }
        }
    }
    if ( ! empty( $fonts_needed ) ) {
        $fams = array();
        foreach ( array_keys( $fonts_needed ) as $fn ) {
            $safe = preg_replace( '/[^A-Za-z0-9 ]/', '', $fn );
            if ( '' !== $safe ) {
                $fams[] = 'family=' . rawurlencode( $safe ) . ':wght@400;500;600;700;800';
            }
        }
        if ( ! empty( $fams ) ) {
            wp_enqueue_style( 'pizza-hub-vb-gfonts', 'https://fonts.googleapis.com/css2?' . implode( '&', $fams ) . '&display=swap', array(), null );
        }
    }

    // Styles globaux additifs (typographie granulaire, conteneur, rayons, ombres, header, footer, custom CSS)
    $g   = pizza_hub_vb_get_runtime_globals();
    $tp  = $g['typography'] ?? array();
    $st  = $g['style'] ?? array();
    $hd  = $g['header'] ?? array();
    $ft  = $g['footer'] ?? array();
    $css = '';

    if ( '' !== (string) ( $st['container_max'] ?? '' ) ) {
        $css .= '.v8-container,.ph-container{max-width:' . intval( $st['container_max'] ) . 'px !important;}';
    }
    if ( '' !== (string) ( $st['card_radius'] ?? '' ) ) {
        $css .= 'html,body{--ph-radius-card:' . intval( $st['card_radius'] ) . 'px !important;}';
    }
    if ( '' !== (string) ( $st['btn_radius'] ?? '' ) ) {
        $css .= 'html,body{--ph-radius-btn:' . intval( $st['btn_radius'] ) . 'px !important;}';
    }
    if ( 'none' === ( $st['card_shadow'] ?? 'auto' ) ) {
        $css .= 'html,body{--ph-shadow-card:none !important;}';
    } elseif ( 'soft' === ( $st['card_shadow'] ?? 'auto' ) ) {
        $css .= 'html,body{--ph-shadow-card:0 4px 16px rgba(15,23,42,0.07) !important;}';
    } elseif ( 'strong' === ( $st['card_shadow'] ?? 'auto' ) ) {
        $css .= 'html,body{--ph-shadow-card:0 12px 32px rgba(15,23,42,0.16) !important;}';
    }

    // Typographie granulaire (tailles H1/H2/H3/Body/Btn, casse, interligne, tracking)
    if ( '' !== (string) ( $tp['h1_size'] ?? '' ) ) {
        $css .= '.v8-hero-title{font-size:clamp(28px,5vw,' . intval( $tp['h1_size'] ) . 'px) !important;}';
    }
    if ( '' !== (string) ( $tp['h2_size'] ?? '' ) ) {
        $css .= '.v8-section-title,.ph-vb-promo-title,.ph-vb-cta-title{font-size:' . intval( $tp['h2_size'] ) . 'px !important;}';
    }
    if ( '' !== (string) ( $tp['h3_size'] ?? '' ) ) {
        $css .= '.prod-title,.v8-info-col h3,.v8-footer h3,.v8-card-title,.ph-vb-formula-name,.ph-vb-zone-card h3,.ph-vb-step-card h3,.ph-vb-team-name{font-size:' . intval( $tp['h3_size'] ) . 'px !important;}';
    }
    if ( '' !== (string) ( $tp['body_size'] ?? '' ) ) {
        $css .= 'body{font-size:' . intval( $tp['body_size'] ) . 'px !important;}';
    }
    if ( '' !== (string) ( $tp['btn_size'] ?? '' ) ) {
        $css .= '.v8-btn-cta,.v8-btn-outline,.v8-header-cta-order{font-size:' . intval( $tp['btn_size'] ) . 'px !important;}';
    }
    if ( 'uppercase' === ( $tp['heading_case'] ?? 'auto' ) ) {
        $css .= '.v8-hero-title,.v8-section-title,.ph-vb-promo-title,.ph-vb-cta-title{text-transform:uppercase !important;}';
    } elseif ( 'none' === ( $tp['heading_case'] ?? 'auto' ) ) {
        $css .= '.v8-hero-title,.v8-section-title,.ph-vb-promo-title,.ph-vb-cta-title{text-transform:none !important;}';
    }
    if ( 'tight' === ( $tp['letter_spacing'] ?? 'normal' ) ) {
        $css .= '.v8-hero-title,.v8-section-title{letter-spacing:-0.03em !important;}';
    } elseif ( 'wide' === ( $tp['letter_spacing'] ?? 'normal' ) ) {
        $css .= '.v8-hero-title,.v8-section-title{letter-spacing:0.04em !important;}';
    }
    if ( 'compact' === ( $tp['line_height'] ?? 'normal' ) ) {
        $css .= 'body{line-height:1.4 !important;}';
    } elseif ( 'relaxed' === ( $tp['line_height'] ?? 'normal' ) ) {
        $css .= 'body{line-height:1.75 !important;}';
    }

    // Header & Footer
    if ( '' !== (string) ( $hd['height'] ?? '' ) ) {
        $hh   = intval( $hd['height'] );
        $css .= '#site-header.v8-header,#site-header .v8-header-inner{height:' . $hh . 'px !important;min-height:' . $hh . 'px !important;}';
    }
    if ( '' !== (string) ( $hd['logo_height'] ?? '' ) ) {
        $css .= '#site-header .v8-brand img{height:' . intval( $hd['logo_height'] ) . 'px !important;width:auto !important;}';
    }
    if ( '' !== (string) ( $hd['brand_size'] ?? '' ) ) {
        $css .= '#site-header .v8-brand{font-size:' . intval( $hd['brand_size'] ) . 'px !important;}';
    }
    if ( '' !== (string) ( $hd['nav_size'] ?? '' ) ) {
        $css .= '#site-header .v8-nav a{font-size:' . intval( $hd['nav_size'] ) . 'px !important;}';
    }
    if ( 'soft' === ( $hd['shadow'] ?? 'border' ) ) {
        $css .= '#site-header.v8-header{box-shadow:0 6px 24px rgba(15,23,42,0.08) !important;border-bottom:none !important;}';
    } elseif ( 'glass' === ( $hd['shadow'] ?? 'border' ) ) {
        $css .= '#site-header.v8-header{backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);background:rgba(255,255,255,0.84) !important;}';
    } elseif ( 'none' === ( $hd['shadow'] ?? 'border' ) ) {
        $css .= '#site-header.v8-header{border-bottom:none !important;box-shadow:none !important;}';
    }
    if ( ! empty( $hd['bg_color'] ) ) {
        $css .= '#site-header.v8-header{background:' . sanitize_hex_color( $hd['bg_color'] ) . ' !important;}';
    }
    if ( ! empty( $hd['text_color'] ) ) {
        $hc   = sanitize_hex_color( $hd['text_color'] );
        $css .= '#site-header.v8-header,#site-header.v8-header a,#site-header.v8-header .v8-brand{color:' . $hc . ' !important;}';
    }
    if ( ! empty( $hd['cta_bg'] ) ) {
        $css .= '#site-header .v8-header-cta-order{background:' . sanitize_hex_color( $hd['cta_bg'] ) . ' !important;}';
    }
    if ( ! empty( $hd['cta_text'] ) ) {
        $css .= '#site-header .v8-header-cta-order{color:' . sanitize_hex_color( $hd['cta_text'] ) . ' !important;}';
    }
    if ( isset( $hd['sticky'] ) && ! $hd['sticky'] ) {
        $css .= '#site-header.v8-header{position:relative !important;}';
    }
    if ( ! empty( $ft['bg_color'] ) ) {
        $css .= 'footer.v8-footer{background:' . sanitize_hex_color( $ft['bg_color'] ) . ' !important;}';
    }
    if ( ! empty( $ft['text_color'] ) ) {
        $fc   = sanitize_hex_color( $ft['text_color'] );
        $css .= 'footer.v8-footer,footer.v8-footer a,footer.v8-footer h3{color:' . $fc . ' !important;}';
    }
    if ( ! empty( $st['custom_css'] ) ) {
        $css .= "\n" . $st['custom_css'];
    }
    if ( '' !== $css ) {
        wp_add_inline_style( 'pizza-hub-vb-blocks', $css );
    }

    if ( pizza_hub_vb_is_preview_request() && file_exists( $base_dir . 'vb-preview-bridge.js' ) ) {
        wp_enqueue_script(
            'pizza-hub-vb-bridge',
            $base_url . 'vb-preview-bridge.js',
            array(),
            (string) filemtime( $base_dir . 'vb-preview-bridge.js' ),
            true
        );
    }
}
