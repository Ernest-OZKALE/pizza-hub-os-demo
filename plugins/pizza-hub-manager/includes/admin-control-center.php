<?php
/**
 * Pizza Hub OS — Interface « Contrôle Total & Modules » (Architecture modulaire claire).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

require_once __DIR__ . '/control-center-store.php';
require_once __DIR__ . '/control-center/components.php';

add_action( 'admin_enqueue_scripts', 'pizza_hub_enqueue_control_center_assets' );
function pizza_hub_enqueue_control_center_assets() {
    $page = sanitize_key( $_GET['page'] ?? '' );
    if ( 0 !== strpos( $page, 'pizza-hub' ) ) {
        return;
    }
    $plugin_base_url = plugin_dir_url( dirname( __FILE__ ) );
    $fonts_url       = 'https://fonts.googleapis.com/css2?family=Changa+One&family=DM+Sans:wght@400;500;700;800&family=Fredoka:wght@600;700&family=Inter:wght@400;500;600;700&family=Lilita+One&family=Nunito:wght@400;600;700;800&family=Outfit:wght@600;700;800;900&family=Playfair+Display:wght@600;700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Rubik:wght@600;700;800;900&family=Titan+One&family=Work+Sans:wght@400;500;600;700&display=swap';
    wp_enqueue_style( 'ph-control-center-fonts', $fonts_url, array(), null );
    wp_enqueue_style( 'ph-control-center', $plugin_base_url . 'assets/css/control-center.css', array(), '10.9.38' );
    wp_enqueue_style( 'ph-kiosk-studio-v4', $plugin_base_url . 'assets/css/kiosk-studio-v4.css', array( 'ph-control-center' ), '10.9.38' );
    wp_enqueue_script( 'ph-control-center', $plugin_base_url . 'assets/js/control-center.js', array(), '10.9.38', true );
    wp_enqueue_script( 'ph-kiosk-studio-v4', $plugin_base_url . 'assets/js/kiosk-studio-v4.js', array( 'ph-control-center' ), '10.9.38', true );
}

function pizza_hub_render_control_center_tab() {
    $cfg        = pizza_hub_get_modular_config();
    $m          = $cfg['modules'];
    $d          = $cfg['design'];
    $presets    = function_exists( 'pizza_hub_get_theme_presets' ) ? pizza_hub_get_theme_presets() : array();
    $disp_fonts = pizza_hub_get_allowed_display_fonts();
    $body_fonts = pizza_hub_get_allowed_body_fonts();
    $active_sub = sanitize_key( $_GET['subtab'] ?? 'identity' );
    $valid_sub  = array( 'identity', 'web', 'kiosk', 'pos', 'kds', 'tv_table' );
    if ( ! in_array( $active_sub, $valid_sub, true ) ) {
        $active_sub = 'identity';
    }

    $ph_hw_opts  = get_option( 'pizza_hub_hardware', array() );
    $ph_node_ep  = rtrim( (string) ( $ph_hw_opts['node_endpoint'] ?? '' ), '/' );
    $ph_tid      = sanitize_key( (string) ( $ph_hw_opts['tenant_id'] ?? 'default' ) ) ?: 'default';
    $ph_lic_key  = sanitize_text_field( (string) ( $ph_hw_opts['license_key'] ?? '' ) );
    $last_sync   = get_option( 'pizza_hub_last_node_sync', array() );

    // Alerte proactive WooCommerce REST API 401
    $ph_wc_alert = null;
    if ( '' !== $ph_node_ep && '' !== $ph_lic_key ) {
        $cache_k = 'ph_wc_health_' . md5( $ph_node_ep . '|' . $ph_tid );
        $cached  = get_transient( $cache_k );
        if ( false === $cached ) {
            $h_resp = wp_remote_get( $ph_node_ep . '/api/tenant/health?tenant=' . rawurlencode( $ph_tid ), array(
                'headers'   => array( 'x-license-key' => $ph_lic_key, 'x-tenant-id' => $ph_tid ),
                'timeout'   => 2,
                'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
            ) );
            $cached = ( ! is_wp_error( $h_resp ) && 200 === wp_remote_retrieve_response_code( $h_resp ) )
                ? json_decode( wp_remote_retrieve_body( $h_resp ), true )
                : array();
            set_transient( $cache_k, is_array( $cached ) ? $cached : array(), 60 );
        }
        if ( is_array( $cached ) && ! empty( $cached['wc_sync_error'] ) ) {
            $ph_wc_alert = $cached['wc_sync_error'];
        }
    }
    ?>
    <script>
    window.PH_CC_CFG = <?php echo wp_json_encode( array(
        'ajaxUrl'  => admin_url( 'admin-ajax.php' ),
        'tenantId' => $ph_tid,
        'nodeUrl'  => $ph_node_ep,
    ) ); ?>;
    </script>

    <?php if ( is_array( $ph_wc_alert ) ) : ?>
        <div class="notice notice-error" style="border-left-width:4px;padding:12px 16px;border-radius:8px;margin-bottom:14px;">
            <p style="margin:0;font-weight:700;color:#991B1B;">
                Erreur de synchronisation WooCommerce (HTTP <?php echo esc_html( (string) ( $ph_wc_alert['code'] ?? '401' ) ); ?>) : <?php echo esc_html( (string) ( $ph_wc_alert['message'] ?? '' ) ); ?>
            </p>
            <p style="margin:4px 0 0;font-size:12.5px;color:#475569;">
                Vérifiez dans <strong>WooCommerce / Réglages / Avancé / API REST</strong> les droits Lecture / Écriture.
            </p>
        </div>
    <?php endif; ?>

    <?php if ( isset( $_GET['reset'] ) ) : ?>
        <div class="ph-notice-ok">Configuration réinitialisée aux valeurs par défaut et synchronisée sur tous les écrans.</div>
    <?php endif; ?>

    <form method="post" action="" id="ph-control-center-form">
        <?php wp_nonce_field( 'pizza_hub_control_center_nonce', 'ph_cc_nonce' ); ?>
        <input type="hidden" name="pizza_hub_control_action" id="ph_cc_action_input" value="save">
        <input type="hidden" name="ph_cc_subtab" id="ph_cc_subtab_input" value="<?php echo esc_attr( $active_sub ); ?>">

        <div class="ph-cc-shell <?php echo 'kiosk' === $active_sub ? 'is-studio-mode' : ''; ?>" id="ph-cc-shell">
            <div class="ph-cc-wrap">
                <div class="ph-cc-header">
                    <div>
                        <h1 class="ph-cc-header-title">Contrôle Total &amp; Modules</h1>
                        <p class="ph-cc-header-sub">Synchronisation en direct vers le Site Web, la Borne, l'App Table, la Caisse POS, la Cuisine KDS et le TV Menu Board.</p>
                    </div>
                    <div class="ph-cc-header-actions">
                        <input type="search" id="ph-cc-search" class="ph-cc-search" placeholder="Rechercher un réglage...">
                        <span id="ph-cc-status-badge" class="ph-cc-status-badge is-saved">Synchronisé</span>
                        <button type="button" class="ph-cc-btn-ghost ph-cc-reset-trigger">Réinitialiser</button>
                        <button type="submit" class="ph-cc-btn-primary">Enregistrer &amp; Synchroniser</button>
                    </div>
                </div>

                <nav class="ph-cc-nav" role="tablist">
                    <button type="button" class="ph-cc-nav-btn <?php echo 'identity' === $active_sub ? 'is-active' : ''; ?>" data-cc-tab="identity">Identité &amp; Thème</button>
                    <button type="button" class="ph-cc-nav-btn <?php echo 'web' === $active_sub ? 'is-active' : ''; ?>" data-cc-tab="web">Site Web &amp; Commande <span class="ph-cc-tab-count" data-cc-count="web"></span></button>
                    <button type="button" class="ph-cc-nav-btn <?php echo 'kiosk' === $active_sub ? 'is-active' : ''; ?>" data-cc-tab="kiosk">Borne Tactile</button>
                    <button type="button" class="ph-cc-nav-btn <?php echo 'pos' === $active_sub ? 'is-active' : ''; ?>" data-cc-tab="pos">Caisse POS <span class="ph-cc-tab-count" data-cc-count="pos"></span></button>
                    <button type="button" class="ph-cc-nav-btn <?php echo 'kds' === $active_sub ? 'is-active' : ''; ?>" data-cc-tab="kds">Cuisine KDS &amp; Suivi <span class="ph-cc-tab-count" data-cc-count="kds"></span></button>
                    <button type="button" class="ph-cc-nav-btn <?php echo 'tv_table' === $active_sub ? 'is-active' : ''; ?>" data-cc-tab="tv_table">TV &amp; App Table <span class="ph-cc-tab-count" data-cc-count="tv_table"></span></button>
                </nav>

                <div class="ph-cc-body">
                    <?php
                    require __DIR__ . '/control-center/tab-identity.php';
                    require __DIR__ . '/control-center/tab-web.php';
                    require __DIR__ . '/control-center/tab-kiosk.php';
                    require __DIR__ . '/control-center/tab-pos.php';
                    require __DIR__ . '/control-center/tab-kds.php';
                    require __DIR__ . '/control-center/tab-tv-table.php';
                    ?>
                </div>

                <div class="ph-cc-diag-bar">
                    <div>
                        Tenant : <strong><?php echo esc_html( $ph_tid ); ?></strong> |
                        Serveur Node : <strong><?php echo esc_html( $ph_node_ep ?: 'Non configuré' ); ?></strong> |
                        Dernier push : <strong><?php echo ! empty( $last_sync['ok'] ) ? 'OK (HTTP ' . (int) $last_sync['code'] . ')' : 'En attente'; ?></strong>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" id="ph-cc-export-all-btn" class="ph-cc-btn-ghost">Exporter config (.json)</button>
                        <button type="button" id="ph-cc-force-sync-btn" class="ph-cc-btn-ghost">Forcer synchro Node.js</button>
                    </div>
                </div>
            </div>
        </div>
    </form>

    <div id="ph-cc-toast" class="ph-cc-toast" role="status" aria-live="polite"></div>

    <div id="ph-cc-reset-modal" class="ph-cc-modal-backdrop" role="dialog" aria-modal="true">
        <div class="ph-cc-modal-card">
            <h3 style="margin:0 0 8px;font-size:16px;font-weight:800;color:#0F172A;">Réinitialiser tous les modules ?</h3>
            <p style="margin:0 0 18px;font-size:13px;color:#475569;line-height:1.45;">
                Toutes les options, polices et préférences seront rétablies aux valeurs équilibrées par défaut puis synchronisées sur vos écrans.
            </p>
            <div style="display:flex;justify-content:flex-end;gap:8px;">
                <button type="button" id="ph-cc-reset-cancel" class="ph-cc-btn-ghost">Annuler</button>
                <button type="button" id="ph-cc-reset-confirm" class="ph-cc-btn-primary" style="background:#B91C1C;">Confirmer la réinitialisation</button>
            </div>
        </div>
    </div>
    <?php
}
