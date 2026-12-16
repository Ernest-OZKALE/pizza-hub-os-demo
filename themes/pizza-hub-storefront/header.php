<?php
/**
 * Header Fast-Food v8.0.0 — 100 % Marque Blanche, 10 Thèmes, Menu Mobile Plein Écran
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

$skin         = function_exists( 'ph_sf_get_active_skin_slug' ) ? ph_sf_get_active_skin_slug() : 'american-diner';
$branding     = function_exists( 'ph_sf_get_branding' ) ? ph_sf_get_branding() : array();
$vb_globals   = function_exists( 'pizza_hub_vb_get_runtime_globals' ) ? pizza_hub_vb_get_runtime_globals() : array();
$vb_site_ov   = function_exists( 'pizza_hub_vb_get_runtime_site_overrides' ) ? pizza_hub_vb_get_runtime_site_overrides() : array();
if ( ! empty( $vb_site_ov ) ) {
    if ( ! empty( $vb_site_ov['themeId'] ) ) $skin = ph_sf_normalize_palette_slug( $vb_site_ov['themeId'] );
    if ( ! empty( $vb_site_ov['brandName'] ) ) $branding['brand_name'] = $vb_site_ov['brandName'];
    if ( isset( $vb_site_ov['logoUrl'] ) ) $branding['logo_url'] = $vb_site_ov['logoUrl'];
    if ( isset( $vb_site_ov['showCheckeredRibbon'] ) ) $branding['show_checkered_ribbon'] = $vb_site_ov['showCheckeredRibbon'] ? 1 : 0;
    if ( isset( $vb_site_ov['showFoodPattern'] ) ) $branding['show_food_pattern'] = $vb_site_ov['showFoodPattern'] ? 1 : 0;
}
$brand_name   = function_exists( 'ph_sf_get_brand_display_name' ) ? ph_sf_get_brand_display_name( $branding ) : ( get_bloginfo( 'name' ) ?: 'Mon Restaurant' );
$parts        = preg_split( '/\s+/', $brand_name, 2 );
$brand_w1     = $parts[0] ?? $brand_name;
$brand_w2     = $parts[1] ?? '';
$is_preview   = ! empty( $_GET['palette'] ) || ! empty( $_GET['ph_preview_template'] ) || ! empty( $_GET['theme'] );
$show_ribbon  = isset( $branding['show_checkered_ribbon'] ) ? (int) (bool) $branding['show_checkered_ribbon'] : 1;
$show_pattern = isset( $branding['show_food_pattern'] ) ? (int) (bool) $branding['show_food_pattern'] : 1;

$home_url    = function_exists( 'ph_sf_url' ) ? ph_sf_url( '/' ) : home_url( '/' );
$order_url   = function_exists( 'ph_sf_url' ) ? ph_sf_url( '/commander/' ) : home_url( '/commander/' );
$is_front    = is_front_page() || is_home();
$anchor_base = $is_front ? '' : untrailingslashit( $home_url );
$track_url   = function_exists( 'ph_sf_url' ) ? ph_sf_url( '/suivi-commande/' ) : home_url( '/suivi-commande/' );

$mod_cfg      = function_exists( 'pizza_hub_get_modular_config' ) ? pizza_hub_get_modular_config() : array();
$mod_design   = isset( $mod_cfg['design'] ) && is_array( $mod_cfg['design'] ) ? $mod_cfg['design'] : array();
if ( ! empty( $vb_site_ov ) ) {
    $mod_design = array_merge( $mod_design, $vb_site_ov );
}
$vb_hdr       = isset( $vb_globals['header'] ) && is_array( $vb_globals['header'] ) ? $vb_globals['header'] : array();
$vb_show_logo = ! isset( $vb_hdr['show_logo'] ) || ! empty( $vb_hdr['show_logo'] );
$vb_show_name = ! isset( $vb_hdr['show_brand'] ) || ! empty( $vb_hdr['show_brand'] );
$vb_show_cta  = ! isset( $vb_hdr['show_cta'] ) || ! empty( $vb_hdr['show_cta'] );
$vb_cta_lbl   = ! empty( $vb_hdr['cta_label'] ) ? $vb_hdr['cta_label'] : 'Commander';
$vb_cta_url   = ! empty( $vb_hdr['cta_url'] ) && function_exists( 'pizza_hub_vb_resolve_url' ) ? pizza_hub_vb_resolve_url( $vb_hdr['cta_url'] ) : $order_url;
$vb_show_cart = ! isset( $vb_hdr['show_cart'] ) || ! empty( $vb_hdr['show_cart'] );
$vb_nav_links = isset( $vb_hdr['nav_links'] ) && is_array( $vb_hdr['nav_links'] ) && ! empty( $vb_hdr['nav_links'] ) ? $vb_hdr['nav_links'] : null;
$font_display = trim( (string) ( $mod_design['fontDisplay'] ?? '' ) );
$font_weight  = isset( $mod_design['fontDisplayWeight'] ) ? intval( $mod_design['fontDisplayWeight'] ) : 700;
if ( ! in_array( $font_weight, array( 500, 600, 700, 800, 900 ), true ) ) {
    $font_weight = 700;
}
$font_body    = trim( (string) ( $mod_design['fontBody'] ?? '' ) );
$font_scale   = sanitize_key( (string) ( $mod_design['fontScale'] ?? 'standard' ) );
if ( ! in_array( $font_scale, array( 'compact', 'standard', 'large' ), true ) ) {
    $font_scale = 'standard';
}

$override_css = '--ph-font-display-weight:' . $font_weight . ';';
if ( '' !== $font_display ) {
    $safe_df = preg_replace( '/[^A-Za-z0-9 \-]/', '', $font_display );
    if ( '' !== $safe_df ) {
        $override_css .= "--ph-font-display:'" . $safe_df . "',sans-serif;";
    }
}
if ( '' !== $font_body ) {
    $safe_bf = preg_replace( '/[^A-Za-z0-9 \-]/', '', $font_body );
    if ( '' !== $safe_bf ) {
        $override_css .= "--ph-font-body:'" . $safe_bf . "',sans-serif;";
    }
}
if ( ! $is_preview ) {
    $p_ov = sanitize_hex_color( (string) ( $mod_design['primaryColorOverride'] ?? ( $branding['primary_color_override'] ?? '' ) ) );
    $s_ov = sanitize_hex_color( (string) ( $mod_design['secondaryColorOverride'] ?? ( $branding['secondary_color_override'] ?? '' ) ) );
    $a_ov = sanitize_hex_color( (string) ( $branding['accent_color_override'] ?? '' ) );
    $b_ov = sanitize_hex_color( (string) ( $mod_design['bgColorOverride'] ?? ( $branding['bg_color_override'] ?? '' ) ) );
    if ( $p_ov ) $override_css .= '--ph-primary:' . $p_ov . ';--brand-primary:' . $p_ov . ';';
    if ( $s_ov ) $override_css .= '--ph-secondary:' . $s_ov . ';';
    if ( $a_ov ) $override_css .= '--ph-accent:' . $a_ov . ';';
    if ( $b_ov ) $override_css .= '--ph-bg:' . $b_ov . ';';
}
?>
<!DOCTYPE html>
<html
    <?php language_attributes(); ?>
    data-ph-theme="<?php echo esc_attr( $skin ); ?>"
    data-palette="<?php echo esc_attr( $skin ); ?>"
    data-ph-ribbon="<?php echo esc_attr( $show_ribbon ); ?>"
    data-ph-pattern="<?php echo esc_attr( $show_pattern ); ?>"
    data-ph-font-scale="<?php echo esc_attr( $font_scale ); ?>"
    <?php if ( '' !== $override_css ) : ?>style="<?php echo esc_attr( $override_css ); ?>"<?php endif; ?>
>
<head>
    <meta charset="<?php bloginfo( 'charset' ); ?>" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <?php wp_head(); ?>
</head>
<body <?php body_class( 'ph-theme-' . $skin ); ?> data-ph-theme="<?php echo esc_attr( $skin ); ?>"<?php if ( '' !== $override_css ) : ?> style="<?php echo esc_attr( $override_css ); ?>"<?php endif; ?>>
<?php wp_body_open(); ?>

<?php
$vb_ann = isset( $vb_globals['announcement'] ) && is_array( $vb_globals['announcement'] ) ? $vb_globals['announcement'] : array();
$ann_on = ! empty( $vb_ann['enabled'] );
$ann_bg = ! empty( $vb_ann['bg_color'] ) ? sanitize_hex_color( $vb_ann['bg_color'] ) : '#141416';
$ann_tx = ! empty( $vb_ann['text_color'] ) ? sanitize_hex_color( $vb_ann['text_color'] ) : '#FFFFFF';
$ann_fs = max( 11, min( 18, intval( $vb_ann['font_size'] ?? 13 ) ) );
$ann_url = ! empty( $vb_ann['link_url'] ) && function_exists( 'pizza_hub_vb_resolve_url' ) ? pizza_hub_vb_resolve_url( $vb_ann['link_url'] ) : $order_url;
$vb_hdr_layout = sanitize_key( (string) ( $vb_hdr['layout'] ?? 'standard' ) );
?>
<div id="ph-vb-announcement" style="<?php echo $ann_on ? 'display:flex;' : 'display:none;'; ?>align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;padding:8px 16px;background:<?php echo esc_attr( $ann_bg ); ?>;color:<?php echo esc_attr( $ann_tx ); ?>;font-size:<?php echo esc_attr( (string) $ann_fs ); ?>px;font-weight:700;text-align:center;">
    <span id="ph-vb-ann-text"><?php echo esc_html( $vb_ann['text'] ?? '' ); ?></span>
    <a id="ph-vb-ann-link" href="<?php echo esc_url( $ann_url ); ?>" style="<?php echo ! empty( $vb_ann['link_label'] ) ? '' : 'display:none;'; ?>color:inherit;text-decoration:underline;font-weight:800;"><?php echo esc_html( $vb_ann['link_label'] ?? '' ); ?></a>
</div>

<header class="v8-header ph-vb-hdr-<?php echo esc_attr( $vb_hdr_layout ); ?>" id="site-header">
    <div class="v8-container v8-header-inner">
        <a href="<?php echo esc_url( $home_url ); ?>" class="v8-brand" aria-label="<?php echo esc_attr( $brand_name ); ?>">
            <?php if ( $vb_show_logo && ! empty( $branding['logo_url'] ) && ! $is_preview ) : ?>
                <img src="<?php echo esc_url( $branding['logo_url'] ); ?>" alt="<?php echo esc_attr( $brand_name ); ?>" />
            <?php endif; ?>
            <?php if ( $vb_show_name ) : ?>
                <span><?php echo esc_html( $brand_w1 ); ?><?php if ( '' !== $brand_w2 ) : ?> <span class="v8-brand-accent"><?php echo esc_html( $brand_w2 ); ?></span><?php endif; ?></span>
            <?php endif; ?>
        </a>

        <nav class="v8-nav" aria-label="Navigation principale">
            <?php if ( null !== $vb_nav_links ) :
                foreach ( $vb_nav_links as $nl ) :
                    $nurl = function_exists( 'pizza_hub_vb_resolve_url' ) ? pizza_hub_vb_resolve_url( $nl['url'] ?? '#' ) : ( $nl['url'] ?? '#' );
                    if ( 0 === strpos( (string) ( $nl['url'] ?? '' ), '#' ) && '' !== $anchor_base ) {
                        $nurl = $anchor_base . $nl['url'];
                    }
                    ?>
                    <a href="<?php echo esc_url( $nurl ); ?>"><?php echo esc_html( $nl['label'] ?? '' ); ?></a>
                <?php endforeach;
            else : ?>
                <a href="<?php echo esc_url( $home_url ); ?>">Accueil</a>
                <a href="<?php echo esc_url( $order_url ); ?>">La Carte</a>
                <a href="<?php echo esc_url( $track_url ); ?>">Suivre ma commande</a>
                <a href="<?php echo esc_url( $anchor_base . '#infos-acces' ); ?>">Infos</a>
            <?php endif; ?>
        </nav>

        <div class="v8-header-actions">
            <a href="<?php echo esc_url( $vb_cta_url ); ?>" class="v8-header-cta-order" style="display:<?php echo $vb_show_cta ? 'inline-flex' : 'none'; ?>;align-items:center;gap:6px;padding:10px 18px;border-radius:var(--ph-radius-btn,999px);background:var(--ph-primary);color:var(--ph-primary-contrast,#FFFFFF);font-weight:700;font-size:14px;text-decoration:none;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.1);"><?php echo esc_html( $vb_cta_lbl ); ?></a>

            <a href="<?php echo esc_url( $track_url ); ?>" class="v8-active-order-pill" id="v8-active-order-pill">
                <span class="v8-order-label">Commande </span><span class="v8-order-num"></span>
            </a>

            <button
                type="button"
                class="v8-cart-btn"
                id="ph-cart-trigger-btn"
                <?php if ( ! $vb_show_cart ) echo 'style="display:none;"'; ?>
                onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()"
                aria-label="Ouvrir le panier"
            >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
                    <line x1="3" y1="6" x2="21" y2="6"></line>
                    <path d="M16 10a4 4 0 0 1-8 0"></path>
                </svg>
                <span class="js-ph-cart-total ph-tabular">0,00 &euro;</span>
                <span class="v8-cart-count js-ph-cart-count" id="ph-header-cart-count">0</span>
            </button>

            <button type="button" class="v8-burger-menu-btn" onclick="window.phV8ToggleMobileMenu && window.phV8ToggleMobileMenu()" aria-label="Ouvrir le menu">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                    <line x1="3" y1="7" x2="21" y2="7"></line>
                    <line x1="3" y1="12" x2="21" y2="12"></line>
                    <line x1="3" y1="17" x2="21" y2="17"></line>
                </svg>
            </button>
        </div>
    </div>
</header>

<!-- Menu mobile plein écran -->
<div class="v8-mobile-nav-overlay" id="v8-mobile-nav-overlay" role="dialog" aria-modal="true" aria-label="Menu mobile">
    <div style="display:flex;align-items:center;justify-content:space-between;">
        <span class="v8-brand"><?php echo esc_html( $brand_name ); ?></span>
        <button type="button" class="v8-burger-menu-btn" style="display:inline-flex;" onclick="window.phV8ToggleMobileMenu && window.phV8ToggleMobileMenu(false)" aria-label="Fermer le menu">&times;</button>
    </div>
    <div class="v8-mobile-nav-links">
        <?php if ( null !== $vb_nav_links ) :
            foreach ( $vb_nav_links as $nl ) :
                $nurl = function_exists( 'pizza_hub_vb_resolve_url' ) ? pizza_hub_vb_resolve_url( $nl['url'] ?? '#' ) : ( $nl['url'] ?? '#' );
                if ( 0 === strpos( (string) ( $nl['url'] ?? '' ), '#' ) && '' !== $anchor_base ) {
                    $nurl = $anchor_base . $nl['url'];
                }
                ?>
                <a href="<?php echo esc_url( $nurl ); ?>" onclick="window.phV8ToggleMobileMenu && window.phV8ToggleMobileMenu(false)"><span><?php echo esc_html( $nl['label'] ?? '' ); ?></span></a>
            <?php endforeach;
        else : ?>
            <a href="<?php echo esc_url( $home_url ); ?>" onclick="window.phV8ToggleMobileMenu && window.phV8ToggleMobileMenu(false)"><span>Accueil</span></a>
            <a href="<?php echo esc_url( $order_url ); ?>" onclick="window.phV8ToggleMobileMenu && window.phV8ToggleMobileMenu(false)"><span>La Carte &amp; Commander</span></a>
            <a href="<?php echo esc_url( $track_url ); ?>" onclick="window.phV8ToggleMobileMenu && window.phV8ToggleMobileMenu(false)"><span>Suivre ma commande</span></a>
            <a href="<?php echo esc_url( $anchor_base . '#infos-acces' ); ?>" onclick="window.phV8ToggleMobileMenu && window.phV8ToggleMobileMenu(false)"><span>Infos &amp; Accès</span></a>
        <?php endif; ?>
    </div>
</div>
