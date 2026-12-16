<?php
/**
 * Page d'Accueil V9.0 — Vitrine de Marque en 6 Sections Équilibrées (PLUS toute la carte dessus !).
 * Toute la carte complète se commande sur `/commander/`.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

get_header();

$skin       = function_exists( 'ph_sf_get_active_skin_slug' ) ? ph_sf_get_active_skin_slug() : 'american-diner';
$branding   = function_exists( 'ph_sf_get_branding' ) ? ph_sf_get_branding() : array();
$mod_cfg    = function_exists( 'pizza_hub_get_modular_config' ) ? pizza_hub_get_modular_config() : array();
$mod_flags  = isset( $mod_cfg['modules'] ) && is_array( $mod_cfg['modules'] ) ? $mod_cfg['modules'] : array();
$mod_design = isset( $mod_cfg['design'] ) && is_array( $mod_cfg['design'] ) ? $mod_cfg['design'] : array();
$bento_cfg  = function_exists( 'ph_sf_get_bento_preset' ) ? ph_sf_get_bento_preset( $skin ) : array();
$brand_name = function_exists( 'ph_sf_get_brand_display_name' ) ? ph_sf_get_brand_display_name( $branding ) : ( get_bloginfo( 'name' ) ?: 'Mon Restaurant' );
$is_preview = ! empty( $_GET['palette'] ) || ! empty( $_GET['ph_preview_template'] ) || ! empty( $_GET['theme'] );
$base_3d    = trailingslashit( get_stylesheet_directory_uri() ) . 'assets/studio-3d/';
$order_url  = function_exists( 'ph_sf_url' ) ? ph_sf_url( '/commander/' ) : home_url( '/commander/' );

$is_bold_hero = in_array( $skin, array( 'american-diner', 'cheesy-grill', 'flame-express', 'sweet-scoop', 'midnight-bucket' ), true );
$has_checkered = in_array( $skin, array( 'american-diner', 'midnight-bucket' ), true );

$address  = ! empty( $branding['address'] ) ? $branding['address'] : '48 Avenue de la République, 93170 Bagnolet';
$hours    = ! empty( $branding['hours'] ) ? $branding['hours'] : 'Lun - Dim : 11h30 - 14h30 / 18h00 - 23h00';
$phone    = ! empty( $branding['phone'] ) ? $branding['phone'] : '01 48 55 12 34';
$maps_url = ! empty( $branding['maps_url'] ) ? $branding['maps_url'] : ( 'https://www.google.com/maps/search/?api=1&query=' . rawurlencode( $address ) );

$hero_headline    = ! empty( $branding['hero_headline'] ) ? $branding['hero_headline'] : wp_strip_all_tags( str_replace( array( '<br />', '<br>' ), ' ', $bento_cfg['title_html'] ?? 'CUISINÉ MINUTE, SERVI CHAUD.' ) );
$hero_subheadline = ! empty( $branding['hero_subheadline'] ) ? $branding['hero_subheadline'] : ( $bento_cfg['sub'] ?? 'Ingrédients frais et recettes généreuses préparées minute à la commande.' );
$hero_subheadline = preg_replace( '/\s*en\s+\d+\s*(?:–|-)?\s*\d*\s*min\.?/iu', '', $hero_subheadline );

$best_sellers_limit = max( 4, min( 8, intval( $mod_flags['webShowHomepageBestSellersCount'] ?? 6 ) ) );
$show_story         = ! isset( $mod_flags['webEnableStorySection'] ) || ! empty( $mod_flags['webEnableStorySection'] );
$show_reviews       = ! isset( $mod_flags['webEnableReviewsSection'] ) || ! empty( $mod_flags['webEnableReviewsSection'] );

$all_products = function_exists( 'wc_get_products' ) ? wc_get_products( array(
    'status'  => 'publish',
    'limit'   => -1,
    'orderby' => 'menu_order title',
    'order'   => 'ASC',
) ) : array();

$plan            = function_exists( 'ph_sf_get_theme_catalog_plan' ) ? ph_sf_get_theme_catalog_plan( $skin ) : array();
$preferred_order = $plan['order'] ?? array(
    'menus-box'     => 5,
    'burgers-smash' => 10,
    'pizzas'        => 20,
    'sides-entrees' => 30,
    'sides-tapas'   => 35,
    'desserts'      => 40,
    'boissons'      => 50,
);

$raw_terms        = get_terms( array( 'taxonomy' => 'product_cat', 'hide_empty' => true ) );
$valid_categories = array();
if ( ! is_wp_error( $raw_terms ) && ! empty( $raw_terms ) ) {
    foreach ( $raw_terms as $term ) {
        $slug_low = strtolower( $term->slug );
        if ( in_array( $slug_low, array( 'uncategorized', 'non-classe', 'non-classee' ), true ) ) continue;
        $valid_categories[] = array(
            'slug'  => $term->slug,
            'name'  => $term->name,
            'order' => $preferred_order[ $term->slug ] ?? 100,
        );
    }
}
usort( $valid_categories, function ( $a, $b ) {
    return ( $a['order'] === $b['order'] ) ? strcmp( $a['name'], $b['name'] ) : ( $a['order'] - $b['order'] );
} );

$products_by_cat = array();
foreach ( $valid_categories as $c ) {
    $products_by_cat[ $c['slug'] ] = array();
}
foreach ( $all_products as $prod ) {
    $terms = get_the_terms( $prod->get_id(), 'product_cat' );
    if ( ! is_wp_error( $terms ) && ! empty( $terms ) ) {
        foreach ( $terms as $pt ) {
            if ( isset( $products_by_cat[ $pt->slug ] ) ) {
                $products_by_cat[ $pt->slug ][] = $prod;
                break;
            }
        }
    }
}

$catalog_categories = array();
foreach ( $valid_categories as $cat ) {
    if ( ! empty( $products_by_cat[ $cat['slug'] ] ) ) $catalog_categories[] = $cat;
}
$featured_categories = array_slice( $catalog_categories, 0, 4 );

$custom_hero = trim( (string) ( $mod_design['heroImageUrl'] ?? ( $branding['hero_image_url'] ?? '' ) ) );
$hero_dish_src = ( '' !== $custom_hero && ! $is_preview ) ? $custom_hero : ( $bento_cfg['hero_png'] ?? ( $base_3d . 'hero-coral-smash.png' ) );
$custom_story  = trim( (string) ( $mod_design['storyImageUrl'] ?? ( $branding['story_image_url'] ?? '' ) ) );

// Sélection « Nos Best-Sellers » uniquement (4 à 6 produits phares max)
$best_sellers = array();
foreach ( $all_products as $p ) {
    if ( 'outofstock' === $p->get_stock_status() ) continue;
    $fk = ph_sf_product_filter_key( $p );
    if ( in_array( $fk, array( 'boissons', 'sauces' ), true ) ) continue;
    $ser = ph_sf_serialize_product( $p );
    if ( ! empty( $ser['is_popular'] ) ) $best_sellers[] = $p;
    if ( count( $best_sellers ) >= $best_sellers_limit ) break;
}
if ( count( $best_sellers ) < $best_sellers_limit ) {
    foreach ( $all_products as $p ) {
        if ( 'outofstock' === $p->get_stock_status() || in_array( $p, $best_sellers, true ) ) continue;
        $fk = ph_sf_product_filter_key( $p );
        if ( in_array( $fk, array( 'boissons', 'sauces' ), true ) ) continue;
        $best_sellers[] = $p;
        if ( count( $best_sellers ) >= $best_sellers_limit ) break;
    }
}

$short_tab_labels = array(
    'menus-box'     => 'Menus & Box',
    'formules'      => 'Formules',
    'burgers-smash' => 'Burgers',
    'pizzas'        => 'Pizzas',
    'sides-entrees' => 'Sides & Tenders',
    'sides-tapas'   => 'Sides',
    'desserts'      => 'Desserts',
    'boissons'      => 'Boissons',
);
?>

<main id="main-content">
<?php
if ( function_exists( 'pizza_hub_vb_has_layout' ) && function_exists( 'pizza_hub_vb_render_page_blocks' ) && pizza_hub_vb_has_layout( 'front' ) ) :
    pizza_hub_vb_render_page_blocks( 'front' );
else :
?>
    <!-- =====================================================================
         SECTION 1 : HERO DE MARQUE BIEN CADRÉ & GOURMAND (CTA -> /commander/)
         ===================================================================== -->
    <?php if ( $is_bold_hero ) : ?>
    <section class="v8-hero" aria-label="Présentation">
        <div class="ph-food-pattern-layer" aria-hidden="true"></div>
        <div class="v8-container v8-hero-grid">
            <div class="v8-hero-copy">
                <h1 class="v8-hero-title"><?php echo esc_html( $hero_headline ); ?></h1>
                <p class="v8-hero-sub"><?php echo esc_html( $hero_subheadline ); ?></p>
                <div class="v8-hero-ctas">
                    <a href="<?php echo esc_url( $order_url ); ?>" class="v8-btn-cta">Voir la carte &amp; Commander</a>
                    <a href="#best-sellers" class="v8-btn-outline">Nos Best-Sellers</a>
                </div>
                <div class="v8-hero-reassurance">
                    <span>&#10003; Préparé minute</span>
                    <span>&#10003; Ingrédients frais du jour</span>
                    <span>&#10003; Sur place ou à emporter</span>
                </div>
            </div>

            <div class="v8-hero-stage">
                <div class="v8-hero-bg-word" aria-hidden="true"><?php echo esc_html( $brand_name ); ?></div>
                <img src="<?php echo esc_url( $hero_dish_src ); ?>" alt="<?php echo esc_attr( $brand_name ); ?>" class="v8-hero-dish" fetchpriority="high" />
            </div>
        </div>
    </section>
    <?php else : ?>
    <section class="v8-hero v8-hero--soft" aria-label="Présentation">
        <div class="v8-container">
            <div class="v8-soft-bento" style="grid-template-columns:1fr;">
                <div class="v8-soft-main">
                    <div class="v8-hero-copy">
                        <h1 class="v8-hero-title"><?php echo esc_html( $hero_headline ); ?></h1>
                        <p class="v8-hero-sub"><?php echo esc_html( $hero_subheadline ); ?></p>
                        <div class="v8-hero-ctas">
                            <a href="<?php echo esc_url( $order_url ); ?>" class="v8-btn-cta">Voir la carte &amp; Commander</a>
                            <a href="#best-sellers" class="v8-btn-outline">Nos Best-Sellers</a>
                        </div>
                    </div>
                    <div class="v8-hero-stage" style="min-height:260px;">
                        <img src="<?php echo esc_url( $hero_dish_src ); ?>" alt="<?php echo esc_attr( $brand_name ); ?>" class="v8-hero-dish" fetchpriority="high" />
                    </div>
                </div>
            </div>
        </div>
    </section>
    <?php endif; ?>

    <?php if ( $has_checkered ) : ?>
        <div class="ph-checkered-ribbon" aria-hidden="true"></div>
    <?php endif; ?>

    <!-- =====================================================================
         SECTION 2 : SÉLECTION « NOS BEST-SELLERS » UNIQUEMENT (4 À 6 MAX)
         ===================================================================== -->
    <?php if ( ! empty( $best_sellers ) ) : ?>
    <section class="v8-lineup-section" id="best-sellers" aria-label="Nos Best-Sellers">
        <div class="v8-container">
            <div class="v8-section-head">
                <div>
                    <h2 class="v8-section-title">Nos Best-Sellers</h2>
                    <p class="v8-section-sub">Les recettes préférées de nos clients, préparées minute à la commande.</p>
                </div>
                <a href="<?php echo esc_url( $order_url ); ?>" class="v8-btn-cta" style="min-height:46px;padding:10px 20px;font-size:14px;">Toute la carte</a>
            </div>
            <div class="v9-bestsellers-grid">
                <?php foreach ( $best_sellers as $bs ) :
                    ph_sf_render_product_card( $bs );
                endforeach; ?>
            </div>
            <div style="text-align:center;margin-top:34px;">
                <a href="<?php echo esc_url( $order_url ); ?>" class="v8-btn-cta" style="padding:16px 32px;font-size:16px;">Découvrir toute la carte</a>
            </div>
        </div>
    </section>
    <?php endif; ?>

    <!-- =====================================================================
         SECTION 3 : BENTO « FORMULES & CATÉGORIES » (-> /commander/#cat-...)
         ===================================================================== -->
    <?php if ( ! empty( $featured_categories ) ) : ?>
    <section class="v8-deals-section" id="categories" aria-label="Formules et catégories">
        <div class="v8-container">
            <div class="v8-section-head">
                <div>
                    <h2 class="v8-section-title">Formules &amp; Catégories</h2>
                    <p class="v8-section-sub">Accédez directement à vos envies sur notre carte complète.</p>
                </div>
            </div>
            <div class="v9-home-cat-grid">
                <?php foreach ( $featured_categories as $cat ) :
                    $cslug = $cat['slug'];
                    $cname = $short_tab_labels[ $cslug ] ?? $cat['name'];
                    $items = $products_by_cat[ $cslug ] ?? array();
                    $thumb = ! empty( $items[0] ) ? ( get_the_post_thumbnail_url( $items[0]->get_id(), 'medium_large' ) ?: '' ) : '';
                    ?>
                    <a href="<?php echo esc_url( $order_url . '#cat-' . $cslug ); ?>" class="v8-cat-tile-big">
                        <div class="v8-cat-tile-photo">
                            <?php if ( $thumb ) : ?>
                                <img src="<?php echo esc_url( $thumb ); ?>" alt="<?php echo esc_attr( $cname ); ?>" loading="lazy" />
                            <?php endif; ?>
                        </div>
                        <div class="v8-cat-tile-band">
                            <span class="v8-cat-tile-pill"><?php echo esc_html( $cname ); ?></span>
                            <span class="v8-cat-tile-count"><?php echo count( $items ); ?> <?php echo count( $items ) > 1 ? 'plats' : 'plat'; ?></span>
                        </div>
                    </a>
                <?php endforeach; ?>
            </div>
        </div>
    </section>
    <?php endif; ?>

    <!-- =====================================================================
         SECTION 4 : SAVOIR-FAIRE (ACTIVABLE / DÉSACTIVABLE)
         ===================================================================== -->
    <?php if ( $show_story ) : ?>
    <section class="v8-craft-section" id="notre-cuisine" aria-label="Notre savoir-faire">
        <div class="v8-container">
            <div class="v8-craft-grid">
                <div class="v8-craft-photo">
                    <?php
                    $story_fallback = ! empty( $best_sellers[0] ) ? ( get_the_post_thumbnail_url( $best_sellers[0]->get_id(), 'large' ) ?: $hero_dish_src ) : $hero_dish_src;
                    $story_src = '' !== $custom_story ? $custom_story : $story_fallback;
                    ?>
                    <img src="<?php echo esc_url( $story_src ); ?>" alt="<?php echo esc_attr( $brand_name ); ?> — Savoir-faire" loading="lazy" />
                </div>
                <div>
                    <h2 class="v8-section-title">Notre savoir-faire</h2>
                    <p class="v8-section-sub">Nos engagements de cuisine tenus sur chaque commande.</p>
                    <div class="v8-pillars-list">
                        <div class="v8-pillar-item">
                            <div>
                                <strong style="display:block;font-size:16px;">Pâtes &amp; pains frais chaque matin</strong>
                                <span style="font-size:14.5px;color:var(--ph-text-muted);">Préparations artisanales et ingrédients sélectionnés avec soin.</span>
                            </div>
                        </div>
                        <div class="v8-pillar-item">
                            <div>
                                <strong style="display:block;font-size:16px;">Cuisson minute à la commande</strong>
                                <span style="font-size:14.5px;color:var(--ph-text-muted);">Chaque plat est préparé dès votre validation pour arriver brûlant.</span>
                            </div>
                        </div>
                        <div class="v8-pillar-item">
                            <div>
                                <strong style="display:block;font-size:16px;">Sauces maison &amp; garnitures généreuses</strong>
                                <span style="font-size:14.5px;color:var(--ph-text-muted);">Fromages affinés, légumes frais tranchés du jour et recettes signatures.</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </section>
    <?php endif; ?>

    <!-- =====================================================================
         SECTION 5 : AVIS CLIENTS (ACTIVABLE / DÉSACTIVABLE)
         ===================================================================== -->
    <?php
    $google_review_url = trim( (string) ( $mod_flags['googleReviewUrl'] ?? '' ) );
    if ( $show_reviews && '' !== $google_review_url ) :
    ?>
    <section class="v8-reviews-section" aria-label="Avis clients Google">
        <div class="v8-container">
            <div class="v8-section-head">
                <div>
                    <h2 class="v8-section-title">Vos avis comptent</h2>
                    <p class="v8-section-sub">Consultez les avis vérifiés de nos clients ou partagez votre expérience sur Google.</p>
                </div>
                <a href="<?php echo esc_url( $google_review_url ); ?>" target="_blank" rel="noopener noreferrer" class="v8-btn-cta" style="min-height:46px;padding:10px 20px;font-size:14px;">Voir nos avis sur Google</a>
            </div>
        </div>
    </section>
    <?php endif; ?>

    <!-- =====================================================================
         SECTION 6 : INFOS PRATIQUES & ACCÈS
         ===================================================================== -->
    <section class="v8-info-section" id="infos-acces" aria-label="Nous trouver et horaires">
        <div class="v8-container">
            <div class="v8-info-card">
                <div class="v8-info-col">
                    <h3>Adresse &amp; Accès</h3>
                    <p style="margin:0;font-weight:600;"><?php echo esc_html( $address ); ?></p>
                    <a href="<?php echo esc_url( $maps_url ); ?>" target="_blank" rel="noopener noreferrer" class="v8-card-add-btn" style="align-self:flex-start;margin-top:6px;">Ouvrir dans Maps</a>
                </div>
                <div class="v8-info-col">
                    <h3>Horaires d'ouverture</h3>
                    <p style="margin:0;font-weight:600;"><?php echo esc_html( $hours ); ?></p>
                </div>
                <div class="v8-info-col">
                    <h3>Téléphone &amp; Commande</h3>
                    <p style="margin:0;"><a href="tel:<?php echo esc_attr( preg_replace( '/\s+/', '', $phone ) ); ?>" style="font-family:var(--ph-font-display);font-size:22px;color:var(--ph-primary);"><?php echo esc_html( $phone ); ?></a></p>
                    <a href="<?php echo esc_url( $order_url ); ?>" class="v8-card-add-btn" style="align-self:flex-start;margin-top:6px;">Commander maintenant</a>
                </div>
            </div>
        </div>
    </section>
<?php endif; ?>
</main>

<?php get_footer(); ?>
