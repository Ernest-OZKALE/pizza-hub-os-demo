<?php
/**
 * Module 4 — Gestion d'Équipe & Codes PIN Caisse POS (Multi-Tenant).
 * Permet de créer des équipiers (`cashier` ou `manager`) avec PIN 4 chiffres hashé côté Node.js.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_get_staff_list() {
    $saved = get_option( 'pizza_hub_staff', array() );
    if ( ! is_array( $saved ) || empty( $saved ) ) {
        $saved = array(
            array( 'id' => 'mgr-default', 'name' => 'Manager', 'role' => 'manager', 'active' => true ),
            array( 'id' => 'cash-default', 'name' => 'Équipier Caisse', 'role' => 'cashier', 'active' => true ),
        );
        update_option( 'pizza_hub_staff', $saved );
    }
    return $saved;
}

function pizza_hub_sync_staff_to_node( $payload_staff ) {
    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = sanitize_text_field( $hardware['license_key'] ?? '' );

    $res = wp_remote_post( $node_url . '/api/staff?tenant=' . rawurlencode( $tenant_id ), array(
        'body'      => wp_json_encode( array( 'staff' => array_values( $payload_staff ) ) ),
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
    return array(
        'ok'    => ( $code >= 200 && $code < 300 && ! empty( $json['success'] ) ),
        'error' => $json['error'] ?? ( 'HTTP ' . $code ),
    );
}

add_action( 'wp_ajax_pizza_hub_save_staff', 'pizza_hub_ajax_save_staff' );
function pizza_hub_ajax_save_staff() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }

    $raw_json = wp_unslash( $_POST['staff_json'] ?? '[]' );
    $decoded  = json_decode( $raw_json, true );
    if ( ! is_array( $decoded ) ) {
        wp_send_json_error( array( 'message' => 'Format équipe invalide.' ), 400 );
    }

    $wp_store     = array();
    $node_payload = array();
    foreach ( $decoded as $idx => $entry ) {
        $name = sanitize_text_field( trim( (string) ( $entry['name'] ?? '' ) ) );
        if ( '' === $name ) {
            continue;
        }
        $id     = sanitize_key( (string) ( $entry['id'] ?? ( 'staff-' . ( $idx + 1 ) ) ) ) ?: ( 'staff-' . ( $idx + 1 ) );
        $role   = ( 'manager' === ( $entry['role'] ?? '' ) ) ? 'manager' : 'cashier';
        $active = ! isset( $entry['active'] ) || (bool) $entry['active'];
        $pin    = preg_replace( '/\D/', '', (string) ( $entry['pin'] ?? '' ) );

        if ( '' !== $pin && ! preg_match( '/^\d{4,6}$/', $pin ) ) {
            wp_send_json_error( array( 'message' => 'Le code PIN de « ' . $name . ' » doit contenir 4 à 6 chiffres.' ), 400 );
        }

        // Jamais de PIN en clair dans wp_options
        $wp_store[] = array(
            'id'     => $id,
            'name'   => $name,
            'role'   => $role,
            'active' => $active,
        );
        $node_item = array(
            'id'     => $id,
            'name'   => $name,
            'role'   => $role,
            'active' => $active,
        );
        if ( '' !== $pin ) {
            $node_item['pin'] = $pin;
        }
        $node_payload[] = $node_item;
    }

    if ( empty( $wp_store ) ) {
        wp_send_json_error( array( 'message' => 'Conservez au moins un Manager actif.' ), 400 );
    }

    update_option( 'pizza_hub_staff', $wp_store );
    $sync = pizza_hub_sync_staff_to_node( $node_payload );

    wp_send_json_success( array(
        'staff' => $wp_store,
        'sync'  => $sync,
    ) );
}

function pizza_hub_render_staff_tab( $ajax_nonce ) {
    $staff = pizza_hub_get_staff_list();
    ?>
    <div class="ph-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;">Équipe Caisse POS &amp; Codes PIN (4 chiffres)</h2>
                <p style="margin:0;color:#6B7280;font-size:13px;">
                    Les équipiers se connectent sur <code>pos.html</code> par code PIN. Les actions sensibles (remise manuelle, annulation ticket, clôture de caisse) exigent un PIN <strong>Manager</strong>. Compte par défaut : <strong>Manager — PIN <code>1234</code></strong>.
                </p>
            </div>
            <button type="button" onclick="phAddStaffRow()" class="ph-btn" style="background:#1A1A1A;color:#FFFFFF;">+ Ajouter un équipier</button>
        </div>

        <div id="ph-staff-banner" style="display:none;padding:12px 16px;border-radius:10px;font-weight:700;font-size:13px;margin-bottom:14px;"></div>

        <table class="ph-table" id="ph-staff-table">
            <thead>
                <tr>
                    <th>Nom de l'équipier</th>
                    <th>Rôle POS</th>
                    <th>Nouveau PIN (4 chiffres)</th>
                    <th>Actif</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody id="ph-staff-tbody">
                <?php foreach ( $staff as $s ) : ?>
                <tr data-id="<?php echo esc_attr( $s['id'] ); ?>">
                    <td><input type="text" class="ph-input ph-st-name" value="<?php echo esc_attr( $s['name'] ); ?>" style="max-width:220px;"></td>
                    <td>
                        <select class="ph-select ph-st-role" style="max-width:170px;">
                            <option value="cashier" <?php selected( $s['role'], 'cashier' ); ?>>Caissier (cashier)</option>
                            <option value="manager" <?php selected( $s['role'], 'manager' ); ?>>Manager (Droits étendus)</option>
                        </select>
                    </td>
                    <td><input type="password" inputmode="numeric" maxlength="6" class="ph-input ph-st-pin" placeholder="Laisser vide = inchangé" style="max-width:190px;"></td>
                    <td><input type="checkbox" class="ph-st-active" <?php checked( ! isset( $s['active'] ) || $s['active'] ); ?>></td>
                    <td><button type="button" onclick="this.closest('tr').remove()" class="ph-btn" style="background:#FEF2F2;color:#D62828;padding:6px 12px;font-size:12px;">Supprimer</button></td>
                </tr>
                <?php endforeach; ?>
            </tbody>
        </table>

        <div style="margin-top:16px;display:flex;justify-content:flex-end;">
            <button type="button" id="ph-staff-save-btn" onclick="phSaveStaff()" class="ph-btn" style="background:#D62828;color:#FFFFFF;">
                Enregistrer &amp; Synchroniser sur la Caisse POS
            </button>
        </div>
    </div>

    <script>
    (function() {
        const AJAX_URL = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
        const NONCE    = "<?php echo esc_js( $ajax_nonce ); ?>";

        function showStaffMsg(msg, ok) {
            const b = document.getElementById('ph-staff-banner');
            b.textContent = msg;
            b.style.display = 'block';
            b.style.background = ok ? '#ECFDF5' : '#FEF2F2';
            b.style.color = ok ? '#065F46' : '#991B1B';
            b.style.border = ok ? '1px solid #A7F3D0' : '1px solid #FECACA';
        }

        window.phAddStaffRow = function() {
            const tbody = document.getElementById('ph-staff-tbody');
            const tr = document.createElement('tr');
            tr.setAttribute('data-id', 'staff-' + Date.now());
            tr.innerHTML = ''
                + '<td><input type="text" class="ph-input ph-st-name" placeholder="Ex: Sarah" style="max-width:220px;"></td>'
                + '<td><select class="ph-select ph-st-role" style="max-width:170px;"><option value="cashier">Caissier (cashier)</option><option value="manager">Manager (Droits étendus)</option></select></td>'
                + '<td><input type="password" inputmode="numeric" maxlength="6" class="ph-input ph-st-pin" placeholder="PIN 4 chiffres (ex: 4589)" style="max-width:190px;"></td>'
                + '<td><input type="checkbox" class="ph-st-active" checked></td>'
                + '<td><button type="button" onclick="this.closest(\'tr\').remove()" class="ph-btn" style="background:#FEF2F2;color:#D62828;padding:6px 12px;font-size:12px;">Supprimer</button></td>';
            tbody.appendChild(tr);
        };

        window.phSaveStaff = function() {
            const rows = Array.from(document.querySelectorAll('#ph-staff-tbody tr'));
            const list = rows.map(tr => ({
                id: tr.getAttribute('data-id'),
                name: tr.querySelector('.ph-st-name').value.trim(),
                role: tr.querySelector('.ph-st-role').value,
                pin: tr.querySelector('.ph-st-pin').value.trim(),
                active: tr.querySelector('.ph-st-active').checked
            })).filter(x => x.name);

            const btn = document.getElementById('ph-staff-save-btn');
            btn.disabled = true;
            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({ action: 'pizza_hub_save_staff', nonce: NONCE, staff_json: JSON.stringify(list) })
            }).then(r => r.json()).then(res => {
                btn.disabled = false;
                if (res.success) {
                    document.querySelectorAll('.ph-st-pin').forEach(i => i.value = '');
                    showStaffMsg(res.data.sync?.ok ? '✓ Équipe enregistrée et codes PIN hashés synchronisés sur la Caisse POS.' : '✓ Enregistré WP (Synchro POS : ' + (res.data.sync?.error || 'hors ligne') + ')', true);
                } else {
                    showStaffMsg('Erreur : ' + (res.data?.message || 'Impossible d\'enregistrer.'), false);
                }
            }).catch(() => {
                btn.disabled = false;
                showStaffMsg('Erreur réseau.', false);
            });
        };
    })();
    </script>
    <?php
}
