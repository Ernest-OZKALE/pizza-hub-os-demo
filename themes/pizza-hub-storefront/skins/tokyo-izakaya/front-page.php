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
    $hero_img = content_url( '/plugins/pizza-hub-manager/assets/demo-images/ph-side-tenders.jpg' );
}
?>

<main id="ti-main" class="ti-main">
    <section class="ti-hero">
        <div class="ti-container ti-hero-grid">
            <div class="ti-hero-copy">                <h1 class="ti-hero-title">Simplicité. Rigueur. Umami.</h1>
                <p class="ti-hero-lead">
                    Bouillons riches mijotés 16 heures, nouilles artisanales fermes, viandes braisées au feu de bois et street food tokyoïte saisie minute au wok.
                </p>
                <div class="ti-hero-actions">
                    <a href="#carte" class="ti-btn ti-btn-primary">Commander en Ligne</a>
                    <a href="#cat-burgers-smash" class="ti-btn ti-btn-outline">Les Spécialités</a>
                </div>
            </div>
            <div class="ti-hero-visual">
                <div class="ti-hero-frame">
                    <img src="<?php echo esc_url( $hero_img ); ?>" alt="Tokyo Izakaya Signature" class="ti-hero-img" />
                    <span class="ti-hero-badge">厳選 // SIGNATURE</span>
                </div>
            </div>
        </div>
    </section>

    <!-- BARRE CATÉGORIES JAPONAISE -->
    <nav class="ti-cat-bar" id="ti-cat-bar">
        <div class="ti-container ti-cat-track">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $pcount = count( $by_group[ $cslug ] ?? array() );
                ?>
                <button
                    type="button"
                    class="ti-cat-btn <?php echo ( 'burgers-smash' === $cslug ) ? 'is-active' : ''; ?>"
                    data-cat="<?php echo esc_attr( $cslug ); ?>"
                    onclick="window.tiFilterCat && window.tiFilterCat('<?php echo esc_attr( $cslug ); ?>')"
                >
                    <span class="ti-cat-svg"><?php echo ph_sf_get_category_svg( $cslug ); ?></span>
                    <span class="ti-cat-label"><?php echo esc_html( $cinfo['label'] ); ?></span>
                    <span class="ti-cat-badge"><?php echo (int) $pcount; ?></span>
                </button>
            <?php endforeach; ?>
        </div>
    </nav>

    <!-- LA CARTE -->
    <section id="carte" class="ti-sec ti-sec-catalog">
        <div class="ti-container">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $cat_products = $by_group[ $cslug ] ?? array();
                if ( empty( $cat_products ) ) continue;
                ?>
                <div class="ti-cat-section" data-cat-section="<?php echo esc_attr( $cslug ); ?>" id="cat-<?php echo esc_attr( $cslug ); ?>">
                    <div class="ti-cat-head">
                        <h2 class="ti-cat-title"><?php echo esc_html( $cinfo['label'] ); ?></h2>
                        <span class="ti-cat-sub"><?php echo esc_html( $cinfo['sub'] ); ?></span>
                    </div>

                    <div class="ti-grid">
                        <?php foreach ( $cat_products as $prod ) :
                            $pdata  = ph_sf_serialize_product( $prod );
                            $is_oos = ( 'outofstock' === $pdata['stock_status'] );
                            ?>
                            <article
                                class="ti-card <?php echo $is_oos ? 'is-oos' : ''; ?>"
                                data-ph-id="<?php echo esc_attr( $pdata['id'] ); ?>"
                                data-ph-category="<?php echo esc_attr( $cslug ); ?>"
                                onclick="<?php echo ! $is_oos ? 'window.phOpenProductAction && window.phOpenProductAction(' . esc_attr( $pdata['id'] ) . ')' : ''; ?>"
                            >
                                <div class="ti-card-img-wrap">
                                    <img src="<?php echo esc_url( $pdata['image'] ); ?>" alt="<?php echo esc_attr( $pdata['name'] ); ?>" loading="lazy" />
                                </div>
                                <div class="ti-card-body">
                                    <div class="ti-card-head">
                                        <h3 class="ti-card-title"><?php echo esc_html( $pdata['name'] ); ?></h3>
                                        <div class="ti-card-price"><?php echo number_format( $pdata['price'], 2, ',', ' ' ); ?> &euro;</div>
                                    </div>
                                    <p class="ti-card-desc"><?php echo esc_html( $pdata['desc'] ); ?></p>
                                    <div class="ti-card-foot">
                                        <span class="ti-card-badge">Recette Minute</span>
                                        <button type="button" class="ti-btn-add" onclick="event.stopPropagation(); window.phOpenProductAction && window.phOpenProductAction(<?php echo esc_attr( $pdata['id'] ); ?>)">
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
