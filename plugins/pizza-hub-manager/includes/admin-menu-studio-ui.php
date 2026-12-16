<?php
/**
 * Pizza Hub OS — Interface Visuelle du Studio Carte & Menu (Zéro WooCommerce)
 *
 * Inspiré des meilleurs éditeurs de carte restauration (Uber Eats Menu Maker,
 * Deliveroo Manager, Square POS) :
 * - Actions primaires toujours visibles (+ Ajouter un plat, + Ajouter une formule, + Nouvelle catégorie)
 * - Barre de catégories horizontale libérant 100 % de la largeur pour les plats
 * - Double affichage Cartes Visuelles / Liste Compacte mémorisé par utilisateur
 * - Sur chaque plat : photo cliquable en 1 clic, prix TTC éditable au clavier,
 *   interrupteur En stock / Épuisé, et boutons Modifier / Dupliquer / Supprimer jamais tronqués
 * - Tiroir fiche plat complet avec aperçu client en direct + création de catégorie à la volée
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Récupère les catégories WooCommerce hors "uncategorized".
 */
function pizza_hub_studio_ui_get_categories() {
    $cats = get_terms( array(
        'taxonomy'   => 'product_cat',
        'hide_empty' => false,
        'orderby'    => 'name',
        'order'      => 'ASC',
    ) );
    if ( is_wp_error( $cats ) || ! is_array( $cats ) ) {
        return array();
    }
    return array_values( array_filter( $cats, function( $c ) {
        return 'uncategorized' !== $c->slug;
    } ) );
}

/**
 * =========================================================================
 * ONGLET 1 : MA CARTE & PLATS (Catalogue visuel + Catégories + Tiroir A à Z)
 * =========================================================================
 */
