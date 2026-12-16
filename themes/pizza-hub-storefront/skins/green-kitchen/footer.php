<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding  = ph_sf_get_branding();
$skin_base = get_stylesheet_directory_uri() . '/skins/green-kitchen';
?>

<footer class="gk-footer">
    <div class="gk-container gk-footer-grid">
        <div class="gk-footer-col">
            <div class="gk-logo-title" style="color:#2F5D50; font-size:24px; font-weight:700;"><?php echo esc_html( $branding['brand_name'] ); ?></div>
            <p class="gk-footer-lead">Alimentation saine, vivante et responsable. Produits frais du terroir et emballages 100% compostables.</p>
        </div>
        <div class="gk-footer-col">
            <h4 class="gk-footer-heading">Adresse &amp; Contact</h4>
            <p><?php echo esc_html( $branding['address'] ); ?></p>
            <p><?php echo esc_html( $branding['hours'] ); ?></p>
            <p><strong><?php echo esc_html( $branding['phone'] ); ?></strong></p>
        </div>
    </div>
    <div class="gk-container gk-footer-bottom">
        <div>&copy; <?php echo esc_html( gmdate( 'Y' ) . ' ' . $branding['brand_name'] ); ?> — Propulsé par Pizza Hub OS.</div>
        <div class="gk-footer-legal">
            <a href="<?php echo esc_url( ph_sf_url( '/faq-allergenes/' ) ); ?>">Allergènes &amp; Nutrition</a>
            <span> — </span>
            <a href="<?php echo esc_url( ph_sf_url( '/mentions-legales/' ) ); ?>">Mentions Légales</a>
        </div>
    </div>
</footer>

<div class="gk-mobile-cart-bar">
    <button type="button" class="gk-mobile-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
        <span>Mon Panier (<span class="js-ph-cart-count">0</span>)</span>
        <span class="js-ph-cart-total">0,00 &euro;</span>
    </button>
</div>

<?php include get_stylesheet_directory() . '/includes/customizer-drawers.php'; ?>
<script src="<?php echo esc_url( $skin_base . '/assets/motion.js?ver=5.1.0' ); ?>" defer></script>
<?php wp_footer(); ?>
</body>
</html>
