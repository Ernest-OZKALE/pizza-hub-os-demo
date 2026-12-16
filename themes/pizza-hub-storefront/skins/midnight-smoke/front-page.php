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
    // Recherche viande signature braisée
foreach ( $products as $p ) {
    if ( false !== strpos( strtolower( $p->get_name() ), 'truffle' ) || false !== strpos( strtolower( $p->get_name() ), 'bacon' ) ) {
        $thumb = get_the_post_thumbnail_url( $p->get_id(), 'large' );
        if ( $thumb && false === strpos( $thumb, 'piz' ) ) {
            $hero_img = $thumb;
            break;
        }
    }
}
if ( empty( $hero_img ) || false !== strpos( $hero_img, 'piz' ) ) {
    $hero_img = content_url( '/plugins/pizza-hub-manager/assets/demo-images/ph-bur-truffle.jpg' );
}
}
?>

<main id="ms-main" class="ms-main">
    <!-- HERO CINEMATIQUE GOURMET DARK -->
    <section class="ms-hero">
        <div class="ms-container ms-hero-grid">
            <div class="ms-hero-copy">                <h1 class="ms-hero-title">Le Feu. La Braise. L'Exception.</h1>
                <p class="ms-hero-lead">
                    Viandes sélectionnées auprès d'éleveurs passionnés, affinées 30 jours et saisies au charbon de bois. Croûte fumée intense, cœur fondant et sauces truffées signatures.
                </p>
                <div class="ms-hero-actions">
                    <a href="#carte" class="ms-btn ms-btn-primary">Découvrir la Sélection</a>
                    <a href="#cat-burgers-smash" class="ms-btn ms-btn-outline">Les Pièces Maîtresses</a>
                </div>
            </div>
            <div class="ms-hero-visual">
                <div class="ms-hero-glow"></div>
                <div class="ms-hero-img-wrap">
                    <img src="<?php echo esc_url( $hero_img ); ?>" alt="Pièce Maîtresse Braisée" class="ms-hero-img" />
                </div>
            </div>
        </div>
    </section>

    <!-- BARRE CATÉGORIES SOMBRE -->
    <nav class="ms-cat-bar" id="ms-cat-bar">
        <div class="ms-container ms-cat-track">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $pcount = count( $by_group[ $cslug ] ?? array() );
                ?>
                <button
                    type="button"
                    class="ms-cat-btn <?php echo ( 'burgers-smash' === $cslug ) ? 'is-active' : ''; ?>"
                    data-cat="<?php echo esc_attr( $cslug ); ?>"
                    onclick="window.msFilterCat && window.msFilterCat('<?php echo esc_attr( $cslug ); ?>')"
                >
                    <span class="ms-cat-svg"><?php echo ph_sf_get_category_svg( $cslug ); ?></span>
                    <span class="ms-cat-label"><?php echo esc_html( $cinfo['label'] ); ?></span>
                    <span class="ms-cat-badge"><?php echo (int) $pcount; ?></span>
                </button>
            <?php endforeach; ?>
        </div>
    </nav>

    <!-- SÉLECTION PAR CATÉGORIE -->
    <section id="carte" class="ms-sec ms-sec-catalog">
        <div class="ms-container">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $cat_products = $by_group[ $cslug ] ?? array();
                if ( empty( $cat_products ) ) continue;
                ?>
                <div class="ms-cat-section" data-cat-section="<?php echo esc_attr( $cslug ); ?>" id="cat-<?php echo esc_attr( $cslug ); ?>">
                    <div class="ms-cat-head">
                        <h2 class="ms-cat-title"><?php echo esc_html( $cinfo['label'] ); ?></h2>
                        <span class="ms-cat-sub"><?php echo esc_html( $cinfo['sub'] ); ?></span>
                    </div>

                    <div class="ms-grid">
                        <?php foreach ( $cat_products as $prod ) :
                            $pdata  = ph_sf_serialize_product( $prod );
                            $is_oos = ( 'outofstock' === $pdata['stock_status'] );
                            ?>
                            <article
                                class="ms-card <?php echo $is_oos ? 'is-oos' : ''; ?>"
                                data-ph-id="<?php echo esc_attr( $pdata['id'] ); ?>"
                                data-ph-category="<?php echo esc_attr( $cslug ); ?>"
                                onclick="<?php echo ! $is_oos ? 'window.phOpenProductAction && window.phOpenProductAction(' . esc_attr( $pdata['id'] ) . ')' : ''; ?>"
                            >
                                <div class="ms-card-img-wrap">
                                    <img src="<?php echo esc_url( $pdata['image'] ); ?>" alt="<?php echo esc_attr( $pdata['name'] ); ?>" loading="lazy" />
                                </div>
                                <div class="ms-card-body">
                                    <h3 class="ms-card-title"><?php echo esc_html( $pdata['name'] ); ?></h3>
                                    <p class="ms-card-desc"><?php echo esc_html( $pdata['desc'] ); ?></p>
                                    <div class="ms-card-foot">
                                        <div class="ms-card-price"><?php echo number_format( $pdata['price'], 2, ',', ' ' ); ?> &euro;</div>
                                        <button type="button" class="ms-btn-add" onclick="event.stopPropagation(); window.phOpenProductAction && window.phOpenProductAction(<?php echo esc_attr( $pdata['id'] ); ?>)">
                                            Sélectionner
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
