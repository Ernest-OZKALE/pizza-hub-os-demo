<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding  = ph_sf_get_branding();
$skin_base = get_stylesheet_directory_uri() . '/skins/cantina-viva';
?>

<footer class="cv-footer">
    <div class="cv-container cv-footer-grid">
        <div class="cv-footer-col">
            <div class="cv-logo-title" style="color:#E85D2A; font-size:26px;"><?php echo esc_html( $branding['brand_name'] ); ?></div>
            <p class="cv-footer-lead">Taqueria artisanale et grillades mexicaines. Recettes familiales, marinades traditionnelles et piments doux.</p>
        </div>
        <div class="cv-footer-col">
            <h4 class="cv-footer-heading">Adresse &amp; Horaires</h4>
            <p><?php echo esc_html( $branding['address'] ); ?></p>
            <p><?php echo esc_html( $branding['hours'] ); ?></p>
            <p><strong><?php echo esc_html( $branding['phone'] ); ?></strong></p>
        </div>
    </div>
    <div class="cv-container cv-footer-bottom">
        <div>&copy; <?php echo esc_html( gmdate( 'Y' ) . ' ' . $branding['brand_name'] ); ?> — Propulsé par Pizza Hub OS.</div>
        <div class="cv-footer-legal">
            <a href="<?php echo esc_url( ph_sf_url( '/faq-allergenes/' ) ); ?>">Allergènes</a>
            <span> — </span>
            <a href="<?php echo esc_url( ph_sf_url( '/mentions-legales/' ) ); ?>">Mentions Légales</a>
        </div>
    </div>
</footer>

<div class="cv-mobile-cart-bar">
    <button type="button" class="cv-mobile-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
        <span>Mi Carrito (<span class="js-ph-cart-count">0</span>)</span>
        <span class="js-ph-cart-total">0,00 &euro;</span>
    </button>
</div>

<?php include get_stylesheet_directory() . '/includes/customizer-drawers.php'; ?>
<script src="<?php echo esc_url( $skin_base . '/assets/motion.js?ver=5.1.0' ); ?>" defer></script>
<?php wp_footer(); ?>
</body>
</html>
