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
    $hero_img = content_url( '/plugins/pizza-hub-manager/assets/demo-images/ph-side-sticks.jpg' );
}
?>

<main id="gk-main" class="gk-main">
    <section class="gk-hero">
        <div class="gk-container gk-hero-grid">
            <div class="gk-hero-copy">                <h1 class="gk-hero-title">Fraîcheur Absolue. Énergie Pure.</h1>
                <p class="gk-hero-lead">
                    Ingrédients bruts et biologiques récoltés auprès de maraîchers locaux. Céréales complètes, légumes croquants de saison et sauces maison riches en saveurs.
                </p>
                <div class="gk-hero-actions">
                    <a href="#carte" class="gk-btn gk-btn-primary">Composer mon Bowl</a>
                    <a href="#cat-burgers-smash" class="gk-btn gk-btn-outline">Nos Recettes du Jour</a>
                </div>
            </div>
            <div class="gk-hero-visual">
                <div class="gk-hero-frame">
                    <img src="<?php echo esc_url( $hero_img ); ?>" alt="Bowls &amp; Ingrédients Frais" class="gk-hero-img" />
                    <span class="gk-hero-tag">100% FRAIS // FAIT MAISON</span>
                </div>
            </div>
        </div>
    </section>

    <!-- BARRE CATÉGORIES BIOLOGIQUE -->
    <nav class="gk-cat-bar" id="gk-cat-bar">
        <div class="gk-container gk-cat-track">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $pcount = count( $by_group[ $cslug ] ?? array() );
                ?>
                <button
                    type="button"
                    class="gk-cat-btn <?php echo ( 'burgers-smash' === $cslug ) ? 'is-active' : ''; ?>"
                    data-cat="<?php echo esc_attr( $cslug ); ?>"
                    onclick="window.gkFilterCat && window.gkFilterCat('<?php echo esc_attr( $cslug ); ?>')"
                >
                    <span class="gk-cat-svg"><?php echo ph_sf_get_category_svg( $cslug ); ?></span>
                    <span class="gk-cat-label"><?php echo esc_html( $cinfo['label'] ); ?></span>
                    <span class="gk-cat-badge"><?php echo (int) $pcount; ?></span>
                </button>
            <?php endforeach; ?>
        </div>
    </nav>

    <!-- LA CARTE NATURELLE -->
    <section id="carte" class="gk-sec gk-sec-catalog">
        <div class="gk-container">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $cat_products = $by_group[ $cslug ] ?? array();
                if ( empty( $cat_products ) ) continue;
                ?>
                <div class="gk-cat-section" data-cat-section="<?php echo esc_attr( $cslug ); ?>" id="cat-<?php echo esc_attr( $cslug ); ?>">
                    <div class="gk-cat-head">
                        <h2 class="gk-cat-title"><?php echo esc_html( $cinfo['label'] ); ?></h2>
                        <span class="gk-cat-sub"><?php echo esc_html( $cinfo['sub'] ); ?></span>
                    </div>

                    <div class="gk-grid">
                        <?php foreach ( $cat_products as $prod ) :
                            $pdata  = ph_sf_serialize_product( $prod );
                            $is_oos = ( 'outofstock' === $pdata['stock_status'] );
                            ?>
                            <article
                                class="gk-card <?php echo $is_oos ? 'is-oos' : ''; ?>"
                                data-ph-id="<?php echo esc_attr( $pdata['id'] ); ?>"
                                data-ph-category="<?php echo esc_attr( $cslug ); ?>"
                                onclick="<?php echo ! $is_oos ? 'window.phOpenProductAction && window.phOpenProductAction(' . esc_attr( $pdata['id'] ) . ')' : ''; ?>"
                            >
                                <div class="gk-card-img-wrap">
                                    <img src="<?php echo esc_url( $pdata['image'] ); ?>" alt="<?php echo esc_attr( $pdata['name'] ); ?>" loading="lazy" />
                                </div>
                                <div class="gk-card-body">
                                    <h3 class="gk-card-title"><?php echo esc_html( $pdata['name'] ); ?></h3>
                                    <p class="gk-card-desc"><?php echo esc_html( $pdata['desc'] ); ?></p>
                                    <div class="gk-card-foot">
                                        <div class="gk-card-price"><?php echo number_format( $pdata['price'], 2, ',', ' ' ); ?> &euro;</div>
                                        <button type="button" class="gk-btn-add" onclick="event.stopPropagation(); window.phOpenProductAction && window.phOpenProductAction(<?php echo esc_attr( $pdata['id'] ); ?>)">
                                            Choisir +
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
