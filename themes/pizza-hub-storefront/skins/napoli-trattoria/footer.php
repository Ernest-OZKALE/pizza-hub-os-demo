<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding  = ph_sf_get_branding();
$skin_base = get_stylesheet_directory_uri() . '/skins/napoli-trattoria';
?>

<footer class="nt-footer">
    <div class="nt-container nt-footer-grid">
        <div class="nt-footer-col">
            <div class="nt-logo-title" style="color:#FAF5EE; font-size:24px;"><?php echo esc_html( $branding['brand_name'] ); ?></div>
            <p class="nt-footer-lead">Autentica tradizione napoletana. Farina macinata a pietra, lievitazione naturale e cottura a legna.</p>
        </div>
        <div class="nt-footer-col">
            <h4 class="nt-footer-heading">Indirizzo &amp; Orari</h4>
            <p><?php echo esc_html( $branding['address'] ); ?></p>
            <p><?php echo esc_html( $branding['hours'] ); ?></p>
            <p><strong><?php echo esc_html( $branding['phone'] ); ?></strong></p>
        </div>
    </div>
    <div class="nt-container nt-footer-bottom">
        <div>&copy; <?php echo esc_html( gmdate( 'Y' ) . ' ' . $branding['brand_name'] ); ?> — Fatto a mano con passione.</div>
        <div class="nt-footer-legal">
            <a href="<?php echo esc_url( ph_sf_url( '/faq-allergenes/' ) ); ?>">Allergeni</a>
            <span> — </span>
            <a href="<?php echo esc_url( ph_sf_url( '/mentions-legales/' ) ); ?>">Note Legali</a>
        </div>
    </div>
</footer>

<div class="nt-mobile-cart-bar">
    <button type="button" class="nt-mobile-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
        <span>Il Tuo Carrello (<span class="js-ph-cart-count">0</span>)</span>
        <span class="js-ph-cart-total">0,00 &euro;</span>
    </button>
</div>

<?php include get_stylesheet_directory() . '/includes/customizer-drawers.php'; ?>
<script src="<?php echo esc_url( $skin_base . '/assets/motion.js?ver=5.1.0' ); ?>" defer></script>
<?php wp_footer(); ?>
</body>
</html>
