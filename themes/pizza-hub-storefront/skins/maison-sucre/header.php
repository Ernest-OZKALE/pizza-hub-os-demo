<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding = ph_sf_get_branding();
$home_url = ph_sf_url( '/' );
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?> data-ph-theme="maison-sucre" data-skin="maison-sucre">
<head>
    <meta charset="<?php bloginfo( 'charset' ); ?>" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#FBF8F3" />
    <?php wp_head(); ?>
    <style id="ph-theme-vars-maison-sucre">
        :root {
            --ph-bg: #FBF8F3;
            --ph-surface: #FFFFFF;
            --ph-surface-alt: #F4EDE2;
            --ph-text: #3A2618;
            --ph-muted: #7A6658;
            --ph-border: #ECE2D5;
            --ph-border-width: 1px;
            --ph-primary: #D4A373;
            --ph-secondary: #3A2618;
            --ph-accent: #D4A373;
            --ph-radius: 14px;
            --ph-btn-radius: 6px;
            --ph-font-heading: 'Playfair Display', Georgia, serif;
            --ph-font-body: 'Plus Jakarta Sans', sans-serif;
        }
    </style>
</head>
<body <?php body_class( 'ph-theme-maison-sucre' ); ?> data-ph-theme="maison-sucre">
<?php wp_body_open(); ?>

<header class="msu-header" id="msu-header">
    <div class="msu-container msu-header-inner">
        <a href="<?php echo esc_url( $home_url ); ?>" class="msu-logo">
            <span class="msu-logo-sub">FOURNIL &amp; PÂTISSERIE</span>
            <span class="msu-logo-title"><?php echo esc_html( $branding['brand_name'] ); ?></span>
        </a>

        <nav class="msu-nav">
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>">La Galerie</a>
            <a href="<?php echo esc_url( $home_url . '#cat-desserts' ); ?>">Les Douceurs</a>
            <a href="<?php echo esc_url( $home_url . '#cat-boissons' ); ?>">Cafés de Spécialité</a>
            <a href="<?php echo esc_url( ph_sf_url( '/suivi/' ) ); ?>">Suivi Commande</a>
        </nav>

        <div class="msu-header-actions">
            <button type="button" class="msu-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
                <span>Panier</span>
                <span class="msu-cart-count js-ph-cart-count">0</span>
            </button>
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>" class="msu-btn msu-btn-primary">Commander</a>
        </div>
    </div>
</header>
