<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding = ph_sf_get_branding();
$home_url = ph_sf_url( '/' );
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?> data-ph-theme="tokyo-izakaya" data-skin="tokyo-izakaya">
<head>
    <meta charset="<?php bloginfo( 'charset' ); ?>" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#F9F7F2" />
    <?php wp_head(); ?>
    <style id="ph-theme-vars-tokyo-izakaya">
        :root {
            --ph-bg: #F9F7F2;
            --ph-surface: #FFFFFF;
            --ph-surface-alt: #EFECE6;
            --ph-text: #121212;
            --ph-muted: #666666;
            --ph-border: #121212;
            --ph-border-width: 1px;
            --ph-primary: #D93829;
            --ph-secondary: #121212;
            --ph-accent: #D93829;
            --ph-radius: 0px;
            --ph-btn-radius: 0px;
            --ph-font-heading: 'Space Grotesk', sans-serif;
            --ph-font-body: 'Plus Jakarta Sans', sans-serif;
        }
    </style>
</head>
<body <?php body_class( 'ph-theme-tokyo-izakaya' ); ?> data-ph-theme="tokyo-izakaya">
<?php wp_body_open(); ?>

<div class="ti-topbar">
    <div class="ti-container ti-topbar-inner">
        <span>居酒屋 — BOUILLONS MIJOTÉS 16H — NOUILLES FRAÎCHES — STREET FOOD TOKYOÏTE</span>
        <span class="ti-hanko-seal">職人</span>
    </div>
</div>

<header class="ti-header" id="ti-header">
    <div class="ti-container ti-header-inner">
        <a href="<?php echo esc_url( $home_url ); ?>" class="ti-logo">
            <span class="ti-logo-hanko">東京</span>
            <span class="ti-logo-title"><?php echo esc_html( $branding['brand_name'] ); ?></span>
        </a>

        <nav class="ti-nav">
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>">Menu // 献立</a>
            <a href="<?php echo esc_url( $home_url . '#cat-burgers-smash' ); ?>">Ramen &amp; Bowls</a>
            <a href="<?php echo esc_url( $home_url . '#cat-sides-entrees' ); ?>">Izakaya Sides</a>
            <a href="<?php echo esc_url( ph_sf_url( '/suivi/' ) ); ?>">Suivi Commande</a>
        </nav>

        <div class="ti-header-actions">
            <button type="button" class="ti-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
                <span>Panier</span>
                <span class="ti-cart-count js-ph-cart-count">0</span>
            </button>
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>" class="ti-btn ti-btn-primary">Commander</a>
        </div>
    </div>
</header>
