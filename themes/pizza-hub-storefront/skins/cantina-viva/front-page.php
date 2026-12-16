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
    $hero_img = content_url( '/plugins/pizza-hub-manager/assets/demo-images/ph-bur-bacon.jpg' );
}
?>

<main id="cv-main" class="cv-main">
    <section class="cv-hero">
        <div class="cv-container cv-hero-grid">
            <div class="cv-hero-copy">                <h1 class="cv-hero-title">Tacos Minute. Braise &amp; Guacamole.</h1>
                <p class="cv-hero-lead">
                    Tortillas de maïs nixtamalisé pressées à la main, viandes marinées 24 heures aux piments doux et salsas fraîches pilées au mortier de pierre.
                </p>
                <div class="cv-hero-actions">
                    <a href="#carte" class="cv-btn cv-btn-primary">Commander en Ligne</a>
                    <a href="#cat-burgers-smash" class="cv-btn cv-btn-outline">Les Spécialités Grill</a>
                </div>
            </div>
            <div class="cv-hero-visual">
                <div class="cv-hero-halo"></div>
                <div class="cv-hero-frame">
                    <img src="<?php echo esc_url( $hero_img ); ?>" alt="Tacos &amp; Grillades" class="cv-hero-img" />
                    <span class="cv-hero-tag">ESPECIAL DEL DÍA</span>
                </div>
            </div>
        </div>
    </section>

    <!-- BARRE CATÉGORIES -->
    <nav class="cv-cat-bar" id="cv-cat-bar">
        <div class="cv-container cv-cat-track">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $pcount = count( $by_group[ $cslug ] ?? array() );
                ?>
                <button
                    type="button"
                    class="cv-cat-btn <?php echo ( 'burgers-smash' === $cslug ) ? 'is-active' : ''; ?>"
                    data-cat="<?php echo esc_attr( $cslug ); ?>"
                    onclick="window.cvFilterCat && window.cvFilterCat('<?php echo esc_attr( $cslug ); ?>')"
                >
                    <span class="cv-cat-svg"><?php echo ph_sf_get_category_svg( $cslug ); ?></span>
                    <span class="cv-cat-label"><?php echo esc_html( $cinfo['label'] ); ?></span>
                    <span class="cv-cat-badge"><?php echo (int) $pcount; ?></span>
                </button>
            <?php endforeach; ?>
        </div>
    </nav>

    <!-- EL MENU -->
    <section id="carte" class="cv-sec cv-sec-catalog">
        <div class="cv-container">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $cat_products = $by_group[ $cslug ] ?? array();
                if ( empty( $cat_products ) ) continue;
                ?>
                <div class="cv-cat-section" data-cat-section="<?php echo esc_attr( $cslug ); ?>" id="cat-<?php echo esc_attr( $cslug ); ?>">
                    <div class="cv-cat-head">
                        <h2 class="cv-cat-title"><?php echo esc_html( $cinfo['label'] ); ?></h2>
                        <span class="cv-cat-sub"><?php echo esc_html( $cinfo['sub'] ); ?></span>
                    </div>

                    <div class="cv-grid">
                        <?php foreach ( $cat_products as $prod ) :
                            $pdata  = ph_sf_serialize_product( $prod );
                            $is_oos = ( 'outofstock' === $pdata['stock_status'] );
                            ?>
                            <article
                                class="cv-card <?php echo $is_oos ? 'is-oos' : ''; ?>"
                                data-ph-id="<?php echo esc_attr( $pdata['id'] ); ?>"
                                data-ph-category="<?php echo esc_attr( $cslug ); ?>"
                                onclick="<?php echo ! $is_oos ? 'window.phOpenProductAction && window.phOpenProductAction(' . esc_attr( $pdata['id'] ) . ')' : ''; ?>"
                            >
                                <div class="cv-card-img-wrap">
                                    <img src="<?php echo esc_url( $pdata['image'] ); ?>" alt="<?php echo esc_attr( $pdata['name'] ); ?>" loading="lazy" />
                                </div>
                                <div class="cv-card-body">
                                    <h3 class="cv-card-title"><?php echo esc_html( $pdata['name'] ); ?></h3>
                                    <p class="cv-card-desc"><?php echo esc_html( $pdata['desc'] ); ?></p>
                                    <div class="cv-card-foot">
                                        <div class="cv-card-price"><?php echo number_format( $pdata['price'], 2, ',', ' ' ); ?> &euro;</div>
                                        <button type="button" class="cv-btn-add" onclick="event.stopPropagation(); window.phOpenProductAction && window.phOpenProductAction(<?php echo esc_attr( $pdata['id'] ); ?>)">
                                            Ajouter +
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
