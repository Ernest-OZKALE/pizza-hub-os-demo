<?php
/**
 * Template Name: Page Commande Dédiée (/commander/)
 * Expérience de commande fluide, spacieuse et alignée avec panier latéral persistant sur Desktop (>=1280px).
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

get_header();

$skin       = function_exists( 'ph_sf_get_active_skin_slug' ) ? ph_sf_get_active_skin_slug() : 'american-diner';
$branding   = function_exists( 'ph_sf_get_branding' ) ? ph_sf_get_branding() : array();
$brand_name = function_exists( 'ph_sf_get_brand_display_name' ) ? ph_sf_get_brand_display_name( $branding ) : ( get_bloginfo( 'name' ) ?: 'Mon Restaurant' );
$plan       = function_exists( 'ph_sf_get_theme_catalog_plan' ) ? ph_sf_get_theme_catalog_plan( $skin ) : array();

$all_products = function_exists( 'wc_get_products' ) ? wc_get_products( array(
    'status'  => 'publish',
    'limit'   => -1,
    'orderby' => 'menu_order title',
    'order'   => 'ASC',
) ) : array();

$preferred_order = $plan['order'] ?? array(
    'menus-box'     => 5,
    'formules'      => 6,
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
    $placed = false;
    $terms  = get_the_terms( $prod->get_id(), 'product_cat' );
    if ( ! is_wp_error( $terms ) && ! empty( $terms ) ) {
        foreach ( $terms as $pt ) {
            if ( isset( $products_by_cat[ $pt->slug ] ) ) {
                $products_by_cat[ $pt->slug ][] = $prod;
                $placed = true;
                break;
            }
        }
    }
    if ( ! $placed ) {
        $fk = ph_sf_product_filter_key( $prod );
        if ( isset( $products_by_cat[ $fk ] ) ) $products_by_cat[ $fk ][] = $prod;
    }
}

$catalog_categories = array();
foreach ( $valid_categories as $cat ) {
    if ( ! empty( $products_by_cat[ $cat['slug'] ] ) ) $catalog_categories[] = $cat;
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

<main id="main-content" class="v9-order-page">
    <!-- Bandeau Titre sobre & aéré -->
    <?php
    $vb_cmd = function_exists( 'pizza_hub_vb_get_runtime_globals' ) ? ( pizza_hub_vb_get_runtime_globals()['commander'] ?? array() ) : array();
    $cmd_title = ! empty( $vb_cmd['title'] ) ? $vb_cmd['title'] : ( 'La Carte — ' . $brand_name );
    $cmd_sub   = ! empty( $vb_cmd['subtitle'] ) ? $vb_cmd['subtitle'] : 'Sélectionnez vos plats, personnalisez en un geste et validez votre commande.';
    ?>
    <section class="v9-order-hero">
        <div class="v8-container">
            <h1 class="v8-section-title" style="margin:0 0 6px;"><?php echo esc_html( $cmd_title ); ?></h1>
            <p class="v8-section-sub" style="margin:0;"><?php echo esc_html( $cmd_sub ); ?></p>
        </div>
    </section>

    <!-- Barre Catégories Sticky + Recherche instantanée -->
    <div class="v8-carte-sticky" id="carte-explorer">
        <div class="v8-container">
            <div class="v8-sticky-top-row">
                <div class="v8-cat-pills-row" role="tablist" aria-label="Catégories">
                    <button type="button" class="carte-tab-btn is-active" data-cat="all" onclick="window.phSelectCatTab && window.phSelectCatTab('all', false)">
                        <span>Toute la carte</span>
                    </button>
                    <?php foreach ( $catalog_categories as $cat ) :
                        $cslug = $cat['slug'];
                        $cname = $short_tab_labels[ $cslug ] ?? $cat['name'];
                        ?>
                        <button type="button" class="carte-tab-btn" data-cat="<?php echo esc_attr( $cslug ); ?>" onclick="window.phSelectCatTab && window.phSelectCatTab('<?php echo esc_attr( $cslug ); ?>', false)">
                            <span><?php echo esc_html( $cname ); ?></span>
                        </button>
                    <?php endforeach; ?>
                </div>

                <div class="v8-search-box">
                    <span class="v8-search-icon" aria-hidden="true">
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    </span>
                    <input type="search" id="ph-search-input" class="v8-search-input js-ph-search-input" placeholder="Rechercher un plat, un ingrédient..." aria-label="Rechercher dans la carte" />
                    <button type="button" id="ph-search-clear" class="search-clear" aria-label="Effacer">&times;</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Workspace 2 Colonnes (>= 1280px) : Grille Produits Respirante + Panier Latéral Persistant -->
    <section class="v8-container v9-order-layout" id="catalog-container" data-default-cat="all">
        <div class="v9-order-catalog-col">
            <div id="ph-empty-search" class="empty-state">
                <p style="font-size:18px;font-weight:700;margin:0 0 8px;">Aucun plat trouvé pour ce filtre</p>
                <p style="font-size:15px;color:var(--ph-text-muted);margin:0 0 18px;">Essayez un autre mot-clé ou réinitialisez les filtres.</p>
                <button type="button" class="v8-btn-cta" onclick="window.phResetCatalogFilters && window.phResetCatalogFilters();">Voir toute la carte</button>
            </div>

            <div id="menu">
                <?php foreach ( $catalog_categories as $cat ) :
                    $cslug = $cat['slug'];
                    $cname = $plan['labels'][ $cslug ] ?? $cat['name'];
                    $csub  = $plan['subtitles'][ $cslug ] ?? '';
                    $items = $products_by_cat[ $cslug ] ?? array();
                    if ( empty( $items ) ) continue;
                    ?>
                    <section class="cat-section dish-cat-section" id="cat-<?php echo esc_attr( $cslug ); ?>" data-cat-section="<?php echo esc_attr( $cslug ); ?>" data-dish-cat="1">
                        <div class="cat-section-head">
                            <div>
                                <h2 class="cat-section-title"><?php echo esc_html( $cname ); ?></h2>
                                <?php if ( '' !== $csub ) : ?>
                                    <p class="cat-section-sub"><?php echo esc_html( $csub ); ?></p>
                                <?php endif; ?>
                            </div>
                            <span class="cat-section-count"><?php echo count( $items ); ?> <?php echo count( $items ) > 1 ? 'plats' : 'plat'; ?></span>
                        </div>
                        <div class="v9-order-grid">
                            <?php foreach ( $items as $prod ) :
                                ph_sf_render_product_card( $prod );
                            endforeach; ?>
                        </div>
                    </section>
                <?php endforeach; ?>
            </div>
        </div>

        <!-- Panier Latéral Persistant sur Desktop (>= 1280px) -->
        <aside class="v9-desktop-cart" aria-label="Votre panier en direct">
            <div class="v9-desktop-cart-card">
                <div class="v9-desktop-cart-head">
                    <h2 style="margin:0;font-size:18px;">Votre panier</h2>
                    <span class="v8-cart-count js-ph-cart-count">0</span>
                </div>
                <div id="v9-side-cart-items" class="v9-desktop-cart-body">
                    <p style="margin:24px 0;text-align:center;color:var(--ph-text-muted);font-size:14px;">Ajoutez vos plats préférés pour démarrer votre commande.</p>
                </div>
                <div class="v9-desktop-cart-foot">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;font-weight:800;font-size:16px;">
                        <span>Total TTC</span>
                        <span class="js-ph-cart-total ph-tabular" style="color:var(--ph-primary);">0,00 &euro;</span>
                    </div>
                    <button type="button" class="v8-btn-cta" style="width:100%;justify-content:center;" onclick="window.phOpenCartDrawer && window.phOpenCartDrawer()">
                        Valider mon panier
                    </button>
                </div>
            </div>
        </aside>
    </section>
</main>

<script>
(function () {
    // Synchronise le panier latéral persistant sur /commander/ avec le localStorage du moteur commande
    function fmtEur(v) { return (parseFloat(v || 0) || 0).toFixed(2).replace('.', ',') + ' €'; }
    function esc(s) { return String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m])); }
    function syncSideCart() {
        const box = document.getElementById('v9-side-cart-items');
        if (!box) return;
        let items = [];
        try {
            const key = (window.PH_ENGINE_CONFIG && window.PH_ENGINE_CONFIG.cartKey) || 'pizza_hub_sf_cart_v4';
            items = JSON.parse(localStorage.getItem(key) || '[]');
            if (!Array.isArray(items)) items = [];
        } catch (e) { items = []; }

        if (!items.length) {
            box.innerHTML = '<p style="margin:24px 0;text-align:center;color:var(--ph-text-muted);font-size:14px;">Ajoutez vos plats préférés pour démarrer votre commande.</p>';
            return;
        }
        box.innerHTML = items.map(it => {
            const qty = Math.max(1, parseInt(it.qty, 10) || 1);
            const tot = (Number(it.price || 0) * qty);
            const opts = [it.menuTierLabel, it.size, it.crust, it.menuSide, it.menuDrink].filter(Boolean).join(' • ');
            return `<div class="v9-side-item">
                <div style="min-width:0;flex:1;">
                    <div style="font-weight:700;font-size:14px;line-height:1.25;">${esc(it.name)}</div>
                    ${opts ? `<div style="font-size:12px;color:var(--ph-text-muted);margin-top:2px;">${esc(opts)}</div>` : ''}
                    <div class="ph-tabular" style="font-weight:800;font-size:13.5px;color:var(--ph-primary);margin-top:4px;">${fmtEur(tot)}</div>
                </div>
                <div class="v9-side-qty">
                    <button type="button" data-ph-qty-uid="${esc(it.uid)}" data-ph-qty-delta="-1" aria-label="Retirer">−</button>
                    <span class="ph-tabular">${qty}</span>
                    <button type="button" data-ph-qty-uid="${esc(it.uid)}" data-ph-qty-delta="1" aria-label="Ajouter">+</button>
                </div>
            </div>`;
        }).join('');
    }
    window.addEventListener('DOMContentLoaded', () => {
        syncSideCart();
        setInterval(syncSideCart, 600);
        // Si ancre #cat-<slug>, sélectionne la catégorie automatiquement
        const hash = window.location.hash || '';
        if (hash.startsWith('#cat-')) {
            const slug = hash.replace('#cat-', '').trim();
            if (slug && typeof window.phSelectCatTab === 'function') {
                setTimeout(() => window.phSelectCatTab(slug, true), 150);
            }
        }
    });
})();
</script>

<?php get_footer(); ?>