function pizza_hub_render_menu_studio_panel( $ajax_nonce ) {
    if ( ! function_exists( 'wc_get_products' ) ) {
        echo '<div style="padding:18px;border:1px solid #FECACA;border-radius:12px;background:#FEF2F2;color:#991B1B;font-size:13.5px;">WooCommerce est requis pour gérer votre carte. Activez-le en 1 clic dans l\'onglet <strong>Extensions, SEO &amp; Photos</strong>.</div>';
        return;
    }

    $cats          = pizza_hub_studio_ui_get_categories();
    $option_groups = pizza_hub_studio_get_option_groups();
    $eu_allergens  = pizza_hub_studio_get_eu_allergens();

    $products = wc_get_products( array(
        'limit'   => 300,
        'status'  => array( 'publish', 'draft' ),
        'orderby' => 'menu_order title',
        'order'   => 'ASC',
    ) );

    $cat_map = array();
    foreach ( $cats as $c ) {
        $cat_map[ (int) $c->term_id ] = $c->name;
    }

    // Compteurs de diagnostic qualité
    $diag_no_img  = 0;
    $diag_no_desc = 0;
    $diag_zero    = 0;
    $diag_oos     = 0;
    $diag_formula = 0;
    $diag_draft   = 0;
    $diag_complete = 0;

    foreach ( $products as $p ) {
        $no_ph = '1' === (string) get_post_meta( $p->get_id(), '_ph_no_photo', true );
        $has_i = (bool) $p->get_image_id() || $no_ph;
        $has_d = '' !== trim( wp_strip_all_tags( (string) $p->get_short_description() ) );
        $has_p = (float) $p->get_regular_price() > 0;
        if ( ! $has_i ) $diag_no_img++;
        if ( ! $has_d ) $diag_no_desc++;
        if ( ! $has_p ) $diag_zero++;
        if ( $has_i && $has_d && $has_p ) $diag_complete++;
        if ( 'outofstock' === $p->get_stock_status() ) $diag_oos++;
        if ( '1' === (string) get_post_meta( $p->get_id(), '_ph_is_formula', true ) ) $diag_formula++;
        if ( 'publish' !== $p->get_status() ) $diag_draft++;
    }
    $total_products = count( $products );
    $complete_pct   = $total_products > 0 ? (int) round( ( $diag_complete / $total_products ) * 100 ) : 0;

    $export_url      = wp_nonce_url( admin_url( 'admin-post.php?action=pizza_hub_studio_export_csv' ), 'pizza_hub_export_csv_act' );
    $export_json_url = wp_nonce_url( admin_url( 'admin-post.php?action=pizza_hub_studio_export_json' ), 'pizza_hub_export_json_act' );
    $allergens_url   = wp_nonce_url( admin_url( 'admin-post.php?action=pizza_hub_studio_allergens_pdf' ), 'pizza_hub_allergens_pdf_act' );

    // Produits dans la corbeille WooCommerce (pour restauration 1 clic depuis le Studio)
    $trashed_products = get_posts( array(
        'post_type'      => 'product',
        'post_status'    => 'trash',
        'posts_per_page' => 50,
    ) );

    // Liste des 30 visuels métier embarqués dans le plugin (assets/demo-images/)
    $demo_photos = array();
    $demo_dir    = dirname( __DIR__ ) . '/assets/demo-images';
    $demo_url    = plugins_url( 'assets/demo-images/', dirname( __FILE__ ) );
    if ( is_dir( $demo_dir ) ) {
        $files = @scandir( $demo_dir );
        if ( is_array( $files ) ) {
            foreach ( $files as $f ) {
                if ( preg_match( '/\.(jpe?g|png|webp)$/i', $f ) ) {
                    $label = ucwords( str_replace( array( '-', '_' ), ' ', preg_replace( '/\.[^.]+$/', '', $f ) ) );
                    $demo_photos[] = array(
                        'file'  => $f,
                        'url'   => $demo_url . rawurlencode( $f ),
                        'label' => $label,
                    );
                }
            }
        }
    }
    ?>
    <style>
        .ph-ms-toast { display:none; position:fixed; bottom:24px; right:24px; z-index:100095; padding:12px 18px; border-radius:12px; background:#1C1917; color:#FFFFFF; font-size:13px; font-weight:700; box-shadow:0 14px 32px rgba(0,0,0,0.22); }
        .ph-ms-topbar { display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; padding-bottom:16px; margin-bottom:16px; border-bottom:1px solid rgba(28,25,23,0.09); }
        .ph-ms-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
        .ph-ms-btn { display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:9px 14px; border-radius:10px; font-size:13px; font-weight:700; cursor:pointer; border:1px solid rgba(28,25,23,0.14); background:#FFFFFF; color:#1C1917; text-decoration:none; transition:background-color 140ms cubic-bezier(0.22,1,0.36,1), border-color 140ms ease; line-height:1.2; }
        .ph-ms-btn:hover { background:#F4F4F5; color:#1C1917; }
        .ph-ms-btn.primary { background:#1C1917; color:#FFFFFF; border-color:#1C1917; }
        .ph-ms-btn.primary:hover { background:#292524; color:#FFFFFF; }
        .ph-ms-btn.danger { background:#FEF2F2; color:#B91C1C; border-color:#FECACA; }
        .ph-ms-btn.danger:hover { background:#FEE2E2; color:#991B1B; }
        .ph-ms-btn.sm { padding:6px 11px; font-size:12px; border-radius:8px; }

        /* Barre horizontale de catégories */
        .ph-ms-catbar-wrap { margin-bottom:14px; }
        .ph-ms-catbar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
        .ph-ms-cat-chip { display:inline-flex; align-items:center; gap:7px; padding:8px 13px; border-radius:10px; border:1px solid rgba(28,25,23,0.13); background:#FFFFFF; color:#44403C; font-size:13px; font-weight:700; cursor:pointer; transition:all 130ms ease; }
        .ph-ms-cat-chip:hover { background:#F4F4F5; color:#1C1917; }
        .ph-ms-cat-chip.is-active { background:#1C1917; color:#FFFFFF; border-color:#1C1917; }
        .ph-ms-cat-chip .cnt { font-size:11.5px; opacity:0.72; font-variant-numeric:tabular-nums; }
        .ph-ms-cat-context { display:none; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-top:10px; padding:10px 14px; border-radius:10px; background:#F8F9FA; border:1px solid rgba(28,25,23,0.1); }
        .ph-ms-cat-context.is-show { display:flex; }
        .ph-ms-cat-editor { display:none; align-items:center; gap:8px; flex-wrap:wrap; margin-top:10px; padding:12px 14px; border-radius:10px; background:#F8F9FA; border:1px solid #1C1917; }
        .ph-ms-cat-editor.is-show { display:flex; }

        /* Filtres & Vue */
        .ph-ms-toolbar { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:12px 14px; border-radius:12px; background:#F8F9FA; border:1px solid rgba(28,25,23,0.09); margin-bottom:14px; }
        .ph-ms-filters { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:14px; }
        .ph-ms-qbtn { padding:6px 11px; border-radius:8px; border:1px solid rgba(28,25,23,0.12); background:#FFFFFF; font-size:12px; font-weight:700; color:#44403C; cursor:pointer; }
        .ph-ms-qbtn:hover { background:#F4F4F5; color:#1C1917; }
        .ph-ms-qbtn.is-active { background:#1C1917; color:#FFFFFF; border-color:#1C1917; }
        .ph-ms-qbtn.warn { border-color:#FCD34D; background:#FFFBEB; color:#92400E; }
        .ph-ms-qbtn.warn.is-active { background:#92400E; color:#FFFFFF; border-color:#92400E; }

        .ph-ms-view-toggle { display:inline-flex; border:1px solid rgba(28,25,23,0.14); border-radius:9px; overflow:hidden; background:#FFFFFF; }
        .ph-ms-view-btn { padding:6px 12px; border:none; background:transparent; font-size:12px; font-weight:700; color:#57534E; cursor:pointer; }
        .ph-ms-view-btn.is-active { background:#1C1917; color:#FFFFFF; }

        /* Actions en masse */
        .ph-ms-bulk { display:none; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:12px 16px; border-radius:12px; background:#1C1917; color:#FFFFFF; margin-bottom:14px; font-size:13px; }
        .ph-ms-bulk.is-show { display:flex; }

        /* Grille de cartes plats */
        .ph-ms-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(360px, 1fr)); gap:14px; }
        .ph-ms-grid.is-list { grid-template-columns:1fr; gap:10px; }
        @media (max-width: 780px) { .ph-ms-grid { grid-template-columns:1fr; } }

        .ph-ms-card { background:#FFFFFF; border:1px solid rgba(28,25,23,0.11); border-radius:14px; display:flex; flex-direction:column; justify-content:space-between; overflow:visible; transition:border-color 140ms ease, box-shadow 140ms ease; position:relative; }
        .ph-ms-card-foot { border-radius:0 0 14px 14px; }
        .ph-ms-menu-wrap { position:relative; display:inline-block; }
        .ph-ms-menu-pop { display:none; position:absolute; right:0; top:calc(100% + 6px); min-width:265px; background:#FFFFFF; border:1px solid rgba(28,25,23,0.14); border-radius:13px; box-shadow:0 16px 40px rgba(0,0,0,0.14); padding:6px; z-index:900; }
        .ph-ms-menu-pop.is-open { display:block; }
        .ph-ms-menu-pop.is-up { top:auto; bottom:calc(100% + 6px); min-width:225px; }
        .ph-ms-menu-sec { padding:6px 10px 4px; font-size:11px; font-weight:800; color:#78716C; text-transform:none; border-top:1px solid rgba(28,25,23,0.07); margin-top:4px; }
        .ph-ms-menu-sec:first-child { border-top:none; margin-top:0; }
        .ph-ms-menu-item { display:flex; flex-direction:column; align-items:flex-start; width:100%; padding:8px 10px; border:none; border-radius:8px; background:transparent; color:#1C1917; font-size:12.5px; font-weight:700; text-align:left; cursor:pointer; text-decoration:none; box-sizing:border-box; }
        .ph-ms-menu-item:hover { background:#F4F4F5; color:#1C1917; }
        .ph-ms-menu-item small { font-size:11.2px; font-weight:500; color:#78716C; margin-top:1px; }
        .ph-ms-menu-item.danger { color:#B91C1C; }
        .ph-ms-menu-item.danger:hover { background:#FEF2F2; color:#991B1B; }
        .ph-ms-card:hover { border-color:rgba(28,25,23,0.24); box-shadow:0 6px 20px rgba(28,25,23,0.06); }
        .ph-ms-card.is-oos { border-color:#FECACA; }
        .ph-ms-card.is-draft { opacity:0.82; border-style:dashed; }

        .ph-ms-card-top { padding:14px 16px; display:flex; gap:13px; align-items:flex-start; }
        .ph-ms-photo-btn { position:relative; width:76px; height:76px; border-radius:11px; overflow:hidden; border:1px solid rgba(28,25,23,0.11); background:#F4F4F5; flex-shrink:0; cursor:pointer; padding:0; display:flex; align-items:center; justify-content:center; color:#78716C; font-size:11px; font-weight:700; text-align:center; }
        .ph-ms-photo-btn img { width:100%; height:100%; object-fit:cover; display:block; }
        .ph-ms-photo-btn .ov { position:absolute; inset:0; background:rgba(28,25,23,0.62); color:#FFFFFF; font-size:11px; font-weight:700; display:flex; align-items:center; justify-content:center; opacity:0; transition:opacity 140ms ease; }
        .ph-ms-photo-btn:hover .ov { opacity:1; }

        .ph-ms-info { flex:1; min-width:0; }
        .ph-ms-title-row { display:flex; align-items:flex-start; justify-content:space-between; gap:8px; margin-bottom:4px; }
        .ph-ms-title { font-size:15px; font-weight:800; color:#1C1917; line-height:1.25; margin:0; word-break:break-word; }
        .ph-ms-desc { font-size:12.5px; color:#57534E; line-height:1.4; margin:0 0 8px; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
        .ph-ms-tags { display:flex; gap:5px; flex-wrap:wrap; }
        .ph-ms-tag { display:inline-block; padding:2px 7px; border-radius:6px; font-size:11px; font-weight:700; background:#F4F4F5; color:#44403C; }
        .ph-ms-tag.cat { background:#F1F5F9; color:#1E293B; }
        .ph-ms-tag.oos { background:#FEE2E2; color:#991B1B; }
        .ph-ms-tag.draft { background:#FEF3C7; color:#92400E; }
        .ph-ms-tag.bs { background:#1C1917; color:#FFFFFF; }
        .ph-ms-tag.mg { background:#ECFDF5; color:#065F46; }

        /* Bandeau prix & stock rapide dans la carte */
        .ph-ms-quick { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:10px 16px; background:#F8F9FA; border-top:1px solid rgba(28,25,23,0.07); }
        .ph-ms-price-wrap { display:inline-flex; align-items:center; gap:6px; }
        .ph-ms-price-input { width:88px; padding:6px 9px; border-radius:8px; border:1px solid rgba(28,25,23,0.18); background:#FFFFFF; font-size:14px; font-weight:800; text-align:right; font-variant-numeric:tabular-nums; color:#1C1917; }
        .ph-ms-price-input:focus { border-color:#1C1917; outline:none; }
        .ph-ms-stock-btn { padding:6px 12px; border-radius:8px; border:1px solid transparent; font-size:12px; font-weight:700; cursor:pointer; }
        .ph-ms-stock-btn.is-in { background:#DCFCE7; color:#166534; border-color:#86EFAC; }
        .ph-ms-stock-btn.is-out { background:#FEE2E2; color:#991B1B; border-color:#FCA5A5; }

        /* Pied d'actions toujours lisible */
        .ph-ms-card-foot { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px 16px; background:#FFFFFF; border-top:1px solid rgba(28,25,23,0.07); }
        .ph-ms-card-foot-btns { display:flex; align-items:center; gap:6px; flex-wrap:wrap; flex:1; }

        /* Tiroir latéral produit */
        .ph-ms-drawer-bg { position:fixed; inset:0; background:rgba(20,20,22,0.5); z-index:100080; display:none; justify-content:flex-end; }
        .ph-ms-drawer-bg.is-open { display:flex; }
        .ph-ms-drawer { width:100%; max-width:720px; height:100%; background:#FFFFFF; display:flex; flex-direction:column; box-shadow:-18px 0 48px rgba(0,0,0,0.22); }
        .ph-ms-drawer-head { padding:18px 22px; border-bottom:1px solid rgba(28,25,23,0.09); display:flex; justify-content:space-between; align-items:center; gap:12px; }
        .ph-ms-drawer-body { flex:1; overflow-y:auto; padding:18px 22px; }
        .ph-ms-drawer-foot { padding:14px 22px; border-top:1px solid rgba(28,25,23,0.09); display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:#F8F9FA; }
        .ph-ms-sec { border:1px solid rgba(28,25,23,0.1); border-radius:12px; padding:15px 16px; margin-bottom:14px; background:#FFFFFF; }
        .ph-ms-sec-title { font-size:13.5px; font-weight:800; color:#1C1917; margin:0 0 11px; }
        .ph-ms-acc { border:1px solid rgba(28,25,23,0.1); border-radius:12px; margin-bottom:10px; background:#FFFFFF; overflow:hidden; }
        .ph-ms-acc summary { padding:12px 15px; font-size:13px; font-weight:700; color:#1C1917; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center; background:#F8F9FA; }
        .ph-ms-acc summary::-webkit-details-marker { display:none; }
        .ph-ms-acc-body { padding:14px 15px; border-top:1px solid rgba(28,25,23,0.07); }
        .ph-ms-grid2 { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
        .ph-ms-grid3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px; }
        @media (max-width: 640px) { .ph-ms-grid2, .ph-ms-grid3 { grid-template-columns:1fr; } }
        .ph-ms-chip { display:inline-flex; align-items:center; gap:6px; padding:6px 10px; border-radius:8px; border:1px solid rgba(28,25,23,0.14); background:#FFFFFF; font-size:12.5px; cursor:pointer; }

        /* Aperçu client en direct dans le tiroir */
        .ph-ms-live-preview { display:flex; gap:14px; align-items:center; padding:12px 14px; border-radius:12px; background:#F8F9FA; border:1px solid rgba(28,25,23,0.1); margin-bottom:14px; }
        .ph-ms-lp-img { width:68px; height:68px; border-radius:10px; background:#E5E7EB; overflow:hidden; flex-shrink:0; display:flex; align-items:center; justify-content:center; font-size:11px; color:#57534E; font-weight:700; }
        .ph-ms-lp-img img { width:100%; height:100%; object-fit:cover; }

        /* État vide */
        .ph-ms-empty { text-align:center; padding:42px 24px; border:1px dashed rgba(28,25,23,0.2); border-radius:14px; background:#F8F9FA; }

        /* Ajout express 1 ligne */
        .ph-ms-express { display:none; align-items:center; gap:8px; flex-wrap:wrap; padding:12px 14px; border-radius:12px; background:#F8F9FA; border:1px solid #1C1917; margin-bottom:14px; }
        .ph-ms-express.is-show { display:flex; }

        /* Complétude carte */
        .ph-ms-health { display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; padding:10px 14px; border-radius:11px; background:#FFFFFF; border:1px solid rgba(28,25,23,0.09); margin-bottom:14px; }
        .ph-ms-health-bar { width:160px; height:7px; border-radius:99px; background:#E5E7EB; overflow:hidden; flex-shrink:0; }
        .ph-ms-health-fill { height:100%; background:#16A34A; border-radius:99px; transition:width 240ms ease; }

        /* Drag & Drop */
        .ph-ms-card.is-dragging { opacity:0.45; border-style:dashed; border-color:#1C1917; }
        .ph-ms-card.is-drag-over { border-color:#1C1917; box-shadow:0 0 0 2px rgba(28,25,23,0.16); }
        .ph-ms-drag-handle { cursor:grab; font-size:11.5px; font-weight:700; color:#78716C; padding:3px 7px; border-radius:6px; background:#F4F4F5; border:1px solid rgba(28,25,23,0.08); user-select:none; }
        .ph-ms-drag-handle:active { cursor:grabbing; }

        /* Micro-toggles sur carte (Visible / Best-seller) */
        .ph-ms-mini-toggle { padding:4px 8px; border-radius:7px; border:1px solid rgba(28,25,23,0.13); background:#FFFFFF; color:#57534E; font-size:11.5px; font-weight:700; cursor:pointer; }
        .ph-ms-mini-toggle:hover { background:#F4F4F5; color:#1C1917; }
        .ph-ms-mini-toggle.is-on { background:#1C1917; color:#FFFFFF; border-color:#1C1917; }
        .ph-ms-mini-toggle.is-warn { background:#FEF3C7; color:#92400E; border-color:#FCD34D; }

        /* TVA segmentée dans le tiroir */
        .ph-ms-tax-seg { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; }
        .ph-ms-tax-opt { padding:8px 6px; border-radius:9px; border:1px solid rgba(28,25,23,0.14); background:#FFFFFF; font-size:12px; font-weight:700; color:#44403C; cursor:pointer; text-align:center; }
        .ph-ms-tax-opt.is-active { background:#1C1917; color:#FFFFFF; border-color:#1C1917; }

        /* Modale Aperçu Carte Client */
        .ph-ms-modal-bg { position:fixed; inset:0; background:rgba(20,20,22,0.55); z-index:100085; display:none; align-items:center; justify-content:center; padding:20px; }
        .ph-ms-modal-bg.is-open { display:flex; }
        .ph-ms-modal { width:100%; max-width:920px; max-height:88vh; background:#FFFFFF; border-radius:18px; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.28); }
        .ph-ms-modal-head { padding:16px 22px; border-bottom:1px solid rgba(28,25,23,0.09); display:flex; justify-content:space-between; align-items:center; gap:12px; }
        .ph-ms-modal-body { flex:1; overflow-y:auto; padding:20px 22px; background:#F8F9FA; }
        .ph-ms-prev-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:12px; margin-bottom:22px; }
        .ph-ms-prev-card { background:#FFFFFF; border:1px solid rgba(28,25,23,0.09); border-radius:14px; padding:12px; display:flex; gap:12px; align-items:flex-start; }
        /* Guide interactif pliable */
        .ph-ms-guide { display:none; padding:16px 18px; border-radius:14px; background:#F8F9FA; border:1px solid rgba(28,25,23,0.12); margin-bottom:16px; }
        .ph-ms-guide.is-show { display:block; }
        .ph-ms-guide-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:12px; margin-top:10px; }
        .ph-ms-guide-item { background:#FFFFFF; border:1px solid rgba(28,25,23,0.09); border-radius:11px; padding:12px 14px; }
        .ph-ms-guide-item strong { display:block; font-size:13px; color:#1C1917; margin-bottom:4px; }
        .ph-ms-guide-item p { margin:0; font-size:12.2px; color:#57534E; line-height:1.45; }
        .ph-ms-tip { padding:9px 12px; border-radius:9px; background:#F8F9FA; border:1px solid rgba(28,25,23,0.09); font-size:12px; color:#44403C; line-height:1.45; margin-bottom:10px; }

        /* Aperçu Mobile vs Borne */
        .ph-ms-prev-mobile { max-width:400px; margin:0 auto; background:#FFFFFF; border:1px solid rgba(28,25,23,0.12); border-radius:22px; padding:16px; }
        .ph-ms-prev-mobile .ph-ms-prev-grid { grid-template-columns:1fr; }

        /* Mode Rush Service (Tablette Cuisine) */
        .ph-ms-grid.is-rush { grid-template-columns:1fr; gap:8px; }
        .ph-ms-grid.is-rush .ph-ms-desc,
        .ph-ms-grid.is-rush .ph-ms-tags,
        .ph-ms-grid.is-rush .ph-ms-card-foot,
        .ph-ms-grid.is-rush .ph-ms-price-wrap { display:none; }
        .ph-ms-grid.is-rush .ph-ms-card { flex-direction:row; align-items:center; justify-content:space-between; padding:10px 14px; }
        .ph-ms-grid.is-rush .ph-ms-card-top { padding:0; align-items:center; flex:1; }
        .ph-ms-grid.is-rush .ph-ms-photo-btn { width:52px; height:52px; }
        .ph-ms-grid.is-rush .ph-ms-quick { background:transparent; border:none; padding:0; }
        .ph-ms-grid.is-rush .ph-ms-stock-btn { padding:12px 20px; font-size:14px; min-width:155px; }

        /* Drop photo direct sur carte ou tiroir */
        .ph-ms-photo-btn.is-file-over,
        #ph-f-img-preview.is-file-over { outline:2px dashed #1C1917; outline-offset:2px; background:#F4F4F5; }

        /* Compteur portions - / + sur carte */
        .ph-ms-qty-stepper { display:inline-flex; align-items:center; gap:4px; background:#FFFFFF; border:1px solid rgba(28,25,23,0.16); border-radius:8px; padding:2px 4px; }
        .ph-ms-qty-btn { width:26px; height:26px; border:none; border-radius:6px; background:#F4F4F5; color:#1C1917; font-size:15px; font-weight:800; cursor:pointer; line-height:1; }
        .ph-ms-qty-btn:hover { background:#E5E7EB; }
        .ph-ms-qty-val { min-width:26px; text-align:center; font-size:13px; font-weight:800; font-variant-numeric:tabular-nums; color:#1C1917; }

        /* Toast avec bouton Annuler (Undo) */
        .ph-ms-toast { display:none; position:fixed; bottom:24px; right:24px; z-index:100095; padding:12px 16px; border-radius:12px; background:#1C1917; color:#FFFFFF; font-size:13px; font-weight:700; box-shadow:0 14px 32px rgba(0,0,0,0.22); align-items:center; gap:12px; }
        .ph-ms-toast.is-show { display:flex; }
        .ph-ms-undo-btn { padding:5px 10px; border-radius:7px; border:1px solid rgba(255,255,255,0.35); background:rgba(255,255,255,0.14); color:#FFFFFF; font-size:12px; font-weight:800; cursor:pointer; }
        .ph-ms-undo-btn:hover { background:rgba(255,255,255,0.26); }

        /* Galerie photos métier & multi-photos */
        .ph-ms-demo-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(74px, 1fr)); gap:8px; max-height:210px; overflow-y:auto; padding:10px; border-radius:10px; background:#F8F9FA; border:1px solid rgba(28,25,23,0.1); margin-top:8px; }
        .ph-ms-demo-item { border:1px solid rgba(28,25,23,0.12); border-radius:8px; overflow:hidden; background:#FFFFFF; cursor:pointer; padding:0; text-align:left; }
        .ph-ms-demo-item:hover { border-color:#1C1917; }
        .ph-ms-demo-item img { width:100%; height:56px; object-fit:cover; display:block; }
        .ph-ms-demo-item span { display:block; padding:3px 4px; font-size:10px; font-weight:700; color:#44403C; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .ph-ms-gal-row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:8px; }
        .ph-ms-gal-thumb { position:relative; width:54px; height:54px; border-radius:9px; overflow:hidden; border:1px solid rgba(28,25,23,0.12); }
        .ph-ms-gal-thumb img { width:100%; height:100%; object-fit:cover; }
        .ph-ms-gal-del { position:absolute; top:2px; right:2px; width:18px; height:18px; border-radius:99px; border:none; background:rgba(28,25,23,0.8); color:#FFFFFF; font-size:12px; line-height:1; cursor:pointer; }
    </style>

    <div id="ph-studio-toast" class="ph-ms-toast"></div>

    <!-- EN-TÊTE ET BOUTONS D'ACTION PRINCIPAUX -->
    <div class="ph-ms-topbar">
        <div>
            <h2 style="margin:0 0 4px;font-size:19px;font-weight:800;color:#1C1917;">Ma Carte &amp; Plats</h2>
            <p style="margin:0;font-size:13px;color:#57534E;">
                <?php echo esc_html( count( $products ) . ' plat(s) dans ' . count( $cats ) . ' catégorie(s)' ); ?>
                <?php if ( $diag_oos > 0 ) : ?>
                    — <strong style="color:#B91C1C;"><?php echo esc_html( $diag_oos . ' épuisé(s)' ); ?></strong>
                <?php endif; ?>
                — Toute modification est synchronisée en direct sur votre site, vos bornes, la caisse et les écrans TV.
            </p>
        </div>
        <div class="ph-ms-actions">
            <button type="button" id="ph-st-new-prod-btn" class="ph-ms-btn primary">+ Nouveau plat</button>
            <button type="button" id="ph-st-preview-menu-btn" class="ph-ms-btn">Aperçu client</button>

            <!-- Menu déroulant unique et rangé pour tous les outils avancés -->
            <div class="ph-ms-menu-wrap">
                <button type="button" class="ph-ms-btn ph-ms-menu-trigger" aria-expanded="false">Outils</button>
                <div class="ph-ms-menu-pop">
                    <div class="ph-ms-menu-sec">Création rapide</div>
                    <button type="button" id="ph-st-express-toggle" class="ph-ms-menu-item">
                        <span>Ajout express (1 ligne)</span>
                        <small>Saisir plusieurs plats ou boissons à la suite</small>
                    </button>
                    <button type="button" id="ph-st-new-formula-btn" class="ph-ms-menu-item">
                        <span>Nouvelle formule / menu</span>
                        <small>Plat + accompagnement + boisson avec économie</small>
                    </button>

                    <div class="ph-ms-menu-sec">Qualité, Rentabilité &amp; Conformité</div>
                    <button type="button" id="ph-st-profit-btn" class="ph-ms-menu-item">
                        <span>Rentabilité, TVA &amp; Doublons</span>
                        <small>Marge moyenne, alertes TVA France et doublons</small>
                    </button>
                    <a href="<?php echo esc_url( $allergens_url ); ?>" target="_blank" rel="noopener" class="ph-ms-menu-item">
                        <span>Registre des 14 Allergènes (PDF)</span>
                        <small>Tableau imprimable conforme au règlement INCO</small>
                    </a>

                    <div class="ph-ms-menu-sec">Stock, Sauvegarde &amp; Synchro</div>
                    <?php if ( $diag_oos > 0 ) : ?>
                        <button type="button" id="ph-st-restore-stock-btn" class="ph-ms-menu-item">
                            <span>Tout remettre en stock (<?php echo esc_html( (string) $diag_oos ); ?>)</span>
                            <small>Réactiver tous les plats épuisés en 1 clic</small>
                        </button>
                    <?php endif; ?>
                    <?php if ( ! empty( $trashed_products ) ) : ?>
                        <button type="button" id="ph-st-trash-btn" class="ph-ms-menu-item danger">
                            <span>Corbeille (<?php echo esc_html( (string) count( $trashed_products ) ); ?>)</span>
                            <small>Restaurer ou vider les plats supprimés</small>
                        </button>
                    <?php endif; ?>
                    <a href="<?php echo esc_url( $export_url ); ?>" class="ph-ms-menu-item">
                        <span>Exporter en CSV (Excel)</span>
                        <small>Tableau complet des plats, prix et TVA</small>
                    </a>
                    <a href="<?php echo esc_url( $export_json_url ); ?>" class="ph-ms-menu-item">
                        <span>Sauvegarder la carte (JSON)</span>
                        <small>Copie complète réimportable sur un autre site</small>
                    </a>
                    <button type="button" id="ph-st-import-json-btn" class="ph-ms-menu-item">
                        <span>Importer une carte (JSON)</span>
                        <small>Restaurer ou cloner une carte Pizza Hub</small>
                    </button>
                    <button type="button" id="ph-st-force-sync-btn" class="ph-ms-menu-item">
                        <span>Forcer la synchronisation</span>
                        <small>Mettre à jour Site, Borne, Caisse et TV</small>
                    </button>
                </div>
            </div>
            <input type="file" id="ph-st-import-json-file" accept=".json,application/json" style="display:none;" />

            <button type="button" id="ph-st-guide-toggle" class="ph-ms-btn" style="background:#F8F9FA;">Aide</button>
        </div>
    </div>

    <!-- GUIDE INTERACTIF INTÉGRÉ -->
    <div id="ph-st-guide-box" class="ph-ms-guide">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div>
                <strong style="font-size:14.5px;color:#1C1917;">Guide complet du Studio Carte &amp; Menu</strong>
                <div style="font-size:12.5px;color:#57534E;">Tout ce que vous modifiez ici met à jour automatiquement votre site de commande, vos bornes, la caisse POS et vos écrans TV.</div>
            </div>
            <button type="button" id="ph-st-guide-close" class="ph-ms-btn sm">Masquer le guide</button>
        </div>
        <div class="ph-ms-guide-grid">
            <div class="ph-ms-guide-item">
                <strong>Ajouter un plat ou une formule</strong>
                <p>Utilisez « + Ajouter un plat » pour une fiche complète (photo, allergènes, options, TVA, marge) ou « Ajout express » pour créer une série de boissons ou desserts en quelques secondes.</p>
            </div>
            <div class="ph-ms-guide-item">
                <strong>Modifier en 1 clic pendant le service</strong>
                <p>Cliquez sur la photo pour la changer, tapez directement un nouveau prix + Entrée, cliquez sur « En stock / Épuisé » en cas de rupture, ou sur « Visible / Masqué » pour cacher un plat de saison.</p>
            </div>
            <div class="ph-ms-guide-item">
                <strong>Réordonner ou modifier en masse</strong>
                <p>Glissez-déposez les cartes pour changer leur ordre sur la borne. Cochez plusieurs plats pour appliquer une hausse/baisse en % ou €, arrondir à ,90 €, changer la TVA ou associer une option.</p>
            </div>
            <div class="ph-ms-guide-item">
                <strong>TVA France, promos datées &amp; stock du jour</strong>
                <p>Rappel TVA restauration : 10 % pour les plats chauds et sur place, 5,5 % pour les produits emballés (canettes, desserts scellés), 20 % pour l'alcool. Dans « Modifier », vous pouvez planifier une promo par dates ou limiter le nombre de portions du jour.</p>
            </div>
        </div>
    </div>

    <!-- BARRE AJOUT EXPRESS EN 1 LIGNE (IDÉAL POUR SAISIR PLUSIEURS PLATS D'AFFILÉE) -->
    <div id="ph-st-express-bar" class="ph-ms-express">
        <strong style="font-size:13px;color:#1C1917;">Ajout express :</strong>
        <input type="text" id="ph-ex-name" placeholder="Nom du plat (ex : Coca-Cola 33cl)" class="ph-input" style="flex:1.4;min-width:190px;" />
        <input type="number" step="0.10" min="0" id="ph-ex-price" placeholder="Prix € (ex : 3.50)" class="ph-input" style="width:130px;" />
        <select id="ph-ex-cat" class="ph-input" style="min-width:160px;">
            <option value="0">Sans catégorie</option>
            <?php foreach ( $cats as $c ) : ?>
                <option value="<?php echo esc_attr( (string) $c->term_id ); ?>"><?php echo esc_html( $c->name ); ?></option>
            <?php endforeach; ?>
        </select>
        <button type="button" id="ph-ex-submit" class="ph-ms-btn sm primary">Créer le plat</button>
        <button type="button" id="ph-ex-close" class="ph-ms-btn sm">Fermer</button>
    </div>

    <?php if ( $total_products > 0 ) :
        $last_sync = (string) get_option( 'pizza_hub_last_catalog_sync', '' );
        $chk_cats  = count( $cats ) > 0;
        $chk_price = 0 === $diag_zero;
        $chk_img   = 0 === $diag_no_img;
        $chk_desc  = 0 === $diag_no_desc;
        $chk_opts  = count( $option_groups ) > 0;
        $chk_score = (int) $chk_cats + (int) $chk_price + (int) $chk_img + (int) $chk_desc + (int) $chk_opts;
        ?>
    <!-- BARRE DE COMPLÉTUDE FACTUELLE + CHECKLIST LANCEMENT -->
    <div class="ph-ms-health">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <strong style="font-size:13px;color:#1C1917;">Complétude de votre carte : <?php echo esc_html( $diag_complete . ' / ' . $total_products ); ?> plats complets (<?php echo esc_html( (string) $complete_pct ); ?> %)</strong>
            <div class="ph-ms-health-bar"><div class="ph-ms-health-fill" style="width:<?php echo esc_attr( (string) $complete_pct ); ?>%;"></div></div>
            <button type="button" id="ph-st-checklist-toggle" class="ph-ms-btn sm">Checklist lancement (<?php echo esc_html( $chk_score . '/5' ); ?>)</button>
        </div>
        <span id="ph-st-sync-meta" style="font-size:12px;color:#57534E;">
            <?php echo $last_sync ? esc_html( 'Dernière synchro : ' . $last_sync ) : 'Glissez-déposez les cartes pour réordonner l\'affichage sur votre site et votre borne.'; ?>
        </span>
    </div>

    <div id="ph-st-checklist-box" class="ph-ms-guide" style="margin-top:-6px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <strong style="font-size:14px;color:#1C1917;">Checklist « Ma carte prête à vendre » (<?php echo esc_html( $chk_score . '/5' ); ?>)</strong>
            <button type="button" id="ph-st-checklist-close" class="ph-ms-btn sm">Fermer</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:7px;font-size:13px;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:9px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.09);">
                <span><?php echo $chk_cats ? '[OK]' : '[À faire]'; ?> Au moins 1 catégorie créée (<?php echo esc_html( (string) count( $cats ) ); ?>)</span>
                <?php if ( ! $chk_cats ) : ?><button type="button" class="ph-ms-btn sm" onclick="document.getElementById('ph-st-add-cat-btn')?.click()">Créer une catégorie</button><?php endif; ?>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:9px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.09);">
                <span><?php echo $chk_price ? '[OK]' : '[À faire]'; ?> Tous les plats ont un prix supérieur à 0 € <?php echo $diag_zero > 0 ? esc_html( '(' . $diag_zero . ' à corriger)' ) : ''; ?></span>
                <?php if ( ! $chk_price ) : ?><button type="button" class="ph-ms-btn sm" onclick="document.querySelector('[data-st-qfilter=zero_price]')?.click()">Voir les prix à 0 €</button><?php endif; ?>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:9px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.09);">
                <span><?php echo $chk_img ? '[OK]' : '[À faire]'; ?> Photos renseignées (ou « Sans photo » coché) <?php echo $diag_no_img > 0 ? esc_html( '(' . $diag_no_img . ' restant(s))' ) : ''; ?></span>
                <?php if ( ! $chk_img ) : ?><button type="button" class="ph-ms-btn sm" onclick="document.getElementById('ph-st-fix-photos-btn')?.click()">Compléter les photos</button><?php endif; ?>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:9px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.09);">
                <span><?php echo $chk_desc ? '[OK]' : '[À faire]'; ?> Descriptions / ingrédients renseignés <?php echo $diag_no_desc > 0 ? esc_html( '(' . $diag_no_desc . ' sans description)' ) : ''; ?></span>
                <?php if ( ! $chk_desc ) : ?><button type="button" class="ph-ms-btn sm" onclick="document.querySelector('[data-st-qfilter=no_desc]')?.click()">Filtrer</button><?php endif; ?>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:9px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.09);">
                <span><?php echo $chk_opts ? '[OK]' : '[À faire]'; ?> Groupes d'options / suppléments configurés (<?php echo esc_html( (string) count( $option_groups ) ); ?>)</span>
                <?php if ( ! $chk_opts ) : ?><button type="button" class="ph-ms-btn sm" onclick="if(window.phSwitchMenuTab)window.phSwitchMenuTab('options')">Configurer les options</button><?php endif; ?>
            </div>
        </div>
    </div>
    <?php endif; ?>

    <!-- BARRE DE CATÉGORIES HORIZONTALE (100 % LARGEUR LIBRE POUR LES PLATS) -->
    <div class="ph-ms-catbar-wrap">
        <div class="ph-ms-catbar" id="ph-st-catbar">
            <button type="button" class="ph-ms-cat-chip is-active" data-st-cat="all" data-cname="Toute la carte">
                <span>Toute la carte</span>
                <span class="cnt">(<?php echo esc_html( (string) count( $products ) ); ?>)</span>
            </button>
            <?php foreach ( $cats as $c ) : ?>
                <button type="button" class="ph-ms-cat-chip" data-st-cat="<?php echo esc_attr( (string) $c->term_id ); ?>" data-cname="<?php echo esc_attr( $c->name ); ?>">
                    <span><?php echo esc_html( $c->name ); ?></span>
                    <span class="cnt">(<?php echo esc_html( (string) $c->count ); ?>)</span>
                </button>
            <?php endforeach; ?>
            <button type="button" id="ph-st-add-cat-btn" class="ph-ms-cat-chip" style="border-style:dashed;color:#1C1917;">+ Catégorie</button>
        </div>

        <!-- Actions directes sur la catégorie sélectionnée -->
        <div id="ph-st-cat-context" class="ph-ms-cat-context">
            <div style="font-size:13px;font-weight:700;color:#1C1917;">
                Catégorie : <span id="ph-st-cat-ctx-name"></span>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <button type="button" id="ph-st-ctx-add-prod" class="ph-ms-btn sm primary">+ Plat ici</button>
                <div class="ph-ms-menu-wrap">
                    <button type="button" class="ph-ms-btn sm ph-ms-menu-trigger">Gérer la catégorie</button>
                    <div class="ph-ms-menu-pop">
                        <button type="button" id="ph-st-ctx-rename" class="ph-ms-menu-item"><span>Renommer</span><small>Modifier le titre de la catégorie</small></button>
                        <button type="button" id="ph-st-ctx-pause-cat" class="ph-ms-menu-item"><span>Pause cuisine (tout épuiser)</span><small>Couper tous les plats de cette catégorie</small></button>
                        <button type="button" id="ph-st-ctx-resume-cat" class="ph-ms-menu-item"><span>Tout remettre en stock</span><small>Réactiver tous les plats de cette catégorie</small></button>
                        <button type="button" id="ph-st-ctx-delete" class="ph-ms-menu-item danger"><span>Supprimer la catégorie</span><small>Les plats restent sur votre carte</small></button>
                    </div>
                </div>
            </div>
        </div>

        <!-- Formulaire inline Création / Renommage catégorie -->
        <div id="ph-st-cat-form" class="ph-ms-cat-editor">
            <input type="hidden" id="ph-st-cat-id" value="0" />
            <strong id="ph-st-cat-form-label" style="font-size:13px;color:#1C1917;">Nouvelle catégorie :</strong>
            <input type="text" id="ph-st-cat-name" placeholder="Ex : Pizzas, Burgers, Desserts, Boissons..." class="ph-input" style="flex:1;min-width:220px;max-width:380px;" />
            <button type="button" id="ph-st-cat-save" class="ph-ms-btn sm primary">Enregistrer la catégorie</button>
            <button type="button" id="ph-st-cat-cancel" class="ph-ms-btn sm">Annuler</button>
        </div>
    </div>

    <!-- BARRE DE RECHERCHE, SÉLECTION MULTIPLE ET MODE D'AFFICHAGE -->
    <div class="ph-ms-toolbar">
        <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:220px;flex-wrap:wrap;">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;color:#1C1917;cursor:pointer;">
                <input type="checkbox" id="ph-st-check-all" />
                Tout sélectionner
            </label>
            <input type="search" id="ph-st-search" placeholder="Rechercher par nom, ingrédient ou allergène..." style="flex:1;min-width:200px;max-width:300px;padding:8px 11px;border-radius:9px;border:1px solid rgba(28,25,23,0.16);font-size:13px;background:#FFFFFF;" />
            <select id="ph-st-filter-extra" class="ph-input" style="padding:7px 10px;font-size:12.5px;background:#FFFFFF;" title="Filtrer par poste cuisine ou TVA">
                <option value="all">Tous postes &amp; TVA</option>
                <option value="kds:hot">Poste : Chaud / Four</option>
                <option value="kds:fryer">Poste : Friteuse / Snacks</option>
                <option value="kds:cold">Poste : Froid / Desserts</option>
                <option value="kds:direct">Poste : Bar / Boissons</option>
                <option value="tax:10">TVA : 10 %</option>
                <option value="tax:5.5">TVA : 5,5 %</option>
                <option value="tax:20">TVA : 20 %</option>
            </select>
            <select id="ph-st-sort" class="ph-input" style="padding:7px 10px;font-size:12.5px;background:#FFFFFF;" title="Trier l'affichage">
                <option value="custom">Tri : Ordre de la carte</option>
                <option value="name_asc">Tri : Nom (A à Z)</option>
                <option value="price_asc">Tri : Prix croissant</option>
                <option value="price_desc">Tri : Prix décroissant</option>
                <option value="margin_asc">Tri : Marge croissante</option>
            </select>
            <button type="button" id="ph-st-save-sort-btn" class="ph-ms-btn sm primary" style="display:none;">Enregistrer cet ordre</button>
            <button type="button" id="ph-st-reset-filters" class="ph-ms-btn sm" style="display:none;">Réinitialiser</button>
        </div>
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <span id="ph-st-visible-count" style="font-size:12.5px;font-weight:700;color:#57534E;"><?php echo esc_html( count( $products ) . ' plat(s) affiché(s)' ); ?></span>
            <div class="ph-ms-view-toggle" role="group" aria-label="Mode d'affichage">
                <button type="button" class="ph-ms-view-btn is-active" data-view="grid">Cartes</button>
                <button type="button" class="ph-ms-view-btn" data-view="list">Liste</button>
                <button type="button" class="ph-ms-view-btn" data-view="rush" title="Grands boutons tactiles Stock / Portions pour le coup de feu">Rush</button>
            </div>
        </div>
    </div>

    <!-- FILTRES DIAGNOSTIC QUALITÉ -->
    <div class="ph-ms-filters">
        <button type="button" class="ph-ms-qbtn is-active" data-st-qfilter="all">Tous (<?php echo esc_html( (string) count( $products ) ); ?>)</button>
        <?php if ( $diag_no_img > 0 ) : ?>
            <button type="button" class="ph-ms-qbtn warn" data-st-qfilter="no_img">Sans photo (<?php echo esc_html( (string) $diag_no_img ); ?>)</button>
            <button type="button" id="ph-st-fix-photos-btn" class="ph-ms-qbtn" style="background:#1C1917;color:#FFFFFF;border-color:#1C1917;">Compléter les photos manquantes</button>
        <?php endif; ?>
        <?php if ( $diag_no_desc > 0 ) : ?>
            <button type="button" class="ph-ms-qbtn warn" data-st-qfilter="no_desc">Sans description (<?php echo esc_html( (string) $diag_no_desc ); ?>)</button>
        <?php endif; ?>
        <?php if ( $diag_zero > 0 ) : ?>
            <button type="button" class="ph-ms-qbtn warn" data-st-qfilter="zero_price">Prix à 0 € (<?php echo esc_html( (string) $diag_zero ); ?>)</button>
        <?php endif; ?>
        <?php if ( $diag_oos > 0 ) : ?>
            <button type="button" class="ph-ms-qbtn" data-st-qfilter="oos">Épuisés (<?php echo esc_html( (string) $diag_oos ); ?>)</button>
        <?php endif; ?>
        <?php if ( $diag_formula > 0 ) : ?>
            <button type="button" class="ph-ms-qbtn" data-st-qfilter="formula">Formules (<?php echo esc_html( (string) $diag_formula ); ?>)</button>
        <?php endif; ?>
        <?php if ( $diag_draft > 0 ) : ?>
            <button type="button" class="ph-ms-qbtn" data-st-qfilter="draft">Masqués (<?php echo esc_html( (string) $diag_draft ); ?>)</button>
        <?php endif; ?>
    </div>

    <!-- BARRE D'ACTIONS EN MASSE (APPARAÎT QUAND >= 1 PLAT EST COCHÉ) -->
    <div id="ph-st-bulk-bar" class="ph-ms-bulk">
        <strong id="ph-st-bulk-count">0 plat(s) sélectionné(s)</strong>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <select id="ph-st-bulk-op" style="padding:7px 10px;border-radius:8px;border:none;font-size:12.5px;color:#1C1917;background:#FFFFFF;">
                <option value="">Choisir une action groupée...</option>
                <option value="price_pct">Ajuster les prix en % (ex : 5 ou -10)</option>
                <option value="price_eur">Ajuster les prix en € (ex : 0.50 ou -1)</option>
                <option value="round_90">Arrondir les prix à ,90 € (ex : 12,90 €)</option>
                <option value="round_50">Arrondir les prix à ,50 € (ex : 12,50 €)</option>
                <option value="stock_in">Remettre en stock</option>
                <option value="stock_out">Mettre en rupture (épuisé)</option>
                <option value="tax">Changer la TVA (10 / 5.5 / 20)</option>
                <option value="move_cat">Déplacer vers une catégorie</option>
                <option value="add_option_group">Associer un groupe d'options</option>
                <option value="kds_station">Changer le poste cuisine KDS</option>
                <option value="publish">Publier (visible clients)</option>
                <option value="draft">Masquer (brouillon)</option>
                <option value="trash">Supprimer la sélection</option>
            </select>
            <input type="text" id="ph-st-bulk-val" placeholder="Valeur" style="display:none;width:100px;padding:7px 10px;border-radius:8px;border:none;font-size:12.5px;color:#1C1917;background:#FFFFFF;" />
            <select id="ph-st-bulk-cat" style="display:none;padding:7px 10px;border-radius:8px;border:none;font-size:12.5px;color:#1C1917;background:#FFFFFF;">
                <?php foreach ( $cats as $c ) : ?>
                    <option value="<?php echo esc_attr( (string) $c->term_id ); ?>"><?php echo esc_html( $c->name ); ?></option>
                <?php endforeach; ?>
            </select>
            <select id="ph-st-bulk-og" style="display:none;padding:7px 10px;border-radius:8px;border:none;font-size:12.5px;color:#1C1917;background:#FFFFFF;">
                <?php foreach ( $option_groups as $g ) : ?>
                    <option value="<?php echo esc_attr( $g['id'] ?? '' ); ?>"><?php echo esc_html( $g['name'] ?? '' ); ?></option>
                <?php endforeach; ?>
            </select>
            <select id="ph-st-bulk-kds" style="display:none;padding:7px 10px;border-radius:8px;border:none;font-size:12.5px;color:#1C1917;background:#FFFFFF;">
                <option value="hot">Chaud / Four / Grill</option>
                <option value="fryer">Friteuse / Snacks</option>
                <option value="cold">Froid / Salades / Desserts</option>
                <option value="direct">Bar / Boissons (Direct)</option>
            </select>
            <button type="button" id="ph-st-bulk-run" class="ph-ms-btn sm" style="background:#FFFFFF;color:#1C1917;border-color:#FFFFFF;">Appliquer</button>
        </div>
    </div>

    <!-- LISTE / GRILLE DES PLATS -->
    <div id="ph-st-prod-list" class="ph-ms-grid">
        <?php foreach ( $products as $p ) :
            $pid       = $p->get_id();
            $img_id    = $p->get_image_id();
            $img_url   = $img_id ? wp_get_attachment_image_url( $img_id, 'thumbnail' ) : '';
            $cids      = array_map( 'intval', $p->get_category_ids() );
            $cat_names = array();
            foreach ( $cids as $cid ) {
                if ( isset( $cat_map[ $cid ] ) ) {
                    $cat_names[] = $cat_map[ $cid ];
                }
            }
            $reg_p    = (float) $p->get_regular_price();
            $sale_p   = (float) $p->get_sale_price();
            $tax_r    = get_post_meta( $pid, '_ph_tax_rate', true ) ?: '10';
            $fc       = (float) get_post_meta( $pid, '_ph_food_cost', true );
            $is_oos   = ( 'outofstock' === $p->get_stock_status() );
            $is_draft = ( 'publish' !== $p->get_status() );
            $is_form  = ( '1' === (string) get_post_meta( $pid, '_ph_is_formula', true ) );
            $is_bs    = ( '1' === (string) get_post_meta( $pid, '_ph_bestseller', true ) );
            $is_ds    = ( '1' === (string) get_post_meta( $pid, '_ph_daily_special', true ) );
            $no_photo = ( '1' === (string) get_post_meta( $pid, '_ph_no_photo', true ) );
            $deliv_pr = (float) get_post_meta( $pid, '_ph_delivery_price', true );
            $opt_ids  = get_post_meta( $pid, '_ph_option_group_ids', true );
            $opt_cnt  = is_array( $opt_ids ) ? count( $opt_ids ) : 0;
            $desc_txt = trim( wp_strip_all_tags( (string) $p->get_short_description() ) );
            $has_desc = '' !== $desc_txt;
            $margin_s   = '';
            $margin_num = 999;
            if ( $fc > 0 && $reg_p > 0 ) {
                $ht = $reg_p / ( 1 + ( (float) $tax_r / 100 ) );
                $mg = $ht > 0 ? round( ( ( $ht - $fc ) / $ht ) * 100 ) : 0;
                $margin_s   = 'Marge ' . $mg . '%';
                $margin_num = $mg;
            }
            $m_stock  = (bool) $p->get_manage_stock();
            $m_qty    = $m_stock ? (int) $p->get_stock_quantity() : -1;
            $kds_st   = (string) ( get_post_meta( $pid, '_ph_kds_station', true ) ?: 'hot' );
            $algs_raw = get_post_meta( $pid, '_ph_allergens', true );
            $algs_txt = is_array( $algs_raw ) ? implode( ' ', $algs_raw ) : '';
            $search_blob = strtolower( remove_accents( $p->get_name() . ' ' . $desc_txt . ' ' . $algs_txt . ' ' . implode( ' ', $cat_names ) ) );
            ?>
            <div class="ph-ms-card <?php echo $is_oos ? 'is-oos' : ''; ?> <?php echo $is_draft ? 'is-draft' : ''; ?>"
                draggable="true"
                data-pid="<?php echo esc_attr( (string) $pid ); ?>"
                data-margin="<?php echo esc_attr( (string) $margin_num ); ?>"
                data-kds="<?php echo esc_attr( $kds_st ); ?>"
                data-tax="<?php echo esc_attr( (string) $tax_r ); ?>"
                data-search="<?php echo esc_attr( $search_blob ); ?>"
                data-title="<?php echo esc_attr( $p->get_name() ); ?>"
                data-desc="<?php echo esc_attr( $desc_txt ); ?>"
                data-price="<?php echo esc_attr( number_format( $reg_p, 2, '.', '' ) ); ?>"
                data-sale="<?php echo esc_attr( $sale_p > 0 ? number_format( $sale_p, 2, '.', '' ) : '' ); ?>"
                data-img="<?php echo esc_url( $img_url ); ?>"
                data-cat-label="<?php echo esc_attr( ! empty( $cat_names ) ? $cat_names[0] : 'Autres' ); ?>"
                data-name="<?php echo esc_attr( strtolower( remove_accents( $p->get_name() ) ) ); ?>"
                data-cats="<?php echo esc_attr( implode( ',', $cids ) ); ?>"
                data-no-img="<?php echo ( $img_id || $no_photo ) ? '0' : '1'; ?>"
                data-no-photo="<?php echo $no_photo ? '1' : '0'; ?>"
                data-no-desc="<?php echo $has_desc ? '0' : '1'; ?>"
                data-zero="<?php echo $reg_p <= 0 ? '1' : '0'; ?>"
                data-oos="<?php echo $is_oos ? '1' : '0'; ?>"
                data-draft="<?php echo $is_draft ? '1' : '0'; ?>"
                data-bs="<?php echo $is_bs ? '1' : '0'; ?>"
                data-formula="<?php echo $is_form ? '1' : '0'; ?>">

                <div class="ph-ms-card-top">
                    <?php if ( ! $no_photo ) : ?>
                    <button type="button" class="ph-ms-photo-btn ph-st-quick-photo" data-pid="<?php echo esc_attr( (string) $pid ); ?>" title="Cliquer ou déposer une image pour changer la photo">
                        <?php if ( $img_url ) : ?>
                            <img src="<?php echo esc_url( $img_url ); ?>" alt="" loading="lazy" />
                        <?php else : ?>
                            <span>Ajouter photo</span>
                        <?php endif; ?>
                        <span class="ov">Changer</span>
                    </button>
                    <?php endif; ?>

                    <div class="ph-ms-info">
                        <div class="ph-ms-title-row">
                            <h3 class="ph-ms-title ph-st-inline-title" data-pid="<?php echo esc_attr( (string) $pid ); ?>" title="Double-cliquer pour renommer directement"><?php echo esc_html( $p->get_name() ); ?></h3>
                            <input type="checkbox" class="ph-st-row-cb" value="<?php echo esc_attr( (string) $pid ); ?>" title="Sélectionner pour action groupée" style="margin-top:3px;flex-shrink:0;" />
                        </div>
                        <p class="ph-ms-desc">
                            <?php echo $has_desc ? esc_html( $desc_txt ) : 'Aucune description enregistrée.'; ?>
                        </p>
                        <div class="ph-ms-tags">
                            <?php foreach ( $cat_names as $cn ) : ?>
                                <span class="ph-ms-tag cat"><?php echo esc_html( $cn ); ?></span>
                            <?php endforeach; ?>
                            <?php if ( $is_draft ) : ?><span class="ph-ms-tag draft">Masqué</span><?php endif; ?>
                            <?php if ( $is_bs ) : ?><span class="ph-ms-tag bs">Best-seller</span><?php endif; ?>
                            <?php if ( $is_ds ) : ?><span class="ph-ms-tag" style="background:#DBEAFE;color:#1E40AF;">Plat du jour</span><?php endif; ?>
                            <?php if ( $is_form ) : ?><span class="ph-ms-tag">Formule</span><?php endif; ?>
                            <?php if ( $deliv_pr > 0 ) : ?><span class="ph-ms-tag">Livraison <?php echo esc_html( number_format( $deliv_pr, 2, ',', ' ' ) ); ?> €</span><?php endif; ?>
                            <span class="ph-ms-tag">TVA <?php echo esc_html( str_replace( '.', ',', $tax_r ) ); ?>%</span>
                            <?php if ( $opt_cnt > 0 ) : ?><button type="button" class="ph-ms-tag ph-st-open-opts" data-pid="<?php echo esc_attr( (string) $pid ); ?>" style="border:none;cursor:pointer;background:#E2E8F0;color:#0F172A;" title="Cliquer pour modifier les options de ce plat"><?php echo esc_html( $opt_cnt . ' option(s)' ); ?></button><?php endif; ?>
                            <?php if ( $sale_p > 0 && $sale_p < $reg_p ) : ?><span class="ph-ms-tag draft">Promo <?php echo esc_html( number_format( $sale_p, 2, ',', ' ' ) ); ?> €</span><?php endif; ?>
                            <?php if ( $m_stock && $m_qty >= 0 ) : ?><span class="ph-ms-tag <?php echo $m_qty <= 3 ? 'oos' : 'draft'; ?>"><?php echo esc_html( $m_qty . ' portion(s) rest.' ); ?></span><?php endif; ?>
                            <?php if ( $margin_s ) : ?><span class="ph-ms-tag mg"><?php echo esc_html( $margin_s ); ?></span><?php endif; ?>
                        </div>
                    </div>
                </div>

                <!-- Prix direct + Stock & Portions en 1 clic -->
                <div class="ph-ms-quick">
                    <div class="ph-ms-price-wrap">
                        <span style="font-size:12px;font-weight:700;color:#57534E;">Prix TTC</span>
                        <input type="number" step="0.10" min="0" class="ph-ms-price-input ph-st-inline-price" data-pid="<?php echo esc_attr( (string) $pid ); ?>" value="<?php echo esc_attr( number_format( $reg_p, 2, '.', '' ) ); ?>" aria-label="Prix TTC de <?php echo esc_attr( $p->get_name() ); ?>" />
                        <span style="font-size:13px;font-weight:800;color:#1C1917;">€</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <?php if ( $m_stock && $m_qty >= 0 ) : ?>
                            <div class="ph-ms-qty-stepper" data-pid="<?php echo esc_attr( (string) $pid ); ?>" title="Ajuster les portions restantes">
                                <button type="button" class="ph-ms-qty-btn ph-st-qty-dec" aria-label="Retirer 1 portion">-</button>
                                <span class="ph-ms-qty-val"><?php echo esc_html( (string) $m_qty ); ?></span>
                                <button type="button" class="ph-ms-qty-btn ph-st-qty-inc" aria-label="Ajouter 1 portion">+</button>
                            </div>
                        <?php endif; ?>
                        <button type="button" class="ph-ms-stock-btn ph-st-stock-pill <?php echo $is_oos ? 'is-out' : 'is-in'; ?>" data-pid="<?php echo esc_attr( (string) $pid ); ?>" data-stock="<?php echo $is_oos ? 'outofstock' : 'instock'; ?>">
                            <?php echo $is_oos ? 'Épuisé' : 'En stock'; ?>
                        </button>
                    </div>
                </div>

                <!-- Pied de carte épuré : Modifier + menu Plus -->
                <div class="ph-ms-card-foot">
                    <button type="button" class="ph-ms-btn sm primary ph-st-edit-prod" data-pid="<?php echo esc_attr( (string) $pid ); ?>" style="flex:1;">Modifier le plat</button>
                    <div class="ph-ms-menu-wrap">
                        <button type="button" class="ph-ms-btn sm ph-ms-menu-trigger" aria-label="Plus d'actions">Plus</button>
                        <div class="ph-ms-menu-pop is-up">
                            <button type="button" class="ph-ms-menu-item ph-st-dup-prod" data-pid="<?php echo esc_attr( (string) $pid ); ?>">
                                <span>Dupliquer ce plat</span>
                                <small>Créer une copie modifiable</small>
                            </button>
                            <button type="button" class="ph-ms-menu-item ph-st-vis-btn" data-pid="<?php echo esc_attr( (string) $pid ); ?>" data-status="<?php echo $is_draft ? 'draft' : 'publish'; ?>">
                                <span><?php echo $is_draft ? 'Rendre visible aux clients' : 'Masquer aux clients'; ?></span>
                                <small><?php echo $is_draft ? 'Actuellement masqué (brouillon)' : 'Actuellement publié'; ?></small>
                            </button>
                            <button type="button" class="ph-ms-menu-item ph-st-bs-btn" data-pid="<?php echo esc_attr( (string) $pid ); ?>" data-bs="<?php echo $is_bs ? '1' : '0'; ?>">
                                <span><?php echo $is_bs ? 'Retirer des Best-sellers' : 'Mettre en Best-seller'; ?></span>
                                <small>Mis en avant sur le site et la borne</small>
                            </button>
                            <button type="button" class="ph-ms-menu-item ph-st-ds-btn" data-pid="<?php echo esc_attr( (string) $pid ); ?>" data-ds="<?php echo $is_ds ? '1' : '0'; ?>">
                                <span><?php echo $is_ds ? 'Retirer du Plat du jour' : 'Définir en Plat du jour'; ?></span>
                                <small>Épinglé pour le service du jour</small>
                            </button>
                            <div class="ph-ms-menu-sec">Zone sensible</div>
                            <button type="button" class="ph-ms-menu-item danger ph-st-del-prod" data-pid="<?php echo esc_attr( (string) $pid ); ?>" data-pname="<?php echo esc_attr( $p->get_name() ); ?>">
                                <span>Supprimer ce plat</span>
                                <small>Déplacé dans la corbeille (annulable)</small>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        <?php endforeach; ?>
    </div>

    <!-- ÉTAT VIDE GUIDÉ (si 0 plat ou 0 résultat dans la catégorie active) -->
    <div id="ph-st-empty-state" class="ph-ms-empty" style="<?php echo count( $products ) > 0 ? 'display:none;' : 'display:block;'; ?>">
        <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;color:#1C1917;">Aucun plat affiché ici</h3>
        <p style="margin:0 0 16px;font-size:13px;color:#57534E;">Ajoutez votre premier plat dans cette catégorie ou chargez un pack métier prêt à l'emploi (Pizzeria, Burger, Tacos, Sushi, Boulangerie).</p>
        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
            <button type="button" id="ph-st-empty-add-btn" class="ph-ms-btn primary">+ Ajouter un plat</button>
            <button type="button" id="ph-st-empty-pack-btn" class="ph-ms-btn">Charger un pack métier</button>
        </div>
    </div>

    <!-- ================================================================== -->
    <!-- TIROIR LATÉRAL : CRÉATION & MODIFICATION COMPLÈTE D'UN PLAT        -->
    <!-- ================================================================== -->
    <div id="ph-st-drawer-bg" class="ph-ms-drawer-bg" role="dialog" aria-modal="true" aria-labelledby="ph-st-drawer-title">
        <div class="ph-ms-drawer">
            <div class="ph-ms-drawer-head">
                <div>
                    <h3 id="ph-st-drawer-title" style="margin:0;font-size:18px;font-weight:800;color:#1C1917;">Nouveau plat</h3>
                    <div style="font-size:12px;color:#57534E;margin-top:2px;">Synchronisé automatiquement sur votre site, vos bornes, la caisse et vos écrans TV.</div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                    <div id="ph-st-drawer-nav" style="display:none;gap:5px;">
                        <button type="button" id="ph-st-drawer-prev" class="ph-ms-btn sm" title="Plat précédent">Précédent</button>
                        <button type="button" id="ph-st-drawer-next" class="ph-ms-btn sm" title="Plat suivant">Suivant</button>
                    </div>
                    <button type="button" id="ph-st-drawer-close" style="background:#F4F4F5;border:1px solid rgba(28,25,23,0.1);width:34px;height:34px;border-radius:10px;font-size:18px;cursor:pointer;color:#1C1917;" aria-label="Fermer">&times;</button>
                </div>
            </div>

            <div class="ph-ms-drawer-body">
                <input type="hidden" id="ph-f-id" value="0" />
                <input type="hidden" id="ph-f-img-id" value="0" />

                <!-- APERÇU EN DIRECT DU RENDU CLIENT -->
                <div class="ph-ms-live-preview">
                    <div id="ph-lp-img" class="ph-ms-lp-img">Photo</div>
                    <div style="flex:1;min-width:0;">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                            <strong id="ph-lp-name" style="font-size:14.5px;color:#1C1917;">Nom du plat</strong>
                            <span id="ph-lp-price" style="font-size:14.5px;font-weight:800;color:#1C1917;font-variant-numeric:tabular-nums;">0,00 €</span>
                        </div>
                        <div id="ph-lp-desc" style="font-size:12px;color:#57534E;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Aperçu tel que vos clients le verront sur le site et la borne.</div>
                        <div id="ph-lp-badges" style="display:flex;gap:5px;margin-top:5px;"></div>
                    </div>
                </div>

                <!-- BLOC ESSENTIEL -->
                <div class="ph-ms-sec">
                    <div class="ph-ms-sec-title">Informations principales</div>
                    <div style="display:flex;gap:14px;align-items:flex-start;margin-bottom:14px;">
                        <div style="text-align:center;flex-shrink:0;width:118px;">
                            <div id="ph-f-img-preview" title="Cliquer ou glisser une photo ici" style="width:118px;height:104px;border-radius:12px;background:#F4F4F5;border:1px solid rgba(28,25,23,0.12);display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:11.5px;color:#78716C;margin-bottom:7px;cursor:pointer;padding:4px;box-sizing:border-box;">Déposer photo</div>
                            <button type="button" id="ph-f-pick-img" class="ph-ms-btn sm primary" style="width:100%;margin-bottom:4px;">Médiathèque</button>
                            <?php if ( ! empty( $demo_photos ) ) : ?>
                                <button type="button" id="ph-f-demo-toggle" class="ph-ms-btn sm" style="width:100%;margin-bottom:4px;">Photos métier (<?php echo esc_html( (string) count( $demo_photos ) ); ?>)</button>
                            <?php endif; ?>
                            <button type="button" id="ph-f-clear-img" style="background:none;border:none;color:#B91C1C;font-size:11.5px;font-weight:600;cursor:pointer;">Retirer</button>
                            <label style="display:flex;align-items:flex-start;gap:5px;text-align:left;font-size:11px;font-weight:600;color:#44403C;margin-top:6px;cursor:pointer;line-height:1.3;">
                                <input type="checkbox" id="ph-f-no-photo" style="margin-top:2px;" />
                                <span>Sans photo (volontaire)</span>
                            </label>
                        </div>
                        <div style="flex:1;min-width:0;">
                            <div id="ph-f-img-warn" style="display:none;margin-bottom:8px;padding:7px 10px;border-radius:8px;background:#FFFBEB;border:1px solid #FCD34D;color:#92400E;font-size:11.5px;font-weight:700;"></div>
                            <div class="ph-ms-grid2" style="margin-bottom:10px;">
                                <div>
                                    <label class="ph-label">Nom du plat *</label>
                                    <input type="text" id="ph-f-name" placeholder="Ex : Pizza Margherita" class="ph-input" style="width:100%;" />
                                </div>
                                <div>
                                    <label class="ph-label">Prix TTC (€) *</label>
                                    <input type="number" step="0.05" min="0" id="ph-f-price" placeholder="12.50" class="ph-input" style="width:100%;" />
                                </div>
                            </div>
                            <label class="ph-label">Description courte (ingrédients affichés aux clients)</label>
                            <textarea id="ph-f-desc" rows="2" placeholder="Ex : Tomate San Marzano, mozzarella fior di latte, basilic frais." class="ph-input" style="width:100%;"></textarea>
                            <!-- Galerie multi-photos secondaires -->
                            <div style="margin-top:8px;">
                                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                    <span style="font-size:11.5px;font-weight:700;color:#57534E;">Photos secondaires (galerie)</span>
                                    <button type="button" id="ph-f-add-gal-btn" style="background:none;border:none;color:#1C1917;font-size:11.5px;font-weight:700;cursor:pointer;text-decoration:underline;">+ Ajouter à la galerie</button>
                                </div>
                                <div id="ph-f-gallery-wrap" class="ph-ms-gal-row"></div>
                            </div>
                        </div>
                    </div>

                    <?php if ( ! empty( $demo_photos ) ) : ?>
                    <!-- Sélecteur des 30 visuels métier intégrés -->
                    <div id="ph-f-demo-box" style="display:none;margin-bottom:14px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;">
                            <strong style="font-size:12.5px;color:#1C1917;">Bibliothèque photo métier incluse (cliquer pour appliquer en 1 clic)</strong>
                            <button type="button" id="ph-f-demo-close" style="background:none;border:none;font-size:12px;color:#57534E;cursor:pointer;">Fermer</button>
                        </div>
                        <div class="ph-ms-demo-grid">
                            <?php foreach ( $demo_photos as $dp ) : ?>
                                <button type="button" class="ph-ms-demo-item ph-st-demo-pick" data-file="<?php echo esc_attr( $dp['file'] ); ?>" title="<?php echo esc_attr( $dp['label'] ); ?>">
                                    <img src="<?php echo esc_url( $dp['url'] ); ?>" alt="" loading="lazy" />
                                    <span><?php echo esc_html( $dp['label'] ); ?></span>
                                </button>
                            <?php endforeach; ?>
                        </div>
                    </div>
                    <?php endif; ?>

                    <!-- Catégories + création à la volée sans quitter le tiroir -->
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
                        <label class="ph-label" style="margin:0;">Catégorie(s) du plat</label>
                        <button type="button" id="ph-f-inline-cat-toggle" style="background:none;border:none;color:#1C1917;font-size:12px;font-weight:700;cursor:pointer;text-decoration:underline;">+ Créer une catégorie ici</button>
                    </div>
                    <div id="ph-f-inline-cat-box" style="display:none;gap:6px;margin-bottom:10px;padding:8px 10px;border-radius:9px;background:#F8F9FA;border:1px solid rgba(28,25,23,0.12);">
                        <input type="text" id="ph-f-inline-cat-name" placeholder="Nom de la nouvelle catégorie..." class="ph-input" style="flex:1;" />
                        <button type="button" id="ph-f-inline-cat-save" class="ph-ms-btn sm primary">Créer</button>
                    </div>
                    <div id="ph-f-cats-wrap" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
                        <?php foreach ( $cats as $c ) : ?>
                            <label class="ph-ms-chip">
                                <input type="checkbox" class="ph-f-cat-cb" value="<?php echo esc_attr( (string) $c->term_id ); ?>" />
                                <span><?php echo esc_html( $c->name ); ?></span>
                            </label>
                        <?php endforeach; ?>
                    </div>

                    <div style="display:flex;gap:16px;flex-wrap:wrap;">
                        <label style="display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:700;cursor:pointer;"><input type="checkbox" id="ph-f-bs" /> Best-seller (mis en avant)</label>
                        <label style="display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:700;cursor:pointer;"><input type="checkbox" id="ph-f-daily-special" /> Plat du jour</label>
                        <label style="display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:700;cursor:pointer;"><input type="checkbox" id="ph-f-formula" /> C'est une Formule / Menu</label>
                    </div>

                    <!-- Encart Formule / Menu (visible quand "Formule" est coché) -->
                    <div id="ph-f-formula-box" style="display:none;margin-top:12px;padding:12px 14px;border-radius:10px;background:#F8F9FA;border:1px solid rgba(28,25,23,0.12);">
                        <div class="ph-ms-grid2" style="margin-bottom:8px;">
                            <div>
                                <label class="ph-label" style="margin-bottom:4px;">Composition de la formule</label>
                                <input type="text" id="ph-f-formula-summary" placeholder="Ex : 1 Burger + 1 Frites + 1 Boisson 33cl" class="ph-input" style="width:100%;" />
                            </div>
                            <div>
                                <label class="ph-label" style="margin-bottom:4px;">Prix normal hors formule (€)</label>
                                <input type="number" step="0.10" min="0" id="ph-f-formula-regular" placeholder="Ex : 16.90" class="ph-input" style="width:100%;" />
                            </div>
                        </div>
                        <div id="ph-f-formula-saving" style="font-size:12px;font-weight:700;color:#047857;margin-bottom:6px;"></div>
                        <div style="font-size:12px;color:#57534E;">Conseil : ouvrez l'accordéon <strong>Options, Tailles &amp; Suppléments</strong> ci-dessous pour cocher les choix inclus (ex : Accompagnement Menu, Boisson Menu, Sauces).</div>
                    </div>
                </div>

                <!-- ACCORDÉON 1 : Options, Tailles & Suppléments -->
                <details class="ph-ms-acc" id="ph-acc-options">
                    <summary><span>Options, Tailles &amp; Suppléments</span><span id="ph-acc-og-cnt" style="font-size:12px;color:#57534E;font-weight:600;">Facultatif</span></summary>
                    <div class="ph-ms-acc-body">
                        <?php if ( ! empty( $option_groups ) ) : ?>
                            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
                                <?php foreach ( $option_groups as $g ) : ?>
                                    <label class="ph-ms-chip">
                                        <input type="checkbox" class="ph-f-og-cb" value="<?php echo esc_attr( $g['id'] ?? '' ); ?>" />
                                        <span><?php echo esc_html( $g['name'] ?? '' ); ?></span>
                                    </label>
                                <?php endforeach; ?>
                            </div>
                        <?php else : ?>
                            <p style="margin:0 0 8px;font-size:12.5px;color:#57534E;">Aucun groupe d'options créé pour le moment.</p>
                        <?php endif; ?>
                        <button type="button" id="ph-f-goto-options" class="ph-ms-btn sm">Gérer les groupes d'options</button>
                    </div>
                </details>

                <!-- ACCORDÉON 2 : Promo, TVA France, Statut & Marge -->
                <details class="ph-ms-acc">
                    <summary><span>Prix promo, TVA France, Statut &amp; Marge</span><span id="ph-acc-tax-cnt" style="font-size:12px;color:#57534E;font-weight:600;">TVA 10 %</span></summary>
                    <div class="ph-ms-acc-body">
                        <div class="ph-ms-grid3" style="margin-bottom:10px;">
                            <div>
                                <label class="ph-label">Prix promo (€)</label>
                                <input type="number" step="0.05" min="0" id="ph-f-sale" placeholder="Vide = prix normal" class="ph-input" style="width:100%;" />
                            </div>
                            <div>
                                <label class="ph-label">TVA France</label>
                                <input type="hidden" id="ph-f-tax" value="10" />
                                <div class="ph-ms-tax-seg" id="ph-f-tax-seg">
                                    <button type="button" class="ph-ms-tax-opt is-active" data-tax="10">10 %</button>
                                    <button type="button" class="ph-ms-tax-opt" data-tax="5.5">5,5 %</button>
                                    <button type="button" class="ph-ms-tax-opt" data-tax="20">20 %</button>
                                </div>
                            </div>
                            <div>
                                <label class="ph-label">Coût matière HT (€)</label>
                                <input type="number" step="0.05" min="0" id="ph-f-cost" placeholder="Ex : 2.80" class="ph-input" style="width:100%;" />
                            </div>
                        </div>
                        <div id="ph-f-margin-box" style="margin-bottom:10px;font-size:12.5px;font-weight:700;color:#047857;"></div>
                        <div id="ph-f-tax-alert" style="display:none;margin-bottom:10px;padding:8px 11px;border-radius:9px;background:#FFFBEB;border:1px solid #FCD34D;color:#92400E;font-size:12px;font-weight:700;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;"></div>

                        <!-- Promotion planifiée par dates & Prix Livraison -->
                        <div class="ph-ms-grid3" style="margin-bottom:12px;">
                            <div>
                                <label class="ph-label">Début de la promo</label>
                                <input type="date" id="ph-f-sale-from" class="ph-input" style="width:100%;" />
                            </div>
                            <div>
                                <label class="ph-label">Fin de la promo</label>
                                <input type="date" id="ph-f-sale-to" class="ph-input" style="width:100%;" />
                            </div>
                            <div>
                                <label class="ph-label">Prix Livraison (€)</label>
                                <input type="number" step="0.10" min="0" id="ph-f-delivery-price" placeholder="Vide = même prix" class="ph-input" style="width:100%;" />
                            </div>
                        </div>

                        <!-- Stock limité du jour (compteur de portions) -->
                        <div style="padding:10px 12px;border-radius:10px;background:#F8F9FA;border:1px solid rgba(28,25,23,0.09);margin-bottom:12px;">
                            <label style="display:inline-flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;cursor:pointer;">
                                <input type="checkbox" id="ph-f-manage-stock" />
                                Limiter le nombre de portions disponibles aujourd'hui (passage automatique en rupture à 0)
                            </label>
                            <div id="ph-f-qty-wrap" style="display:none;margin-top:8px;align-items:center;gap:10px;">
                                <label class="ph-label" style="margin:0;">Portions restantes :</label>
                                <input type="number" id="ph-f-stock-qty" min="0" value="10" class="ph-input" style="width:95px;" />
                            </div>
                        </div>

                        <div class="ph-ms-grid3">
                            <div>
                                <label class="ph-label">Visibilité</label>
                                <select id="ph-f-status" class="ph-input" style="width:100%;">
                                    <option value="publish">Publié (visible clients)</option>
                                    <option value="draft">Masqué (brouillon)</option>
                                </select>
                            </div>
                            <div>
                                <label class="ph-label">Disponibilité</label>
                                <select id="ph-f-stock" class="ph-input" style="width:100%;">
                                    <option value="instock">En stock</option>
                                    <option value="outofstock">Épuisé (rupture)</option>
                                </select>
                            </div>
                            <div>
                                <label class="ph-label">Ordre d'affichage</label>
                                <input type="number" id="ph-f-order" min="0" value="0" class="ph-input" style="width:100%;" />
                            </div>
                        </div>
                    </div>
                </details>

                <!-- ACCORDÉON 3 : Cuisine KDS, 14 Allergènes UE & Tags -->
                <details class="ph-ms-acc">
                    <summary><span>Cuisine (KDS), 14 Allergènes UE &amp; Tags</span><span id="ph-acc-alg-cnt" style="font-size:12px;color:#57534E;font-weight:600;">Facultatif</span></summary>
                    <div class="ph-ms-acc-body">
                        <div class="ph-ms-grid3" style="margin-bottom:12px;">
                            <div>
                                <label class="ph-label">Poste cuisine KDS</label>
                                <select id="ph-f-station" class="ph-input" style="width:100%;">
                                    <option value="hot">Chaud / Four / Grill</option>
                                    <option value="fryer">Friteuse / Snacks</option>
                                    <option value="cold">Froid / Salades / Desserts</option>
                                    <option value="direct">Bar / Boissons (Direct)</option>
                                </select>
                            </div>
                            <div>
                                <label class="ph-label">Temps prép. (min)</label>
                                <input type="number" id="ph-f-prep" min="1" max="120" value="10" class="ph-input" style="width:100%;" />
                            </div>
                            <div>
                                <label class="ph-label">Calories (kcal)</label>
                                <input type="number" id="ph-f-kcal" min="0" placeholder="Ex : 650" class="ph-input" style="width:100%;" />
                            </div>
                        </div>
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
                            <label class="ph-label" style="margin:0;">14 Allergènes réglementaires UE</label>
                            <button type="button" id="ph-f-detect-alg" class="ph-ms-btn sm">Détecter automatiquement</button>
                        </div>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
                            <?php foreach ( $eu_allergens as $ak => $alabel ) : ?>
                                <label class="ph-ms-chip">
                                    <input type="checkbox" class="ph-f-alg-cb" value="<?php echo esc_attr( $ak ); ?>" />
                                    <span><?php echo esc_html( $alabel ); ?></span>
                                </label>
                            <?php endforeach; ?>
                        </div>
                        <label class="ph-label">Régimes et mentions</label>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;">
                            <?php
                            $diet_tags = array(
                                'vegetarien'  => 'Végétarien',
                                'vegan'       => 'Vegan',
                                'halal'       => 'Halal',
                                'epice'       => 'Épicé',
                                'sans-gluten' => 'Sans gluten',
                                'fait-maison' => 'Fait maison',
                                'nouveau'     => 'Nouveau',
                            );
                            foreach ( $diet_tags as $tk => $tl ) : ?>
                                <label class="ph-ms-chip">
                                    <input type="checkbox" class="ph-f-tag-cb" value="<?php echo esc_attr( $tk ); ?>" />
                                    <span><?php echo esc_html( $tl ); ?></span>
                                </label>
                            <?php endforeach; ?>
                        </div>
                    </div>
                </details>

                <!-- ACCORDÉON 4 : Écrans d'affichage -->
                <details class="ph-ms-acc">
                    <summary><span>Écrans d'affichage (Site, Borne, Caisse, TV)</span><span style="font-size:12px;color:#57534E;font-weight:600;">4 écrans actifs</span></summary>
                    <div class="ph-ms-acc-body">
                        <div style="display:flex;gap:14px;flex-wrap:wrap;">
                            <label class="ph-ms-chip"><input type="checkbox" id="ph-f-ch-web" checked /> Site web /commander/</label>
                            <label class="ph-ms-chip"><input type="checkbox" id="ph-f-ch-kiosk" checked /> Borne tactile</label>
                            <label class="ph-ms-chip"><input type="checkbox" id="ph-f-ch-pos" checked /> Caisse POS</label>
                            <label class="ph-ms-chip"><input type="checkbox" id="ph-f-ch-tv" checked /> Menu TV 4K</label>
                        </div>
                    </div>
                </details>

                <!-- ACCORDÉON 5 : Traductions multi-langues (Zones touristiques) -->
                <details class="ph-ms-acc">
                    <summary><span>Traductions (Anglais / Espagnol)</span><span style="font-size:12px;color:#57534E;font-weight:600;">Facultatif</span></summary>
                    <div class="ph-ms-acc-body">
                        <div class="ph-ms-grid2" style="margin-bottom:10px;">
                            <div>
                                <label class="ph-label">Nom en anglais (EN)</label>
                                <input type="text" id="ph-f-en-name" placeholder="Ex : Margherita Pizza" class="ph-input" style="width:100%;" />
                            </div>
                            <div>
                                <label class="ph-label">Nom en espagnol (ES)</label>
                                <input type="text" id="ph-f-es-name" placeholder="Ex : Pizza Margarita" class="ph-input" style="width:100%;" />
                            </div>
                        </div>
                        <div class="ph-ms-grid2">
                            <div>
                                <label class="ph-label">Description en anglais (EN)</label>
                                <textarea id="ph-f-en-desc" rows="2" class="ph-input" style="width:100%;"></textarea>
                            </div>
                            <div>
                                <label class="ph-label">Description en espagnol (ES)</label>
                                <textarea id="ph-f-es-desc" rows="2" class="ph-input" style="width:100%;"></textarea>
                            </div>
                        </div>
                    </div>
                </details>
            </div>

            <div class="ph-ms-drawer-foot">
                <button type="button" id="ph-st-drawer-delete" class="ph-ms-btn danger" style="display:none;">Supprimer ce plat</button>
                <div style="display:flex;gap:8px;margin-left:auto;flex-wrap:wrap;">
                    <button type="button" id="ph-st-drawer-cancel" class="ph-ms-btn">Annuler</button>
                    <button type="button" id="ph-st-drawer-save-next" class="ph-ms-btn">Enregistrer et créer un autre</button>
                    <button type="button" id="ph-st-drawer-save" class="ph-ms-btn primary">Enregistrer et synchroniser</button>
                </div>
            </div>
        </div>
    </div>

    <!-- MODALE APERÇU CARTE CLIENT (SIMULATEUR COMPLET) -->
    <div id="ph-st-preview-bg" class="ph-ms-modal-bg" role="dialog" aria-modal="true" aria-labelledby="ph-st-preview-title">
        <div class="ph-ms-modal">
            <div class="ph-ms-modal-head">
                <div>
                    <h3 id="ph-st-preview-title" style="margin:0;font-size:17px;font-weight:800;color:#1C1917;">Aperçu de votre carte côté client</h3>
                    <div style="font-size:12px;color:#57534E;">Seuls les plats publiés (visibles) apparaissent aux clients. Les plats masqués sont exclus automatiquement.</div>
                </div>
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <div class="ph-ms-view-toggle" role="group" aria-label="Format aperçu">
                        <button type="button" class="ph-ms-view-btn is-active" data-prev-mode="kiosk">Borne / Tablette</button>
                        <button type="button" class="ph-ms-view-btn" data-prev-mode="mobile">Mobile (/commander/)</button>
                    </div>
                    <button type="button" id="ph-st-preview-close" style="background:#F4F4F5;border:1px solid rgba(28,25,23,0.1);width:34px;height:34px;border-radius:10px;font-size:18px;cursor:pointer;color:#1C1917;" aria-label="Fermer">&times;</button>
                </div>
            </div>
            <div id="ph-st-preview-body" class="ph-ms-modal-body"></div>
        </div>
    </div>

    <!-- MODALE RENTABILITÉ & ALERTES TVA -->
    <div id="ph-st-profit-bg" class="ph-ms-modal-bg" role="dialog" aria-modal="true" aria-labelledby="ph-st-profit-title">
        <div class="ph-ms-modal">
            <div class="ph-ms-modal-head">
                <div>
                    <h3 id="ph-st-profit-title" style="margin:0;font-size:17px;font-weight:800;color:#1C1917;">Rentabilité de la carte &amp; Contrôle TVA France</h3>
                    <div style="font-size:12px;color:#57534E;">Analyse calculée en temps réel à partir des prix TTC, taux de TVA et coûts matière saisis sur vos plats.</div>
                </div>
                <button type="button" id="ph-st-profit-close" style="background:#F4F4F5;border:1px solid rgba(28,25,23,0.1);width:34px;height:34px;border-radius:10px;font-size:18px;cursor:pointer;color:#1C1917;" aria-label="Fermer">&times;</button>
            </div>
            <div id="ph-st-profit-body" class="ph-ms-modal-body"></div>
        </div>
    </div>

    <!-- MODALE CORBEILLE INTÉGRÉE -->
    <div id="ph-st-trash-bg" class="ph-ms-modal-bg" role="dialog" aria-modal="true" aria-labelledby="ph-st-trash-title">
        <div class="ph-ms-modal" style="max-width:620px;">
            <div class="ph-ms-modal-head">
                <div>
                    <h3 id="ph-st-trash-title" style="margin:0;font-size:17px;font-weight:800;color:#1C1917;">Corbeille des plats supprimés</h3>
                    <div style="font-size:12px;color:#57534E;">Restaurez un plat supprimé par erreur ou supprimez-le définitivement sans ouvrir WooCommerce.</div>
                </div>
                <button type="button" id="ph-st-trash-close" style="background:#F4F4F5;border:1px solid rgba(28,25,23,0.1);width:34px;height:34px;border-radius:10px;font-size:18px;cursor:pointer;color:#1C1917;" aria-label="Fermer">&times;</button>
            </div>
            <div class="ph-ms-modal-body">
                <?php if ( empty( $trashed_products ) ) : ?>
                    <p style="margin:0;font-size:13px;color:#57534E;">La corbeille est vide.</p>
                <?php else : ?>
                    <div style="display:flex;flex-direction:column;gap:8px;">
                        <?php foreach ( $trashed_products as $tp ) : ?>
                            <div class="ph-trash-row" data-pid="<?php echo esc_attr( (string) $tp->ID ); ?>" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-radius:10px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.1);">
                                <div>
                                    <strong style="font-size:13.5px;color:#1C1917;"><?php echo esc_html( $tp->post_title ); ?></strong>
                                    <div style="font-size:11.5px;color:#78716C;">Supprimé le <?php echo esc_html( get_the_modified_date( 'd/m/Y H:i', $tp ) ); ?></div>
                                </div>
                                <div style="display:flex;gap:6px;">
                                    <button type="button" class="ph-ms-btn sm primary ph-st-trash-restore" data-pid="<?php echo esc_attr( (string) $tp->ID ); ?>">Restaurer</button>
                                    <button type="button" class="ph-ms-btn sm danger ph-st-trash-purge" data-pid="<?php echo esc_attr( (string) $tp->ID ); ?>">Supprimer déf.</button>
                                </div>
                            </div>
                        <?php endforeach; ?>
                    </div>
                <?php endif; ?>
            </div>
        </div>
    </div>

    <script>
    (function(){
        const AJAX_URL = <?php echo wp_json_encode( admin_url( 'admin-ajax.php' ) ); ?>;
        const NONCE    = <?php echo wp_json_encode( $ajax_nonce ); ?>;

        function toast(msg, ok, undoFn) {
            const el = document.getElementById('ph-studio-toast');
            if (!el) return;
            el.innerHTML = '';
            const span = document.createElement('span');
            span.textContent = msg;
            el.appendChild(span);
            if (typeof undoFn === 'function') {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'ph-ms-undo-btn';
                btn.textContent = 'Annuler';
                btn.addEventListener('click', () => {
                    el.classList.remove('is-show');
                    undoFn();
                });
                el.appendChild(btn);
            }
            el.style.background = (ok === false) ? '#991B1B' : '#1C1917';
            el.classList.add('is-show');
            clearTimeout(el._t);
            el._t = setTimeout(() => { el.classList.remove('is-show'); }, undoFn ? 6500 : 3400);
        }

        function postAjax(action, data) {
            const body = new URLSearchParams(Object.assign({ action, nonce: NONCE }, data || {}));
            return fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body
            }).then(r => r.json());
        }

        function uploadPhotoFile(file, productId) {
            const fd = new FormData();
            fd.append('action', 'pizza_hub_studio_upload_photo');
            fd.append('nonce', NONCE);
            fd.append('file', file);
            if (productId) fd.append('product_id', String(productId));
            return fetch(AJAX_URL, { method: 'POST', body: fd }).then(r => r.json());
        }

        // --- Menus déroulants propres (Outils, Gérer la catégorie, Plus sur chaque carte) ---
        function closeAllMenus() {
            document.querySelectorAll('.ph-ms-menu-pop.is-open').forEach(p => p.classList.remove('is-open'));
        }
        document.addEventListener('click', (e) => {
            const trg = e.target.closest('.ph-ms-menu-trigger');
            if (trg) {
                e.stopPropagation();
                const pop = trg.parentElement?.querySelector('.ph-ms-menu-pop');
                const wasOpen = pop?.classList.contains('is-open');
                closeAllMenus();
                if (pop && !wasOpen) pop.classList.add('is-open');
                return;
            }
            if (e.target.closest('.ph-ms-menu-item')) {
                setTimeout(closeAllMenus, 40);
                return;
            }
            if (!e.target.closest('.ph-ms-menu-wrap')) closeAllMenus();
        });

        // --- Mode Cartes / Liste / Rush (mémorisé) ---
        const prodList = document.getElementById('ph-st-prod-list');
        const viewBtns = document.querySelectorAll('.ph-ms-view-btn[data-view]');
        function setViewMode(mode) {
            if (!prodList) return;
            prodList.classList.toggle('is-list', mode === 'list');
            prodList.classList.toggle('is-rush', mode === 'rush');
            viewBtns.forEach(b => b.classList.toggle('is-active', b.dataset.view === mode));
            try { localStorage.setItem('ph_studio_view', mode); } catch (_e) {}
        }
        try {
            const savedView = localStorage.getItem('ph_studio_view');
            if (savedView === 'list' || savedView === 'grid' || savedView === 'rush') setViewMode(savedView);
        } catch (_e) {}
        viewBtns.forEach(b => b.addEventListener('click', () => setViewMode(b.dataset.view)));

        // --- Filtres Catégorie + Recherche étendue + Poste/TVA + Diagnostic ---
        let activeCat = 'all';
        let activeCatName = 'Toute la carte';
        let activeQFilter = 'all';
        const catCtx = document.getElementById('ph-st-cat-context');
        const catCtxName = document.getElementById('ph-st-cat-ctx-name');
        const emptyState = document.getElementById('ph-st-empty-state');
        const extraFilterEl = document.getElementById('ph-st-filter-extra');

        function applyFilters() {
            const q = (document.getElementById('ph-st-search')?.value || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const ex = extraFilterEl ? extraFilterEl.value : 'all';
            let visible = 0;
            document.querySelectorAll('#ph-st-prod-list .ph-ms-card').forEach(card => {
                const cats = (card.dataset.cats || '').split(',').filter(Boolean);
                const okCat = activeCat === 'all' || cats.includes(String(activeCat));
                const blob  = card.dataset.search || card.dataset.name || '';
                const okQ   = !q || blob.includes(q);
                let okEx = true;
                if (ex.startsWith('kds:')) okEx = (card.dataset.kds || 'hot') === ex.slice(4);
                else if (ex.startsWith('tax:')) okEx = (card.dataset.tax || '10') === ex.slice(4);
                let okQF = true;
                if (activeQFilter === 'no_img') okQF = card.dataset.noImg === '1';
                else if (activeQFilter === 'no_desc') okQF = card.dataset.noDesc === '1';
                else if (activeQFilter === 'zero_price') okQF = card.dataset.zero === '1';
                else if (activeQFilter === 'oos') okQF = card.dataset.oos === '1';
                else if (activeQFilter === 'formula') okQF = card.dataset.formula === '1';
                else if (activeQFilter === 'draft') okQF = card.dataset.draft === '1';
                const show = okCat && okQ && okEx && okQF;
                card.style.display = show ? '' : 'none';
                if (show) visible++;
            });
            const cnt = document.getElementById('ph-st-visible-count');
            if (cnt) cnt.textContent = visible + ' plat(s) affiché(s)';
            if (emptyState) emptyState.style.display = visible === 0 ? 'block' : 'none';
        }
        extraFilterEl?.addEventListener('change', applyFilters);

        // Compteur portions - / + directement sur la carte
        document.querySelectorAll('.ph-ms-qty-stepper').forEach(wrap => {
            const pid = wrap.dataset.pid;
            const valEl = wrap.querySelector('.ph-ms-qty-val');
            const updateQty = (delta) => {
                const cur = parseInt(valEl.textContent || '0', 10) || 0;
                const nxt = Math.max(0, cur + delta);
                valEl.textContent = String(nxt);
                postAjax('pizza_hub_studio_quick_row_update', { product_id: pid, stock_quantity: nxt }).then(res => {
                    if (res && res.success) {
                        const card = wrap.closest('.ph-ms-card');
                        const stBtn = card?.querySelector('.ph-st-stock-pill');
                        const isOos = res.data.stock_status === 'outofstock';
                        if (card) { card.dataset.oos = isOos ? '1' : '0'; card.classList.toggle('is-oos', isOos); }
                        if (stBtn) {
                            stBtn.dataset.stock = res.data.stock_status;
                            stBtn.classList.toggle('is-in', !isOos);
                            stBtn.classList.toggle('is-out', isOos);
                            stBtn.textContent = isOos ? 'Épuisé' : 'En stock';
                        }
                        toast(nxt === 0 ? 'Portions à 0 : plat passé en rupture.' : (nxt + ' portion(s) restante(s).'));
                    }
                });
            };
            wrap.querySelector('.ph-st-qty-dec')?.addEventListener('click', () => updateQty(-1));
            wrap.querySelector('.ph-st-qty-inc')?.addEventListener('click', () => updateQty(1));
        });

        // Double-clic sur le nom d'un plat pour le renommer sur place
        document.querySelectorAll('.ph-st-inline-title').forEach(h3 => {
            h3.addEventListener('dblclick', () => {
                if (h3.querySelector('input')) return;
                const orig = h3.textContent.trim();
                const inp = document.createElement('input');
                inp.type = 'text';
                inp.value = orig;
                inp.className = 'ph-input';
                inp.style.cssText = 'width:100%;padding:4px 7px;font-size:14px;font-weight:800;';
                h3.textContent = '';
                h3.appendChild(inp);
                inp.focus();
                inp.select();
                const commit = () => {
                    const next = inp.value.trim();
                    if (!next || next === orig) { h3.textContent = orig; return; }
                    h3.textContent = next;
                    postAjax('pizza_hub_studio_quick_row_update', { product_id: h3.dataset.pid, name: next }).then(res => {
                        if (res && res.success) {
                            const card = h3.closest('.ph-ms-card');
                            if (card) card.dataset.title = next;
                            toast('Nom mis à jour et synchronisé.');
                        } else {
                            h3.textContent = orig;
                            toast(res?.data?.message || 'Erreur.', false);
                        }
                    });
                };
                inp.addEventListener('blur', commit);
                inp.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
                    if (e.key === 'Escape') { inp.value = orig; inp.blur(); }
                });
            });
        });

        // Upload photo par glisser-déposer direct depuis le PC sur chaque carte
        document.querySelectorAll('.ph-st-quick-photo').forEach(btn => {
            btn.addEventListener('dragover', (e) => {
                if (e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).includes('Files')) {
                    e.preventDefault();
                    e.stopPropagation();
                    btn.classList.add('is-file-over');
                }
            });
            btn.addEventListener('dragleave', () => btn.classList.remove('is-file-over'));
            btn.addEventListener('drop', (e) => {
                if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
                e.preventDefault();
                e.stopPropagation();
                btn.classList.remove('is-file-over');
                const file = e.dataTransfer.files[0];
                toast('Envoi et optimisation de la photo...');
                uploadPhotoFile(file, btn.dataset.pid).then(res => {
                    if (res && res.success) {
                        btn.innerHTML = '<img src="' + res.data.image_url + '" alt="" /><span class="ov">Changer</span>';
                        const card = btn.closest('.ph-ms-card');
                        if (card) { card.dataset.noImg = '0'; card.dataset.img = res.data.image_url; }
                        toast('Photo importée, compressée et synchronisée.');
                    } else {
                        toast(res?.data?.message || 'Erreur upload photo.', false);
                    }
                });
            });
        });

        document.querySelectorAll('#ph-st-catbar .ph-ms-cat-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                document.querySelectorAll('#ph-st-catbar .ph-ms-cat-chip').forEach(c => c.classList.remove('is-active'));
                chip.classList.add('is-active');
                activeCat = chip.dataset.stCat;
                activeCatName = chip.dataset.cname || '';
                if (catCtx && catCtxName) {
                    if (activeCat !== 'all') {
                        catCtxName.textContent = activeCatName;
                        catCtx.classList.add('is-show');
                    } else {
                        catCtx.classList.remove('is-show');
                    }
                }
                applyFilters();
            });
        });

        document.querySelectorAll('[data-st-qfilter]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-st-qfilter]').forEach(b => b.classList.remove('is-active'));
                btn.classList.add('is-active');
                activeQFilter = btn.dataset.stQfilter;
                applyFilters();
            });
        });
        document.getElementById('ph-st-search')?.addEventListener('input', applyFilters);

        // --- CRUD Catégories ---
        const catForm = document.getElementById('ph-st-cat-form');
        const catFormLbl = document.getElementById('ph-st-cat-form-label');
        const catIdEl = document.getElementById('ph-st-cat-id');
        const catNameEl = document.getElementById('ph-st-cat-name');

        function openCatForm(id, name) {
            if (!catForm) return;
            catIdEl.value = String(id || 0);
            catNameEl.value = name || '';
            if (catFormLbl) catFormLbl.textContent = id ? 'Renommer la catégorie :' : 'Nouvelle catégorie :';
            catForm.classList.add('is-show');
            catNameEl.focus();
        }
        document.getElementById('ph-st-add-cat-btn')?.addEventListener('click', () => openCatForm(0, ''));
        document.getElementById('ph-st-ctx-rename')?.addEventListener('click', () => openCatForm(activeCat, activeCatName));
        document.getElementById('ph-st-cat-cancel')?.addEventListener('click', () => catForm?.classList.remove('is-show'));
        document.getElementById('ph-st-cat-save')?.addEventListener('click', () => {
            const name = (catNameEl?.value || '').trim();
            if (!name) { toast('Indiquez un nom de catégorie.', false); return; }
            postAjax('pizza_hub_studio_save_category', { term_id: catIdEl.value, name }).then(res => {
                if (res && res.success) { toast('Catégorie enregistrée.'); setTimeout(() => location.reload(), 450); }
                else toast(res?.data?.message || 'Erreur lors de la sauvegarde.', false);
            });
        });
        document.getElementById('ph-st-ctx-delete')?.addEventListener('click', () => {
            if (activeCat === 'all') return;
            if (!confirm('Supprimer la catégorie « ' + activeCatName + ' » ? Les plats ne seront pas supprimés.')) return;
            postAjax('pizza_hub_studio_delete_category', { term_id: activeCat }).then(res => {
                if (res && res.success) { toast('Catégorie supprimée.'); setTimeout(() => location.reload(), 450); }
                else toast(res?.data?.message || 'Erreur.', false);
            });
        });

        // Pause Cuisine / Réactiver toute une catégorie en 1 clic
        function setCategoryStock(status) {
            if (activeCat === 'all') return;
            const msg = status === 'outofstock'
                ? ('Mettre tous les plats de « ' + activeCatName + ' » en rupture (Pause cuisine) ?')
                : ('Remettre tous les plats de « ' + activeCatName + ' » en stock ?');
            if (!confirm(msg)) return;
            postAjax('pizza_hub_studio_category_stock', { cat_id: activeCat, stock_status: status }).then(res => {
                if (res && res.success) { toast(res.data.message); setTimeout(() => location.reload(), 500); }
                else toast(res?.data?.message || 'Erreur.', false);
            });
        }
        document.getElementById('ph-st-ctx-pause-cat')?.addEventListener('click', () => setCategoryStock('outofstock'));
        document.getElementById('ph-st-ctx-resume-cat')?.addEventListener('click', () => setCategoryStock('instock'));

        // Modale Corbeille intégrée (Restaurer / Supprimer définitivement)
        const trashBg = document.getElementById('ph-st-trash-bg');
        document.getElementById('ph-st-trash-btn')?.addEventListener('click', () => trashBg?.classList.add('is-open'));
        document.getElementById('ph-st-trash-close')?.addEventListener('click', () => trashBg?.classList.remove('is-open'));
        trashBg?.addEventListener('click', (e) => { if (e.target === trashBg) trashBg.classList.remove('is-open'); });
        document.querySelectorAll('.ph-st-trash-restore').forEach(btn => {
            btn.addEventListener('click', () => {
                postAjax('pizza_hub_studio_restore_product', { product_id: btn.dataset.pid }).then(res => {
                    if (res && res.success) { toast('Plat restauré sur la carte.'); setTimeout(() => location.reload(), 450); }
                });
            });
        });
        document.querySelectorAll('.ph-st-trash-purge').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!confirm('Supprimer définitivement ce plat ? Cette action est irréversible.')) return;
                postAjax('pizza_hub_studio_purge_product', { product_id: btn.dataset.pid }).then(res => {
                    if (res && res.success) {
                        btn.closest('.ph-trash-row')?.remove();
                        toast('Plat supprimé définitivement.');
                    }
                });
            });
        });

        // Modale Rentabilité & Contrôle TVA France
        const profitBg = document.getElementById('ph-st-profit-bg');
        const profitBody = document.getElementById('ph-st-profit-body');
        document.getElementById('ph-st-profit-close')?.addEventListener('click', () => profitBg?.classList.remove('is-open'));
        profitBg?.addEventListener('click', (e) => { if (e.target === profitBg) profitBg.classList.remove('is-open'); });
        document.getElementById('ph-st-profit-btn')?.addEventListener('click', () => {
            if (!profitBg || !profitBody) return;
            const cards = Array.from(document.querySelectorAll('#ph-st-prod-list .ph-ms-card'));
            const withMargin = [];
            const tvaAlerts = [];
            const alcRe = /\b(biere|bière|vin|champagne|cocktail|spritz|prosecco|mojito|rhum|vodka|whisky|aperol|cidre|heineken|desperados|corona|kronenbourg)\b/i;
            cards.forEach(c => {
                const title = c.dataset.title || '';
                const tax = c.dataset.tax || '10';
                const mg = parseFloat(c.dataset.margin || '999');
                const price = parseFloat(c.querySelector('.ph-st-inline-price')?.value || c.dataset.price || '0') || 0;
                if (mg < 900) withMargin.push({ title, mg, price, cat: c.dataset.catLabel || '' });
                if (alcRe.test(title) && tax !== '20') {
                    tvaAlerts.push({ title, tax, reason: 'Boisson alcoolisée paramétrée à ' + tax + ' % au lieu de 20 %.' });
                }
            });
            const avgMg = withMargin.length ? Math.round(withMargin.reduce((a, b) => a + b.mg, 0) / withMargin.length) : null;
            const lowMg = withMargin.filter(x => x.mg < 65).sort((a, b) => a.mg - b.mg);
            const topMg = withMargin.slice().sort((a, b) => b.mg - a.mg).slice(0, 5);
            const esc = (s) => String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

            let html = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-bottom:16px;">'
                + '<div style="background:#FFFFFF;border:1px solid rgba(28,25,23,0.1);border-radius:12px;padding:14px;"><div style="font-size:12px;color:#57534E;font-weight:700;">Marge brute moyenne</div><div style="font-size:22px;font-weight:800;color:#1C1917;margin-top:4px;">' + (avgMg !== null ? (avgMg + ' %') : 'Non renseignée') + '</div><div style="font-size:11.5px;color:#78716C;">Basée sur ' + withMargin.length + ' plat(s) avec coût matière</div></div>'
                + '<div style="background:#FFFFFF;border:1px solid rgba(28,25,23,0.1);border-radius:12px;padding:14px;"><div style="font-size:12px;color:#57534E;font-weight:700;">Plats sous 65 % de marge</div><div style="font-size:22px;font-weight:800;color:' + (lowMg.length ? '#B91C1C' : '#047857') + ';margin-top:4px;">' + lowMg.length + '</div><div style="font-size:11.5px;color:#78716C;">À vérifier pour protéger votre rentabilité</div></div>'
                + '<div style="background:#FFFFFF;border:1px solid rgba(28,25,23,0.1);border-radius:12px;padding:14px;"><div style="font-size:12px;color:#57534E;font-weight:700;">Alertes TVA France</div><div style="font-size:22px;font-weight:800;color:' + (tvaAlerts.length ? '#B45309' : '#047857') + ';margin-top:4px;">' + tvaAlerts.length + '</div><div style="font-size:11.5px;color:#78716C;">Contrôle automatique des alcools (20 %)</div></div>'
                + '</div>';

            if (!withMargin.length) {
                html += '<div class="ph-ms-tip">Pour activer le calcul de rentabilité, ouvrez un plat avec <strong>Modifier</strong>, dépliez <strong>Prix promo, TVA France &amp; Marge</strong> et saisissez son <strong>Coût matière HT (€)</strong>.</div>';
            } else {
                html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">';
                html += '<div style="background:#FFFFFF;border:1px solid rgba(28,25,23,0.1);border-radius:12px;padding:14px;"><strong style="font-size:13.5px;display:block;margin-bottom:8px;">Top 5 plats les plus rentables</strong>'
                    + topMg.map(x => '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(28,25,23,0.06);font-size:12.5px;"><span>' + esc(x.title) + '</span><strong style="color:#047857;">' + x.mg + ' %</strong></div>').join('')
                    + '</div>';
                html += '<div style="background:#FFFFFF;border:1px solid rgba(28,25,23,0.1);border-radius:12px;padding:14px;"><strong style="font-size:13.5px;display:block;margin-bottom:8px;">Plats à surveiller (&lt; 65 % marge)</strong>'
                    + (lowMg.length ? lowMg.map(x => '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(28,25,23,0.06);font-size:12.5px;"><span>' + esc(x.title) + '</span><strong style="color:#B91C1C;">' + x.mg + ' %</strong></div>').join('') : '<span style="font-size:12.5px;color:#047857;">Tous vos plats renseignés dépassent 65 % de marge.</span>')
                    + '</div></div>';
            }

            if (tvaAlerts.length) {
                html += '<div style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:12px;padding:14px;margin-bottom:12px;"><strong style="font-size:13.5px;color:#92400E;display:block;margin-bottom:6px;">Vérifications TVA conseillées</strong>'
                    + tvaAlerts.map(a => '<div style="font-size:12.5px;color:#92400E;margin-bottom:4px;"><strong>' + esc(a.title) + '</strong> — ' + esc(a.reason) + '</div>').join('')
                    + '</div>';
            }

            // Détection automatique de doublons (même nom)
            const seenNames = {};
            const dups = [];
            cards.forEach(c => {
                const k = (c.dataset.name || '').trim();
                if (!k) return;
                if (seenNames[k]) dups.push({ pid: c.dataset.pid, title: c.dataset.title || k });
                else seenNames[k] = true;
            });
            if (dups.length) {
                html += '<div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:12px;padding:14px;"><strong style="font-size:13.5px;color:#991B1B;display:block;margin-bottom:6px;">Doublons détectés (' + dups.length + ')</strong>'
                    + dups.map(d => '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;font-size:12.5px;color:#991B1B;"><span>' + esc(d.title) + '</span><button type="button" class="ph-ms-btn sm danger ph-dup-clean-btn" data-pid="' + d.pid + '">Supprimer le doublon</button></div>').join('')
                    + '</div>';
            }

            profitBody.innerHTML = html;
            profitBody.querySelectorAll('.ph-dup-clean-btn').forEach(b => {
                b.addEventListener('click', () => {
                    postAjax('pizza_hub_studio_delete_product', { product_id: b.dataset.pid }).then(res => {
                        if (res && res.success) { b.parentElement.remove(); toast('Doublon supprimé.'); }
                    });
                });
            });
            profitBg.classList.add('is-open');
        });

        // Checklist lancement, Import JSON & Forcer la synchronisation
        const chkBox = document.getElementById('ph-st-checklist-box');
        document.getElementById('ph-st-checklist-toggle')?.addEventListener('click', () => chkBox?.classList.toggle('is-show'));
        document.getElementById('ph-st-checklist-close')?.addEventListener('click', () => chkBox?.classList.remove('is-show'));

        const jsonFileInp = document.getElementById('ph-st-import-json-file');
        document.getElementById('ph-st-import-json-btn')?.addEventListener('click', () => jsonFileInp?.click());
        jsonFileInp?.addEventListener('change', () => {
            const f = jsonFileInp.files && jsonFileInp.files[0];
            if (!f) return;
            const reader = new FileReader();
            reader.onload = () => {
                toast('Importation de la carte JSON en cours...');
                postAjax('pizza_hub_studio_import_json', { json: String(reader.result || '') }).then(res => {
                    if (res && res.success) { toast(res.data.message); setTimeout(() => location.reload(), 800); }
                    else toast(res?.data?.message || 'Erreur lors de l\'import JSON.', false);
                });
            };
            reader.readAsText(f);
            jsonFileInp.value = '';
        });

        document.getElementById('ph-st-force-sync-btn')?.addEventListener('click', function() {
            this.disabled = true;
            this.textContent = 'Synchronisation...';
            postAjax('pizza_hub_studio_force_sync', {}).then(res => {
                this.disabled = false;
                this.textContent = 'Forcer la synchro';
                if (res && res.success) {
                    const meta = document.getElementById('ph-st-sync-meta');
                    if (meta && res.data?.synced_at) meta.textContent = 'Dernière synchro : ' + res.data.synced_at;
                    toast(res.data.message);
                } else {
                    toast(res?.data?.message || 'Erreur synchro.', false);
                }
            }).catch(() => {
                this.disabled = false;
                this.textContent = 'Forcer la synchro';
                toast('Erreur réseau.', false);
            });
        });

        // --- Tout remettre en stock ---
        document.getElementById('ph-st-restore-stock-btn')?.addEventListener('click', function() {
            this.disabled = true;
            postAjax('pizza_hub_restore_all_stock', {}).then(res => {
                if (res && res.success) { toast('Tous les plats ont été remis en stock.'); setTimeout(() => location.reload(), 500); }
                else { this.disabled = false; toast(res?.data?.message || 'Erreur.', false); }
            });
        });

        // --- Prix inline, Stock 1 clic & Photo 1 clic sur chaque carte ---
        document.querySelectorAll('.ph-st-inline-price').forEach(inp => {
            let lastVal = inp.value;
            const savePrice = () => {
                if (inp.value === lastVal) return;
                lastVal = inp.value;
                inp.style.borderColor = '#16A34A';
                postAjax('pizza_hub_studio_quick_row_update', { product_id: inp.dataset.pid, price: inp.value }).then(res => {
                    if (res && res.success) {
                        inp.value = parseFloat(res.data.price || 0).toFixed(2);
                        lastVal = inp.value;
                        toast('Prix enregistré et synchronisé.');
                        setTimeout(() => { inp.style.borderColor = ''; }, 900);
                    } else {
                        inp.style.borderColor = '#DC2626';
                        toast(res?.data?.message || 'Erreur prix.', false);
                    }
                });
            };
            inp.addEventListener('blur', savePrice);
            inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
        });

        document.querySelectorAll('.ph-st-stock-pill').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = btn.dataset.stock === 'instock' ? 'outofstock' : 'instock';
                btn.disabled = true;
                postAjax('pizza_hub_studio_quick_row_update', { product_id: btn.dataset.pid, stock_status: next }).then(res => {
                    btn.disabled = false;
                    if (res && res.success) {
                        btn.dataset.stock = next;
                        btn.classList.toggle('is-in', next === 'instock');
                        btn.classList.toggle('is-out', next === 'outofstock');
                        btn.textContent = next === 'instock' ? 'En stock' : 'Épuisé (cliquer pour réactiver)';
                        const card = btn.closest('.ph-ms-card');
                        if (card) {
                            card.dataset.oos = next === 'outofstock' ? '1' : '0';
                            card.classList.toggle('is-oos', next === 'outofstock');
                        }
                        toast(next === 'instock' ? 'Plat remis en stock.' : 'Plat marqué épuisé.');
                    }
                });
            });
        });

        document.querySelectorAll('.ph-st-quick-photo').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!window.wp || !wp.media) { toast('Bibliothèque média WordPress indisponible.', false); return; }
                const frame = wp.media({ title: 'Choisir la photo du plat', multiple: false, library: { type: 'image' } });
                frame.on('select', () => {
                    const att = frame.state().get('selection').first().toJSON();
                    if (!att || !att.id) return;
                    postAjax('pizza_hub_studio_quick_row_update', { product_id: btn.dataset.pid, image_id: att.id }).then(res => {
                        if (res && res.success) {
                            const url = res.data.image_url || (att.sizes && att.sizes.thumbnail ? att.sizes.thumbnail.url : att.url);
                            btn.innerHTML = '<img src="' + url + '" alt="" /><span class="ov">Changer</span>';
                            const card = btn.closest('.ph-ms-card');
                            if (card) card.dataset.noImg = '0';
                            toast('Photo mise à jour et synchronisée.');
                        }
                    });
                });
                frame.open();
            });
        });

        // --- Actions en Masse ---
        const bulkBar = document.getElementById('ph-st-bulk-bar');
        const bulkCnt = document.getElementById('ph-st-bulk-count');
        const bulkOp  = document.getElementById('ph-st-bulk-op');
        const bulkVal = document.getElementById('ph-st-bulk-val');
        const bulkCat = document.getElementById('ph-st-bulk-cat');
        const bulkOg  = document.getElementById('ph-st-bulk-og');
        const bulkKds = document.getElementById('ph-st-bulk-kds');

        function getCheckedIds() {
            return Array.from(document.querySelectorAll('.ph-st-row-cb:checked')).map(c => c.value);
        }
        function refreshBulk() {
            const ids = getCheckedIds();
            if (bulkBar) bulkBar.classList.toggle('is-show', ids.length > 0);
            if (bulkCnt) bulkCnt.textContent = ids.length + ' plat(s) sélectionné(s)';
        }
        document.getElementById('ph-st-check-all')?.addEventListener('change', function() {
            document.querySelectorAll('#ph-st-prod-list .ph-ms-card').forEach(card => {
                if (card.style.display !== 'none') {
                    const cb = card.querySelector('.ph-st-row-cb');
                    if (cb) cb.checked = this.checked;
                }
            });
            refreshBulk();
        });
        document.querySelectorAll('.ph-st-row-cb').forEach(cb => cb.addEventListener('change', refreshBulk));

        bulkOp?.addEventListener('change', () => {
            const v = bulkOp.value;
            if (bulkVal) bulkVal.style.display = (v === 'price_pct' || v === 'price_eur' || v === 'tax') ? 'inline-block' : 'none';
            if (bulkCat) bulkCat.style.display = (v === 'move_cat') ? 'inline-block' : 'none';
            if (bulkOg)  bulkOg.style.display  = (v === 'add_option_group') ? 'inline-block' : 'none';
            if (bulkKds) bulkKds.style.display = (v === 'kds_station') ? 'inline-block' : 'none';
            if (v === 'price_pct') bulkVal.placeholder = 'Ex : 5';
            if (v === 'price_eur') bulkVal.placeholder = 'Ex : 0.50';
            if (v === 'tax') bulkVal.placeholder = '10 / 5.5 / 20';
        });
        document.getElementById('ph-st-bulk-run')?.addEventListener('click', () => {
            const ids = getCheckedIds();
            const op  = bulkOp.value;
            if (!ids.length || !op) { toast('Choisissez une action groupée.', false); return; }
            if (op === 'trash' && !confirm('Supprimer les ' + ids.length + ' plat(s) sélectionné(s) ?')) return;
            let val = bulkVal ? bulkVal.value : '';
            if (op === 'move_cat') val = bulkCat ? bulkCat.value : '';
            else if (op === 'add_option_group') val = bulkOg ? bulkOg.value : '';
            else if (op === 'kds_station') val = bulkKds ? bulkKds.value : '';
            postAjax('pizza_hub_studio_bulk_action', { ids: ids.join(','), op, val }).then(res => {
                if (res && res.success) { toast(res.data.message); setTimeout(() => location.reload(), 550); }
                else toast(res?.data?.message || 'Erreur.', false);
            });
        });

        // --- Guide pliable + Tri rapide + Réinitialiser les filtres ---
        const guideBox = document.getElementById('ph-st-guide-box');
        document.getElementById('ph-st-guide-toggle')?.addEventListener('click', () => guideBox?.classList.toggle('is-show'));
        document.getElementById('ph-st-guide-close')?.addEventListener('click', () => guideBox?.classList.remove('is-show'));

        const sortSel = document.getElementById('ph-st-sort');
        const saveSortBtn = document.getElementById('ph-st-save-sort-btn');
        const resetFiltersBtn = document.getElementById('ph-st-reset-filters');

        function updateResetBtn() {
            if (!resetFiltersBtn) return;
            const hasSearch = !!((document.getElementById('ph-st-search')?.value || '').trim());
            const show = activeCat !== 'all' || activeQFilter !== 'all' || hasSearch;
            resetFiltersBtn.style.display = show ? 'inline-flex' : 'none';
        }
        document.getElementById('ph-st-search')?.addEventListener('input', updateResetBtn);
        document.querySelectorAll('#ph-st-catbar .ph-ms-cat-chip, [data-st-qfilter]').forEach(el => el.addEventListener('click', updateResetBtn));
        resetFiltersBtn?.addEventListener('click', () => {
            const sInp = document.getElementById('ph-st-search');
            if (sInp) sInp.value = '';
            activeCat = 'all';
            activeQFilter = 'all';
            document.querySelectorAll('#ph-st-catbar .ph-ms-cat-chip').forEach(c => c.classList.toggle('is-active', c.dataset.stCat === 'all'));
            document.querySelectorAll('[data-st-qfilter]').forEach(b => b.classList.toggle('is-active', b.dataset.stQfilter === 'all'));
            catCtx?.classList.remove('is-show');
            applyFilters();
            updateResetBtn();
        });

        sortSel?.addEventListener('change', () => {
            if (!prodList) return;
            const mode = sortSel.value;
            const cards = Array.from(prodList.querySelectorAll('.ph-ms-card'));
            cards.sort((a, b) => {
                if (mode === 'name_asc') return (a.dataset.name || '').localeCompare(b.dataset.name || '');
                if (mode === 'price_asc') return (parseFloat(a.querySelector('.ph-st-inline-price')?.value || '0') || 0) - (parseFloat(b.querySelector('.ph-st-inline-price')?.value || '0') || 0);
                if (mode === 'price_desc') return (parseFloat(b.querySelector('.ph-st-inline-price')?.value || '0') || 0) - (parseFloat(a.querySelector('.ph-st-inline-price')?.value || '0') || 0);
                if (mode === 'margin_asc') return (parseFloat(a.dataset.margin || '999') || 999) - (parseFloat(b.dataset.margin || '999') || 999);
                return 0;
            });
            cards.forEach(c => prodList.appendChild(c));
            if (saveSortBtn) saveSortBtn.style.display = mode !== 'custom' ? 'inline-flex' : 'none';
        });
        saveSortBtn?.addEventListener('click', () => {
            if (!prodList) return;
            const order = Array.from(prodList.querySelectorAll('.ph-ms-card')).map(c => c.dataset.pid).join(',');
            postAjax('pizza_hub_studio_reorder_products', { order }).then(res => {
                if (res && res.success) {
                    toast('Nouvel ordre enregistré sur votre site et votre borne.');
                    saveSortBtn.style.display = 'none';
                }
            });
        });

        // Bascule aperçu Borne / Mobile dans la modale Aperçu carte client
        document.querySelectorAll('[data-prev-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-prev-mode]').forEach(b => b.classList.toggle('is-active', b === btn));
                const body = document.getElementById('ph-st-preview-body');
                if (body) body.classList.toggle('ph-ms-prev-mobile', btn.dataset.prevMode === 'mobile');
            });
        });

        // --- Tiroir Produit Complet + Aperçu Client en Direct ---
        const drawerBg  = document.getElementById('ph-st-drawer-bg');
        const drawerDel = document.getElementById('ph-st-drawer-delete');

        function updateLivePreview() {
            const name  = (document.getElementById('ph-f-name')?.value || '').trim() || 'Nom du plat';
            const desc  = (document.getElementById('ph-f-desc')?.value || '').trim() || 'Aperçu tel que vos clients le verront sur le site et la borne.';
            const pr    = parseFloat(document.getElementById('ph-f-price')?.value || '0') || 0;
            const sale  = parseFloat(document.getElementById('ph-f-sale')?.value || '0') || 0;
            const isBs  = !!document.getElementById('ph-f-bs')?.checked;
            const isFrm = !!document.getElementById('ph-f-formula')?.checked;

            const lpName = document.getElementById('ph-lp-name');
            const lpDesc = document.getElementById('ph-lp-desc');
            const lpPr   = document.getElementById('ph-lp-price');
            const lpBdg  = document.getElementById('ph-lp-badges');

            if (lpName) lpName.textContent = name;
            if (lpDesc) lpDesc.textContent = desc;
            if (lpPr) {
                if (sale > 0 && sale < pr) {
                    lpPr.innerHTML = '<span style="text-decoration:line-through;color:#78716C;font-weight:600;margin-right:6px;">' + pr.toFixed(2).replace('.', ',') + ' €</span><span style="color:#B91C1C;">' + sale.toFixed(2).replace('.', ',') + ' €</span>';
                } else {
                    lpPr.textContent = pr.toFixed(2).replace('.', ',') + ' €';
                }
            }
            if (lpBdg) {
                let html = '';
                if (isBs) html += '<span class="ph-ms-tag bs">Best-seller</span>';
                if (isFrm) html += '<span class="ph-ms-tag">Formule</span>';
                lpBdg.innerHTML = html;
            }

            // Compteurs des accordéons
            const ogN  = document.querySelectorAll('.ph-f-og-cb:checked').length;
            const algN = document.querySelectorAll('.ph-f-alg-cb:checked').length;
            const taxV = document.getElementById('ph-f-tax')?.value || '10';
            const ogEl = document.getElementById('ph-acc-og-cnt');
            const alEl = document.getElementById('ph-acc-alg-cnt');
            const txEl = document.getElementById('ph-acc-tax-cnt');
            if (ogEl) ogEl.textContent = ogN > 0 ? (ogN + ' sélectionné(s)') : 'Facultatif';
            if (alEl) alEl.textContent = algN > 0 ? (algN + ' allergène(s)') : 'Facultatif';
            if (txEl) txEl.textContent = 'TVA ' + taxV.replace('.', ',') + ' %';
        }

        function setImgPreview(id, url, w, h) {
            document.getElementById('ph-f-img-id').value = id || 0;
            const box  = document.getElementById('ph-f-img-preview');
            const lp   = document.getElementById('ph-lp-img');
            const warn = document.getElementById('ph-f-img-warn');
            const html = url ? '<img src="' + url + '" style="width:100%;height:100%;object-fit:cover;" />' : 'Déposer photo';
            if (box) box.innerHTML = html;
            if (lp) lp.innerHTML = url ? '<img src="' + url + '" />' : 'Photo';
            if (warn) {
                if (url && w > 0 && h > 0 && (w < 500 || h < 500)) {
                    warn.textContent = 'Image de petite taille (' + w + ' × ' + h + ' px). Privilégiez au moins 600 × 600 px pour un rendu net sur Borne et TV 4K.';
                    warn.style.display = 'block';
                } else {
                    warn.style.display = 'none';
                }
            }
        }

        function updateMargin() {
            const p  = parseFloat(document.getElementById('ph-f-price').value || '0') || 0;
            const fc = parseFloat(document.getElementById('ph-f-cost').value || '0') || 0;
            const t  = parseFloat(document.getElementById('ph-f-tax').value || '10') || 10;
            const b  = document.getElementById('ph-f-margin-box');
            if (p > 0 && fc > 0) {
                const ht  = p / (1 + t / 100);
                const mE  = ht - fc;
                const mPc = ht > 0 ? Math.round((mE / ht) * 100) : 0;
                b.textContent = 'Prix HT : ' + ht.toFixed(2) + ' € — Marge brute : ' + mE.toFixed(2) + ' € (' + mPc + ' %)';
                b.style.color = mPc >= 65 ? '#047857' : (mPc >= 50 ? '#B45309' : '#B91C1C');
            } else {
                b.textContent = '';
            }
        }

        function checkTvaCoherence() {
            const box = document.getElementById('ph-f-tax-alert');
            if (!box) return;
            const txt = ((document.getElementById('ph-f-name')?.value || '') + ' ' + (document.getElementById('ph-f-desc')?.value || '')).toLowerCase();
            const tax = document.getElementById('ph-f-tax')?.value || '10';
            const isAlcohol = /\b(biere|bière|vin|champagne|cocktail|spritz|prosecco|mojito|rhum|vodka|whisky|aperol|cidre|heineken|desperados|corona|kronenbourg)\b/i.test(txt);
            const isCan = /\b(canette|33cl|50cl|bouteille|eau plate|eau gazeuse|san pellegrino|coca|oasis|ice tea)\b/i.test(txt);
            if (isAlcohol && tax !== '20') {
                box.innerHTML = '<span>TVA France : les boissons alcoolisées relèvent du taux normal à 20 %.</span><button type="button" class="ph-ms-btn sm" id="ph-fix-tva-20">Passer à 20 %</button>';
                box.style.display = 'flex';
                document.getElementById('ph-fix-tva-20')?.addEventListener('click', () => setTaxSegment('20'));
            } else if (isCan && !isAlcohol && tax === '20') {
                box.innerHTML = '<span>TVA France : une boisson sans alcool emballée relève de 5,5 % (ou 10 % sur place).</span><button type="button" class="ph-ms-btn sm" id="ph-fix-tva-55">Passer à 5,5 %</button>';
                box.style.display = 'flex';
                document.getElementById('ph-fix-tva-55')?.addEventListener('click', () => setTaxSegment('5.5'));
            } else {
                box.style.display = 'none';
            }
        }

        // Détection automatique des 14 allergènes UE depuis le nom et la description
        document.getElementById('ph-f-detect-alg')?.addEventListener('click', () => {
            const txt = ((document.getElementById('ph-f-name')?.value || '') + ' ' + (document.getElementById('ph-f-desc')?.value || '')).toLowerCase();
            const rules = {
                gluten: /\b(pizza|burger|pain|baguette|pate|pâte|pates|pâtes|tacos|galette|croissant|brioche|blé|ble|farine|pané|pane|tenders|nuggets|biscuit|cookie|tarte|crepe|crêpe|gaufre|gyoza)\b/i,
                lait: /\b(mozzarella|fromage|cheddar|creme|crème|beurre|parmesan|gorgonzola|burrata|mascarpone|emmental|chevre|chèvre|lait|chantilly|ricotta|raclette|reblochon|taleggio|fromagere|fromagère)\b/i,
                oeufs: /\b(oeuf|œuf|mayo|mayonnaise|tiramisu|meringue|brioche|carbonara|omelette)\b/i,
                fruits_coque: /\b(noix|noisette|amande|pistache|pignon|pesto|praline|pecan|pécan)\b/i,
                arachides: /\b(cacahuete|cacahuète|arachide|satay)\b/i,
                poissons: /\b(saumon|thon|anchois|cabillaud|poisson|sardine|truite|sushi|maki)\b/i,
                crustaces: /\b(crevette|gambas|crabe|homard|langoustine)\b/i,
                mollusques: /\b(moule|calamar|poulpe|seiche|huitre|huître|coquille)\b/i,
                soja: /\b(soja|teriyaki|edamame|tofu)\b/i,
                celeri: /\b(celeri|céleri)\b/i,
                moutarde: /\b(moutarde)\b/i,
                sesame: /\b(sesame|sésame)\b/i,
                sulfites: /\b(vin|biere|bière|vinaigre|cidre|champagne|prosecco)\b/i
            };
            let found = 0;
            document.querySelectorAll('.ph-f-alg-cb').forEach(cb => {
                const re = rules[cb.value];
                if (re && re.test(txt)) {
                    cb.checked = true;
                    found++;
                }
            });
            updateLivePreview();
            toast(found > 0 ? (found + ' allergène(s) détecté(s) et coché(s). Vérifiez toujours avant publication.') : 'Aucun allergène détecté automatiquement dans le texte.');
        });

        ['ph-f-name', 'ph-f-desc', 'ph-f-price', 'ph-f-sale', 'ph-f-cost'].forEach(id => {
            document.getElementById(id)?.addEventListener('input', () => { updateMargin(); updateLivePreview(); checkTvaCoherence(); });
        });
        document.querySelectorAll('#ph-f-bs, #ph-f-formula, .ph-f-og-cb, .ph-f-alg-cb').forEach(cb => {
            cb.addEventListener('change', updateLivePreview);
        });

        // Sélecteur TVA segmenté 3 boutons
        function setTaxSegment(val) {
            const v = String(val || '10');
            const inp = document.getElementById('ph-f-tax');
            if (inp) inp.value = v;
            document.querySelectorAll('#ph-f-tax-seg .ph-ms-tax-opt').forEach(b => {
                b.classList.toggle('is-active', b.dataset.tax === v);
            });
            updateMargin();
            updateLivePreview();
            checkTvaCoherence();
        }
        document.querySelectorAll('#ph-f-tax-seg .ph-ms-tax-opt').forEach(btn => {
            btn.addEventListener('click', () => setTaxSegment(btn.dataset.tax));
        });

        // Ajout express en 1 ligne
        const exBar = document.getElementById('ph-st-express-bar');
        const exName = document.getElementById('ph-ex-name');
        const exPrice = document.getElementById('ph-ex-price');
        const exCat = document.getElementById('ph-ex-cat');
        const exSubmit = document.getElementById('ph-ex-submit');
        document.getElementById('ph-st-express-toggle')?.addEventListener('click', () => {
            if (!exBar) return;
            exBar.classList.toggle('is-show');
            if (exBar.classList.contains('is-show')) {
                if (activeCat !== 'all' && exCat) exCat.value = String(activeCat);
                exName?.focus();
            }
        });
        document.getElementById('ph-ex-close')?.addEventListener('click', () => exBar?.classList.remove('is-show'));
        function submitExpressAdd() {
            const name = (exName?.value || '').trim();
            const price = (exPrice?.value || '').trim();
            const cid = Number(exCat?.value || 0);
            if (!name) { toast('Saisissez le nom du plat.', false); exName?.focus(); return; }
            if (exSubmit) { exSubmit.disabled = true; exSubmit.textContent = 'Création...'; }
            const payload = {
                id: 0,
                name,
                regular_price: price || '0',
                tax_rate: '10',
                status: 'publish',
                stock_status: 'instock',
                category_ids: cid > 0 ? [cid] : [],
                channels: { web: true, kiosk: true, pos: true, tv: true }
            };
            postAjax('pizza_hub_studio_save_product', { payload: JSON.stringify(payload) }).then(res => {
                if (exSubmit) { exSubmit.disabled = false; exSubmit.textContent = 'Créer le plat'; }
                if (res && res.success) {
                    toast('Plat « ' + name + ' » créé et synchronisé.');
                    setTimeout(() => location.reload(), 450);
                } else {
                    toast(res?.data?.message || 'Erreur création express.', false);
                }
            }).catch(() => {
                if (exSubmit) { exSubmit.disabled = false; exSubmit.textContent = 'Créer le plat'; }
                toast('Erreur réseau.', false);
            });
        }
        exSubmit?.addEventListener('click', submitExpressAdd);
        [exName, exPrice].forEach(el => el?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitExpressAdd(); } }));

        // Visibilité 1 clic (Visible / Masqué), Best-seller & Plat du jour depuis le menu Plus
        document.querySelectorAll('.ph-st-vis-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = btn.dataset.status === 'publish' ? 'draft' : 'publish';
                btn.disabled = true;
                postAjax('pizza_hub_studio_quick_row_update', { product_id: btn.dataset.pid, status: next }).then(res => {
                    btn.disabled = false;
                    if (res && res.success) {
                        btn.dataset.status = next;
                        const sp = btn.querySelector('span');
                        const sm = btn.querySelector('small');
                        if (sp) sp.textContent = next === 'draft' ? 'Rendre visible aux clients' : 'Masquer aux clients';
                        if (sm) sm.textContent = next === 'draft' ? 'Actuellement masqué (brouillon)' : 'Actuellement publié';
                        const card = btn.closest('.ph-ms-card');
                        if (card) {
                            card.dataset.draft = next === 'draft' ? '1' : '0';
                            card.classList.toggle('is-draft', next === 'draft');
                        }
                        toast(next === 'draft' ? 'Plat masqué aux clients.' : 'Plat de nouveau visible.');
                    }
                });
            });
        });
        document.querySelectorAll('.ph-st-bs-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = btn.dataset.bs === '1' ? '0' : '1';
                btn.disabled = true;
                postAjax('pizza_hub_studio_quick_row_update', { product_id: btn.dataset.pid, bestseller: next }).then(res => {
                    btn.disabled = false;
                    if (res && res.success) {
                        btn.dataset.bs = next;
                        const sp = btn.querySelector('span');
                        if (sp) sp.textContent = next === '1' ? 'Retirer des Best-sellers' : 'Mettre en Best-seller';
                        const card = btn.closest('.ph-ms-card');
                        if (card) card.dataset.bs = next;
                        toast(next === '1' ? 'Plat mis en avant (Best-seller).' : 'Retiré des Best-sellers.');
                    }
                });
            });
        });
        document.querySelectorAll('.ph-st-ds-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = btn.dataset.ds === '1' ? '0' : '1';
                btn.disabled = true;
                postAjax('pizza_hub_studio_quick_row_update', { product_id: btn.dataset.pid, daily_special: next }).then(res => {
                    btn.disabled = false;
                    if (res && res.success) {
                        btn.dataset.ds = next;
                        const sp = btn.querySelector('span');
                        if (sp) sp.textContent = next === '1' ? 'Retirer du Plat du jour' : 'Définir en Plat du jour';
                        toast(next === '1' ? 'Épinglé en Plat du jour.' : 'Retiré du Plat du jour.');
                    }
                });
            });
        });

        // Glisser-Déposer (Drag & Drop) pour réordonner les cartes plats
        let draggedCard = null;
        if (prodList) {
            prodList.querySelectorAll('.ph-ms-card').forEach(card => {
                card.addEventListener('dragstart', (e) => {
                    draggedCard = card;
                    card.classList.add('is-dragging');
                    try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', card.dataset.pid || ''); } catch (_e) {}
                });
                card.addEventListener('dragend', () => {
                    card.classList.remove('is-dragging');
                    prodList.querySelectorAll('.ph-ms-card.is-drag-over').forEach(c => c.classList.remove('is-drag-over'));
                    draggedCard = null;
                });
                card.addEventListener('dragover', (e) => {
                    if (!draggedCard || draggedCard === card) return;
                    e.preventDefault();
                    card.classList.add('is-drag-over');
                });
                card.addEventListener('dragleave', () => card.classList.remove('is-drag-over'));
                card.addEventListener('drop', (e) => {
                    e.preventDefault();
                    card.classList.remove('is-drag-over');
                    if (!draggedCard || draggedCard === card) return;
                    const rect = card.getBoundingClientRect();
                    const after = (e.clientY - rect.top) > (rect.height / 2);
                    prodList.insertBefore(draggedCard, after ? card.nextSibling : card);
                    const order = Array.from(prodList.querySelectorAll('.ph-ms-card')).map(c => c.dataset.pid).join(',');
                    postAjax('pizza_hub_studio_reorder_products', { order }).then(res => {
                        if (res && res.success) toast('Ordre de la carte enregistré.');
                    });
                });
            });
        }

        // Modale Aperçu Carte Client (Simulateur complet par catégories)
        const prevBg = document.getElementById('ph-st-preview-bg');
        const prevBody = document.getElementById('ph-st-preview-body');
        function openMenuPreview() {
            if (!prevBg || !prevBody) return;
            const grouped = {};
            document.querySelectorAll('#ph-st-prod-list .ph-ms-card').forEach(card => {
                if (card.dataset.draft === '1') return;
                const cat = card.dataset.catLabel || 'Carte';
                if (!grouped[cat]) grouped[cat] = [];
                grouped[cat].push({
                    title: card.dataset.title || '',
                    desc: card.dataset.desc || '',
                    price: parseFloat(card.querySelector('.ph-st-inline-price')?.value || card.dataset.price || '0') || 0,
                    sale: parseFloat(card.dataset.sale || '0') || 0,
                    img: card.querySelector('.ph-ms-photo-btn img')?.src || card.dataset.img || '',
                    noPhoto: card.dataset.noPhoto === '1',
                    oos: card.dataset.oos === '1',
                    bs: card.dataset.bs === '1',
                    formula: card.dataset.formula === '1'
                });
            });
            const esc = (s) => String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
            const keys = Object.keys(grouped);
            if (!keys.length) {
                prevBody.innerHTML = '<div class="ph-ms-empty"><strong>Aucun plat publié à afficher.</strong></div>';
            } else {
                prevBody.innerHTML = keys.map(cat => {
                    const itemsHtml = grouped[cat].map(it => {
                        const prHtml = (it.sale > 0 && it.sale < it.price)
                            ? '<span style="text-decoration:line-through;color:#78716C;font-size:12px;margin-right:5px;">' + it.price.toFixed(2).replace('.', ',') + ' €</span><span style="color:#B91C1C;">' + it.sale.toFixed(2).replace('.', ',') + ' €</span>'
                            : it.price.toFixed(2).replace('.', ',') + ' €';
                        const imgHtml = it.noPhoto
                            ? ''
                            : (it.img
                                ? '<img src="' + esc(it.img) + '" style="width:68px;height:68px;border-radius:10px;object-fit:cover;flex-shrink:0;" />'
                                : '<div style="width:68px;height:68px;border-radius:10px;background:#F4F4F5;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:10px;color:#78716C;font-weight:700;">Photo</div>');
                        return '<div class="ph-ms-prev-card' + (it.oos ? ' is-oos' : '') + '">'
                            + imgHtml
                            + '<div style="flex:1;min-width:0;">'
                            + '<div style="display:flex;justify-content:space-between;gap:6px;align-items:flex-start;"><strong style="font-size:13.5px;color:#1C1917;">' + esc(it.title) + '</strong><span style="font-size:13.5px;font-weight:800;white-space:nowrap;">' + prHtml + '</span></div>'
                            + (it.desc ? '<div style="font-size:12px;color:#57534E;margin-top:3px;line-height:1.35;">' + esc(it.desc) + '</div>' : '')
                            + '<div style="margin-top:5px;display:flex;gap:4px;flex-wrap:wrap;">'
                            + (it.oos ? '<span class="ph-ms-tag oos">Épuisé</span>' : '')
                            + (it.bs ? '<span class="ph-ms-tag bs">Best-seller</span>' : '')
                            + (it.formula ? '<span class="ph-ms-tag">Formule</span>' : '')
                            + '</div></div></div>';
                    }).join('');
                    return '<h4 style="margin:0 0 10px;font-size:16px;font-weight:800;color:#1C1917;">' + esc(cat) + ' <span style="font-size:12.5px;font-weight:600;color:#78716C;">(' + grouped[cat].length + ')</span></h4><div class="ph-ms-prev-grid">' + itemsHtml + '</div>';
                }).join('');
            }
            prevBg.classList.add('is-open');
        }
        function closeMenuPreview() { prevBg?.classList.remove('is-open'); }
        document.getElementById('ph-st-preview-menu-btn')?.addEventListener('click', openMenuPreview);
        document.getElementById('ph-st-preview-close')?.addEventListener('click', closeMenuPreview);
        prevBg?.addEventListener('click', (e) => { if (e.target === prevBg) closeMenuPreview(); });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') { closeDrawer(); closeMenuPreview(); }
        });

        function openDrawer(data, presetFormula) {
            const d = data || {};
            const isEdit = !!(d.id && Number(d.id) > 0);
            document.getElementById('ph-st-drawer-title').textContent = isEdit ? ('Modifier : ' + (d.name || 'Plat')) : (presetFormula ? 'Nouvelle formule / menu' : 'Nouveau plat');
            if (drawerDel) drawerDel.style.display = isEdit ? 'inline-flex' : 'none';

            document.getElementById('ph-f-id').value = d.id || 0;
            document.getElementById('ph-f-name').value = d.name || '';
            document.getElementById('ph-f-desc').value = d.short_description || d.description || '';
            document.getElementById('ph-f-price').value = d.regular_price || '';
            document.getElementById('ph-f-sale').value = d.sale_price || '';
            document.getElementById('ph-f-sale-from').value = d.sale_from || '';
            document.getElementById('ph-f-sale-to').value = d.sale_to || '';
            setTaxSegment(d.tax_rate || '10');
            document.getElementById('ph-f-cost').value = d.food_cost || '';
            document.getElementById('ph-f-status').value = d.status || 'publish';
            document.getElementById('ph-f-stock').value = d.stock_status || 'instock';
            const ms = !!d.manage_stock;
            document.getElementById('ph-f-manage-stock').checked = ms;
            document.getElementById('ph-f-stock-qty').value = (d.stock_quantity !== undefined && d.stock_quantity !== '') ? d.stock_quantity : 10;
            const qtyWrap = document.getElementById('ph-f-qty-wrap');
            if (qtyWrap) qtyWrap.style.display = ms ? 'flex' : 'none';

            document.getElementById('ph-f-order').value = d.menu_order || 0;
            document.getElementById('ph-f-station').value = d.kds_station || 'hot';
            document.getElementById('ph-f-prep').value = d.prep_time || 10;
            document.getElementById('ph-f-kcal').value = d.kcal || '';
            document.getElementById('ph-f-bs').checked = !!d.bestseller;
            document.getElementById('ph-f-daily-special').checked = !!d.daily_special;
            document.getElementById('ph-f-no-photo').checked = !!d.no_photo;
            document.getElementById('ph-f-delivery-price').value = d.delivery_price || '';
            const isFrm = isEdit ? !!d.is_formula : !!presetFormula;
            document.getElementById('ph-f-formula').checked = isFrm;
            document.getElementById('ph-f-formula-summary').value = d.formula_summary || '';
            document.getElementById('ph-f-formula-regular').value = d.formula_regular_total || '';
            const frmBox = document.getElementById('ph-f-formula-box');
            if (frmBox) frmBox.style.display = isFrm ? 'block' : 'none';
            updateFormulaSaving();
            syncNoPhotoUi();

            const ch = d.channels;
            if (Array.isArray(ch)) {
                document.getElementById('ph-f-ch-web').checked   = ch.includes('web');
                document.getElementById('ph-f-ch-kiosk').checked = ch.includes('kiosk');
                document.getElementById('ph-f-ch-pos').checked   = ch.includes('pos');
                document.getElementById('ph-f-ch-tv').checked    = ch.includes('tv');
            } else {
                const chObj = ch || { web: true, kiosk: true, pos: true, tv: true };
                document.getElementById('ph-f-ch-web').checked   = chObj.web !== false;
                document.getElementById('ph-f-ch-kiosk').checked = chObj.kiosk !== false;
                document.getElementById('ph-f-ch-pos').checked   = chObj.pos !== false;
                document.getElementById('ph-f-ch-tv').checked    = chObj.tv !== false;
            }

            let cids = (d.category_ids || d.cat_ids || []).map(Number);
            if (!isEdit && activeCat !== 'all') cids = [Number(activeCat)];
            document.querySelectorAll('.ph-f-cat-cb').forEach(cb => { cb.checked = cids.includes(Number(cb.value)); });

            const ogs = d.option_group_ids || [];
            document.querySelectorAll('.ph-f-og-cb').forEach(cb => { cb.checked = ogs.includes(cb.value); });

            const algs = d.allergens || [];
            document.querySelectorAll('.ph-f-alg-cb').forEach(cb => { cb.checked = algs.includes(cb.value); });

            const tags = d.tags || [];
            document.querySelectorAll('.ph-f-tag-cb').forEach(cb => { cb.checked = tags.includes(cb.value); });

            const tr = d.translations || {};
            document.getElementById('ph-f-en-name').value = tr.en_name || '';
            document.getElementById('ph-f-en-desc').value = tr.en_desc || '';
            document.getElementById('ph-f-es-name').value = tr.es_name || '';
            document.getElementById('ph-f-es-desc').value = tr.es_desc || '';
            checkTvaCoherence();

            // Alerte résolution < 500px + galerie multi-photos + nav Précédent/Suivant
            setImgPreview(d.image_id || 0, d.image_url || '', d.image_width || 0, d.image_height || 0);
            renderDrawerGallery(d.gallery_images || []);
            const navWrap = document.getElementById('ph-st-drawer-nav');
            if (navWrap) navWrap.style.display = isEdit ? 'flex' : 'none';
            const demoBox = document.getElementById('ph-f-demo-box');
            if (demoBox) demoBox.style.display = 'none';

            updateMargin();
            updateLivePreview();
            drawerBg.classList.add('is-open');
            setTimeout(() => document.getElementById('ph-f-name')?.focus(), 80);
        }

        // Galerie multi-photos secondaires dans le tiroir
        let drawerGallery = [];
        function renderDrawerGallery(items) {
            drawerGallery = Array.isArray(items) ? items.slice() : [];
            const wrap = document.getElementById('ph-f-gallery-wrap');
            if (!wrap) return;
            wrap.innerHTML = '';
            drawerGallery.forEach((it, idx) => {
                const div = document.createElement('div');
                div.className = 'ph-ms-gal-thumb';
                div.innerHTML = '<img src="' + it.url + '" alt="" /><button type="button" class="ph-ms-gal-del" title="Retirer">&times;</button>';
                div.querySelector('button').addEventListener('click', () => {
                    drawerGallery.splice(idx, 1);
                    renderDrawerGallery(drawerGallery);
                });
                wrap.appendChild(div);
            });
        }
        document.getElementById('ph-f-add-gal-btn')?.addEventListener('click', () => {
            if (!window.wp || !wp.media) { toast('Bibliothèque média indisponible.', false); return; }
            const frame = wp.media({ title: 'Ajouter des photos secondaires', multiple: true, library: { type: 'image' } });
            frame.on('select', () => {
                frame.state().get('selection').each(attObj => {
                    const att = attObj.toJSON();
                    if (att && att.id && !drawerGallery.some(g => g.id === att.id)) {
                        drawerGallery.push({ id: att.id, url: (att.sizes && att.sizes.thumbnail) ? att.sizes.thumbnail.url : att.url });
                    }
                });
                renderDrawerGallery(drawerGallery);
            });
            frame.open();
        });

        // Navigation Précédent / Suivant entre les plats visibles sans fermer le tiroir
        function navigateDrawer(dir) {
            const curId = String(document.getElementById('ph-f-id')?.value || '0');
            const visibleIds = Array.from(document.querySelectorAll('#ph-st-prod-list .ph-ms-card'))
                .filter(c => c.style.display !== 'none')
                .map(c => c.dataset.pid);
            const idx = visibleIds.indexOf(curId);
            if (idx < 0 || !visibleIds.length) return;
            const nextIdx = (idx + dir + visibleIds.length) % visibleIds.length;
            const targetId = visibleIds[nextIdx];
            postAjax('pizza_hub_studio_get_product', { product_id: targetId }).then(res => {
                if (res && res.success) openDrawer(res.data, false);
            });
        }
        document.getElementById('ph-st-drawer-prev')?.addEventListener('click', () => navigateDrawer(-1));
        document.getElementById('ph-st-drawer-next')?.addEventListener('click', () => navigateDrawer(1));

        // Assistant « Compléter les photos manquantes »
        document.getElementById('ph-st-fix-photos-btn')?.addEventListener('click', () => {
            activeQFilter = 'no_img';
            document.querySelectorAll('[data-st-qfilter]').forEach(b => b.classList.toggle('is-active', b.dataset.stQfilter === 'no_img'));
            applyFilters();
            const first = Array.from(document.querySelectorAll('#ph-st-prod-list .ph-ms-card')).find(c => c.style.display !== 'none');
            if (first) {
                postAjax('pizza_hub_studio_get_product', { product_id: first.dataset.pid }).then(res => {
                    if (res && res.success) {
                        openDrawer(res.data, false);
                        toast('Ajoutez une photo puis cliquez sur « Suivant » en haut du tiroir.');
                    }
                });
            }
        });

        // Bibliothèque des 30 visuels métier intégrés dans le tiroir
        const demoBoxEl = document.getElementById('ph-f-demo-box');
        document.getElementById('ph-f-demo-toggle')?.addEventListener('click', () => {
            if (demoBoxEl) demoBoxEl.style.display = demoBoxEl.style.display === 'block' ? 'none' : 'block';
        });
        document.getElementById('ph-f-demo-close')?.addEventListener('click', () => {
            if (demoBoxEl) demoBoxEl.style.display = 'none';
        });
        document.querySelectorAll('.ph-st-demo-pick').forEach(btn => {
            btn.addEventListener('click', () => {
                toast('Import du visuel métier...');
                postAjax('pizza_hub_studio_use_demo_photo', { filename: btn.dataset.file }).then(res => {
                    if (res && res.success) {
                        setImgPreview(res.data.image_id, res.data.image_url, res.data.width || 0, res.data.height || 0);
                        if (demoBoxEl) demoBoxEl.style.display = 'none';
                        toast('Photo métier appliquée.');
                    } else {
                        toast(res?.data?.message || 'Erreur visuel métier.', false);
                    }
                });
            });
        });

        // Glisser-déposer une photo depuis le PC directement sur la zone photo du tiroir
        const drawerImgPrev = document.getElementById('ph-f-img-preview');
        if (drawerImgPrev) {
            drawerImgPrev.addEventListener('dragover', (e) => { e.preventDefault(); drawerImgPrev.classList.add('is-file-over'); });
            drawerImgPrev.addEventListener('dragleave', () => drawerImgPrev.classList.remove('is-file-over'));
            drawerImgPrev.addEventListener('drop', (e) => {
                if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
                e.preventDefault();
                drawerImgPrev.classList.remove('is-file-over');
                toast('Envoi et optimisation de la photo...');
                uploadPhotoFile(e.dataTransfer.files[0], 0).then(res => {
                    if (res && res.success) {
                        setImgPreview(res.data.image_id, res.data.image_url, res.data.width || 0, res.data.height || 0);
                        toast('Photo importée et compressée.');
                    } else {
                        toast(res?.data?.message || 'Erreur upload.', false);
                    }
                });
            });
        }

        function closeDrawer() { drawerBg.classList.remove('is-open'); }
        document.getElementById('ph-st-drawer-close')?.addEventListener('click', closeDrawer);
        document.getElementById('ph-st-drawer-cancel')?.addEventListener('click', closeDrawer);
        drawerBg?.addEventListener('click', (e) => { if (e.target === drawerBg) closeDrawer(); });

        document.getElementById('ph-st-new-prod-btn')?.addEventListener('click', () => openDrawer(null, false));
        document.getElementById('ph-st-new-formula-btn')?.addEventListener('click', () => openDrawer(null, true));
        document.getElementById('ph-st-ctx-add-prod')?.addEventListener('click', () => openDrawer(null, false));
        document.getElementById('ph-st-empty-add-btn')?.addEventListener('click', () => openDrawer(null, false));
        document.getElementById('ph-st-empty-pack-btn')?.addEventListener('click', () => {
            if (typeof window.phSwitchMenuTab === 'function') window.phSwitchMenuTab('import');
        });
        document.getElementById('ph-f-goto-options')?.addEventListener('click', () => {
            closeDrawer();
            if (typeof window.phSwitchMenuTab === 'function') window.phSwitchMenuTab('options');
        });

        // Création de catégorie directement dans le tiroir produit
        const inlCatBox = document.getElementById('ph-f-inline-cat-box');
        document.getElementById('ph-f-inline-cat-toggle')?.addEventListener('click', () => {
            if (!inlCatBox) return;
            inlCatBox.style.display = inlCatBox.style.display === 'flex' ? 'none' : 'flex';
            if (inlCatBox.style.display === 'flex') document.getElementById('ph-f-inline-cat-name')?.focus();
        });
        document.getElementById('ph-f-inline-cat-save')?.addEventListener('click', () => {
            const inp = document.getElementById('ph-f-inline-cat-name');
            const name = (inp?.value || '').trim();
            if (!name) return;
            postAjax('pizza_hub_studio_save_category', { term_id: 0, name }).then(res => {
                if (res && res.success && res.data?.term_id) {
                    const wrap = document.getElementById('ph-f-cats-wrap');
                    if (wrap) {
                        const lbl = document.createElement('label');
                        lbl.className = 'ph-ms-chip';
                        lbl.innerHTML = '<input type="checkbox" class="ph-f-cat-cb" value="' + res.data.term_id + '" checked /><span></span>';
                        lbl.querySelector('span').textContent = res.data.name || name;
                        wrap.appendChild(lbl);
                    }
                    inp.value = '';
                    inlCatBox.style.display = 'none';
                    toast('Catégorie « ' + name + ' » créée et sélectionnée.');
                } else {
                    toast(res?.data?.message || 'Erreur création catégorie.', false);
                }
            });
        });

        // Sélecteur photo dans le tiroir
        function openDrawerMediaPicker() {
            if (!window.wp || !wp.media) { toast('Bibliothèque média indisponible.', false); return; }
            const frame = wp.media({ title: 'Choisir la photo du plat', multiple: false, library: { type: 'image' } });
            frame.on('select', () => {
                const att = frame.state().get('selection').first().toJSON();
                setImgPreview(att.id, (att.sizes && att.sizes.thumbnail) ? att.sizes.thumbnail.url : att.url);
            });
            frame.open();
        }
        document.getElementById('ph-f-pick-img')?.addEventListener('click', openDrawerMediaPicker);
        document.getElementById('ph-f-img-preview')?.addEventListener('click', openDrawerMediaPicker);
        document.getElementById('ph-f-clear-img')?.addEventListener('click', () => setImgPreview(0, ''));

        // Modifier / Options direct / Dupliquer / Supprimer depuis les cartes
        document.querySelectorAll('.ph-st-edit-prod').forEach(btn => {
            btn.addEventListener('click', () => {
                const acc = document.getElementById('ph-acc-options');
                if (acc) acc.open = false;
                postAjax('pizza_hub_studio_get_product', { product_id: btn.dataset.pid }).then(res => {
                    if (res && res.success) openDrawer(res.data, false);
                    else toast(res?.data?.message || 'Impossible de charger ce plat.', false);
                });
            });
        });
        document.querySelectorAll('.ph-st-open-opts').forEach(btn => {
            btn.addEventListener('click', () => {
                postAjax('pizza_hub_studio_get_product', { product_id: btn.dataset.pid }).then(res => {
                    if (res && res.success) {
                        openDrawer(res.data, false);
                        const acc = document.getElementById('ph-acc-options');
                        if (acc) { acc.open = true; acc.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
                    } else toast(res?.data?.message || 'Impossible de charger ce plat.', false);
                });
            });
        });
        document.querySelectorAll('.ph-st-dup-prod').forEach(btn => {
            btn.addEventListener('click', () => {
                postAjax('pizza_hub_studio_duplicate_product', { product_id: btn.dataset.pid }).then(res => {
                    if (res && res.success) { toast('Plat dupliqué.'); setTimeout(() => location.reload(), 450); }
                    else toast(res?.data?.message || 'Erreur duplication.', false);
                });
            });
        });
        document.querySelectorAll('.ph-st-del-prod').forEach(btn => {
            btn.addEventListener('click', () => {
                const pid = btn.dataset.pid;
                const pname = btn.dataset.pname || 'ce plat';
                if (!confirm('Supprimer « ' + pname + ' » de la carte ?')) return;
                postAjax('pizza_hub_studio_delete_product', { product_id: pid }).then(res => {
                    if (res && res.success) {
                        const card = btn.closest('.ph-ms-card');
                        if (card) card.style.display = 'none';
                        applyFilters();
                        toast('Plat « ' + pname + ' » supprimé.', true, () => {
                            postAjax('pizza_hub_studio_restore_product', { product_id: pid }).then(r2 => {
                                if (r2 && r2.success) {
                                    if (card) card.style.display = '';
                                    applyFilters();
                                    toast('Plat restauré sur la carte.');
                                }
                            });
                        });
                    } else toast(res?.data?.message || 'Erreur suppression.', false);
                });
            });
        });
        drawerDel?.addEventListener('click', () => {
            const pid = Number(document.getElementById('ph-f-id').value || 0);
            if (!pid) return;
            if (!confirm('Supprimer définitivement ce plat de votre carte ?')) return;
            postAjax('pizza_hub_studio_delete_product', { product_id: pid }).then(res => {
                if (res && res.success) { toast('Plat supprimé.'); closeDrawer(); setTimeout(() => location.reload(), 450); }
                else toast(res?.data?.message || 'Erreur suppression.', false);
            });
        });

        // Toggles internes du tiroir (Formule, Sans photo volontaire & Stock limité du jour)
        function updateFormulaSaving() {
            const p   = parseFloat(document.getElementById('ph-f-price')?.value || '0') || 0;
            const reg = parseFloat(document.getElementById('ph-f-formula-regular')?.value || '0') || 0;
            const el  = document.getElementById('ph-f-formula-saving');
            if (!el) return;
            if (reg > p && p > 0) {
                const diff = reg - p;
                el.textContent = 'Économie affichée au client : ' + diff.toFixed(2).replace('.', ',') + ' €';
            } else {
                el.textContent = '';
            }
        }
        function syncNoPhotoUi() {
            const noPh = !!document.getElementById('ph-f-no-photo')?.checked;
            const lpImg = document.getElementById('ph-lp-img');
            if (lpImg) lpImg.style.display = noPh ? 'none' : 'flex';
            if (noPh) {
                document.getElementById('ph-f-img-id').value = 0;
                const box = document.getElementById('ph-f-img-preview');
                if (box) box.textContent = 'Sans photo';
                const warn = document.getElementById('ph-f-img-warn');
                if (warn) warn.style.display = 'none';
            }
        }
        document.getElementById('ph-f-no-photo')?.addEventListener('change', syncNoPhotoUi);
        document.getElementById('ph-f-formula-regular')?.addEventListener('input', updateFormulaSaving);
        document.getElementById('ph-f-price')?.addEventListener('input', updateFormulaSaving);
        document.getElementById('ph-f-formula')?.addEventListener('change', function() {
            const box = document.getElementById('ph-f-formula-box');
            if (box) box.style.display = this.checked ? 'block' : 'none';
        });
        document.getElementById('ph-f-manage-stock')?.addEventListener('change', function() {
            const wrap = document.getElementById('ph-f-qty-wrap');
            if (wrap) wrap.style.display = this.checked ? 'flex' : 'none';
        });

        // Sauvegarde du tiroir produit (Standard ou « Enregistrer et créer un autre »)
        function saveDrawerProduct(createAnother, btnEl) {
            const name = document.getElementById('ph-f-name').value.trim();
            if (!name) { toast('Le nom du plat est obligatoire.', false); document.getElementById('ph-f-name').focus(); return; }
            const selectedCats = Array.from(document.querySelectorAll('.ph-f-cat-cb:checked')).map(c => Number(c.value));
            const payload = {
                id: Number(document.getElementById('ph-f-id').value || 0),
                name,
                short_description: document.getElementById('ph-f-desc').value.trim(),
                regular_price: document.getElementById('ph-f-price').value,
                sale_price: document.getElementById('ph-f-sale').value,
                sale_from: document.getElementById('ph-f-sale-from').value,
                sale_to: document.getElementById('ph-f-sale-to').value,
                tax_rate: document.getElementById('ph-f-tax').value,
                food_cost: document.getElementById('ph-f-cost').value,
                status: document.getElementById('ph-f-status').value,
                stock_status: document.getElementById('ph-f-stock').value,
                manage_stock: document.getElementById('ph-f-manage-stock').checked,
                stock_quantity: Number(document.getElementById('ph-f-stock-qty').value || 0),
                menu_order: Number(document.getElementById('ph-f-order').value || 0),
                image_id: Number(document.getElementById('ph-f-img-id').value || 0),
                gallery_image_ids: drawerGallery.map(g => g.id),
                kds_station: document.getElementById('ph-f-station').value,
                prep_time: Number(document.getElementById('ph-f-prep').value || 10),
                kcal: Number(document.getElementById('ph-f-kcal').value || 0),
                bestseller: document.getElementById('ph-f-bs').checked,
                daily_special: document.getElementById('ph-f-daily-special').checked,
                no_photo: document.getElementById('ph-f-no-photo').checked,
                delivery_price: document.getElementById('ph-f-delivery-price').value,
                is_formula: document.getElementById('ph-f-formula').checked,
                formula_summary: document.getElementById('ph-f-formula-summary').value.trim(),
                formula_regular_total: document.getElementById('ph-f-formula-regular').value,
                category_ids: selectedCats,
                option_group_ids: Array.from(document.querySelectorAll('.ph-f-og-cb:checked')).map(c => c.value),
                allergens: Array.from(document.querySelectorAll('.ph-f-alg-cb:checked')).map(c => c.value),
                tags: Array.from(document.querySelectorAll('.ph-f-tag-cb:checked')).map(c => c.value),
                channels: {
                    web: document.getElementById('ph-f-ch-web').checked,
                    kiosk: document.getElementById('ph-f-ch-kiosk').checked,
                    pos: document.getElementById('ph-f-ch-pos').checked,
                    tv: document.getElementById('ph-f-ch-tv').checked
                },
                translations: {
                    en_name: document.getElementById('ph-f-en-name').value.trim(),
                    en_desc: document.getElementById('ph-f-en-desc').value.trim(),
                    es_name: document.getElementById('ph-f-es-name').value.trim(),
                    es_desc: document.getElementById('ph-f-es-desc').value.trim()
                }
            };
            const origLabel = btnEl.textContent;
            btnEl.disabled = true;
            btnEl.textContent = 'Enregistrement...';
            postAjax('pizza_hub_studio_save_product', { payload: JSON.stringify(payload) }).then(res => {
                btnEl.disabled = false;
                btnEl.textContent = origLabel;
                if (res && res.success) {
                    if (createAnother) {
                        toast('« ' + name + ' » enregistré. Saisissez le plat suivant.');
                        openDrawer({ category_ids: selectedCats, tax_rate: payload.tax_rate }, payload.is_formula);
                    } else {
                        toast(res.data.message || 'Plat enregistré et synchronisé.');
                        closeDrawer();
                        setTimeout(() => location.reload(), 450);
                    }
                } else {
                    toast(res?.data?.message || 'Erreur lors de la sauvegarde.', false);
                }
            }).catch(() => {
                btnEl.disabled = false;
                btnEl.textContent = origLabel;
                toast('Erreur réseau.', false);
            });
        }
        document.getElementById('ph-st-drawer-save')?.addEventListener('click', function() { saveDrawerProduct(false, this); });
        document.getElementById('ph-st-drawer-save-next')?.addEventListener('click', function() { saveDrawerProduct(true, this); });
    })();
    </script>
    <?php
}

/**
 * =========================================================================
 * ONGLET 2 : OPTIONS, TAILLES & SUPPLÉMENTS RÉUTILISABLES
 * =========================================================================
 */
function pizza_hub_render_menu_studio_options_panel( $ajax_nonce ) {
    $cats          = pizza_hub_studio_ui_get_categories();
    $option_groups = pizza_hub_studio_get_option_groups();
    ?>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;padding-bottom:16px;margin-bottom:16px;border-bottom:1px solid rgba(28,25,23,0.09);">
        <div>
            <h2 style="margin:0 0 4px;font-size:19px;font-weight:800;color:#1C1917;">Options, Tailles &amp; Suppléments</h2>
            <p style="margin:0;font-size:13px;color:#57534E;">Créez un groupe une seule fois (ex : Taille Pizza, Cuisson Steak, Sauces, Boisson Menu) puis appliquez-le à toute une catégorie en 1 clic.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="ph-st-seed-opts-btn" class="ph-ms-btn">Charger les 10 packs restauration</button>
            <button type="button" id="ph-st-new-opt-btn" class="ph-ms-btn primary">+ Nouveau groupe d'options</button>
        </div>
    </div>

    <div class="ph-ms-tip" style="margin-bottom:16px;">
        <strong>Comment fonctionnent les options ?</strong> Choisissez entre <strong>Choix unique</strong> (ex : Taille de pizza ou Cuisson), <strong>Choix multiple</strong> (ex : Suppléments payants avec quantités x2/x3 et règles Min/Max) ou <strong>Ingrédients à retirer (Sans...)</strong> pour permettre au client de retirer gratuitement oignons, pickles ou sauce. Sur chaque carte ci-dessous, cliquez sur un choix pour le passer en <strong>rupture individuelle</strong> en 1 clic.
    </div>

    <!-- Formulaire Création / Édition d'un groupe d'options -->
    <div id="ph-st-opt-editor" style="display:none;padding:18px;border:1px solid #1C1917;border-radius:14px;background:#FFFFFF;margin-bottom:16px;">
        <input type="hidden" id="ph-og-id" value="" />
        <h3 id="ph-og-editor-title" style="margin:0 0 12px;font-size:15.5px;font-weight:800;color:#1C1917;">Nouveau groupe d'options</h3>
        <div class="ph-ms-grid3" style="margin-bottom:12px;">
            <div>
                <label class="ph-label">Nom affiché au client *</label>
                <input type="text" id="ph-og-name" placeholder="Ex : Choix de Sauce, Sans..." class="ph-input" style="width:100%;" />
            </div>
            <div>
                <label class="ph-label">Mode de sélection</label>
                <select id="ph-og-type" class="ph-input" style="width:100%;">
                    <option value="single">Choix unique (1 seul choix)</option>
                    <option value="multiple">Choix multiple (plusieurs choix)</option>
                    <option value="removal">Ingrédients à retirer (Sans...)</option>
                </select>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div>
                    <label class="ph-label">Min choix</label>
                    <input type="number" id="ph-og-min" min="0" value="0" class="ph-input" style="width:100%;" />
                </div>
                <div>
                    <label class="ph-label">Max (0=illim.)</label>
                    <input type="number" id="ph-og-max" min="0" value="1" class="ph-input" style="width:100%;" />
                </div>
            </div>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:14px;">
            <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:700;cursor:pointer;">
                <input type="checkbox" id="ph-og-req" checked /> Choix obligatoire avant d'ajouter au panier
            </label>
            <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:700;cursor:pointer;">
                <input type="checkbox" id="ph-og-allow-qty" /> Autoriser les quantités (x2, x3...) sur les suppléments
            </label>
        </div>
        <div class="ph-label">Choix proposés (ordre, libellé, supplément TTC en € et disponibilité)</div>
        <div id="ph-og-choices-list" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
            <button type="button" id="ph-og-add-choice" class="ph-ms-btn sm">+ Ajouter un choix</button>
            <button type="button" id="ph-og-test-preview" class="ph-ms-btn sm">Tester l'aperçu client</button>
        </div>
        <div id="ph-og-live-test" style="display:none;padding:12px 14px;border-radius:10px;background:#F8F9FA;border:1px solid rgba(28,25,23,0.1);margin-bottom:14px;"></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:12px;border-top:1px solid rgba(28,25,23,0.08);">
            <button type="button" id="ph-og-cancel" class="ph-ms-btn">Annuler</button>
            <button type="button" id="ph-og-save" class="ph-ms-btn primary">Enregistrer ce groupe</button>
        </div>
    </div>

    <?php if ( empty( $option_groups ) ) : ?>
        <div class="ph-ms-empty">
            <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;color:#1C1917;">Aucun groupe d'options créé</h3>
            <p style="margin:0 0 16px;font-size:13px;color:#57534E;">Démarrez avec nos 10 packs restauration prêts à l'emploi (Tailles Pizza, Pâte, Cuisson, Sauces, Suppléments, Boisson Menu, Accompagnement, Retraits Sans..., Viandes Tacos, Garnitures Crêpes) ou créez votre propre groupe.</p>
            <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
                <button type="button" id="ph-st-seed-opts-empty" class="ph-ms-btn primary">Charger les 10 packs restauration</button>
                <button type="button" id="ph-st-new-opt-empty" class="ph-ms-btn">+ Créer mon propre groupe</button>
            </div>
        </div>
    <?php else : ?>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(350px,1fr));gap:14px;">
            <?php foreach ( $option_groups as $g ) :
                $g_json = wp_json_encode( $g, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
                $gtype  = $g['type'] ?? 'single';
                $glabel = 'removal' === $gtype ? 'Retraits (Sans...)' : ( 'multiple' === $gtype ? 'Multiple' : 'Unique' );
                ?>
                <div style="background:#FFFFFF;border:1px solid rgba(28,25,23,0.11);border-radius:14px;padding:16px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                    <div>
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                            <strong style="font-size:15px;color:#1C1917;"><?php echo esc_html( $g['name'] ?? '' ); ?></strong>
                            <div style="display:flex;gap:4px;flex-wrap:wrap;">
                                <span class="ph-ms-tag"><?php echo esc_html( $glabel ); ?><?php echo ! empty( $g['required'] ) ? ' — Obligatoire' : ''; ?></span>
                                <?php if ( ! empty( $g['allow_qty'] ) ) : ?><span class="ph-ms-tag">x2 / x3</span><?php endif; ?>
                            </div>
                        </div>
                        <div style="font-size:11.5px;color:#78716C;margin-bottom:6px;">Cliquez sur un choix pour le couper / réactiver en 1 clic :</div>
                        <div style="display:flex;flex-wrap:wrap;gap:5px;">
                            <?php foreach ( (array) ( $g['choices'] ?? array() ) as $cidx => $ch ) :
                                $pr    = (float) ( $ch['price'] ?? 0 );
                                $in_st = ! isset( $ch['in_stock'] ) || ! empty( $ch['in_stock'] );
                                ?>
                                <button type="button" class="ph-og-choice-stock" data-gid="<?php echo esc_attr( $g['id'] ?? '' ); ?>" data-cidx="<?php echo esc_attr( (string) $cidx ); ?>" title="<?php echo $in_st ? 'En stock — cliquer pour couper ce choix' : 'Épuisé — cliquer pour réactiver'; ?>" style="padding:4px 8px;border-radius:7px;background:<?php echo $in_st ? '#F8F9FA' : '#FEE2E2'; ?>;border:1px solid <?php echo $in_st ? 'rgba(28,25,23,0.1)' : '#FCA5A5'; ?>;font-size:12px;color:<?php echo $in_st ? '#1C1917' : '#991B1B'; ?>;font-weight:600;cursor:pointer;<?php echo $in_st ? '' : 'text-decoration:line-through;'; ?>">
                                    <?php echo esc_html( $ch['label'] ?? '' ); ?>
                                    <?php if ( $pr > 0 ) : ?>
                                        <span style="color:#57534E;font-weight:700;">+<?php echo esc_html( number_format( $pr, 2, ',', ' ' ) ); ?> €</span>
                                    <?php endif; ?>
                                </button>
                            <?php endforeach; ?>
                        </div>
                    </div>
                    <div style="display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px solid rgba(28,25,23,0.08);">
                        <div style="display:flex;gap:6px;align-items:center;">
                            <select class="ph-og-apply-cat" data-gid="<?php echo esc_attr( $g['id'] ?? '' ); ?>" style="flex:1;padding:6px 8px;border-radius:8px;border:1px solid rgba(28,25,23,0.14);font-size:12px;background:#FFFFFF;">
                                <option value="">Appliquer à toute une catégorie...</option>
                                <?php foreach ( $cats as $c ) : ?>
                                    <option value="<?php echo esc_attr( (string) $c->term_id ); ?>"><?php echo esc_html( $c->name ); ?></option>
                                <?php endforeach; ?>
                            </select>
                            <button type="button" class="ph-ms-btn sm ph-og-apply-btn" data-gid="<?php echo esc_attr( $g['id'] ?? '' ); ?>">Appliquer</button>
                        </div>
                        <div style="display:flex;justify-content:space-between;gap:8px;">
                            <div style="display:flex;gap:6px;">
                                <button type="button" class="ph-ms-btn sm primary ph-og-edit-btn" data-group="<?php echo esc_attr( $g_json ); ?>">Modifier</button>
                                <button type="button" class="ph-ms-btn sm ph-og-dup-btn" data-gid="<?php echo esc_attr( $g['id'] ?? '' ); ?>">Dupliquer</button>
                            </div>
                            <button type="button" class="ph-ms-btn sm danger ph-og-del-btn" data-gid="<?php echo esc_attr( $g['id'] ?? '' ); ?>">Supprimer</button>
                        </div>
                    </div>
                </div>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>

    <script>
    (function(){
        const AJAX_URL = <?php echo wp_json_encode( admin_url( 'admin-ajax.php' ) ); ?>;
        const NONCE    = <?php echo wp_json_encode( $ajax_nonce ); ?>;

        function toast(msg, ok) {
            const el = document.getElementById('ph-studio-toast');
            if (!el) return;
            el.textContent = msg;
            el.style.background = (ok === false) ? '#991B1B' : '#1C1917';
            el.classList.add('is-show');
            clearTimeout(el._t);
            el._t = setTimeout(() => { el.classList.remove('is-show'); }, 3400);
        }
        function postAjax(action, data) {
            const body = new URLSearchParams(Object.assign({ action, nonce: NONCE }, data || {}));
            return fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body
            }).then(r => r.json());
        }

        const optEditor   = document.getElementById('ph-st-opt-editor');
        const choicesWrap = document.getElementById('ph-og-choices-list');

        function addChoiceRow(label, price, inStock) {
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;';
            const st = (inStock === undefined || inStock === 1 || inStock === true);
            row.innerHTML = '<button type="button" class="ph-ms-btn sm ph-og-up" title="Monter">Haut</button>'
                + '<button type="button" class="ph-ms-btn sm ph-og-down" title="Descendre">Bas</button>'
                + '<input type="text" class="ph-input ph-og-ch-lbl" placeholder="Libellé (ex : Mozzarella, Sans oignons...)" style="flex:1;min-width:160px;" />'
                + '<input type="number" step="0.10" min="0" class="ph-input ph-og-ch-pr" placeholder="0.00" style="width:90px;text-align:right;" />'
                + '<span style="font-size:12.5px;font-weight:700;color:#57534E;">€</span>'
                + '<label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:600;cursor:pointer;"><input type="checkbox" class="ph-og-ch-st"' + (st ? ' checked' : '') + ' /> En stock</label>'
                + '<button type="button" class="ph-ms-btn sm danger ph-og-rm">Retirer</button>';
            row.querySelector('.ph-og-ch-lbl').value = label || '';
            row.querySelector('.ph-og-ch-pr').value  = price !== undefined ? price : '0';
            row.querySelector('.ph-og-rm').addEventListener('click', () => row.remove());
            row.querySelector('.ph-og-up').addEventListener('click', () => { if (row.previousElementSibling) choicesWrap.insertBefore(row, row.previousElementSibling); });
            row.querySelector('.ph-og-down').addEventListener('click', () => { if (row.nextElementSibling) choicesWrap.insertBefore(row.nextElementSibling, row); });
            choicesWrap.appendChild(row);
        }

        function openOptEditor(g) {
            const d = g || {};
            document.getElementById('ph-og-editor-title').textContent = d.id ? ('Modifier : ' + (d.name || 'Groupe')) : 'Nouveau groupe d\'options';
            document.getElementById('ph-og-id').value   = d.id || '';
            document.getElementById('ph-og-name').value = d.name || '';
            document.getElementById('ph-og-type').value = d.type || 'single';
            document.getElementById('ph-og-min').value  = d.min !== undefined ? d.min : 0;
            document.getElementById('ph-og-max').value  = d.max !== undefined ? d.max : 1;
            document.getElementById('ph-og-req').checked = d.required !== undefined ? !!d.required : true;
            document.getElementById('ph-og-allow-qty').checked = !!d.allow_qty;
            const liveBox = document.getElementById('ph-og-live-test');
            if (liveBox) liveBox.style.display = 'none';
            choicesWrap.innerHTML = '';
            (d.choices && d.choices.length ? d.choices : [{ label: '', price: 0, in_stock: 1 }, { label: '', price: 0, in_stock: 1 }]).forEach(ch => addChoiceRow(ch.label, ch.price, ch.in_stock));
            optEditor.style.display = 'block';
            optEditor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            document.getElementById('ph-og-name')?.focus();
        }

        document.getElementById('ph-st-new-opt-btn')?.addEventListener('click', () => openOptEditor(null));
        document.getElementById('ph-st-new-opt-empty')?.addEventListener('click', () => openOptEditor(null));
        document.getElementById('ph-og-add-choice')?.addEventListener('click', () => addChoiceRow('', 0, 1));
        document.getElementById('ph-og-cancel')?.addEventListener('click', () => { optEditor.style.display = 'none'; });

        document.getElementById('ph-og-test-preview')?.addEventListener('click', () => {
            const box = document.getElementById('ph-og-live-test');
            if (!box) return;
            const name = document.getElementById('ph-og-name').value.trim() || 'Aperçu du groupe';
            const type = document.getElementById('ph-og-type').value;
            const choices = Array.from(choicesWrap.children).map(r => ({
                label: r.querySelector('.ph-og-ch-lbl').value.trim(),
                price: parseFloat(r.querySelector('.ph-og-ch-pr').value || '0') || 0,
                in_stock: r.querySelector('.ph-og-ch-st').checked
            })).filter(c => c.label);
            const inpType = type === 'single' ? 'radio' : 'checkbox';
            box.innerHTML = '<div style="font-size:13px;font-weight:800;color:#1C1917;margin-bottom:8px;">Aperçu client : ' + name.replace(/</g, '&lt;') + '</div>'
                + '<div style="display:flex;flex-wrap:wrap;gap:6px;">'
                + choices.map(c => '<label class="ph-ms-chip" style="' + (c.in_stock ? '' : 'opacity:0.45;text-decoration:line-through;') + '"><input type="' + inpType + '" name="ph_og_prev" ' + (c.in_stock ? '' : 'disabled') + (type === 'removal' ? ' checked' : '') + ' /> ' + c.label.replace(/</g, '&lt;') + (c.price > 0 ? ' (+' + c.price.toFixed(2).replace('.', ',') + ' €)' : '') + '</label>').join('')
                + '</div>';
            box.style.display = 'block';
        });

        document.querySelectorAll('.ph-og-edit-btn').forEach(btn => {
            btn.addEventListener('click', () => { try { openOptEditor(JSON.parse(btn.dataset.group || '{}')); } catch (_e) {} });
        });

        document.querySelectorAll('.ph-og-dup-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                postAjax('pizza_hub_studio_duplicate_option_group', { group_id: btn.dataset.gid }).then(res => {
                    if (res && res.success) { toast('Groupe d\'options dupliqué.'); setTimeout(() => location.reload(), 450); }
                });
            });
        });

        document.querySelectorAll('.ph-og-choice-stock').forEach(btn => {
            btn.addEventListener('click', () => {
                postAjax('pizza_hub_studio_toggle_choice_stock', { group_id: btn.dataset.gid, choice_index: btn.dataset.cidx }).then(res => {
                    if (res && res.success) {
                        const on = !!res.data.in_stock;
                        btn.style.background = on ? '#F8F9FA' : '#FEE2E2';
                        btn.style.borderColor = on ? 'rgba(28,25,23,0.1)' : '#FCA5A5';
                        btn.style.color = on ? '#1C1917' : '#991B1B';
                        btn.style.textDecoration = on ? 'none' : 'line-through';
                        toast(on ? 'Option remise en stock.' : 'Option mise en rupture sur tous les plats.');
                    }
                });
            });
        });

        document.getElementById('ph-og-save')?.addEventListener('click', () => {
            const choices = Array.from(choicesWrap.children).map(r => ({
                label: r.querySelector('.ph-og-ch-lbl').value.trim(),
                price: parseFloat(r.querySelector('.ph-og-ch-pr').value || '0') || 0,
                in_stock: r.querySelector('.ph-og-ch-st').checked ? 1 : 0
            })).filter(c => c.label);
            const payload = {
                id: document.getElementById('ph-og-id').value,
                name: document.getElementById('ph-og-name').value.trim(),
                type: document.getElementById('ph-og-type').value,
                min: Number(document.getElementById('ph-og-min').value || 0),
                max: Number(document.getElementById('ph-og-max').value || 0),
                required: document.getElementById('ph-og-req').checked,
                allow_qty: document.getElementById('ph-og-allow-qty').checked,
                choices
            };
            postAjax('pizza_hub_studio_save_option_group', { payload: JSON.stringify(payload) }).then(res => {
                if (res && res.success) { toast('Groupe d\'options enregistré.'); setTimeout(() => location.reload(), 450); }
                else toast(res?.data?.message || 'Erreur lors de la sauvegarde.', false);
            });
        });

        document.querySelectorAll('.ph-og-del-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!confirm('Supprimer ce groupe d\'options ?')) return;
                postAjax('pizza_hub_studio_delete_option_group', { group_id: btn.dataset.gid }).then(res => {
                    if (res && res.success) { toast('Groupe supprimé.'); setTimeout(() => location.reload(), 450); }
                });
            });
        });

        const seedHandler = () => {
            postAjax('pizza_hub_studio_seed_option_presets', {}).then(res => {
                if (res && res.success) { toast('10 packs d\'options restauration chargés.'); setTimeout(() => location.reload(), 500); }
            });
        };
        document.getElementById('ph-st-seed-opts-btn')?.addEventListener('click', seedHandler);
        document.getElementById('ph-st-seed-opts-empty')?.addEventListener('click', seedHandler);

        document.querySelectorAll('.ph-og-apply-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const sel = btn.parentElement.querySelector('.ph-og-apply-cat');
                const cid = sel ? sel.value : '';
                if (!cid) { toast('Choisissez d\'abord une catégorie.', false); return; }
                postAjax('pizza_hub_studio_apply_group_to_category', { group_id: btn.dataset.gid, cat_id: cid }).then(res => {
                    if (res && res.success) toast(res.data.message);
                    else toast(res?.data?.message || 'Erreur.', false);
                });
            });
        });
    })();
    </script>
    <?php
}
