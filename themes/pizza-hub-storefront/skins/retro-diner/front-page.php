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
    $hero_img = content_url( '/plugins/pizza-hub-manager/assets/demo-images/ph-bur-classic-smash.jpg' );
}
?>

<main id="rd-main" class="rd-main">
    <section class="rd-hero">
        <div class="rd-container rd-hero-grid">
            <div class="rd-hero-copy">                <h1 class="rd-hero-title">Burgers, Shakes &amp; Golden Fries.</h1>
                <p class="rd-hero-lead">
                    Recettes américaines classiques servies au comptoir : steaks smashés bien dorés, cheddar fondu, frites fraîches et milkshakes maison battus à la main.
                </p>
                <div class="rd-hero-actions">
                    <a href="#carte" class="rd-btn rd-btn-primary">Commander au Comptoir</a>
                    <a href="#cat-burgers-smash" class="rd-btn rd-btn-outline">Nos Burgers Signatures</a>
                </div>
            </div>
            <div class="rd-hero-visual">
                <div class="rd-hero-frame">
                    <img src="<?php echo esc_url( $hero_img ); ?>" alt="Diner Burger &amp; Shakes" class="rd-hero-img" />
                    <span class="rd-hero-stamp">ORIGINAL RECIPE</span>
                </div>
            </div>
        </div>
    </section>

    <!-- BARRE CATÉGORIES DINER -->
    <nav class="rd-cat-bar" id="rd-cat-bar">
        <div class="rd-container rd-cat-track">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $pcount = count( $by_group[ $cslug ] ?? array() );
                ?>
                <button
                    type="button"
                    class="rd-cat-btn <?php echo ( 'burgers-smash' === $cslug ) ? 'is-active' : ''; ?>"
                    data-cat="<?php echo esc_attr( $cslug ); ?>"
                    onclick="window.rdFilterCat && window.rdFilterCat('<?php echo esc_attr( $cslug ); ?>')"
                >
                    <span class="rd-cat-svg"><?php echo ph_sf_get_category_svg( $cslug ); ?></span>
                    <span class="rd-cat-label"><?php echo esc_html( $cinfo['label'] ); ?></span>
                    <span class="rd-cat-badge"><?php echo (int) $pcount; ?></span>
                </button>
            <?php endforeach; ?>
        </div>
    </nav>

    <!-- LA CARTE DU COMPTOIR -->
    <section id="carte" class="rd-sec rd-sec-catalog">
        <div class="rd-container">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $cat_products = $by_group[ $cslug ] ?? array();
                if ( empty( $cat_products ) ) continue;
                ?>
                <div class="rd-cat-section" data-cat-section="<?php echo esc_attr( $cslug ); ?>" id="cat-<?php echo esc_attr( $cslug ); ?>">
                    <div class="rd-cat-head">
                        <h2 class="rd-cat-title"><?php echo esc_html( $cinfo['label'] ); ?></h2>
                        <span class="rd-cat-sub"><?php echo esc_html( $cinfo['sub'] ); ?></span>
                    </div>

                    <div class="rd-grid">
                        <?php foreach ( $cat_products as $prod ) :
                            $pdata  = ph_sf_serialize_product( $prod );
                            $is_oos = ( 'outofstock' === $pdata['stock_status'] );
                            ?>
                            <article
                                class="rd-card <?php echo $is_oos ? 'is-oos' : ''; ?>"
                                data-ph-id="<?php echo esc_attr( $pdata['id'] ); ?>"
                                data-ph-category="<?php echo esc_attr( $cslug ); ?>"
                                onclick="<?php echo ! $is_oos ? 'window.phOpenProductAction && window.phOpenProductAction(' . esc_attr( $pdata['id'] ) . ')' : ''; ?>"
                            >
                                <div class="rd-card-img-wrap">
                                    <img src="<?php echo esc_url( $pdata['image'] ); ?>" alt="<?php echo esc_attr( $pdata['name'] ); ?>" loading="lazy" />
                                </div>
                                <div class="rd-card-body">
                                    <h3 class="rd-card-title"><?php echo esc_html( $pdata['name'] ); ?></h3>
                                    <p class="rd-card-desc"><?php echo esc_html( $pdata['desc'] ); ?></p>
                                    <div class="rd-card-foot">
                                        <div class="rd-card-price"><?php echo number_format( $pdata['price'], 2, ',', ' ' ); ?> &euro;</div>
                                        <button type="button" class="rd-btn-add" onclick="event.stopPropagation(); window.phOpenProductAction && window.phOpenProductAction(<?php echo esc_attr( $pdata['id'] ); ?>)">
                                            Order +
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
