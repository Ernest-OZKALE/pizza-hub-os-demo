<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding = ph_sf_get_branding();
$home_url = ph_sf_url( '/' );
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?> data-ph-theme="retro-diner" data-skin="retro-diner">
<head>
    <meta charset="<?php bloginfo( 'charset' ); ?>" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#FFF9EC" />
    <?php wp_head(); ?>
    <style id="ph-theme-vars-retro-diner">
        :root {
            --ph-bg: #FFF9EC;
            --ph-surface: #FFFFFF;
            --ph-surface-alt: #F7ECD2;
            --ph-text: #1D3557;
            --ph-muted: #596E79;
            --ph-border: #E8D7B8;
            --ph-border-width: 2px;
            --ph-primary: #D62828;
            --ph-secondary: #1D3557;
            --ph-accent: #D62828;
            --ph-radius: 12px;
            --ph-btn-radius: 8px;
            --ph-font-heading: 'Righteous', cursive, sans-serif;
            --ph-font-body: 'Rubik', sans-serif;
        }
    </style>
</head>
<body <?php body_class( 'ph-theme-retro-diner' ); ?> data-ph-theme="retro-diner">
<?php wp_body_open(); ?>

<div class="rd-topbar">
    <div class="rd-container rd-topbar-inner">
        <span>ROUTE 66 DINER — SMASH BURGERS, HAND-SPUN SHAKES &amp; GOLDEN FRIES — EST. 1958</span>
        <span>OPEN 7 DAYS</span>
    </div>
</div>

<header class="rd-header" id="rd-header">
    <div class="rd-container rd-header-inner">
        <a href="<?php echo esc_url( $home_url ); ?>" class="rd-logo">
            <span class="rd-logo-badge">DINER</span>
            <span class="rd-logo-title"><?php echo esc_html( $branding['brand_name'] ); ?></span>
        </a>

        <nav class="rd-nav">
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>">Counter Menu</a>
            <a href="<?php echo esc_url( $home_url . '#cat-burgers-smash' ); ?>">Burgers</a>
            <a href="<?php echo esc_url( $home_url . '#cat-desserts' ); ?>">Milkshakes</a>
            <a href="<?php echo esc_url( ph_sf_url( '/suivi/' ) ); ?>">Order Tracker</a>
        </nav>

        <div class="rd-header-actions">
            <button type="button" class="rd-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
                <span>Order (<span class="js-ph-cart-count">0</span>)</span>
            </button>
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>" class="rd-btn rd-btn-primary">Order Now</a>
        </div>
    </div>
</header>
