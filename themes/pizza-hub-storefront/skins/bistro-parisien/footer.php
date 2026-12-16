<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding  = ph_sf_get_branding();
$skin_base = get_stylesheet_directory_uri() . '/skins/bistro-parisien';
?>

<footer class="bp-footer">
    <div class="bp-container bp-footer-grid">
        <div class="bp-footer-col">
            <div class="bp-logo-title" style="color:#B89352; font-size:26px;"><?php echo esc_html( $branding['brand_name'] ); ?></div>
            <p class="bp-footer-lead">Brasserie artisanale parisienne. Authenticité, convivialité et respect des produits du terroir.</p>
        </div>
        <div class="bp-footer-col">
            <h4 class="bp-footer-heading">Adresse &amp; Réservations</h4>
            <p><?php echo esc_html( $branding['address'] ); ?></p>
            <p><?php echo esc_html( $branding['hours'] ); ?></p>
            <p><strong><?php echo esc_html( $branding['phone'] ); ?></strong></p>
        </div>
    </div>
    <div class="bp-container bp-footer-bottom">
        <div>&copy; <?php echo esc_html( gmdate( 'Y' ) . ' ' . $branding['brand_name'] ); ?> — Tous droits réservés.</div>
        <div class="bp-footer-legal">
            <a href="<?php echo esc_url( ph_sf_url( '/faq-allergenes/' ) ); ?>">Allergènes</a>
            <span> — </span>
            <a href="<?php echo esc_url( ph_sf_url( '/mentions-legales/' ) ); ?>">Mentions Légales</a>
        </div>
    </div>
</footer>

<div class="bp-mobile-cart-bar">
    <button type="button" class="bp-mobile-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
        <span>Votre Commande (<span class="js-ph-cart-count">0</span>)</span>
        <span class="js-ph-cart-total">0,00 &euro;</span>
    </button>
</div>

<?php include get_stylesheet_directory() . '/includes/customizer-drawers.php'; ?>
<script src="<?php echo esc_url( $skin_base . '/assets/motion.js?ver=5.1.0' ); ?>" defer></script>
<?php wp_footer(); ?>
</body>
</html>
