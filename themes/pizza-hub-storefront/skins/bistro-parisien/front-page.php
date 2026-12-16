<?php
if ( ! defined( 'ABSPATH' ) ) exit;
get_header();

$branding = ph_sf_get_branding();
$products = function_exists( 'wc_get_products' ) ? wc_get_products( array(
    'status'  => 'publish',
    'limit'   => -1,
    'orderby' => 'menu_order title',
    'order'   => 'ASC',
) ) : array();

$catalog_cats = ph_sf_get_catalog_categories();
$by_group     = array();
foreach ( array_keys( $catalog_cats ) as $ck ) {
    $by_group[ $ck ] = array();
}

$hero_img = '';
foreach ( $products as $p ) {
    $grp = ph_sf_product_filter_key( $p );
    if ( isset( $by_group[ $grp ] ) ) {
        $by_group[ $grp ][] = $p;
    } else {
        $by_group['burgers-smash'][] = $p;
    }

    if ( empty( $hero_img ) ) {
        $thumb = get_the_post_thumbnail_url( $p->get_id(), 'large' );
        if ( $thumb ) $hero_img = $thumb;
    }
}
if ( empty( $hero_img ) ) {
    $hero_img = content_url( '/plugins/pizza-hub-manager/assets/demo-images/ph-bur-chicken-crispy.jpg' );
}
?>

<main id="bp-main" class="bp-main">
    <section class="bp-hero">
        <div class="bp-container bp-hero-frame">
            <div class="bp-hero-inner">                <h1 class="bp-hero-title">L'Art de Vivre &amp; de Bien Manger.</h1>
                <p class="bp-hero-lead">
                    Cuisine généreuse et soignée préparée à la commande. Produits français rigoureusement sélectionnés auprès d'artisans régionaux et cuissons maîtrisées au millimètre.
                </p>
                <div class="bp-hero-actions">
                    <a href="#carte" class="bp-btn bp-btn-primary">Découvrir la Carte du Jour</a>
                    <a href="#cat-burgers-smash" class="bp-btn bp-btn-outline">Les Plats Signatures</a>
                </div>
            </div>
            <div class="bp-hero-img-wrap">
                <img src="<?php echo esc_url( $hero_img ); ?>" alt="Spécialité Brasserie" class="bp-hero-img" />
            </div>
        </div>
    </section>

    <!-- SOMMAIRE DES METS -->
    <nav class="bp-cat-bar" id="bp-cat-bar">
        <div class="bp-container bp-cat-track">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $pcount = count( $by_group[ $cslug ] ?? array() );
                ?>
                <button
                    type="button"
                    class="bp-cat-btn <?php echo ( 'menus-box' === $cslug ) ? 'is-active' : ''; ?>"
                    data-cat="<?php echo esc_attr( $cslug ); ?>"
                    onclick="window.bpFilterCat && window.bpFilterCat('<?php echo esc_attr( $cslug ); ?>')"
                >
                    <span class="bp-cat-svg"><?php echo ph_sf_get_category_svg( $cslug ); ?></span>
                    <span class="bp-cat-label"><?php echo esc_html( $cinfo['label'] ); ?></span>
                    <span class="bp-cat-badge"><?php echo (int) $pcount; ?></span>
                </button>
            <?php endforeach; ?>
        </div>
    </nav>

    <!-- LA CARTE -->
    <section id="carte" class="bp-sec bp-sec-catalog">
        <div class="bp-container">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $cat_products = $by_group[ $cslug ] ?? array();
                if ( empty( $cat_products ) ) continue;
                ?>
                <div class="bp-cat-section" data-cat-section="<?php echo esc_attr( $cslug ); ?>" id="cat-<?php echo esc_attr( $cslug ); ?>">
                    <div class="bp-cat-head">
                        <h2 class="bp-cat-title"><?php echo esc_html( $cinfo['label'] ); ?></h2>
                        <span class="bp-cat-sub"><?php echo esc_html( $cinfo['sub'] ); ?></span>
                    </div>

                    <div class="bp-grid">
                        <?php foreach ( $cat_products as $prod ) :
                            $pdata  = ph_sf_serialize_product( $prod );
                            $is_oos = ( 'outofstock' === $pdata['stock_status'] );
                            ?>
                            <article
                                class="bp-card <?php echo $is_oos ? 'is-oos' : ''; ?>"
                                data-ph-id="<?php echo esc_attr( $pdata['id'] ); ?>"
                                data-ph-category="<?php echo esc_attr( $cslug ); ?>"
                                onclick="<?php echo ! $is_oos ? 'window.phOpenProductAction && window.phOpenProductAction(' . esc_attr( $pdata['id'] ) . ')' : ''; ?>"
                            >
                                <div class="bp-card-img-wrap">
                                    <img src="<?php echo esc_url( $pdata['image'] ); ?>" alt="<?php echo esc_attr( $pdata['name'] ); ?>" loading="lazy" />
                                </div>
                                <div class="bp-card-body">
                                    <div class="bp-card-head">
                                        <h3 class="bp-card-title"><?php echo esc_html( $pdata['name'] ); ?></h3>
                                        <div class="bp-card-price"><?php echo number_format( $pdata['price'], 2, ',', ' ' ); ?> &euro;</div>
                                    </div>
                                    <p class="bp-card-desc"><?php echo esc_html( $pdata['desc'] ); ?></p>
                                    <div class="bp-card-foot">
                                        <span class="bp-card-badge">Fait Maison</span>
                                        <button type="button" class="bp-btn-add" onclick="event.stopPropagation(); window.phOpenProductAction && window.phOpenProductAction(<?php echo esc_attr( $pdata['id'] ); ?>)">
                                            Commander
                                        </button>
                                    </div>
                                </div>
                            </article>
                        <?php endforeach; ?>
                    </div>
                </div>
            <?php endforeach; ?>
        </div>
    </section>
</main>

<?php get_footer(); ?>
