<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding  = ph_sf_get_branding();
$skin_base = get_stylesheet_directory_uri() . '/skins/midnight-smoke';
?>

<footer class="ms-footer">
    <div class="ms-container ms-footer-grid">
        <div class="ms-footer-col">
            <div class="ms-logo-title" style="color:#E59A3C; font-size:24px; font-weight:800; letter-spacing:0.04em;"><?php echo esc_html( $branding['brand_name'] ); ?></div>
            <p class="ms-footer-lead">Maison de viande et braise d'exception. Cuisson au charbon de bois pur et maturation minutieuse.</p>
        </div>
        <div class="ms-footer-col">
            <h4 class="ms-footer-heading">Réservations &amp; Commandes</h4>
            <p><?php echo esc_html( $branding['address'] ); ?></p>
            <p><?php echo esc_html( $branding['hours'] ); ?></p>
            <p><strong style="color:#E59A3C;"><?php echo esc_html( $branding['phone'] ); ?></strong></p>
        </div>
    </div>
    <div class="ms-container ms-footer-bottom">
        <div>&copy; <?php echo esc_html( gmdate( 'Y' ) . ' ' . $branding['brand_name'] ); ?> — Tous droits réservés.</div>
        <div class="ms-footer-legal">
            <a href="<?php echo esc_url( ph_sf_url( '/faq-allergenes/' ) ); ?>">Allergènes &amp; Ingrédients</a>
            <span> — </span>
            <a href="<?php echo esc_url( ph_sf_url( '/mentions-legales/' ) ); ?>">Mentions Légales</a>
        </div>
    </div>
</footer>

<div class="ms-mobile-cart-bar">
    <button type="button" class="ms-mobile-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
        <span>Votre Commande (<span class="js-ph-cart-count">0</span>)</span>
        <span class="js-ph-cart-total">0,00 &euro;</span>
    </button>
</div>

<?php include get_stylesheet_directory() . '/includes/customizer-drawers.php'; ?>
<script src="<?php echo esc_url( $skin_base . '/assets/motion.js?ver=5.1.0' ); ?>" defer></script>
<?php wp_footer(); ?>
</body>
</html>
