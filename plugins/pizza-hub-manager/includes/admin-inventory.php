<?php
/**
 * Pizza Hub OS v10.4 — Onglet « Stocks Ingrédients & Coût des plats » dans WordPress Admin.
 * Permet au restaurateur de suivre ses matières premières, seuils d'alerte, auto-Ruptures de stock et marges brutes par plat.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_inv_api_call( $method, $path, $body = null ) {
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

add_action( 'admin_post_pizza_hub_inv_action', 'pizza_hub_handle_inv_action' );
function pizza_hub_handle_inv_action() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Accès refusé.' );
    }
    check_admin_referer( 'pizza_hub_inv_nonce', 'ph_inv_nonce' );
    $op   = sanitize_key( wp_unslash( $_POST['inv_op'] ?? '' ) );
    $back = admin_url( 'admin.php?page=pizza-hub-os&tab=inventory' );

    if ( 'save_ingredient' === $op ) {
        pizza_hub_inv_api_call( 'POST', '/api/inventory/ingredients', array(
            'name'          => sanitize_text_field( wp_unslash( $_POST['ing_name'] ?? '' ) ),
            'unit'          => sanitize_key( wp_unslash( $_POST['ing_unit'] ?? 'g' ) ),
            'stock_qty'     => (float) ( $_POST['ing_stock'] ?? 0 ),
            'min_threshold' => (float) ( $_POST['ing_min'] ?? 0 ),
            'unit_cost_ht'  => (float) ( $_POST['ing_cost'] ?? 0 ),
            'auto_mode86'   => ! empty( $_POST['ing_auto86'] ),
        ) );
    } elseif ( 'adjust' === $op ) {
        $id    = sanitize_text_field( wp_unslash( $_POST['ing_id'] ?? '' ) );
        $delta = (float) ( $_POST['delta_qty'] ?? 0 );
        if ( '' !== $id && 0.0 !== $delta ) {
            pizza_hub_inv_api_call( 'POST', '/api/inventory/ingredients/' . rawurlencode( $id ) . '/adjust', array(
                'delta_qty' => $delta,
                'reason'    => $delta > 0 ? 'restock_wp' : 'waste_wp',
            ) );
        }
    } elseif ( 'delete_ingredient' === $op ) {
        $id = sanitize_text_field( wp_unslash( $_POST['ing_id'] ?? '' ) );
        if ( '' !== $id ) {
            pizza_hub_inv_api_call( 'DELETE', '/api/inventory/ingredients/' . rawurlencode( $id ) );
        }
    } elseif ( 'save_recipe' === $op ) {
        $pid   = sanitize_text_field( wp_unslash( $_POST['rec_pid'] ?? '' ) );
        $pname = sanitize_text_field( wp_unslash( $_POST['rec_pname'] ?? '' ) );
        $price = (float) ( $_POST['rec_price_ht'] ?? 0 );
        $ingId = sanitize_text_field( wp_unslash( $_POST['rec_ing_id'] ?? '' ) );
        $qty   = (float) ( $_POST['rec_qty'] ?? 0 );
        if ( '' !== $pid && '' !== $ingId && $qty > 0 ) {
            pizza_hub_inv_api_call( 'POST', '/api/inventory/recipes', array(
                'product_id'    => $pid,
                'product_name'  => $pname ?: $pid,
                'sell_price_ht' => $price,
                'lines'         => array(
                    array( 'ingredient_id' => $ingId, 'qty_per_unit' => $qty ),
                ),
            ) );
        }
    }

    wp_safe_redirect( add_query_arg( 'saved', '1', $back ) );
    exit;
}

function pizza_hub_render_inventory_tab() {
    $res  = pizza_hub_inv_api_call( 'GET', '/api/inventory/overview' );
    $data = ! empty( $res['ok'] ) ? $res['data'] : array();
    $kpis = $data['kpis'] ?? array( 'total_ingredients' => 0, 'low_stock_count' => 0, 'out_of_stock_count' => 0, 'avg_food_cost_pct' => 0 );
    $ings = is_array( $data['ingredients'] ?? null ) ? $data['ingredients'] : array();
    $prods = is_array( $data['products'] ?? null ) ? $data['products'] : array();
    ?>
    <?php if ( empty( $res['ok'] ) ) : ?>
        <div class="ph-card" style="border-color:#FDE68A;background:#FFFBEB;color:#92400E;">
            <strong>Connexion requise :</strong> <?php echo esc_html( (string) ( $res['error'] ?? 'Impossible de charger les stocks depuis le serveur temps réel.' ) ); ?>
        </div>
    <?php endif; ?>

    <div class="ph-kpi-grid">
        <div class="ph-stat-card">
            <span class="ph-label">Ingrédients suivis</span>
            <div class="ph-stat-num"><?php echo esc_html( (string) ( $kpis['total_ingredients'] ?? 0 ) ); ?></div>
        </div>
        <div class="ph-stat-card">
            <span class="ph-label">Alertes seuil bas</span>
            <div class="ph-stat-num" style="color:#B45309;"><?php echo esc_html( (string) ( $kpis['low_stock_count'] ?? 0 ) ); ?></div>
        </div>
        <div class="ph-stat-card">
            <span class="ph-label">Ruptures (stock 0)</span>
            <div class="ph-stat-num" style="color:#B91C1C;"><?php echo esc_html( (string) ( $kpis['out_of_stock_count'] ?? 0 ) ); ?></div>
        </div>
        <div class="ph-stat-card">
            <span class="ph-label">Coût des plats moyen</span>
            <div class="ph-stat-num"><?php echo esc_html( number_format( (float) ( $kpis['avg_food_cost_pct'] ?? 0 ), 1, ',', ' ' ) ); ?> %</div>
        </div>
    </div>

    <div class="ph-card">
        <h2 class="ph-card-title">Ajouter un ingrédient ou matière première</h2>
        <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;align-items:end;">
            <input type="hidden" name="action" value="pizza_hub_inv_action" />
            <input type="hidden" name="inv_op" value="save_ingredient" />
            <?php wp_nonce_field( 'pizza_hub_inv_nonce', 'ph_inv_nonce' ); ?>
            <div><label class="ph-label">Nom *</label><input class="ph-input" type="text" name="ing_name" required placeholder="Mozzarella Fior di Latte" /></div>
            <div><label class="ph-label">Unité</label><select class="ph-select" name="ing_unit"><option value="g">g</option><option value="kg">kg</option><option value="ml">ml</option><option value="L">L</option><option value="unit">pièce</option></select></div>
            <div><label class="ph-label">Stock actuel</label><input class="ph-input" type="number" step="0.01" min="0" name="ing_stock" value="1000" /></div>
            <div><label class="ph-label">Seuil alerte</label><input class="ph-input" type="number" step="0.01" min="0" name="ing_min" value="250" /></div>
            <div><label class="ph-label">Coût unitaire HT (€)</label><input class="ph-input" type="number" step="0.0001" min="0" name="ing_cost" value="0.009" /></div>
            <div>
                <label style="font-size:12px;display:flex;align-items:center;gap:6px;margin-bottom:8px;">
                    <input type="checkbox" name="ing_auto86" value="1" checked /> Auto Ruptures de stock
                </label>
                <button type="submit" class="ph-btn" style="background:#1C1917;color:#FFFFFF;width:100%;">Ajouter</button>
            </div>
        </form>
    </div>

    <div class="ph-card">
        <h2 class="ph-card-title">État des stocks en direct</h2>
        <?php if ( empty( $ings ) ) : ?>
            <p style="font-size:13px;color:#57534E;margin:0;">Aucun ingrédient enregistré. Ajoutez vos principales matières premières ci-dessus.</p>
        <?php else : ?>
            <table class="ph-table">
                <thead>
                    <tr>
                        <th>Ingrédient</th>
                        <th>Stock</th>
                        <th>Seuil alerte</th>
                        <th>Coût / unité HT</th>
                        <th>Statut</th>
                        <th style="text-align:right;">Ajustement rapide</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ( $ings as $ing ) : ?>
                        <?php
                        $st_txt = ! empty( $ing['is_out'] ) ? 'Épuisé' : ( ! empty( $ing['is_low'] ) ? 'Seuil bas' : 'OK' );
                        $st_bg  = ! empty( $ing['is_out'] ) ? '#FEF2F2' : ( ! empty( $ing['is_low'] ) ? '#FFFBEB' : '#ECFDF5' );
                        $st_col = ! empty( $ing['is_out'] ) ? '#991B1B' : ( ! empty( $ing['is_low'] ) ? '#92400E' : '#065F46' );
                        ?>
                        <tr>
                            <td><strong><?php echo esc_html( (string) $ing['name'] ); ?></strong></td>
                            <td style="font-variant-numeric:tabular-nums;"><?php echo esc_html( (string) $ing['stock_qty'] . ' ' . $ing['unit'] ); ?></td>
                            <td style="font-variant-numeric:tabular-nums;"><?php echo esc_html( (string) $ing['min_threshold'] . ' ' . $ing['unit'] ); ?></td>
                            <td style="font-variant-numeric:tabular-nums;"><?php echo esc_html( number_format( (float) $ing['unit_cost_ht'], 4, ',', ' ' ) ); ?> €</td>
                            <td><span style="padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:500;background:<?php echo esc_attr( $st_bg ); ?>;color:<?php echo esc_attr( $st_col ); ?>;"><?php echo esc_html( $st_txt ); ?></span></td>
                            <td style="text-align:right;white-space:nowrap;">
                                <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:inline-flex;gap:6px;margin:0;">
                                    <input type="hidden" name="action" value="pizza_hub_inv_action" />
                                    <input type="hidden" name="inv_op" value="adjust" />
                                    <input type="hidden" name="ing_id" value="<?php echo esc_attr( (string) $ing['id'] ); ?>" />
                                    <?php wp_nonce_field( 'pizza_hub_inv_nonce', 'ph_inv_nonce' ); ?>
                                    <button type="submit" name="delta_qty" value="100" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.16);padding:5px 10px;font-size:12px;">+100</button>
                                    <button type="submit" name="delta_qty" value="-50" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.16);padding:5px 10px;font-size:12px;">-50</button>
                                </form>
                            </td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        <?php endif; ?>
    </div>

    <div class="ph-card">
        <h2 class="ph-card-title">Coût des plats et marges brutes par plat</h2>
        <?php if ( ! empty( $ings ) ) : ?>
            <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end;margin-bottom:18px;padding-bottom:16px;border-bottom:1px solid rgba(28,25,23,0.09);">
                <input type="hidden" name="action" value="pizza_hub_inv_action" />
                <input type="hidden" name="inv_op" value="save_recipe" />
                <?php wp_nonce_field( 'pizza_hub_inv_nonce', 'ph_inv_nonce' ); ?>
                <div><label class="ph-label">ID Produit WC *</label><input class="ph-input" type="text" name="rec_pid" required placeholder="Ex: 42" /></div>
                <div><label class="ph-label">Nom du plat *</label><input class="ph-input" type="text" name="rec_pname" required placeholder="Pizza Margherita" /></div>
                <div><label class="ph-label">Prix vente HT (€)</label><input class="ph-input" type="number" step="0.01" min="0" name="rec_price_ht" value="10.90" /></div>
                <div>
                    <label class="ph-label">Ingrédient clé</label>
                    <select class="ph-select" name="rec_ing_id">
                        <?php foreach ( $ings as $ing ) : ?>
                            <option value="<?php echo esc_attr( (string) $ing['id'] ); ?>"><?php echo esc_html( (string) $ing['name'] . ' (' . $ing['unit'] . ')' ); ?></option>
                        <?php endforeach; ?>
                    </select>
                </div>
                <div><label class="ph-label">Grammage / plat</label><input class="ph-input" type="number" step="0.1" min="0.1" name="rec_qty" value="100" /></div>
                <button type="submit" class="ph-btn" style="background:#B91C1C;color:#FFFFFF;">Associer</button>
            </form>
        <?php endif; ?>

        <?php if ( empty( $prods ) ) : ?>
            <p style="font-size:13px;color:#57534E;margin:0;">Associez un produit à ses ingrédients pour calculer automatiquement le coût matière et la marge brute.</p>
        <?php else : ?>
            <table class="ph-table">
                <thead>
                    <tr>
                        <th>Plat</th>
                        <th>Prix vente HT</th>
                        <th>Coût matière HT</th>
                        <th>Marge brute</th>
                        <th>Coût des plats %</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ( $prods as $p ) : ?>
                        <tr>
                            <td><strong><?php echo esc_html( (string) $p['product_name'] ); ?></strong></td>
                            <td style="font-variant-numeric:tabular-nums;"><?php echo esc_html( number_format( (float) $p['sell_price_ht'], 2, ',', ' ' ) ); ?> €</td>
                            <td style="font-variant-numeric:tabular-nums;"><?php echo esc_html( number_format( (float) $p['food_cost_ht'], 2, ',', ' ' ) ); ?> €</td>
                            <td style="font-variant-numeric:tabular-nums;color:#065F46;font-weight:600;"><?php echo esc_html( number_format( (float) $p['gross_margin_ht'], 2, ',', ' ' ) ); ?> €</td>
                            <td style="font-variant-numeric:tabular-nums;"><?php echo esc_html( number_format( (float) $p['food_cost_pct'], 1, ',', ' ' ) ); ?> %</td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        <?php endif; ?>
    </div>
    <?php
}
