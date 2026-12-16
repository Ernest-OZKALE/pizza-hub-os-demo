<?php
if ( ! defined( 'ABSPATH' ) ) exit;
$branding  = ph_sf_get_branding();
$skin_base = get_stylesheet_directory_uri() . '/skins/maison-sucre';
?>

<footer class="msu-footer">
    <div class="msu-container msu-footer-grid">
        <div class="msu-footer-col">
            <div class="msu-logo-title" style="color:#D4A373; font-size:26px;"><?php echo esc_html( $branding['brand_name'] ); ?></div>
            <p class="msu-footer-lead">Haute pâtisserie artisanale. Saveurs pures, équilibre des textures et cuisson minute tout au long de la journée.</p>
        </div>
        <div class="msu-footer-col">
            <h4 class="msu-footer-heading">Boutique &amp; Horaires</h4>
            <p><?php echo esc_html( $branding['address'] ); ?></p>
            <p><?php echo esc_html( $branding['hours'] ); ?></p>
            <p><strong><?php echo esc_html( $branding['phone'] ); ?></strong></p>
        </div>
    </div>
    <div class="msu-container msu-footer-bottom">
        <div>&copy; <?php echo esc_html( gmdate( 'Y' ) . ' ' . $branding['brand_name'] ); ?> — Propulsé par Pizza Hub OS.</div>
        <div class="msu-footer-legal">
            <a href="<?php echo esc_url( ph_sf_url( '/faq-allergenes/' ) ); ?>">Allergènes</a>
            <span> — </span>
            <a href="<?php echo esc_url( ph_sf_url( '/mentions-legales/' ) ); ?>">Mentions Légales</a>
        </div>
    </div>
</footer>

<div class="msu-mobile-cart-bar">
    <button type="button" class="msu-mobile-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
        <span>Mon Panier (<span class="js-ph-cart-count">0</span>)</span>
        <span class="js-ph-cart-total">0,00 &euro;</span>
    </button>
</div>

<?php include get_stylesheet_directory() . '/includes/customizer-drawers.php'; ?>
<script src="<?php echo esc_url( $skin_base . '/assets/motion.js?ver=5.1.0' ); ?>" defer></script>
<?php wp_footer(); ?>
</body>
</html>
