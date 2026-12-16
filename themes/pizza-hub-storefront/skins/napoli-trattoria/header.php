<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding = ph_sf_get_branding();
$home_url = ph_sf_url( '/' );
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?> data-ph-theme="napoli-trattoria" data-skin="napoli-trattoria">
<head>
    <meta charset="<?php bloginfo( 'charset' ); ?>" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#FAF5EE" />
    <?php wp_head(); ?>
    <style id="ph-theme-vars-napoli-trattoria">
        :root {
            --ph-bg: #FAF5EE;
            --ph-surface: #FFFFFF;
            --ph-surface-alt: #F4EEDF;
            --ph-text: #1D1B18;
            --ph-muted: #6B655C;
            --ph-border: #E2D9C5;
            --ph-border-width: 1px;
            --ph-primary: #C83226;
            --ph-secondary: #2D5A3D;
            --ph-accent: #C83226;
            --ph-radius: 8px;
            --ph-btn-radius: 6px;
            --ph-font-heading: 'Fraunces', Georgia, serif;
            --ph-font-body: 'DM Sans', -apple-system, sans-serif;
        }
    </style>
</head>
<body <?php body_class( 'ph-theme-napoli-trattoria' ); ?> data-ph-theme="napoli-trattoria">
<?php wp_body_open(); ?>

<div class="nt-topbar">
    <div class="nt-container nt-topbar-inner">
        <span>FORNO A LEGNA 450°C — FARINA 00 — LIEVITAZIONE NATURALE 48 ORE — POMODORO SAN MARZANO DOP</span>
        <span class="nt-topbar-flag">ITALIA</span>
    </div>
</div>

<header class="nt-header" id="nt-header">
    <div class="nt-container nt-header-inner">
        <a href="<?php echo esc_url( $home_url ); ?>" class="nt-logo">
            <span class="nt-logo-sub">PIZZERIA NAPOLETANA</span>
            <span class="nt-logo-title"><?php echo esc_html( $branding['brand_name'] ); ?></span>
        </a>

        <nav class="nt-nav">
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>">Il Menu</a>
            <a href="<?php echo esc_url( $home_url . '#cat-pizzas' ); ?>">Le Pizze</a>
            <a href="<?php echo esc_url( $home_url . '#cat-sides-entrees' ); ?>">Antipasti</a>
            <a href="<?php echo esc_url( ph_sf_url( '/suivi/' ) ); ?>">Ordine Live</a>
        </nav>

        <div class="nt-header-actions">
            <button type="button" class="nt-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
                <span>Carrello</span>
                <span class="nt-cart-count js-ph-cart-count">0</span>
            </button>
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>" class="nt-btn nt-btn-primary">Ordina Ora</a>
        </div>
    </div>
</header>
