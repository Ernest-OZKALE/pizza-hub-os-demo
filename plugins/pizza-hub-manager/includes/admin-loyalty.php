<?php
/**
 * Module 6 — Fidélité Client par Numéro de Téléphone (Admin WP + Récapitulatif Meilleurs Clients).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_get_loyalty_config() {
    $defaults = array(
        'enabled'          => 1,
        'points_per_euro'  => 10,
        'reward_threshold' => 100,
        'reward_value_eur' => 5.00,
        'reward_label'     => 'Récompense Fidélité (-5,00 €)',
    );
    $saved = get_option( 'pizza_hub_loyalty_config', array() );
    return wp_parse_args( is_array( $saved ) ? $saved : array(), $defaults );
}

function pizza_hub_sync_loyalty_config_to_node( $cfg ) {
    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = sanitize_text_field( $hardware['license_key'] ?? '' );

    $res = wp_remote_post( $node_url . '/api/loyalty/config?tenant=' . rawurlencode( $tenant_id ), array(
        'body'      => wp_json_encode( array(
            'enabled'          => ! empty( $cfg['enabled'] ),
            'points_per_euro'  => (int) $cfg['points_per_euro'],
            'reward_threshold' => (int) $cfg['reward_threshold'],
            'reward_value_eur' => (float) $cfg['reward_value_eur'],
            'reward_label'     => (string) $cfg['reward_label'],
        ) ),
        'headers'   => array(
            'Content-Type'  => 'application/json',
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'timeout'   => 5,
        'blocking'  => true,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    ) );
    if ( is_wp_error( $res ) ) {
        return array( 'ok' => false, 'error' => $res->get_error_message() );
    }
    $code = (int) wp_remote_retrieve_response_code( $res );
    $json = json_decode( wp_remote_retrieve_body( $res ), true );
    return array( 'ok' => ( $code >= 200 && $code < 300 && ! empty( $json['success'] ) ), 'error' => $json['error'] ?? ( 'HTTP ' . $code ) );
}

function pizza_hub_fetch_loyalty_top_from_node() {
    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = sanitize_text_field( $hardware['license_key'] ?? '' );

    $res = wp_remote_get( $node_url . '/api/loyalty/top?tenant=' . rawurlencode( $tenant_id ), array(
        'headers'   => array(
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'timeout'   => 4,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    ) );
    if ( is_wp_error( $res ) || 200 !== (int) wp_remote_retrieve_response_code( $res ) ) {
        return array( 'total_members' => 0, 'members' => array() );
    }
    $json = json_decode( wp_remote_retrieve_body( $res ), true );
    return is_array( $json ) ? $json : array( 'total_members' => 0, 'members' => array() );
}

add_action( 'wp_ajax_pizza_hub_save_loyalty', 'pizza_hub_ajax_save_loyalty' );
function pizza_hub_ajax_save_loyalty() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $cfg = array(
        'enabled'          => ! empty( $_POST['enabled'] ) && '1' === (string) $_POST['enabled'] ? 1 : 0,
        'points_per_euro'  => max( 1, absint( $_POST['points_per_euro'] ?? 10 ) ),
        'reward_threshold' => max( 10, absint( $_POST['reward_threshold'] ?? 100 ) ),
        'reward_value_eur' => max( 0.5, (float) ( $_POST['reward_value_eur'] ?? 5 ) ),
        'reward_label'     => sanitize_text_field( wp_unslash( $_POST['reward_label'] ?? 'Récompense Fidélité (-5,00 €)' ) ),
    );
    update_option( 'pizza_hub_loyalty_config', $cfg );
    $sync = pizza_hub_sync_loyalty_config_to_node( $cfg );

    // Synchronise aussi le Tableau de bord de diffusion & méthodes d'identification dans Control Center -> Node temps réel
    $cc_sync = null;
    if ( function_exists( 'pizza_hub_get_modular_config' ) && function_exists( 'pizza_hub_save_and_sync_modular_config' ) ) {
        $cc = pizza_hub_get_modular_config();
        if ( ! isset( $cc['modules'] ) || ! is_array( $cc['modules'] ) ) {
            $cc['modules'] = array();
        }
        $bool_fields = array(
            'kioskEnableWelcomeLoyaltyPrompt',
            'kioskEnableLoyaltyInput',
            'webEnableLoyalty',
            'posEnableLoyalty',
            'kioskLoyaltyAuthPhone',
            'kioskLoyaltyAuthCode',
            'kioskLoyaltyAuthEmail',
            'kioskLoyaltyAuthQr',
        );
        foreach ( $bool_fields as $bf ) {
            if ( isset( $_POST[ $bf ] ) ) {
                $cc['modules'][ $bf ] = ( '1' === (string) $_POST[ $bf ] );
            }
        }
        $cc_saved = pizza_hub_save_and_sync_modular_config( $cc );
        $cc_sync  = $cc_saved['nodeSync'] ?? null;
    }

    wp_send_json_success( array( 'config' => $cfg, 'sync' => $sync, 'cc_sync' => $cc_sync ) );
}

function pizza_hub_render_loyalty_tab( $ajax_nonce ) {
    $cfg = pizza_hub_get_loyalty_config();
    $top = pizza_hub_fetch_loyalty_top_from_node();
    $cc  = function_exists( 'pizza_hub_get_modular_config' ) ? pizza_hub_get_modular_config() : array();
    $mod = is_array( $cc['modules'] ?? null ) ? $cc['modules'] : array();

    $ch_kiosk_float = ! isset( $mod['kioskEnableWelcomeLoyaltyPrompt'] ) || ! empty( $mod['kioskEnableWelcomeLoyaltyPrompt'] );
    $ch_kiosk_cart  = ! isset( $mod['kioskEnableLoyaltyInput'] ) || ! empty( $mod['kioskEnableLoyaltyInput'] );
    $ch_web         = ! isset( $mod['webEnableLoyalty'] ) || ! empty( $mod['webEnableLoyalty'] );
    $ch_pos         = ! isset( $mod['posEnableLoyalty'] ) || ! empty( $mod['posEnableLoyalty'] );

    $m_phone = ! isset( $mod['kioskLoyaltyAuthPhone'] ) || ! empty( $mod['kioskLoyaltyAuthPhone'] );
    $m_code  = ! isset( $mod['kioskLoyaltyAuthCode'] ) || ! empty( $mod['kioskLoyaltyAuthCode'] );
    $m_email = ! isset( $mod['kioskLoyaltyAuthEmail'] ) || ! empty( $mod['kioskLoyaltyAuthEmail'] );
    $m_qr    = ! isset( $mod['kioskLoyaltyAuthQr'] ) || ! empty( $mod['kioskLoyaltyAuthQr'] );

    $active_channels = ( $ch_kiosk_float ? 1 : 0 ) + ( $ch_kiosk_cart ? 1 : 0 ) + ( $ch_web ? 1 : 0 ) + ( $ch_pos ? 1 : 0 );
    $active_methods  = ( $m_phone ? 1 : 0 ) + ( $m_code ? 1 : 0 ) + ( $m_email ? 1 : 0 ) + ( $m_qr ? 1 : 0 );
    ?>
    <style>
        .ph-loy-dash-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 10px; }
        .ph-loy-tile { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: 12px; border: 1px solid rgba(28,25,23,0.12); background: #FFFFFF; cursor: pointer; transition: border-color 140ms ease, background-color 140ms ease; }
        .ph-loy-tile:hover { border-color: #1C1917; background: #FAFAFA; }
        .ph-loy-tile input[type="checkbox"] { margin-top: 3px; flex-shrink: 0; }
        .ph-loy-tile strong { display: block; font-size: 13px; color: #1C1917; margin-bottom: 2px; }
        .ph-loy-tile span { display: block; font-size: 11.8px; color: #57534E; line-height: 1.4; }
    </style>

    <div id="ph-loy-banner" style="display:none;padding:12px 16px;border-radius:12px;font-weight:700;font-size:13px;margin-bottom:16px;"></div>

    <!-- TABLEAU DE BORD DE DIFFUSION & MÉTHODES D'IDENTIFICATION FIDÉLITÉ -->
    <div class="ph-card" style="margin-bottom:18px;border-color:rgba(28,25,23,0.16);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;margin-bottom:16px;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;font-size:18px;">Tableau de bord Fidélité — Où l'afficher et comment identifier vos clients</h2>
                <p style="margin:0;font-size:13px;color:#57534E;line-height:1.5;">
                    Choisissez en un coup d'œil sur quels écrans votre programme fidélité apparaît et quelles méthodes d'identification sont proposées (comme chez McDonald's ou Burger King).
                </p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:12px;font-weight:700;">
                <span style="padding:6px 11px;border-radius:9px;background:#F4F4F5;color:#1C1917;"><?php echo esc_html( $active_channels . ' / 4 emplacements actifs' ); ?></span>
                <span style="padding:6px 11px;border-radius:9px;background:#F4F4F5;color:#1C1917;"><?php echo esc_html( $active_methods . ' / 4 méthodes actives' ); ?></span>
            </div>
        </div>

        <div style="font-size:12.5px;font-weight:700;color:#1C1917;margin-bottom:8px;">Où le compte fidélité est-il présent ?</div>
        <div class="ph-loy-dash-grid" style="margin-bottom:16px;">
            <label class="ph-loy-tile">
                <input type="checkbox" id="ph-loy-ch-kiosk-float" <?php checked( $ch_kiosk_float ); ?> />
                <div>
                    <strong>Borne Tactile — Coin flottant</strong>
                    <span>Module discret en bas à droite dès l'arrivée sur la carte, sans interrompre la commande.</span>
                </div>
            </label>
            <label class="ph-loy-tile">
                <input type="checkbox" id="ph-loy-ch-kiosk-cart" <?php checked( $ch_kiosk_cart ); ?> />
                <div>
                    <strong>Borne Tactile — Dans le panier</strong>
                    <span>Rappel fidélité dans le récapitulatif panier et sur l'écran de paiement.</span>
                </div>
            </label>
            <label class="ph-loy-tile">
                <input type="checkbox" id="ph-loy-ch-web" <?php checked( $ch_web ); ?> />
                <div>
                    <strong>Site Web (/commander/)</strong>
                    <span>Permet aux clients en ligne de cumuler et dépenser leurs points.</span>
                </div>
            </label>
            <label class="ph-loy-tile">
                <input type="checkbox" id="ph-loy-ch-pos" <?php checked( $ch_pos ); ?> />
                <div>
                    <strong>Caisse Enregistreuse (POS)</strong>
                    <span>Affiche le champ fidélité au comptoir pour le caissier.</span>
                </div>
            </label>
        </div>

        <div style="font-size:12.5px;font-weight:700;color:#1C1917;margin-bottom:8px;">Comment vos clients peuvent-ils s'identifier ?</div>
        <div class="ph-loy-dash-grid" style="margin-bottom:16px;">
            <label class="ph-loy-tile">
                <input type="checkbox" id="ph-loy-m-phone" <?php checked( $m_phone ); ?> />
                <div>
                    <strong>Numéro de téléphone</strong>
                    <span>Saisie tactile sur pavé numérique (ex. 06 12 34 56 78).</span>
                </div>
            </label>
            <label class="ph-loy-tile">
                <input type="checkbox" id="ph-loy-m-code" <?php checked( $m_code ); ?> />
                <div>
                    <strong>Code court (4 à 6 chiffres)</strong>
                    <span>Façon McDonald's : le client tape son code membre court.</span>
                </div>
            </label>
            <label class="ph-loy-tile">
                <input type="checkbox" id="ph-loy-m-email" <?php checked( $m_email ); ?> />
                <div>
                    <strong>Adresse Email (compte site)</strong>
                    <span>Relie le compte créé sur le site avec touches @gmail, @icloud, @orange.</span>
                </div>
            </label>
            <label class="ph-loy-tile">
                <input type="checkbox" id="ph-loy-m-qr" <?php checked( $m_qr ); ?> />
                <div>
                    <strong>QR Code Smartphone</strong>
                    <span>Façon Burger King : QR code à scanner depuis son téléphone.</span>
                </div>
            </label>
        </div>

        <div style="display:flex;justify-content:flex-end;">
            <button type="button" onclick="phSaveLoyalty()" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">
                Appliquer sur tous mes écrans
            </button>
        </div>
    </div>

    <div class="ph-two-cols">
        <div class="ph-card" style="margin-bottom:0;">
            <h2 class="ph-card-title">Paramètres du Programme Fidélité (Téléphone)</h2>
            <p style="margin:0 0 14px;color:#6B7280;font-size:13px;">Vos clients cumulent automatiquement des points sur le site, la borne, l'app mobile et la caisse POS avec leur numéro de téléphone.</p>

            <div class="ph-form-row">
                <label style="font-weight:700;display:flex;align-items:center;gap:8px;cursor:pointer;">
                    <input type="checkbox" id="ph-loy-enabled" <?php checked( ! empty( $cfg['enabled'] ) ); ?>> Programme Fidélité activé
                </label>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:14px;">
                <div>
                    <label class="ph-label">Points par 1 €</label>
                    <input type="number" id="ph-loy-ppe" min="1" class="ph-input" value="<?php echo esc_attr( $cfg['points_per_euro'] ); ?>">
                </div>
                <div>
                    <label class="ph-label">Palier (points)</label>
                    <input type="number" id="ph-loy-thr" min="10" class="ph-input" value="<?php echo esc_attr( $cfg['reward_threshold'] ); ?>">
                </div>
                <div>
                    <label class="ph-label">Réduction (€)</label>
                    <input type="number" step="0.5" id="ph-loy-val" min="0.5" class="ph-input" value="<?php echo esc_attr( $cfg['reward_value_eur'] ); ?>">
                </div>
            </div>
            <div class="ph-form-row">
                <label class="ph-label">Libellé récompense affiché au client</label>
                <input type="text" id="ph-loy-lbl" class="ph-input" value="<?php echo esc_attr( $cfg['reward_label'] ); ?>">
            </div>
            <button type="button" id="ph-loy-save-btn" onclick="phSaveLoyalty()" class="ph-btn" style="background:#D62828;color:#FFFFFF;">
                Enregistrer &amp; Synchroniser le Programme Fidélité
            </button>
        </div>

        <div class="ph-card" style="margin-bottom:0;">
            <h2 class="ph-card-title">Meilleurs Clients Fidèles (<?php echo (int) ( $top['total_members'] ?? 0 ); ?> membres)</h2>
            <?php if ( ! empty( $top['members'] ) ) : ?>
                <table class="ph-table">
                    <thead>
                        <tr>
                            <th>Téléphone</th>
                            <th>Nom</th>
                            <th>Solde pts</th>
                            <th>Cmds</th>
                            <th>Total TTC</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ( array_slice( $top['members'], 0, 15 ) as $m ) : ?>
                        <tr>
                            <td><code><?php echo esc_html( $m['phone'] ?? '' ); ?></code></td>
                            <td><strong><?php echo esc_html( ( $m['name'] ?? '' ) ?: 'Client' ); ?></strong></td>
                            <td><span style="background:#DCFCE7;color:#166534;padding:3px 9px;border-radius:999px;font-weight:800;font-size:11px;"><?php echo (int) ( $m['points'] ?? 0 ); ?> pts</span></td>
                            <td><?php echo (int) ( $m['orders_count'] ?? 0 ); ?></td>
                            <td><strong><?php echo number_format( (float) ( $m['total_spent'] ?? 0 ), 2, ',', ' ' ); ?> €</strong></td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            <?php else : ?>
                <p style="color:#6B7280;font-size:13px;">Aucun membre fidélité enregistré pour le moment. Les comptes se créent automatiquement dès la première commande avec numéro de téléphone.</p>
            <?php endif; ?>
        </div>
    </div>

    <script>
    (function() {
        const AJAX_URL = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
        const NONCE    = "<?php echo esc_js( $ajax_nonce ); ?>";

        window.phSaveLoyalty = function() {
            const btn = document.getElementById('ph-loy-save-btn');
            const b = document.getElementById('ph-loy-banner');
            btn.disabled = true;
            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    action: 'pizza_hub_save_loyalty',
                    nonce: NONCE,
                    enabled: document.getElementById('ph-loy-enabled').checked ? '1' : '0',
                    points_per_euro: document.getElementById('ph-loy-ppe').value,
                    reward_threshold: document.getElementById('ph-loy-thr').value,
                    reward_value_eur: document.getElementById('ph-loy-val').value,
                    reward_label: document.getElementById('ph-loy-lbl').value,
                    kioskEnableWelcomeLoyaltyPrompt: document.getElementById('ph-loy-ch-kiosk-float').checked ? '1' : '0',
                    kioskEnableLoyaltyInput: document.getElementById('ph-loy-ch-kiosk-cart').checked ? '1' : '0',
                    webEnableLoyalty: document.getElementById('ph-loy-ch-web').checked ? '1' : '0',
                    posEnableLoyalty: document.getElementById('ph-loy-ch-pos').checked ? '1' : '0',
                    kioskLoyaltyAuthPhone: document.getElementById('ph-loy-m-phone').checked ? '1' : '0',
                    kioskLoyaltyAuthCode: document.getElementById('ph-loy-m-code').checked ? '1' : '0',
                    kioskLoyaltyAuthEmail: document.getElementById('ph-loy-m-email').checked ? '1' : '0',
                    kioskLoyaltyAuthQr: document.getElementById('ph-loy-m-qr').checked ? '1' : '0'
                })
            }).then(r => r.json()).then(res => {
                btn.disabled = false;
                b.style.display = 'block';
                const ok = res.success && res.data.sync?.ok;
                b.style.background = ok ? '#ECFDF5' : '#FEF2F2';
                b.style.color = ok ? '#065F46' : '#991B1B';
                b.style.border = ok ? '1px solid #A7F3D0' : '1px solid #FECACA';
                b.textContent = ok
                    ? '✓ Programme Fidélité enregistré et synchronisé sur tous vos canaux.'
                    : 'Statut : ' + (res.data?.sync?.error || res.data?.message || 'Erreur');
            }).catch(() => { btn.disabled = false; });
        };
    })();
    </script>
    <?php
}
