<?php
/**
 * Pizza Hub OS — Visual Builder : Shell plein écran (Split-Screen + Médiathèque WP).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_vb_render_editor_shell() {
    $page_key      = pizza_hub_vb_normalize_page_key( isset( $_GET['ph_page'] ) ? wp_unslash( $_GET['ph_page'] ) : 'front' );
    $preview_nonce = wp_create_nonce( 'pizza_hub_vb_preview' );
    $rest_nonce    = wp_create_nonce( 'wp_rest' );
    $base_url      = plugins_url( 'assets/visual-builder/', dirname( __DIR__ ) );
    $base_dir      = dirname( __DIR__, 2 ) . '/assets/visual-builder/';

    $css_ver = file_exists( $base_dir . 'vb-editor.css' ) ? (string) filemtime( $base_dir . 'vb-editor.css' ) : '1';
    $js_ver  = file_exists( $base_dir . 'vb-editor.js' ) ? (string) filemtime( $base_dir . 'vb-editor.js' ) : '1';

    // Charger la médiathèque WordPress pour sélectionner/importer n'importe quelle photo
    wp_enqueue_media();

    $exit_url = ( 'front' === $page_key ) ? home_url( '/' ) : ( get_permalink( absint( $page_key ) ) ?: home_url( '/' ) );
    $admin_url = admin_url( 'admin.php?page=pizza-hub-settings' );

    // Liste des 30 visuels métier inclus dans le plugin
    $demo_photos = array();
    $demo_dir    = dirname( __DIR__, 2 ) . '/assets/demo-images';
    $demo_url    = plugins_url( 'assets/demo-images/', dirname( __DIR__ ) );
    if ( is_dir( $demo_dir ) ) {
        $files = @scandir( $demo_dir );
        if ( is_array( $files ) ) {
            foreach ( $files as $f ) {
                if ( preg_match( '/\.(jpe?g|png|webp)$/i', $f ) ) {
                    $demo_photos[] = array(
                        'label' => ucwords( str_replace( array( '-', '_' ), ' ', preg_replace( '/\.[^.]+$/', '', $f ) ) ),
                        'url'   => $demo_url . rawurlencode( $f ),
                    );
                }
            }
        }
    }

    $boot = array(
        'pageKey'      => $page_key,
        'restBase'     => esc_url_raw( rest_url( 'pizza-hub/v1/builder' ) ),
        'restNonce'    => $rest_nonce,
        'previewNonce' => $preview_nonce,
        'homeUrl'      => home_url( '/' ),
        'exitUrl'      => $exit_url,
        'adminUrl'     => $admin_url,
        'demoPhotos'   => $demo_photos,
    );
    ?>
    <!DOCTYPE html>
    <html <?php language_attributes(); ?>>
    <head>
        <meta charset="<?php bloginfo( 'charset' ); ?>" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Éditeur Visuel — <?php echo esc_html( get_bloginfo( 'name' ) ); ?></title>
        <?php
        wp_enqueue_style( 'dashicons' );
        wp_enqueue_style( 'buttons' );
        wp_enqueue_style( 'media-views' );
        wp_print_styles( array( 'dashicons', 'buttons', 'media-views', 'imgareaselect' ) );
        ?>
        <link rel="stylesheet" href="<?php echo esc_url( $base_url . 'vb-editor.css?ver=' . rawurlencode( $css_ver ) ); ?>" />
    </head>
    <body class="ph-vb-app">
        <!-- BARRE SUPÉRIEURE -->
        <header class="vb-topbar">
            <div class="vb-topbar-left">
                <a href="<?php echo esc_url( $exit_url ); ?>" class="vb-btn vb-btn-ghost" title="Revenir sur le site">Quitter</a>
                <div class="vb-divider"></div>
                <strong class="vb-app-title">Éditeur Visuel</strong>
                <select id="vb-page-select" class="vb-select" aria-label="Page à personnaliser"></select>
            </div>

            <div class="vb-topbar-center" role="group" aria-label="Format d'aperçu">
                <button type="button" class="vb-dev-btn is-active" data-device="desktop">Ordinateur</button>
                <button type="button" class="vb-dev-btn" data-device="tablet">Tablette</button>
                <button type="button" class="vb-dev-btn" data-device="mobile">Mobile</button>
            </div>

            <div class="vb-topbar-right">
                <button type="button" id="vb-undo-btn" class="vb-btn vb-btn-ghost" disabled title="Annuler">Annuler</button>
                <button type="button" id="vb-redo-btn" class="vb-btn vb-btn-ghost" disabled title="Rétablir">Rétablir</button>
                <button type="button" id="vb-draft-btn" class="vb-btn">Enregistrer brouillon</button>
                <button type="button" id="vb-publish-btn" class="vb-btn vb-btn-primary">Publier</button>
            </div>
        </header>

        <!-- ESPACE PRINCIPAL SPLIT-SCREEN -->
        <div class="vb-workspace">
            <!-- PANNEAU GAUCHE : INSPECTEUR -->
            <aside class="vb-sidebar">
                <nav class="vb-tabs" role="tablist">
                    <button type="button" class="vb-tab is-active" data-tab="blocks">Blocs</button>
                    <button type="button" class="vb-tab" data-tab="theme">Thème</button>
                    <button type="button" class="vb-tab" data-tab="chrome">Header &amp; Footer</button>
                    <button type="button" class="vb-tab" data-tab="page">Historique</button>
                </nav>

                <div class="vb-panel-scroll">
                    <!-- ONGLET 1 : BLOCS UX DE LA PAGE -->
                    <section id="vb-pane-blocks" class="vb-pane is-active"></section>

                    <!-- ONGLET 2 : THÈME, COULEURS & POLICES -->
                    <section id="vb-pane-theme" class="vb-pane"></section>

                    <!-- ONGLET 3 : HEADER, FOOTER & COORDONNÉES -->
                    <section id="vb-pane-chrome" class="vb-pane"></section>

                    <!-- ONGLET 4 : RÉGLAGES DE LA PAGE -->
                    <section id="vb-pane-page" class="vb-pane"></section>
                </div>
            </aside>

            <!-- ZONE DROITE : APERÇU LIVE DANS IFRAME RESPONSIVE -->
            <main class="vb-stage">
                <div id="vb-frame-shell" class="vb-frame-shell is-desktop">
                    <iframe id="vb-preview-iframe" title="Aperçu en direct du site"></iframe>
                </div>
            </main>
        </div>

        <!-- MODALE BIBLIOTHÈQUE DES 26 UX BLOCKS & 5 MODÈLES DE PAGES -->
        <div id="vb-library-bg" class="vb-modal-bg" role="dialog" aria-modal="true" aria-labelledby="vb-lib-title">
            <div class="vb-modal">
                <div class="vb-modal-head">
                    <div>
                        <h2 id="vb-lib-title" style="margin:0;font-size:17px;font-weight:800;">Bibliothèque de blocs &amp; modèles</h2>
                        <div style="font-size:12.5px;color:#57534E;">Insérez un bloc en 1 clic ou appliquez une mise en page complète (annulable à tout moment).</div>
                        <div class="vb-lib-tabs" id="vb-lib-tabs">
                            <button type="button" class="vb-lib-tab is-active" data-lib-mode="blocks">Blocs individuels (26)</button>
                            <button type="button" class="vb-lib-tab" data-lib-mode="templates">Modèles de pages complets (5)</button>
                        </div>
                    </div>
                    <button type="button" id="vb-library-close" class="vb-icon-close" aria-label="Fermer">&times;</button>
                </div>
                <div id="vb-library-body" class="vb-modal-body"></div>
            </div>
        </div>

        <!-- MODALE PHOTOS MÉTIER (30 VISUELS INCLUS) -->
        <div id="vb-demo-bg" class="vb-modal-bg" role="dialog" aria-modal="true">
            <div class="vb-modal">
                <div class="vb-modal-head">
                    <div>
                        <h2 style="margin:0;font-size:17px;font-weight:800;">Photos métier incluses</h2>
                        <div style="font-size:12.5px;color:#57534E;">Choisissez un visuel prêt à l'emploi ou utilisez la médiathèque WordPress.</div>
                    </div>
                    <button type="button" id="vb-demo-close" class="vb-icon-close" aria-label="Fermer">&times;</button>
                </div>
                <div id="vb-demo-body" class="vb-modal-body"></div>
            </div>
        </div>

        <!-- INSPECTEUR FLOTTANT A À Z (SURVOL / CLIC DROIT / ÉDITION DIRECTE SUR LE CANVAS) -->
        <div id="ph-vb-popover" class="vb-popover" role="dialog" aria-label="Modifier l'élément">
            <div class="vb-pop-head" id="vb-pop-drag-handle">
                <div style="min-width:0;">
                    <div class="vb-pop-title" id="vb-pop-title">Modifier</div>
                    <div class="vb-pop-sub" id="vb-pop-sub">Glissez cette barre pour déplacer la fenêtre</div>
                </div>
                <button type="button" class="vb-pop-close" id="vb-pop-close" aria-label="Fermer">&times;</button>
            </div>
            <div class="vb-pop-tabs" id="vb-pop-tabs">
                <button type="button" class="vb-pop-tab is-active" data-ptab="element">Élément</button>
                <button type="button" class="vb-pop-tab" data-ptab="style">Style &amp; Police</button>
                <button type="button" class="vb-pop-tab" data-ptab="block">Section &amp; Actions</button>
            </div>
            <div class="vb-pop-body" id="vb-pop-body"></div>
        </div>

        <div id="vb-toast" class="vb-toast"></div>

        <script>window.PH_VB_BOOT = <?php echo wp_json_encode( $boot ); ?>;</script>
        <?php
        wp_print_scripts( array( 'jquery', 'media-editor', 'media-audiovideo', 'wp-mediaelement' ) );
        wp_print_footer_scripts();
        wp_print_media_templates();
        ?>
        <script src="<?php echo esc_url( $base_url . 'vb-editor.js?ver=' . rawurlencode( $js_ver ) ); ?>"></script>
    </body>
    </html>
    <?php
}
