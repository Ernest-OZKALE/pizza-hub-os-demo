<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding = ph_sf_get_branding();
$home_url = ph_sf_url( '/' );
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?> data-ph-theme="swiss-grid" data-skin="swiss-grid">
<head>
    <meta charset="<?php bloginfo( 'charset' ); ?>" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#FFFFFF" />
    <?php wp_head(); ?>
    <style id="ph-theme-vars-swiss-grid">
        :root {
            --ph-bg: #FFFFFF;
            --ph-surface: #FAFAFA;
            --ph-surface-alt: #F0F0F0;
            --ph-text: #0A0A0A;
            --ph-muted: #555555;
            --ph-border: #0A0A0A;
            --ph-border-width: 1px;
            --ph-primary: #FF3B30;
            --ph-secondary: #0A0A0A;
            --ph-accent: #FF3B30;
            --ph-radius: 0px;
            --ph-btn-radius: 0px;
            --ph-font-heading: 'Space Grotesk', sans-serif;
            --ph-font-body: 'DM Sans', sans-serif;
        }
    </style>
</head>
<body <?php body_class( 'ph-theme-swiss-grid' ); ?> data-ph-theme="swiss-grid">
<?php wp_body_open(); ?>

<div class="sg-topbar">
    <div class="sg-container sg-topbar-inner">
        <span>SYS.00 // CATALOGUE RATIONNEL — PRÉPARATION STANDARDISÉE — TRAÇABILITÉ INTÉGRALE</span>
        <span>SWISS DESIGN // 01</span>
    </div>
</div>

<header class="sg-header" id="sg-header">
    <div class="sg-container sg-header-inner">
        <a href="<?php echo esc_url( $home_url ); ?>" class="sg-logo">
            <span class="sg-logo-mark">SYS</span>
            <span class="sg-logo-title"><?php echo esc_html( $branding['brand_name'] ); ?></span>
        </a>

        <nav class="sg-nav">
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>">01 // Index</a>
            <a href="<?php echo esc_url( $home_url . '#cat-burgers-smash' ); ?>">02 // Plats</a>
            <a href="<?php echo esc_url( $home_url . '#cat-sides-entrees' ); ?>">03 // Sides</a>
            <a href="<?php echo esc_url( ph_sf_url( '/suivi/' ) ); ?>">04 // Suivi</a>
        </nav>

        <div class="sg-header-actions">
            <button type="button" class="sg-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
                <span>Panier</span>
                <span class="sg-cart-count js-ph-cart-count">0</span>
            </button>
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>" class="sg-btn sg-btn-primary">Commander</a>
        </div>
    </div>
</header>
