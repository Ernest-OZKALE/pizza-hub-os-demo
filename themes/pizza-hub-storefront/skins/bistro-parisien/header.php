<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding = ph_sf_get_branding();
$home_url = ph_sf_url( '/' );
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?> data-ph-theme="bistro-parisien" data-skin="bistro-parisien">
<head>
    <meta charset="<?php bloginfo( 'charset' ); ?>" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#F7F4EE" />
    <?php wp_head(); ?>
    <style id="ph-theme-vars-bistro-parisien">
        :root {
            --ph-bg: #F7F4EE;
            --ph-surface: #FFFFFF;
            --ph-surface-alt: #EFE9DC;
            --ph-text: #1F2421;
            --ph-muted: #5C6460;
            --ph-border: #D8CFBC;
            --ph-border-width: 1px;
            --ph-primary: #143628;
            --ph-secondary: #B89352;
            --ph-accent: #B89352;
            --ph-radius: 6px;
            --ph-btn-radius: 4px;
            --ph-font-heading: 'Cormorant Garamond', Georgia, serif;
            --ph-font-body: 'DM Sans', sans-serif;
        }
    </style>
</head>
<body <?php body_class( 'ph-theme-bistro-parisien' ); ?> data-ph-theme="bistro-parisien">
<?php wp_body_open(); ?>

<div class="bp-topbar">
    <div class="bp-container bp-topbar-inner">
        <span>TERROIR FRANÇAIS — PRODUITS DE SAISON — CUISINE FAITE MAISON AU COMPTOIR</span>
        <span>PARIS</span>
    </div>
</div>

<header class="bp-header" id="bp-header">
    <div class="bp-container bp-header-inner">
        <a href="<?php echo esc_url( $home_url ); ?>" class="bp-logo">
            <span class="bp-logo-sub">BRASSERIE &amp; COMPTOIR</span>
            <span class="bp-logo-title"><?php echo esc_html( $branding['brand_name'] ); ?></span>
        </a>

        <nav class="bp-nav">
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>">La Carte</a>
            <a href="<?php echo esc_url( $home_url . '#cat-burgers-smash' ); ?>">Les Plats</a>
            <a href="<?php echo esc_url( $home_url . '#cat-desserts' ); ?>">Les Desserts</a>
            <a href="<?php echo esc_url( ph_sf_url( '/suivi/' ) ); ?>">Suivi Commande</a>
        </nav>

        <div class="bp-header-actions">
            <button type="button" class="bp-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
                <span>Panier</span>
                <span class="bp-cart-count js-ph-cart-count">0</span>
            </button>
            <a href="<?php echo esc_url( $home_url . '#carte' ); ?>" class="bp-btn bp-btn-primary">Commander</a>
        </div>
    </div>
</header>
