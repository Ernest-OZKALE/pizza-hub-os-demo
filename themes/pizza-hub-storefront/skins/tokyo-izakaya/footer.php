<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding  = ph_sf_get_branding();
$skin_base = get_stylesheet_directory_uri() . '/skins/tokyo-izakaya';
?>

<footer class="ti-footer">
    <div class="ti-container ti-footer-grid">
        <div class="ti-footer-col">
            <div class="ti-logo-title" style="color:#D93829; font-size:24px; font-weight:800;"><?php echo esc_html( $branding['brand_name'] ); ?></div>
            <p class="ti-footer-lead">Comptoir izakaya authentique. Respect des techniques japonaises et produits d'une fraîcheur absolue.</p>
        </div>
        <div class="ti-footer-col">
            <h4 class="ti-footer-heading">Adresse &amp; Horaires</h4>
            <p><?php echo esc_html( $branding['address'] ); ?></p>
            <p><?php echo esc_html( $branding['hours'] ); ?></p>
            <p><strong><?php echo esc_html( $branding['phone'] ); ?></strong></p>
        </div>
    </div>
    <div class="ti-container ti-footer-bottom">
        <div>&copy; <?php echo esc_html( gmdate( 'Y' ) . ' ' . $branding['brand_name'] ); ?> — Propulsé par Pizza Hub OS.</div>
        <div class="ti-footer-legal">
            <a href="<?php echo esc_url( ph_sf_url( '/faq-allergenes/' ) ); ?>">Allergènes</a>
            <span> — </span>
            <a href="<?php echo esc_url( ph_sf_url( '/mentions-legales/' ) ); ?>">Mentions Légales</a>
        </div>
    </div>
</footer>

<div class="ti-mobile-cart-bar">
    <button type="button" class="ti-mobile-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
        <span>Panier (<span class="js-ph-cart-count">0</span>)</span>
        <span class="js-ph-cart-total">0,00 &euro;</span>
    </button>
</div>

<?php include get_stylesheet_directory() . '/includes/customizer-drawers.php'; ?>
<script src="<?php echo esc_url( $skin_base . '/assets/motion.js?ver=5.1.0' ); ?>" defer></script>
<?php wp_footer(); ?>
</body>
</html>
