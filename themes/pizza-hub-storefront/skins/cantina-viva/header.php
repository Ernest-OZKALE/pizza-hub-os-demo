<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding = ph_sf_get_branding();
$home_url = ph_sf_url( '/' );
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?> data-ph-theme="cantina-viva" data-skin="cantina-viva">
<head>
    <meta charset="<?php bloginfo( 'charset' ); ?>" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#FDF3E7" />
    <?php wp_head(); ?>
    <style id="ph-theme-vars-cantina-viva">
        :root {
            --ph-bg: #FDF3E7;
            --ph-surface: #FFFFFF;
            --ph-surface-alt: #F7E4CE;
            --ph-text: #2B1B17;
            --ph-muted: #6B5B56;
            --ph-border: #E8D3BF;
            --ph-border-width: 2px;
            --ph-primary: #E85D2A;
            --ph-secondary: #1E6B52;
            --ph-accent: #E85D2A;
            --ph-radius: 20px;
            --ph-btn-radius: 14px;
            --ph-font-heading: 'Fredoka', sans-serif;
            --ph-font-body: 'DM Sans', sans-serif;
        }
    </style>
</head>
<body <?php body_class( 'ph-theme-cantina-viva' ); ?> data-ph-theme="cantina-viva">
<?php wp_body_open(); ?>

<div class="cv-topbar">
    <div class="cv-container cv-topbar-inner">
        <span>TAQUERIA ARTESANAL — TORTILLAS PRESSÉES MINUTE — CARNITAS &amp; HABANERO — GUACAMOLE MAISON</span>
        <span class="cv-topbar-tag">FIESTA STREET FOOD</span>
    </div>
</div>

<header class="cv-header" id="cv-header">
    <div class="cv-container cv-header-inner">
        <a href="<?php echo esc_url( $home_url ); ?>" class="cv-logo">
            <span class="cv-logo-tag">TAQUERIA</span>
            <span class="cv-logo-title"><?php echo esc_html( $branding['brand_name'] ); ?></span>
        </a>

        <nav class="cv-nav">
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>">El Menu</a>
            <a href="<?php echo esc_url( $home_url . '#cat-burgers-smash' ); ?>">Tacos &amp; Grill</a>
            <a href="<?php echo esc_url( $home_url . '#cat-sides-entrees' ); ?>">Guacamole &amp; Sides</a>
            <a href="<?php echo esc_url( ph_sf_url( '/suivi/' ) ); ?>">Suivi Live</a>
        </nav>

        <div class="cv-header-actions">
            <button type="button" class="cv-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
                <span>Panier</span>
                <span class="cv-cart-count js-ph-cart-count">0</span>
            </button>
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>" class="cv-btn cv-btn-primary">Pedir // Commander</a>
        </div>
    </div>
</header>
