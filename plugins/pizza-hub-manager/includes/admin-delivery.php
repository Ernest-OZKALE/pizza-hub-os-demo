<?php
/**
 * Pizza Hub OS v10.5 — Onglet « Livraison, Zones & Agrégateurs » dans WordPress Admin.
 * Permet au restaurateur et au revendeur de piloter :
 * 1. L'Écran Mobile Livreur (/driver.html) avec QR Code, lien copiable et gestion des courses.
 * 2. Les zones & frais de livraison dynamiques par code postal (/api/delivery/zones).
 * 3. La passerelle HubRise (Uber Eats, Deliveroo, Just Eat) (/api/integrations/hubrise/config).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_deliv_api_call( $method, $path, $body = null ) {
    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( (string) ( $hardware['tenant_id'] ?? 'default' ) ) ?: 'default';
    $license_key = sanitize_text_field( (string) ( $hardware['license_key'] ?? '' ) );
    if ( '' === $node_url || '' === $license_key ) {
        return array( 'ok' => false, 'error' => 'Configurez d\'abord votre clé de licence dans Réglages.' );
    }
    $sep  = strpos( $path, '?' ) !== false ? '&' : '?';
    $url  = $node_url . $path . $sep . 'tenant=' . rawurlencode( $tenant_id );
    $args = array(
        'method'    => strtoupper( $method ),
        'headers'   => array(
            'Content-Type'  => 'application/json',
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'timeout'   => 6,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    );
    if ( null !== $body ) {
        $args['body'] = wp_json_encode( $body );
    }
    $resp = wp_remote_request( $url, $args );
    if ( is_wp_error( $resp ) ) {
        return array( 'ok' => false, 'error' => $resp->get_error_message() );
    }
    $code = wp_remote_retrieve_response_code( $resp );
    $data = json_decode( wp_remote_retrieve_body( $resp ), true );
    return array( 'ok' => ( $code >= 200 && $code < 300 ), 'code' => $code, 'data' => is_array( $data ) ? $data : array() );
}

add_action( 'admin_post_pizza_hub_delivery_action', 'pizza_hub_handle_delivery_action' );
function pizza_hub_handle_delivery_action() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Accès refusé.' );
    }
    check_admin_referer( 'pizza_hub_delivery_nonce', 'ph_deliv_nonce' );
    $op   = sanitize_key( wp_unslash( $_POST['deliv_op'] ?? '' ) );
    $back = admin_url( 'admin.php?page=pizza-hub-os&tab=delivery' );

    if ( 'add_zone' === $op || 'delete_zone' === $op ) {
        $cur   = pizza_hub_deliv_api_call( 'GET', '/api/delivery/zones' );
        $zones = ( ! empty( $cur['ok'] ) && is_array( $cur['data']['zones'] ?? null ) ) ? $cur['data']['zones'] : array();

        if ( 'add_zone' === $op ) {
            $raw_pcs = sanitize_text_field( wp_unslash( $_POST['zone_postcodes'] ?? '' ) );
            $pcs     = array_values( array_filter( array_map( 'trim', preg_split( '/[,;\s]+/', $raw_pcs ) ) ) );
            if ( ! empty( $pcs ) ) {
                $zid   = 'zone_' . sanitize_key( implode( '_', array_slice( $pcs, 0, 2 ) ) ) . '_' . wp_rand( 10, 99 );
                $zones[] = array(
                    'id'             => $zid,
                    'label'          => sanitize_text_field( wp_unslash( $_POST['zone_label'] ?? ( 'Zone ' . $pcs[0] ) ) ),
                    'postcodes'      => $pcs,
                    'fee_eur'        => max( 0, (float) ( $_POST['zone_fee'] ?? 2.5 ) ),
                    'min_order_eur'  => max( 0, (float) ( $_POST['zone_min'] ?? 15 ) ),
                    'free_above_eur' => max( 0, (float) ( $_POST['zone_free_above'] ?? 35 ) ),
                    'eta_min'        => max( 10, absint( $_POST['zone_eta'] ?? 30 ) ),
                );
                pizza_hub_deliv_api_call( 'POST', '/api/delivery/zones', array( 'zones' => $zones ) );
            }
        } elseif ( 'delete_zone' === $op ) {
            $del_id = sanitize_text_field( wp_unslash( $_POST['zone_id'] ?? '' ) );
            $zones  = array_values( array_filter( $zones, function( $z ) use ( $del_id ) {
                return (string) ( $z['id'] ?? '' ) !== $del_id;
            } ) );
            pizza_hub_deliv_api_call( 'POST', '/api/delivery/zones', array( 'zones' => $zones ) );
        }
    } elseif ( 'save_hubrise' === $op ) {
        $payload = array(
            'enabled'     => ! empty( $_POST['hr_enabled'] ),
            'location_id' => sanitize_text_field( wp_unslash( $_POST['hr_location_id'] ?? '' ) ),
            'auto_accept' => ! empty( $_POST['hr_auto_accept'] ),
        );
        $secret = sanitize_text_field( wp_unslash( $_POST['hr_webhook_secret'] ?? '' ) );
        if ( '' !== $secret ) {
            $payload['webhook_secret'] = $secret;
        }
        pizza_hub_deliv_api_call( 'POST', '/api/integrations/hubrise/config', $payload );
    } elseif ( 'save_driver_pin' === $op ) {
        $pin = preg_replace( '/\D/', '', (string) wp_unslash( $_POST['driver_pin'] ?? '' ) );
        pizza_hub_deliv_api_call( 'POST', '/api/devices/driver-pin', array( 'pin' => $pin ) );
    } elseif ( 'revoke_drivers' === $op ) {
        pizza_hub_deliv_api_call( 'POST', '/api/devices/revoke', array( 'scope' => 'driver' ) );
    } elseif ( 'create_mission' === $op ) {
        $addr = sanitize_text_field( wp_unslash( $_POST['m_address'] ?? '' ) );
        if ( '' !== $addr ) {
            pizza_hub_deliv_api_call( 'POST', '/api/driver/missions', array(
                'order_id'       => sanitize_text_field( wp_unslash( $_POST['m_order_id'] ?? '' ) ) ?: ( 'CMD-' . wp_rand( 100, 999 ) ),
                'source_channel' => sanitize_key( wp_unslash( $_POST['m_channel'] ?? 'direct' ) ) ?: 'direct',
                'customer_name'  => sanitize_text_field( wp_unslash( $_POST['m_customer'] ?? 'Client' ) ),
                'customer_phone' => sanitize_text_field( wp_unslash( $_POST['m_phone'] ?? '' ) ),
                'address'        => $addr,
                'postcode'       => sanitize_text_field( wp_unslash( $_POST['m_postcode'] ?? '' ) ),
                'customer_note'  => sanitize_text_field( wp_unslash( $_POST['m_note'] ?? '' ) ),
                'total_ttc'      => max( 0, (float) ( $_POST['m_total'] ?? 0 ) ),
                'payment_status' => sanitize_key( wp_unslash( $_POST['m_payment'] ?? 'paid' ) ) ?: 'paid',
            ) );
        }
    }

    wp_safe_redirect( add_query_arg( 'saved', '1', $back ) );
    exit;
}

function pizza_hub_render_delivery_tab( $node_url = '' ) {
    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( $node_url ?: (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( (string) ( $hardware['tenant_id'] ?? 'default' ) ) ?: 'default';
    $driver_url  = $node_url ? ( $node_url . '/driver.html?tenant=' . rawurlencode( $tenant_id ) ) : '';
    $webhook_url = $node_url ? ( $node_url . '/api/integrations/hubrise/webhook?tenant=' . rawurlencode( $tenant_id ) ) : '';

    $zones_res    = pizza_hub_deliv_api_call( 'GET', '/api/delivery/zones' );
    $hubrise_res  = pizza_hub_deliv_api_call( 'GET', '/api/integrations/hubrise/config' );
    $missions_res = pizza_hub_deliv_api_call( 'GET', '/api/driver/missions?status=all' );
    $sec_res      = pizza_hub_deliv_api_call( 'GET', '/api/devices/security' );

    $zones    = ( ! empty( $zones_res['ok'] ) && is_array( $zones_res['data']['zones'] ?? null ) ) ? $zones_res['data']['zones'] : array();
    $hr       = ( ! empty( $hubrise_res['ok'] ) && is_array( $hubrise_res['data']['config'] ?? null ) ) ? $hubrise_res['data']['config'] : array();
    $missions = ( ! empty( $missions_res['ok'] ) && is_array( $missions_res['data']['missions'] ?? null ) ) ? $missions_res['data']['missions'] : array();
    $sec      = ( ! empty( $sec_res['ok'] ) && is_array( $sec_res['data'] ?? null ) ) ? $sec_res['data'] : array();

    $active_missions = array_values( array_filter( $missions, function( $m ) {
        return in_array( (string) ( $m['status'] ?? '' ), array( 'assigned', 'picked_up' ), true );
    } ) );
    ?>

    <?php if ( empty( $zones_res['ok'] ) && empty( $missions_res['ok'] ) ) : ?>
        <div class="ph-card" style="border-color:#FDE68A;background:#FFFBEB;color:#92400E;">
            <strong>Connexion requise :</strong> <?php echo esc_html( (string) ( $missions_res['error'] ?? 'Configurez votre clé de licence dans Réglages pour synchroniser la livraison.' ) ); ?>
        </div>
    <?php endif; ?>

    <!-- KPIs LIVRAISON -->
    <div class="ph-kpi-grid">
        <div class="ph-stat-card">
            <span class="ph-label">Zones configurées</span>
            <div class="ph-stat-num"><?php echo esc_html( (string) count( $zones ) ); ?></div>
        </div>
        <div class="ph-stat-card">
            <span class="ph-label">Courses en cours</span>
            <div class="ph-stat-num" style="color:#0F766E;"><?php echo esc_html( (string) count( $active_missions ) ); ?></div>
        </div>
        <div class="ph-stat-card">
            <span class="ph-label">Courses enregistrées</span>
            <div class="ph-stat-num"><?php echo esc_html( (string) count( $missions ) ); ?></div>
        </div>
        <div class="ph-stat-card">
            <span class="ph-label">Passerelle HubRise</span>
            <div class="ph-stat-num" style="font-size:18px;color:<?php echo ! empty( $hr['enabled'] ) ? '#065F46' : '#78716C'; ?>;">
                <?php echo ! empty( $hr['enabled'] ) ? 'Active' : 'Désactivée'; ?>
            </div>
        </div>
    </div>

    <!-- BLOC 1 : ÉCRAN MOBILE LIVREUR (/driver.html) -->
    <div class="ph-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:18px;flex-wrap:wrap;">
            <div style="flex:1;min-width:260px;">
                <h2 class="ph-card-title" style="margin-bottom:6px;">Écran Mobile Livreur</h2>
                <p style="font-size:13px;color:#57534E;line-height:1.5;margin:0 0 12px 0;">
                    Partagez ce lien ou ce QR code à vos livreurs (scooter, vélo ou voiture) : ils ouvrent leurs courses directement sur smartphone, lancent Waze ou Google Maps en un toucher, appellent le client et confirment la remise en main propre.
                </p>
                <?php if ( $driver_url ) : ?>
                    <div style="background:#F7F7F8;border:1px solid rgba(28,25,23,0.1);border-radius:10px;padding:9px 12px;font-family:monospace;font-size:12px;color:#1C1917;word-break:break-all;margin-bottom:12px;">
                        <?php echo esc_html( $driver_url ); ?>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <a href="<?php echo esc_url( $driver_url ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#0F766E;color:#FFFFFF;">
                            Ouvrir l'Écran Livreur
                        </a>
                        <button type="button" class="ph-btn ph-deliv-copy-btn" data-copy="<?php echo esc_url( $driver_url ); ?>" style="background:#F4F4F5;color:#1C1917;border-color:rgba(28,25,23,0.12);">
                            Copier le lien livreur
                        </button>
                    </div>
                <?php endif; ?>
            </div>
            <?php if ( $driver_url ) : ?>
                <div style="text-align:center;flex-shrink:0;">
                    <div id="ph-driver-qr" data-url="<?php echo esc_url( $driver_url ); ?>" style="width:104px;height:104px;padding:6px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.12);border-radius:12px;display:flex;align-items:center;justify-content:center;margin:0 auto;"></div>
                    <div style="font-size:11px;color:#78716C;margin-top:6px;">Scanner sur mobile</div>
                </div>
            <?php endif; ?>
        </div>

        <!-- CODE PIN LIVREUR DÉDIÉ (ZÉRO EXPOSITION DE LA CLÉ LICENCE MAÎTRE) -->
        <div style="margin-top:16px;padding-top:16px;border-top:1px solid rgba(28,25,23,0.08);display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:14px;">
            <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;flex:1;min-width:260px;">
                <input type="hidden" name="action" value="pizza_hub_delivery_action" />
                <input type="hidden" name="deliv_op" value="save_driver_pin" />
                <?php wp_nonce_field( 'pizza_hub_delivery_nonce', 'ph_deliv_nonce' ); ?>
                <div>
                    <label class="ph-label">
                        Code PIN Livreur dédié (4 à 6 chiffres) —
                        <strong style="color:<?php echo ! empty( $sec['has_driver_pin'] ) ? '#065F46' : '#92400E'; ?>;">
                            <?php echo ! empty( $sec['has_driver_pin'] ) ? 'Configuré' : 'Non défini'; ?>
                        </strong>
                    </label>
                    <input class="ph-input" type="password" inputmode="numeric" pattern="[0-9]{4,6}" name="driver_pin" placeholder="Ex: 4829" autocomplete="new-password" style="max-width:220px;font-family:monospace;" />
                </div>
                <button type="submit" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">Enregistrer le PIN Livreur</button>
            </form>
            <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" onsubmit="return confirm('Déconnecter immédiatement tous les smartphones livreurs ?');">
                <input type="hidden" name="action" value="pizza_hub_delivery_action" />
                <input type="hidden" name="deliv_op" value="revoke_drivers" />
                <?php wp_nonce_field( 'pizza_hub_delivery_nonce', 'ph_deliv_nonce' ); ?>
                <button type="submit" class="ph-btn" style="background:#FEF2F2;color:#991B1B;border-color:#FECACA;">Déconnecter les livreurs</button>
            </form>
        </div>
        <p style="font-size:12px;color:#78716C;margin:8px 0 0 0;">
            Ce code donne accès uniquement aux courses livreur (jamais à la caisse POS, au TPE, aux stocks ni à la clôture de caisse). Vous pouvez aussi générer un QR code temporaire 10 min dans <em>Applications &amp; Écrans</em>.
        </p>
    </div>

    <!-- BLOC 2 : ZONES & FRAIS DE LIVRAISON PAR CODE POSTAL -->
    <div class="ph-card">
        <h2 class="ph-card-title">Zones &amp; Frais de livraison (par code postal)</h2>
        <p style="font-size:13px;color:#57534E;margin:0 0 14px 0;">
            Définissez vos codes postaux desservis, le montant minimum de commande, les frais de livraison et le seuil de gratuité. Le panier client calcule automatiquement les frais exacts.
        </p>

        <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;align-items:end;margin-bottom:18px;padding-bottom:16px;border-bottom:1px solid rgba(28,25,23,0.08);">
            <input type="hidden" name="action" value="pizza_hub_delivery_action" />
            <input type="hidden" name="deliv_op" value="add_zone" />
            <?php wp_nonce_field( 'pizza_hub_delivery_nonce', 'ph_deliv_nonce' ); ?>
            <div><label class="ph-label">Codes postaux *</label><input class="ph-input" type="text" name="zone_postcodes" required placeholder="75011, 75012 ou 931*" /></div>
            <div><label class="ph-label">Quartier / Ville</label><input class="ph-input" type="text" name="zone_label" placeholder="Paris 11e" /></div>
            <div><label class="ph-label">Frais (€)</label><input class="ph-input" type="number" step="0.5" min="0" name="zone_fee" value="2.50" /></div>
            <div><label class="ph-label">Minimum (€)</label><input class="ph-input" type="number" step="1" min="0" name="zone_min" value="15" /></div>
            <div><label class="ph-label">Offerte dès (€)</label><input class="ph-input" type="number" step="1" min="0" name="zone_free_above" value="35" /></div>
            <div><label class="ph-label">Délai (min)</label><input class="ph-input" type="number" step="5" min="10" name="zone_eta" value="30" /></div>
            <div><button type="submit" class="ph-btn" style="background:#1C1917;color:#FFFFFF;width:100%;">Ajouter zone</button></div>
        </form>

        <?php if ( empty( $zones ) ) : ?>
            <p style="font-size:13px;color:#78716C;margin:0;">Aucune zone enregistrée pour le moment. Ajoutez votre premier code postal ci-dessus.</p>
        <?php else : ?>
            <table class="ph-table">
                <thead>
                    <tr>
                        <th>Codes postaux</th>
                        <th>Secteur</th>
                        <th>Frais</th>
                        <th>Minimum</th>
                        <th>Offerte dès</th>
                        <th>Délai</th>
                        <th style="text-align:right;">Action</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ( $zones as $z ) :
                        $pcs_list = is_array( $z['postcodes'] ?? null ) ? implode( ', ', $z['postcodes'] ) : (string) ( $z['postcode'] ?? '' );
                        ?>
                        <tr>
                            <td><code style="font-weight:600;"><?php echo esc_html( $pcs_list ); ?></code></td>
                            <td><?php echo esc_html( (string) ( $z['label'] ?? '' ) ); ?></td>
                            <td><?php echo esc_html( number_format( (float) ( $z['fee_eur'] ?? 0 ), 2, ',', ' ' ) ); ?> &euro;</td>
                            <td><?php echo esc_html( number_format( (float) ( $z['min_order_eur'] ?? 0 ), 2, ',', ' ' ) ); ?> &euro;</td>
                            <td><?php echo (float) ( $z['free_above_eur'] ?? 0 ) > 0 ? esc_html( number_format( (float) $z['free_above_eur'], 2, ',', ' ' ) ) . ' &euro;' : '—'; ?></td>
                            <td><?php echo esc_html( (string) ( $z['eta_min'] ?? 30 ) ); ?> min</td>
                            <td style="text-align:right;">
                                <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:inline;">
                                    <input type="hidden" name="action" value="pizza_hub_delivery_action" />
                                    <input type="hidden" name="deliv_op" value="delete_zone" />
                                    <input type="hidden" name="zone_id" value="<?php echo esc_attr( (string) ( $z['id'] ?? '' ) ); ?>" />
                                    <?php wp_nonce_field( 'pizza_hub_delivery_nonce', 'ph_deliv_nonce' ); ?>
                                    <button type="submit" class="ph-btn" style="background:#FEF2F2;color:#991B1B;border-color:#FECACA;padding:5px 10px;font-size:12px;">Retirer</button>
                                </form>
                            </td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        <?php endif; ?>
    </div>

    <!-- BLOC 3 : CRÉER / SUIVRE LES COURSES LIVREUR -->
    <div class="ph-card">
        <h2 class="ph-card-title">Courses livreur en direct</h2>
        <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;align-items:end;margin-bottom:18px;padding-bottom:16px;border-bottom:1px solid rgba(28,25,23,0.08);">
            <input type="hidden" name="action" value="pizza_hub_delivery_action" />
            <input type="hidden" name="deliv_op" value="create_mission" />
            <?php wp_nonce_field( 'pizza_hub_delivery_nonce', 'ph_deliv_nonce' ); ?>
            <div><label class="ph-label">Client *</label><input class="ph-input" type="text" name="m_customer" required placeholder="Karim B." /></div>
            <div><label class="ph-label">Téléphone</label><input class="ph-input" type="text" name="m_phone" placeholder="06 12 34 56 78" /></div>
            <div><label class="ph-label">Adresse complète *</label><input class="ph-input" type="text" name="m_address" required placeholder="14 rue Oberkampf, Paris" /></div>
            <div><label class="ph-label">Code postal</label><input class="ph-input" type="text" name="m_postcode" placeholder="75011" /></div>
            <div><label class="ph-label">Montant TTC (€)</label><input class="ph-input" type="number" step="0.5" min="0" name="m_total" value="24.50" /></div>
            <div>
                <label class="ph-label">Paiement</label>
                <select class="ph-select" name="m_payment">
                    <option value="paid">Déjà payé en ligne</option>
                    <option value="cod">À encaisser à la porte</option>
                </select>
            </div>
            <div><button type="submit" class="ph-btn" style="background:#0F766E;color:#FFFFFF;width:100%;">Envoyer au livreur</button></div>
        </form>

        <?php if ( empty( $missions ) ) : ?>
            <p style="font-size:13px;color:#78716C;margin:0;">Aucune course créée. Les livraisons issues du site ou de HubRise apparaîtront ici automatiquement.</p>
        <?php else : ?>
            <table class="ph-table">
                <thead>
                    <tr>
                        <th>Commande</th>
                        <th>Client</th>
                        <th>Adresse</th>
                        <th>Montant</th>
                        <th>Canal</th>
                        <th>Statut</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ( array_slice( $missions, 0, 20 ) as $m ) :
                        $st = (string) ( $m['status'] ?? 'assigned' );
                        $st_map = array(
                            'assigned'  => array( 'Assignée', '#FEF3C7', '#92400E' ),
                            'picked_up' => array( 'En route', '#DBEAFE', '#1E40AF' ),
                            'delivered' => array( 'Livrée', '#ECFDF5', '#065F46' ),
                            'failed'    => array( 'Incident', '#FEF2F2', '#991B1B' ),
                        );
                        $badge = $st_map[ $st ] ?? array( $st, '#F4F4F5', '#44403C' );
                        ?>
                        <tr>
                            <td><code><?php echo esc_html( (string) ( $m['order_id'] ?? $m['id'] ?? '' ) ); ?></code></td>
                            <td>
                                <strong><?php echo esc_html( (string) ( $m['customer_name'] ?? '' ) ); ?></strong>
                                <?php if ( ! empty( $m['customer_phone'] ) ) : ?>
                                    <div style="font-size:11.5px;color:#78716C;"><?php echo esc_html( (string) $m['customer_phone'] ); ?></div>
                                <?php endif; ?>
                            </td>
                            <td><?php echo esc_html( (string) ( $m['address'] ?? '' ) ); ?> <?php echo esc_html( (string) ( $m['postcode'] ?? '' ) ); ?></td>
                            <td><?php echo esc_html( number_format( (float) ( $m['total_ttc'] ?? 0 ), 2, ',', ' ' ) ); ?> &euro;</td>
                            <td><?php echo esc_html( (string) ( $m['source_channel'] ?? 'direct' ) ); ?></td>
                            <td>
                                <span style="display:inline-block;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:500;background:<?php echo esc_attr( $badge[1] ); ?>;color:<?php echo esc_attr( $badge[2] ); ?>;">
                                    <?php echo esc_html( $badge[0] ); ?>
                                </span>
                            </td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        <?php endif; ?>
    </div>

    <!-- BLOC 4 : PASSERELLE HUBRISE (UBER EATS / DELIVEROO / JUST EAT) -->
    <div class="ph-card">
        <h2 class="ph-card-title">Passerelle Agrégateurs HubRise (Uber Eats, Deliveroo, Just Eat)</h2>
        <p style="font-size:13px;color:#57534E;margin:0 0 14px 0;">
            Reliez votre compte HubRise pour recevoir automatiquement vos commandes Uber Eats, Deliveroo et Just Eat sur l'écran cuisine KDS et dans l'écran mobile livreur, avec vérification de signature cryptographique HMAC-SHA256.
        </p>

        <?php if ( $webhook_url ) : ?>
            <div class="ph-form-row">
                <label class="ph-label">URL Webhook à renseigner dans HubRise</label>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                    <input type="text" readonly class="ph-input" style="font-family:monospace;font-size:12px;" value="<?php echo esc_attr( $webhook_url ); ?>" />
                    <button type="button" class="ph-btn ph-deliv-copy-btn" data-copy="<?php echo esc_url( $webhook_url ); ?>" style="background:#F4F4F5;color:#1C1917;border-color:rgba(28,25,23,0.12);">
                        Copier l'URL Webhook
                    </button>
                </div>
            </div>
        <?php endif; ?>

        <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;align-items:end;">
            <input type="hidden" name="action" value="pizza_hub_delivery_action" />
            <input type="hidden" name="deliv_op" value="save_hubrise" />
            <?php wp_nonce_field( 'pizza_hub_delivery_nonce', 'ph_deliv_nonce' ); ?>
            <div>
                <label class="ph-label">HubRise Location ID</label>
                <input class="ph-input" type="text" name="hr_location_id" value="<?php echo esc_attr( (string) ( $hr['location_id'] ?? '' ) ); ?>" placeholder="ex: 3x8k2-0" />
            </div>
            <div>
                <label class="ph-label">Secret Webhook HMAC <?php echo ! empty( $hr['has_secret'] ) ? '(déjà configuré)' : ''; ?></label>
                <input class="ph-input" type="password" name="hr_webhook_secret" placeholder="<?php echo ! empty( $hr['has_secret'] ) ? '•••••••• (laisser vide pour conserver)' : 'Collez votre secret HubRise'; ?>" autocomplete="new-password" />
            </div>
            <div>
                <label style="font-size:12.5px;display:flex;align-items:center;gap:7px;margin-bottom:8px;font-weight:500;">
                    <input type="checkbox" name="hr_auto_accept" value="1" <?php checked( ! isset( $hr['auto_accept'] ) || ! empty( $hr['auto_accept'] ) ); ?> />
                    Acceptation automatique KDS
                </label>
                <label style="font-size:12.5px;display:flex;align-items:center;gap:7px;margin-bottom:8px;font-weight:500;">
                    <input type="checkbox" name="hr_enabled" value="1" <?php checked( ! empty( $hr['enabled'] ) ); ?> />
                    Activer la réception HubRise
                </label>
                <button type="submit" class="ph-btn" style="background:#1C1917;color:#FFFFFF;width:100%;">Enregistrer HubRise</button>
            </div>
        </form>
    </div>

    <script>
        (function() {
            function drawDriverQr() {
                var el = document.getElementById('ph-driver-qr');
                if (!el || el.dataset.done || typeof QRCode === 'undefined') return;
                el.innerHTML = '';
                new QRCode(el, {
                    text: el.dataset.url || '',
                    width: 92,
                    height: 92,
                    colorDark: '#1C1917',
                    colorLight: '#FFFFFF',
                    correctLevel: QRCode.CorrectLevel.M
                });
                el.dataset.done = '1';
            }
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', drawDriverQr);
            else drawDriverQr();
            window.addEventListener('load', drawDriverQr);

            document.querySelectorAll('.ph-deliv-copy-btn').forEach(function(btn) {
                btn.addEventListener('click', function() {
                    var val = btn.dataset.copy || '';
                    var orig = btn.textContent;
                    var ok = function() {
                        btn.textContent = 'Copié';
                        setTimeout(function() { btn.textContent = orig; }, 1600);
                    };
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(val).then(ok).catch(ok);
                    } else {
                        ok();
                    }
                });
            });
        })();
    </script>
    <?php
}
