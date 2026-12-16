<?php
/**
 * Module 5 — Codes Promo & Règles Automatiques (Happy Hour / Article Offert) — Multi-Tenant.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_get_promos_data() {
    $saved = get_option( 'pizza_hub_promos', array() );
    if ( ! is_array( $saved ) || empty( $saved ) ) {
        $saved = array(
            'codes' => array(
                array( 'code' => 'BIENVENUE10', 'type' => 'percent', 'value' => 10, 'min_cart' => 0,  'expires_at' => '2028-12-31', 'max_uses' => 0, 'uses' => 0, 'active' => true, 'label' => 'Bienvenue -10%' ),
                array( 'code' => 'PIZZA5',      'type' => 'fixed',   'value' => 5,  'min_cart' => 25, 'expires_at' => '2028-12-31', 'max_uses' => 0, 'uses' => 0, 'active' => true, 'label' => '-5 € dès 25 €' ),
            ),
            'auto_rules' => array(
                array( 'id' => 'hh-1', 'name' => 'Happy Hour (14h-17h)', 'type' => 'happy_hour', 'start_hour' => '14:00', 'end_hour' => '17:00', 'discount_percent' => 15, 'min_cart' => 0, 'reward_label' => '', 'active' => true ),
                array( 'id' => 'free-drink-30', 'name' => 'Boisson 33cl offerte dès 30 €', 'type' => 'free_item', 'start_hour' => '', 'end_hour' => '', 'discount_percent' => 0, 'min_cart' => 30, 'reward_label' => '1 Boisson 33cl offerte', 'active' => true ),
            ),
        );
        update_option( 'pizza_hub_promos', $saved );
    }
    return $saved;
}

function pizza_hub_sync_promos_to_node( $data ) {
    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = sanitize_text_field( $hardware['license_key'] ?? '' );

    $res = wp_remote_post( $node_url . '/api/promos?tenant=' . rawurlencode( $tenant_id ), array(
        'body'      => wp_json_encode( $data ),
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

add_action( 'wp_ajax_pizza_hub_save_promos', 'pizza_hub_ajax_save_promos' );
function pizza_hub_ajax_save_promos() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }

    $decoded = json_decode( wp_unslash( $_POST['promos_json'] ?? '{}' ), true );
    if ( ! is_array( $decoded ) ) {
        wp_send_json_error( array( 'message' => 'Données promos invalides.' ), 400 );
    }

    $codes = array();
    foreach ( (array) ( $decoded['codes'] ?? array() ) as $c ) {
        $code = strtoupper( preg_replace( '/[^A-Za-z0-9_-]/', '', (string) ( $c['code'] ?? '' ) ) );
        $val  = max( 0, (float) ( $c['value'] ?? 0 ) );
        if ( '' === $code || $val <= 0 ) {
            continue;
        }
        $codes[] = array(
            'code'       => $code,
            'type'       => ( 'fixed' === ( $c['type'] ?? '' ) ) ? 'fixed' : 'percent',
            'value'      => $val,
            'min_cart'   => max( 0, (float) ( $c['min_cart'] ?? 0 ) ),
            'expires_at' => sanitize_text_field( (string) ( $c['expires_at'] ?? '' ) ),
            'max_uses'   => max( 0, absint( $c['max_uses'] ?? 0 ) ),
            'uses'       => max( 0, absint( $c['uses'] ?? 0 ) ),
            'active'     => ! isset( $c['active'] ) || (bool) $c['active'],
            'label'      => sanitize_text_field( (string) ( $c['label'] ?? '' ) ),
        );
    }

    $rules = array();
    foreach ( (array) ( $decoded['auto_rules'] ?? array() ) as $idx => $r ) {
        $rules[] = array(
            'id'               => sanitize_key( (string) ( $r['id'] ?? ( 'rule-' . ( $idx + 1 ) ) ) ),
            'name'             => sanitize_text_field( (string) ( $r['name'] ?? 'Règle auto' ) ),
            'type'             => ( 'free_item' === ( $r['type'] ?? '' ) ) ? 'free_item' : 'happy_hour',
            'start_hour'       => sanitize_text_field( (string) ( $r['start_hour'] ?? '14:00' ) ),
            'end_hour'         => sanitize_text_field( (string) ( $r['end_hour'] ?? '17:00' ) ),
            'discount_percent' => max( 0, min( 80, (float) ( $r['discount_percent'] ?? 0 ) ) ),
            'min_cart'         => max( 0, (float) ( $r['min_cart'] ?? 0 ) ),
            'reward_label'     => sanitize_text_field( (string) ( $r['reward_label'] ?? '1 Boisson 33cl offerte' ) ),
            'active'           => ! isset( $r['active'] ) || (bool) $r['active'],
        );
    }

    $saved = array( 'codes' => $codes, 'auto_rules' => $rules );
    update_option( 'pizza_hub_promos', $saved );
    $sync = pizza_hub_sync_promos_to_node( $saved );

    wp_send_json_success( array( 'promos' => $saved, 'sync' => $sync ) );
}

function pizza_hub_render_promos_tab( $ajax_nonce ) {
    $data = pizza_hub_get_promos_data();
    $hh   = null;
    $free = null;
    foreach ( (array) ( $data['auto_rules'] ?? array() ) as $r ) {
        if ( 'happy_hour' === ( $r['type'] ?? '' ) && ! $hh ) { $hh = $r; }
        if ( 'free_item' === ( $r['type'] ?? '' ) && ! $free ) { $free = $r; }
    }
    $hh   = $hh ?: array( 'id' => 'hh-1', 'name' => 'Happy Hour (14h-17h)', 'type' => 'happy_hour', 'start_hour' => '14:00', 'end_hour' => '17:00', 'discount_percent' => 15, 'active' => true );
    $free = $free ?: array( 'id' => 'free-drink-30', 'name' => 'Boisson 33cl offerte dès 30 €', 'type' => 'free_item', 'min_cart' => 30, 'reward_label' => '1 Boisson 33cl offerte', 'active' => true );
    ?>
    <div id="ph-promo-banner" style="display:none;padding:12px 16px;border-radius:12px;font-weight:700;font-size:13px;margin-bottom:16px;"></div>

    <div class="ph-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;">Codes Promo (Site Web, Borne, App &amp; POS)</h2>
                <p style="margin:0;color:#6B7280;font-size:13px;">Codes pré-créés prêts à tester : <code>BIENVENUE10</code> (-10 %) et <code>PIZZA5</code> (-5 € dès 25 €).</p>
            </div>
            <button type="button" onclick="phAddPromoRow()" class="ph-btn" style="background:#1A1A1A;color:#FFFFFF;">+ Nouveau code promo</button>
        </div>

        <table class="ph-table">
            <thead>
                <tr>
                    <th>Code</th>
                    <th>Type</th>
                    <th>Valeur</th>
                    <th>Panier min (€)</th>
                    <th>Expiration</th>
                    <th>Limite (0=∞)</th>
                    <th>Actif</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody id="ph-promos-tbody">
                <?php foreach ( (array) ( $data['codes'] ?? array() ) as $c ) : ?>
                <tr>
                    <td><input type="text" class="ph-input ph-pr-code" value="<?php echo esc_attr( $c['code'] ); ?>" style="max-width:140px;text-transform:uppercase;font-weight:800;"></td>
                    <td>
                        <select class="ph-select ph-pr-type" style="max-width:110px;">
                            <option value="percent" <?php selected( $c['type'], 'percent' ); ?>>%</option>
                            <option value="fixed" <?php selected( $c['type'], 'fixed' ); ?>>€ fixe</option>
                        </select>
                    </td>
                    <td><input type="number" step="0.5" min="0" class="ph-input ph-pr-val" value="<?php echo esc_attr( $c['value'] ); ?>" style="max-width:85px;"></td>
                    <td><input type="number" step="1" min="0" class="ph-input ph-pr-min" value="<?php echo esc_attr( $c['min_cart'] ); ?>" style="max-width:85px;"></td>
                    <td><input type="date" class="ph-input ph-pr-exp" value="<?php echo esc_attr( $c['expires_at'] ); ?>" style="max-width:145px;"></td>
                    <td><input type="number" min="0" class="ph-input ph-pr-max" value="<?php echo esc_attr( $c['max_uses'] ); ?>" style="max-width:75px;"></td>
                    <td><input type="checkbox" class="ph-pr-active" <?php checked( ! isset( $c['active'] ) || $c['active'] ); ?>></td>
                    <td><button type="button" onclick="this.closest('tr').remove()" class="ph-btn" style="background:#FEF2F2;color:#D62828;padding:6px 10px;font-size:12px;">✕</button></td>
                </tr>
                <?php endforeach; ?>
            </tbody>
        </table>
    </div>

    <div class="ph-two-cols">
        <div class="ph-card" style="margin-bottom:0;">
            <h2 class="ph-card-title">Règle Auto #1 — Happy Hour</h2>
            <div class="ph-form-row">
                <label style="font-weight:700;display:flex;align-items:center;gap:8px;cursor:pointer;">
                    <input type="checkbox" id="ph-hh-active" <?php checked( ! empty( $hh['active'] ) ); ?>> Activer le Happy Hour automatique
                </label>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
                <div><label class="ph-label">Début</label><input type="time" id="ph-hh-start" class="ph-input" value="<?php echo esc_attr( $hh['start_hour'] ); ?>"></div>
                <div><label class="ph-label">Fin</label><input type="time" id="ph-hh-end" class="ph-input" value="<?php echo esc_attr( $hh['end_hour'] ); ?>"></div>
                <div><label class="ph-label">Remise (%)</label><input type="number" id="ph-hh-pct" min="1" max="60" class="ph-input" value="<?php echo esc_attr( $hh['discount_percent'] ); ?>"></div>
            </div>
        </div>

        <div class="ph-card" style="margin-bottom:0;">
            <h2 class="ph-card-title">Règle Auto #2 — Article Offert dès seuil</h2>
            <div class="ph-form-row">
                <label style="font-weight:700;display:flex;align-items:center;gap:8px;cursor:pointer;">
                    <input type="checkbox" id="ph-free-active" <?php checked( ! empty( $free['active'] ) ); ?>> Activer l'article offert automatique
                </label>
            </div>
            <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px;">
                <div><label class="ph-label">Seuil panier (€)</label><input type="number" id="ph-free-min" min="5" class="ph-input" value="<?php echo esc_attr( $free['min_cart'] ); ?>"></div>
                <div><label class="ph-label">Libellé offert</label><input type="text" id="ph-free-label" class="ph-input" value="<?php echo esc_attr( $free['reward_label'] ); ?>"></div>
            </div>
        </div>
    </div>

    <div style="display:flex;justify-content:flex-end;">
        <button type="button" id="ph-promos-save-btn" onclick="phSavePromos()" class="ph-btn" style="background:#D62828;color:#FFFFFF;padding:12px 24px;">
            Enregistrer &amp; Synchroniser Promos / Happy Hour
        </button>
    </div>

    <script>
    (function() {
        const AJAX_URL = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
        const NONCE    = "<?php echo esc_js( $ajax_nonce ); ?>";

        function showMsg(msg, ok) {
            const b = document.getElementById('ph-promo-banner');
            b.textContent = msg;
            b.style.display = 'block';
            b.style.background = ok ? '#ECFDF5' : '#FEF2F2';
            b.style.color = ok ? '#065F46' : '#991B1B';
            b.style.border = ok ? '1px solid #A7F3D0' : '1px solid #FECACA';
        }

        window.phAddPromoRow = function() {
            const tb = document.getElementById('ph-promos-tbody');
            const tr = document.createElement('tr');
            tr.innerHTML = ''
                + '<td><input type="text" class="ph-input ph-pr-code" placeholder="EX: ETE20" style="max-width:140px;text-transform:uppercase;font-weight:800;"></td>'
                + '<td><select class="ph-select ph-pr-type" style="max-width:110px;"><option value="percent">%</option><option value="fixed">€ fixe</option></select></td>'
                + '<td><input type="number" step="0.5" min="0" class="ph-input ph-pr-val" value="10" style="max-width:85px;"></td>'
                + '<td><input type="number" step="1" min="0" class="ph-input ph-pr-min" value="15" style="max-width:85px;"></td>'
                + '<td><input type="date" class="ph-input ph-pr-exp" value="2028-12-31" style="max-width:145px;"></td>'
                + '<td><input type="number" min="0" class="ph-input ph-pr-max" value="0" style="max-width:75px;"></td>'
                + '<td><input type="checkbox" class="ph-pr-active" checked></td>'
                + '<td><button type="button" onclick="this.closest(\'tr\').remove()" class="ph-btn" style="background:#FEF2F2;color:#D62828;padding:6px 10px;font-size:12px;">✕</button></td>';
            tb.appendChild(tr);
        };

        window.phSavePromos = function() {
            const codes = Array.from(document.querySelectorAll('#ph-promos-tbody tr')).map(tr => ({
                code: tr.querySelector('.ph-pr-code').value.trim().toUpperCase(),
                type: tr.querySelector('.ph-pr-type').value,
                value: parseFloat(tr.querySelector('.ph-pr-val').value) || 0,
                min_cart: parseFloat(tr.querySelector('.ph-pr-min').value) || 0,
                expires_at: tr.querySelector('.ph-pr-exp').value,
                max_uses: parseInt(tr.querySelector('.ph-pr-max').value, 10) || 0,
                active: tr.querySelector('.ph-pr-active').checked
            })).filter(c => c.code && c.value > 0);

            const auto_rules = [
                {
                    id: 'hh-1',
                    name: 'Happy Hour (' + document.getElementById('ph-hh-start').value + '-' + document.getElementById('ph-hh-end').value + ')',
                    type: 'happy_hour',
                    start_hour: document.getElementById('ph-hh-start').value,
                    end_hour: document.getElementById('ph-hh-end').value,
                    discount_percent: parseFloat(document.getElementById('ph-hh-pct').value) || 15,
                    active: document.getElementById('ph-hh-active').checked
                },
                {
                    id: 'free-drink-30',
                    name: document.getElementById('ph-free-label').value.trim() || 'Article offert',
                    type: 'free_item',
                    min_cart: parseFloat(document.getElementById('ph-free-min').value) || 30,
                    reward_label: document.getElementById('ph-free-label').value.trim() || '1 Boisson 33cl offerte',
                    active: document.getElementById('ph-free-active').checked
                }
            ];

            const btn = document.getElementById('ph-promos-save-btn');
            btn.disabled = true;
            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({ action: 'pizza_hub_save_promos', nonce: NONCE, promos_json: JSON.stringify({ codes, auto_rules }) })
            }).then(r => r.json()).then(res => {
                btn.disabled = false;
                if (res.success) {
                    showMsg(res.data.sync?.ok ? '✓ Codes promo et règles automatiques enregistrés & synchronisés en temps réel.' : '✓ Enregistré WP (Synchro Node : ' + (res.data.sync?.error || 'erreur') + ')', true);
                } else {
                    showMsg('Erreur : ' + (res.data?.message || 'Échec'), false);
                }
            }).catch(() => {
                btn.disabled = false;
                showMsg('Erreur réseau.', false);
            });
        };
    })();
    </script>
    <?php
}
