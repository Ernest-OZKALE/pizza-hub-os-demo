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
        $by_group['desserts'][] = $p;
    }

    if ( empty( $hero_img ) && 'desserts' === $grp ) {
        $thumb = get_the_post_thumbnail_url( $p->get_id(), 'large' );
        if ( $thumb ) $hero_img = $thumb;
    }
}
if ( empty( $hero_img ) ) {
    $hero_img = content_url( '/plugins/pizza-hub-manager/assets/demo-images/ph-des-tiramisu.jpg' );
}
?>

<main id="msu-main" class="msu-main">
    <section class="msu-hero">
        <div class="msu-container msu-hero-frame">
            <div class="msu-hero-inner">                <h1 class="msu-hero-title">L'Art Délicat de la Pâtisserie.</h1>
                <p class="msu-hero-lead">
                    Beurre AOP Charentes-Poitou, gousses de vanille Bourbon de Madagascar, chocolats de dégustation grands crus et créations pâtissières préparées chaque matin par nos chefs.
                </p>
                <div class="msu-hero-actions">
                    <a href="#carte" class="msu-btn msu-btn-primary">Découvrir les Douceurs</a>
                    <a href="#cat-desserts" class="msu-btn msu-btn-outline">Nos Créations</a>
                </div>
            </div>
            <div class="msu-hero-img-wrap">
                <img src="<?php echo esc_url( $hero_img ); ?>" alt="Haute Pâtisserie" class="msu-hero-img" />
            </div>
        </div>
    </section>

    <!-- BARRE CATÉGORIES -->
    <nav class="msu-cat-bar" id="msu-cat-bar">
        <div class="msu-container msu-cat-track">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $pcount = count( $by_group[ $cslug ] ?? array() );
                ?>
                <button
                    type="button"
                    class="msu-cat-btn <?php echo ( 'desserts' === $cslug ) ? 'is-active' : ''; ?>"
                    data-cat="<?php echo esc_attr( $cslug ); ?>"
                    onclick="window.msuFilterCat && window.msuFilterCat('<?php echo esc_attr( $cslug ); ?>')"
                >
                    <span class="msu-cat-svg"><?php echo ph_sf_get_category_svg( $cslug ); ?></span>
                    <span class="msu-cat-label"><?php echo esc_html( $cinfo['label'] ); ?></span>
                    <span class="msu-cat-badge"><?php echo (int) $pcount; ?></span>
                </button>
            <?php endforeach; ?>
        </div>
    </nav>

    <!-- LA GALERIE GOURMANDE -->
    <section id="carte" class="msu-sec msu-sec-catalog">
        <div class="msu-container">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $cat_products = $by_group[ $cslug ] ?? array();
                if ( empty( $cat_products ) ) continue;
                ?>
                <div class="msu-cat-section" data-cat-section="<?php echo esc_attr( $cslug ); ?>" id="cat-<?php echo esc_attr( $cslug ); ?>">
                    <div class="msu-cat-head">
                        <h2 class="msu-cat-title"><?php echo esc_html( $cinfo['label'] ); ?></h2>
                        <span class="msu-cat-sub"><?php echo esc_html( $cinfo['sub'] ); ?></span>
                    </div>

                    <div class="msu-grid">
                        <?php foreach ( $cat_products as $prod ) :
                            $pdata  = ph_sf_serialize_product( $prod );
                            $is_oos = ( 'outofstock' === $pdata['stock_status'] );
                            ?>
                            <article
                                class="msu-card <?php echo $is_oos ? 'is-oos' : ''; ?>"
                                data-ph-id="<?php echo esc_attr( $pdata['id'] ); ?>"
                                data-ph-category="<?php echo esc_attr( $cslug ); ?>"
                                onclick="<?php echo ! $is_oos ? 'window.phOpenProductAction && window.phOpenProductAction(' . esc_attr( $pdata['id'] ) . ')' : ''; ?>"
                            >
                                <div class="msu-card-img-wrap">
                                    <img src="<?php echo esc_url( $pdata['image'] ); ?>" alt="<?php echo esc_attr( $pdata['name'] ); ?>" loading="lazy" />
                                </div>
                                <div class="msu-card-body">
                                    <div class="msu-card-head">
                                        <h3 class="msu-card-title"><?php echo esc_html( $pdata['name'] ); ?></h3>
                                        <div class="msu-card-price"><?php echo number_format( $pdata['price'], 2, ',', ' ' ); ?> &euro;</div>
                                    </div>
                                    <p class="msu-card-desc"><?php echo esc_html( $pdata['desc'] ); ?></p>
                                    <div class="msu-card-foot">
                                        <span class="msu-card-badge">Fait Main</span>
                                        <button type="button" class="msu-btn-add" onclick="event.stopPropagation(); window.phOpenProductAction && window.phOpenProductAction(<?php echo esc_attr( $pdata['id'] ); ?>)">
                                            Déguster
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
