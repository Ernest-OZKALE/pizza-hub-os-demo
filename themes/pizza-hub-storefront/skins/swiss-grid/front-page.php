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

<main id="sg-main" class="sg-main">
    <section class="sg-hero">
        <div class="sg-container sg-hero-grid">
            <div class="sg-hero-copy">                <h1 class="sg-hero-title">Forme &amp; Fonction. Zéro Artifice.</h1>
                <p class="sg-hero-lead">
                    Catalogue rationalisé, chaîne logistique courte, ingrédients bruts d'une traçabilité absolue et cuissons chronométrées pour une régularité irréprochable.
                </p>
                <div class="sg-hero-actions">
                    <a href="#carte" class="sg-btn sg-btn-primary">Consulter le Catalogue</a>
                    <a href="#cat-burgers-smash" class="sg-btn sg-btn-outline">Spécifications Plats</a>
                </div>
            </div>
            <div class="sg-hero-visual">
                <div class="sg-hero-frame">
                    <img src="<?php echo esc_url( $hero_img ); ?>" alt="Restauration Rationnelle" class="sg-hero-img" />
                    <span class="sg-hero-tag">REF.01 // ARCHIVE</span>
                </div>
            </div>
        </div>
    </section>

    <!-- BARRE CATÉGORIES SUISSE -->
    <nav class="sg-cat-bar" id="sg-cat-bar">
        <div class="sg-container sg-cat-track">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $pcount = count( $by_group[ $cslug ] ?? array() );
                ?>
                <button
                    type="button"
                    class="sg-cat-btn <?php echo ( 'burgers-smash' === $cslug ) ? 'is-active' : ''; ?>"
                    data-cat="<?php echo esc_attr( $cslug ); ?>"
                    onclick="window.sgFilterCat && window.sgFilterCat('<?php echo esc_attr( $cslug ); ?>')"
                >
                    <span class="sg-cat-svg"><?php echo ph_sf_get_category_svg( $cslug ); ?></span>
                    <span class="sg-cat-label"><?php echo esc_html( $cinfo['label'] ); ?></span>
                    <span class="sg-cat-badge"><?php echo (int) $pcount; ?></span>
                </button>
            <?php endforeach; ?>
        </div>
    </nav>

    <!-- LE CATALOGUE -->
    <section id="carte" class="sg-sec sg-sec-catalog">
        <div class="sg-container">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $cat_products = $by_group[ $cslug ] ?? array();
                if ( empty( $cat_products ) ) continue;
                ?>
                <div class="sg-cat-section" data-cat-section="<?php echo esc_attr( $cslug ); ?>" id="cat-<?php echo esc_attr( $cslug ); ?>">
                    <div class="sg-cat-head">
                        <h2 class="sg-cat-title"><?php echo esc_html( $cinfo['label'] ); ?></h2>
                        <span class="sg-cat-sub"><?php echo esc_html( $cinfo['sub'] ); ?></span>
                    </div>

                    <div class="sg-grid">
                        <?php foreach ( $cat_products as $prod ) :
                            $pdata  = ph_sf_serialize_product( $prod );
                            $is_oos = ( 'outofstock' === $pdata['stock_status'] );
                            ?>
                            <article
                                class="sg-card <?php echo $is_oos ? 'is-oos' : ''; ?>"
                                data-ph-id="<?php echo esc_attr( $pdata['id'] ); ?>"
                                data-ph-category="<?php echo esc_attr( $cslug ); ?>"
                                onclick="<?php echo ! $is_oos ? 'window.phOpenProductAction && window.phOpenProductAction(' . esc_attr( $pdata['id'] ) . ')' : ''; ?>"
                            >
                                <div class="sg-card-img-wrap">
                                    <img src="<?php echo esc_url( $pdata['image'] ); ?>" alt="<?php echo esc_attr( $pdata['name'] ); ?>" loading="lazy" />
                                </div>
                                <div class="sg-card-body">
                                    <div class="sg-card-head">
                                        <h3 class="sg-card-title"><?php echo esc_html( $pdata['name'] ); ?></h3>
                                        <div class="sg-card-price"><?php echo number_format( $pdata['price'], 2, ',', ' ' ); ?> &euro;</div>
                                    </div>
                                    <p class="sg-card-desc"><?php echo esc_html( $pdata['desc'] ); ?></p>
                                    <div class="sg-card-foot">
                                        <span class="sg-card-badge">STANDARD QUALITÉ</span>
                                        <button type="button" class="sg-btn-add" onclick="event.stopPropagation(); window.phOpenProductAction && window.phOpenProductAction(<?php echo esc_attr( $pdata['id'] ); ?>)">
                                            +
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
