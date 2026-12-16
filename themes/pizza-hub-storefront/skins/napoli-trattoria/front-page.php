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
        $by_group['pizzas'][] = $p;
    }

    if ( empty( $hero_img ) && 'pizzas' === $grp ) {
        $thumb = get_the_post_thumbnail_url( $p->get_id(), 'large' );
        if ( $thumb ) {
            $hero_img = $thumb;
        }
    }
}

if ( empty( $hero_img ) ) {
    $hero_img = content_url( '/plugins/pizza-hub-manager/assets/demo-images/ph-piz-margherita.jpg' );
}
?>

<main id="nt-main" class="nt-main">
    <!-- HERO EDITORIAL TRATTORIA -->
    <section class="nt-hero">
        <div class="nt-container nt-hero-frame">
            <div class="nt-hero-inner">                <h1 class="nt-hero-title">L'Autentica Pizza Napoletana.</h1>
                <p class="nt-hero-lead">
                    Impasto a lenta maturazione naturale di 48 ore, farina di grano tenero tipo 00, pomodori San Marzano DOP e fiordilatte fresco tagliato a mano. Cotta a 450°C in 90 secondi.
                </p>
                <div class="nt-hero-actions">
                    <a href="#carte" class="nt-btn nt-btn-primary">Scopri il Menu Tradizionale</a>
                    <a href="#cat-pizzas" class="nt-btn nt-btn-outline">Le Nostre Pizze</a>
                </div>
            </div>
            <div class="nt-hero-img-wrap">
                <img src="<?php echo esc_url( $hero_img ); ?>" alt="Pizza Napoletana Tradizionale" class="nt-hero-img" />
            </div>
        </div>
    </section>

    <!-- SOMMARIO BARRE CATÉGORIES -->
    <nav class="nt-cat-bar" id="nt-cat-bar">
        <div class="nt-container nt-cat-track">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $pcount = count( $by_group[ $cslug ] ?? array() );
                ?>
                <button
                    type="button"
                    class="nt-cat-btn <?php echo ( 'pizzas' === $cslug ) ? 'is-active' : ''; ?>"
                    data-cat="<?php echo esc_attr( $cslug ); ?>"
                    onclick="window.ntFilterCat && window.ntFilterCat('<?php echo esc_attr( $cslug ); ?>')"
                >
                    <span class="nt-cat-svg"><?php echo ph_sf_get_category_svg( $cslug ); ?></span>
                    <span class="nt-cat-label"><?php echo esc_html( $cinfo['label'] ); ?></span>
                    <span class="nt-cat-badge"><?php echo (int) $pcount; ?></span>
                </button>
            <?php endforeach; ?>
        </div>
    </nav>

    <!-- MENU TRATTORIA PAR CATÉGORIE -->
    <section id="carte" class="nt-sec nt-sec-menu">
        <div class="nt-container">
            <?php foreach ( $catalog_cats as $cslug => $cinfo ) :
                $cat_products = $by_group[ $cslug ] ?? array();
                if ( empty( $cat_products ) ) continue;
                ?>
                <div class="nt-cat-section" data-cat-section="<?php echo esc_attr( $cslug ); ?>" id="cat-<?php echo esc_attr( $cslug ); ?>">
                    <div class="nt-cat-head">
                        <div class="nt-cat-title-wrap">
                            <span class="nt-cat-rule"></span>
                            <h2 class="nt-cat-title"><?php echo esc_html( $cinfo['label'] ); ?></h2>
                            <span class="nt-cat-rule"></span>
                        </div>
                        <p class="nt-cat-sub"><?php echo esc_html( $cinfo['sub'] ); ?></p>
                    </div>

                    <div class="nt-grid">
                        <?php foreach ( $cat_products as $prod ) :
                            $pdata  = ph_sf_serialize_product( $prod );
                            $is_oos = ( 'outofstock' === $pdata['stock_status'] );
                            ?>
                            <article
                                class="nt-card <?php echo $is_oos ? 'is-oos' : ''; ?>"
                                data-ph-id="<?php echo esc_attr( $pdata['id'] ); ?>"
                                data-ph-category="<?php echo esc_attr( $cslug ); ?>"
                                onclick="<?php echo ! $is_oos ? 'window.phOpenProductAction && window.phOpenProductAction(' . esc_attr( $pdata['id'] ) . ')' : ''; ?>"
                            >
                                <div class="nt-card-img-wrap">
                                    <img src="<?php echo esc_url( $pdata['image'] ); ?>" alt="<?php echo esc_attr( $pdata['name'] ); ?>" loading="lazy" />
                                </div>
                                <div class="nt-card-body">
                                    <div class="nt-card-head">
                                        <h3 class="nt-card-title"><?php echo esc_html( $pdata['name'] ); ?></h3>
                                        <div class="nt-card-price"><?php echo number_format( $pdata['price'], 2, ',', ' ' ); ?> &euro;</div>
                                    </div>
                                    <p class="nt-card-desc"><?php echo esc_html( $pdata['desc'] ); ?></p>
                                    <div class="nt-card-foot">
                                        <span class="nt-card-badge">San Marzano DOP</span>
                                        <button type="button" class="nt-btn-add" onclick="event.stopPropagation(); window.phOpenProductAction && window.phOpenProductAction(<?php echo esc_attr( $pdata['id'] ); ?>)">
                                            + Aggiungi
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
