<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding = ph_sf_get_branding();
$home_url = ph_sf_url( '/' );
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?> data-ph-theme="midnight-smoke" data-skin="midnight-smoke">
<head>
    <meta charset="<?php bloginfo( 'charset' ); ?>" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#0C0C0E" />
    <?php wp_head(); ?>
    <style id="ph-theme-vars-midnight-smoke">
        :root {
            --ph-bg: #0C0C0E;
            --ph-surface: #16161A;
            --ph-surface-alt: #1F1F24;
            --ph-text: #F5F2EB;
            --ph-muted: #9E9AA0;
            --ph-border: rgba(255, 255, 255, 0.08);
            --ph-border-width: 1px;
            --ph-primary: #E59A3C;
            --ph-secondary: #C85A17;
            --ph-accent: #E59A3C;
            --ph-radius: 12px;
            --ph-btn-radius: 8px;
            --ph-font-heading: 'Syne', sans-serif;
            --ph-font-body: 'Plus Jakarta Sans', sans-serif;
        }
    </style>
</head>
<body <?php body_class( 'ph-theme-midnight-smoke' ); ?> data-ph-theme="midnight-smoke">
<?php wp_body_open(); ?>

<header class="ms-header" id="ms-header">
    <div class="ms-container ms-header-inner">
        <a href="<?php echo esc_url( $home_url ); ?>" class="ms-logo">
            <span class="ms-logo-mark">SMOKE</span>
            <span class="ms-logo-title"><?php echo esc_html( $branding['brand_name'] ); ?></span>
        </a>

        <nav class="ms-nav">
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>">La Sélection</a>
            <a href="<?php echo esc_url( $home_url . '#cat-burgers-smash' ); ?>">Bœuf Maturé</a>
            <a href="<?php echo esc_url( $home_url . '#cat-sides-entrees' ); ?>">Accompagnements</a>
            <a href="<?php echo esc_url( ph_sf_url( '/suivi/' ) ); ?>">Suivi Live</a>
        </nav>

        <div class="ms-header-actions">
            <button type="button" class="ms-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
                <span>Panier</span>
                <span class="ms-cart-count js-ph-cart-count">0</span>
            </button>
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>" class="ms-btn ms-btn-primary">Commander</a>
        </div>
    </div>
</header>
