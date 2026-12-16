<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding = ph_sf_get_branding();
$home_url = ph_sf_url( '/' );
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?> data-ph-theme="green-kitchen" data-skin="green-kitchen">
<head>
    <meta charset="<?php bloginfo( 'charset' ); ?>" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#F6F7F2" />
    <?php wp_head(); ?>
    <style id="ph-theme-vars-green-kitchen">
        :root {
            --ph-bg: #F6F7F2;
            --ph-surface: #FFFFFF;
            --ph-surface-alt: #EBECE5;
            --ph-text: #3D352E;
            --ph-muted: #6B7268;
            --ph-border: #E0E3D7;
            --ph-border-width: 1px;
            --ph-primary: #2F5D50;
            --ph-secondary: #6B9080;
            --ph-accent: #2F5D50;
            --ph-radius: 24px;
            --ph-btn-radius: 12px;
            --ph-font-heading: 'Outfit', sans-serif;
            --ph-font-body: 'DM Sans', sans-serif;
        }
    </style>
</head>
<body <?php body_class( 'ph-theme-green-kitchen' ); ?> data-ph-theme="green-kitchen">
<?php wp_body_open(); ?>

<header class="gk-header" id="gk-header">
    <div class="gk-container gk-header-inner">
        <a href="<?php echo esc_url( $home_url ); ?>" class="gk-logo">
            <span class="gk-logo-mark">GREEN</span>
            <span class="gk-logo-title"><?php echo esc_html( $branding['brand_name'] ); ?></span>
        </a>

        <nav class="gk-nav">
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>">Nos Recettes</a>
            <a href="<?php echo esc_url( $home_url . '#cat-burgers-smash' ); ?>">Bowls &amp; Poké</a>
            <a href="<?php echo esc_url( $home_url . '#cat-sides-entrees' ); ?>">Fraîcheur</a>
            <a href="<?php echo esc_url( ph_sf_url( '/suivi/' ) ); ?>">Suivi Commande</a>
        </nav>

        <div class="gk-header-actions">
            <button type="button" class="gk-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
                <span>Mon Panier</span>
                <span class="gk-cart-count js-ph-cart-count">0</span>
            </button>
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>" class="gk-btn gk-btn-primary">Commander</a>
        </div>
    </div>
</header>
