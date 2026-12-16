<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding  = ph_sf_get_branding();
$skin_base = get_stylesheet_directory_uri() . '/skins/swiss-grid';
?>

<footer class="sg-footer">
    <div class="sg-container sg-footer-grid">
        <div class="sg-footer-col">
            <div class="sg-logo-title" style="color:#0A0A0A; font-size:24px; font-weight:800;"><?php echo esc_html( $branding['brand_name'] ); ?></div>
            <p class="sg-footer-lead">Système de restauration rapide rationnelle. Processus standardisé, qualité mesurable et sans compromis.</p>
        </div>
        <div class="sg-footer-col">
            <h4 class="sg-footer-heading">Données Opérationnelles</h4>
            <p><?php echo esc_html( $branding['address'] ); ?></p>
            <p><?php echo esc_html( $branding['hours'] ); ?></p>
            <p><strong><?php echo esc_html( $branding['phone'] ); ?></strong></p>
        </div>
    </div>
    <div class="sg-container sg-footer-bottom">
        <div>&copy; <?php echo esc_html( gmdate( 'Y' ) . ' ' . $branding['brand_name'] ); ?> — Propulsé par Pizza Hub OS.</div>
        <div class="sg-footer-legal">
            <a href="<?php echo esc_url( ph_sf_url( '/faq-allergenes/' ) ); ?>">Spécifications Ingrédients</a>
            <span> — </span>
            <a href="<?php echo esc_url( ph_sf_url( '/mentions-legales/' ) ); ?>">Mentions Légales</a>
        </div>
    </div>
</footer>

<div class="sg-mobile-cart-bar">
    <button type="button" class="sg-mobile-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
        <span>Panier Actif (<span class="js-ph-cart-count">0</span>)</span>
        <span class="js-ph-cart-total">0,00 &euro;</span>
    </button>
</div>

<?php include get_stylesheet_directory() . '/includes/customizer-drawers.php'; ?>
<script src="<?php echo esc_url( $skin_base . '/assets/motion.js?ver=5.1.0' ); ?>" defer></script>
<?php wp_footer(); ?>
</body>
</html>
