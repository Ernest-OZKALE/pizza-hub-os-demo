<?php
/**
 * Footer Massif de Marque & Barre Panier Sticky — Pizza Hub Storefront v8.0.0
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

$branding       = function_exists( 'ph_sf_get_branding' ) ? ph_sf_get_branding() : array();
$vb_globals     = function_exists( 'pizza_hub_vb_get_runtime_globals' ) ? pizza_hub_vb_get_runtime_globals() : array();
$vb_site_ov     = function_exists( 'pizza_hub_vb_get_runtime_site_overrides' ) ? pizza_hub_vb_get_runtime_site_overrides() : array();
if ( ! empty( $vb_site_ov ) ) {
    foreach ( array( 'brandName' => 'brand_name', 'tagline' => 'tagline', 'address' => 'address', 'hours' => 'hours', 'phone' => 'phone', 'instagram' => 'instagram', 'tiktok' => 'tiktok', 'facebook' => 'facebook' ) as $sk => $bk ) {
        if ( isset( $vb_site_ov[ $sk ] ) && '' !== (string) $vb_site_ov[ $sk ] ) $branding[ $bk ] = $vb_site_ov[ $sk ];
    }
}
$vb_ftr         = isset( $vb_globals['footer'] ) && is_array( $vb_globals['footer'] ) ? $vb_globals['footer'] : array();
$vb_ftr_vis     = ! isset( $vb_ftr['visible'] ) || ! empty( $vb_ftr['visible'] );
$vb_ftr_giant   = ! isset( $vb_ftr['show_giant_brand'] ) || ! empty( $vb_ftr['show_giant_brand'] );
$vb_ftr_bot     = ! empty( $vb_ftr['bottom_right'] ) ? $vb_ftr['bottom_right'] : 'Commande directe — Click & Collect';
$brand_name     = function_exists( 'ph_sf_get_brand_display_name' ) ? ph_sf_get_brand_display_name( $branding ) : ( get_bloginfo( 'name' ) ?: 'Mon Restaurant' );
$tagline        = ! empty( $branding['tagline'] ) ? $branding['tagline'] : 'Fait minute. Servi chaud.';
$address        = ! empty( $branding['address'] ) ? $branding['address'] : '48 Avenue de la République, 93170 Bagnolet';
$hours          = ! empty( $branding['hours'] ) ? $branding['hours'] : 'Lun - Dim : 11h30 - 14h30 • 18h00 - 23h00';
$phone          = ! empty( $branding['phone'] ) ? $branding['phone'] : '01 48 55 12 34';
$free_threshold = isset( $branding['delivery_free_threshold'] ) ? (float) $branding['delivery_free_threshold'] : 25.0;
$home           = function_exists( 'ph_sf_url' ) ? ph_sf_url( '/' ) : home_url( '/' );
$is_home        = is_front_page() || is_home();
$base           = $is_home ? '' : untrailingslashit( $home );

$v8_js_rel = '/assets/js/storefront-v8.js';
$v8_js_abs = get_stylesheet_directory() . $v8_js_rel;
$v8_hash   = file_exists( $v8_js_abs ) ? @md5_file( $v8_js_abs ) : '';
$v8_ver    = '800-' . ( $v8_hash ? substr( $v8_hash, 0, 8 ) : '0' );
?>

<footer class="v8-footer"<?php if ( ! $vb_ftr_vis ) echo ' style="display:none;"'; ?>>
    <div class="v8-container">
        <div class="v8-footer-grid">
            <div>
                <h3 data-vb-ftr-brand><?php echo esc_html( $brand_name ); ?></h3>
                <p data-vb-ftr-tagline style="margin:0 0 12px;font-size:15px;opacity:0.86;max-width:34ch;"><?php echo esc_html( $tagline ); ?></p>
                <?php
                $show_soc = ! isset( $vb_ftr['show_socials'] ) || ! empty( $vb_ftr['show_socials'] );
                $socs = array_filter( array(
                    'Instagram' => $branding['instagram'] ?? '',
                    'TikTok'    => $branding['tiktok'] ?? '',
                    'Facebook'  => $branding['facebook'] ?? '',
                ) ); ?>
                <div data-vb-ftr-socials style="<?php echo ( $show_soc && ! empty( $socs ) ) ? 'display:flex;' : 'display:none;'; ?>gap:10px;flex-wrap:wrap;margin-top:8px;">
                    <?php foreach ( $socs as $sn => $su ) : ?>
                        <a href="<?php echo esc_url( $su ); ?>" target="_blank" rel="noopener noreferrer" style="font-size:13px;font-weight:700;opacity:0.88;text-decoration:underline;"><?php echo esc_html( $sn ); ?></a>
                    <?php endforeach; ?>
                </div>
            </div>

            <div>
                <h3 data-vb-ftr-col1-title><?php echo esc_html( ! empty( $vb_ftr['col1_title'] ) ? $vb_ftr['col1_title'] : 'La Carte' ); ?></h3>
                <ul class="v8-footer-links" data-vb-ftr-col1-links>
                    <?php if ( ! empty( $vb_ftr['col1_links'] ) && is_array( $vb_ftr['col1_links'] ) ) :
                        foreach ( $vb_ftr['col1_links'] as $fl ) :
                            $fu = function_exists( 'pizza_hub_vb_resolve_url' ) ? pizza_hub_vb_resolve_url( $fl['url'] ?? '#' ) : ( $fl['url'] ?? '#' );
                            if ( 0 === strpos( (string) ( $fl['url'] ?? '' ), '#' ) && '' !== $base ) $fu = $base . $fl['url'];
                            ?>
                            <li><a href="<?php echo esc_url( $fu ); ?>"><?php echo esc_html( $fl['label'] ?? '' ); ?></a></li>
                        <?php endforeach;
                    else : ?>
                        <li><a href="<?php echo esc_url( ph_sf_url( '/commander/' ) ); ?>">Toute la carte</a></li>
                        <li><a href="<?php echo esc_url( $base . '#best-sellers' ); ?>">Nos Best-Sellers</a></li>
                        <li><a href="<?php echo esc_url( ph_sf_url( '/commander/' ) . '#cat-burgers-smash' ); ?>">Burgers</a></li>
                        <li><a href="<?php echo esc_url( ph_sf_url( '/commander/' ) . '#cat-pizzas' ); ?>">Pizzas</a></li>
                        <li><a href="<?php echo esc_url( ph_sf_url( '/commander/' ) . '#cat-desserts' ); ?>">Desserts &amp; Boissons</a></li>
                    <?php endif; ?>
                </ul>
            </div>

            <div>
                <h3 data-vb-ftr-col2-title><?php echo esc_html( ! empty( $vb_ftr['col2_title'] ) ? $vb_ftr['col2_title'] : 'Infos & Légal' ); ?></h3>
                <ul class="v8-footer-links" data-vb-ftr-col2-links>
                    <?php if ( ! empty( $vb_ftr['col2_links'] ) && is_array( $vb_ftr['col2_links'] ) ) :
                        foreach ( $vb_ftr['col2_links'] as $fl ) :
                            $fu = function_exists( 'pizza_hub_vb_resolve_url' ) ? pizza_hub_vb_resolve_url( $fl['url'] ?? '#' ) : ( $fl['url'] ?? '#' );
                            ?>
                            <li><a href="<?php echo esc_url( $fu ); ?>"><?php echo esc_html( $fl['label'] ?? '' ); ?></a></li>
                        <?php endforeach;
                    else : ?>
                        <li><a href="<?php echo esc_url( ph_sf_url( '/suivi-commande/' ) ); ?>">Suivre ma commande</a></li>
                        <li><a href="<?php echo esc_url( ph_sf_url( '/faq-allergenes/' ) ); ?>">Allergènes (UE)</a></li>
                        <li><a href="<?php echo esc_url( ph_sf_url( '/infos-acces/' ) ); ?>">Infos &amp; Accès</a></li>
                        <li><a href="<?php echo esc_url( ph_sf_url( '/mentions-legales/' ) ); ?>">Mentions légales &amp; CGV</a></li>
                    <?php endif; ?>
                </ul>
            </div>

            <div>
                <h3 data-vb-ftr-col3-title><?php echo esc_html( ! empty( $vb_ftr['col3_title'] ) ? $vb_ftr['col3_title'] : 'Nous trouver' ); ?></h3>
                <p data-vb-ftr-address style="margin:0 0 8px;font-size:14.5px;opacity:0.88;"><?php echo esc_html( $address ); ?></p>
                <p data-vb-ftr-hours style="margin:0 0 8px;font-size:14.5px;opacity:0.88;"><?php echo esc_html( $hours ); ?></p>
                <p data-vb-ftr-phone style="margin:0;font-size:15px;font-weight:800;"><?php echo esc_html( $phone ); ?></p>
            </div>
        </div>

        <div class="v8-footer-giant-brand" aria-hidden="true"<?php if ( ! $vb_ftr_giant ) echo ' style="display:none;"'; ?>><?php echo esc_html( $brand_name ); ?></div>

        <div class="v8-footer-bottom">
            <span data-vb-ftr-copyright><?php echo esc_html( ! empty( $vb_ftr['copyright_text'] ) ? $vb_ftr['copyright_text'] : ( '© ' . gmdate( 'Y' ) . ' ' . $brand_name . ' — Tous droits réservés.' ) ); ?></span>
            <span data-vb-ftr-bottom-right><?php echo esc_html( $vb_ftr_bot ); ?></span>
        </div>
    </div>
</footer>

<!-- Accélérateur #7 : Barre Panier Sticky Bas d'Écran -->
<div class="v8-sticky-cart-bar" id="v8-sticky-cart-bar">
    <button type="button" class="v8-sticky-cart-btn" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
        <span class="v8-sticky-cart-qty">0 article</span>
        <span>VOIR MON PANIER</span>
        <span class="ph-tabular"><span class="js-ph-cart-total">0,00 &euro;</span></span>
    </button>
</div>

<script>
window.PH_V8_FREE_THRESHOLD = <?php echo wp_json_encode( $free_threshold ); ?>;
</script>
<?php if ( file_exists( $v8_js_abs ) ) : ?>
<script type="module" src="<?php echo esc_url( get_stylesheet_directory_uri() . $v8_js_rel . '?ver=' . rawurlencode( $v8_ver ) ); ?>"></script>
<?php endif; ?>

<?php include get_stylesheet_directory() . '/includes/customizer-drawers.php'; ?>
<?php wp_footer(); ?>
</body>
</html>
