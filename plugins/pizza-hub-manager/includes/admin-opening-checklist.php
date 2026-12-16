<?php
/**
 * Pizza Hub OS — Onglet WordPress Admin « Checklist Ouverture 360° & Studio Menu Papier A4 »
 * Génère un jeton d'appairage éphémère côté serveur (sans jamais exposer license_key dans le DOM)
 * pour ouvrir directement l'assistant interactif et le générateur de menus papier A4.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_render_opening_checklist_tab( $node_url, $hardware ) {
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = (string) ( $hardware['license_key'] ?? '' );
    $base_node   = rtrim( (string) $node_url, '/' );
    if ( '' === $base_node ) {
        $base_node = 'https://pizza.nodecore.dev';
    }

    $pair_code = '';
    if ( '' !== $license_key ) {
        $resp = wp_remote_post(
            $base_node . '/api/devices/pairing-code?tenant=' . rawurlencode( $tenant_id ),
            array(
                'headers'   => array(
                    'Content-Type'  => 'application/json',
                    'x-license-key' => $license_key,
                    'x-tenant-id'   => $tenant_id,
                ),
                'body'      => wp_json_encode( array( 'role' => 'pos', 'label' => 'WP Admin Checklist 360' ) ),
                'timeout'   => 4,
                'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
            )
        );
        if ( ! is_wp_error( $resp ) && 200 === (int) wp_remote_retrieve_response_code( $resp ) ) {
            $body = json_decode( wp_remote_retrieve_body( $resp ), true );
            if ( ! empty( $body['pairing_code'] ) ) {
                $pair_code = preg_replace( '/[^0-9]/', '', (string) $body['pairing_code'] );
            }
        }
    }

    $checklist_url = add_query_arg(
        array_filter( array(
            'tenant' => $tenant_id,
            'pair'   => $pair_code,
        ) ),
        $base_node . '/opening-checklist.html'
    );
    $menu_print_url = add_query_arg(
        array_filter( array(
            'tenant' => $tenant_id,
            'view'   => 'menu-print',
            'pair'   => $pair_code,
        ) ),
        $base_node . '/opening-checklist.html'
    );
    ?>
    <div class="ph-card" style="padding:28px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:20px;flex-wrap:wrap;">
            <div style="max-width:640px;">
                <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#F5F2EB;border:1px solid rgba(28,25,23,0.1);font-size:11px;font-weight:600;color:#57534E;margin-bottom:8px;">Accompagnement 360° Clé-en-Main</span>
                <h2 class="ph-card-title" style="font-size:22px;margin-bottom:8px;">Checklist Ouverture Restaurant 360° &amp; Studio Menu Papier A4</h2>
                <p style="font-size:13.5px;color:#57534E;line-height:1.6;margin:0;">
                    Retrouvez en un seul écran les <strong>6 pôles complets d'ouverture et d'exploitation</strong> de votre restaurant (Caisse NF525, Bornes, Bipeurs clients, Vidéoprotection IP + dossier préfecture, Réseau 4G anti-coupure, Alarme/Son, Identité Visuelle, Réseaux Sociaux, Maintenance PC &amp; Démarches obligatoires), ainsi que le <strong>Studio Menu Papier A4</strong> généré directement depuis votre catalogue WooCommerce.
                </p>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <a href="<?php echo esc_url( $checklist_url ); ?>" target="_blank" rel="noopener noreferrer" class="ph-btn" style="background:#1C1917;color:#FFFFFF;padding:11px 18px;font-weight:600;text-decoration:none;">
                    Ouvrir ma Checklist 360°
                </a>
                <a href="<?php echo esc_url( $menu_print_url ); ?>" target="_blank" rel="noopener noreferrer" class="ph-btn" style="background:#FFFFFF;color:#1C1917;border:1px solid rgba(28,25,23,0.18);padding:11px 18px;font-weight:600;text-decoration:none;">
                    🖨️ Studio Menu Papier A4
                </a>
            </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-top:22px;">
            <div style="padding:16px;border-radius:14px;background:#F7F7F8;border:1px solid rgba(28,25,23,0.08);">
                <strong style="display:block;font-size:13.5px;color:#1C1917;">🖥️ Caisse, Bornes &amp; Bipeurs</strong>
                <p style="font-size:12px;color:#57534E;margin:6px 0 0;line-height:1.5;">Attribution des palets bipeurs en caisse, appel 1-clic sur le KDS, TPE et bornes 27".</p>
            </div>
            <div style="padding:16px;border-radius:14px;background:#F7F7F8;border:1px solid rgba(28,25,23,0.08);">
                <strong style="display:block;font-size:13.5px;color:#1C1917;">🛡️ Vidéoprotection &amp; Réseau 4G</strong>
                <p style="font-size:12px;color:#57534E;margin:6px 0 0;line-height:1.5;">Caméras IP caisse/salle/cuisine, affichage préfectoral, bascule 4G automatique et alarme.</p>
            </div>
            <div style="padding:16px;border-radius:14px;background:#F7F7F8;border:1px solid rgba(28,25,23,0.08);">
                <strong style="display:block;font-size:13.5px;color:#1C1917;">🎨 Logo, Menus Papier &amp; Réseaux</strong>
                <p style="font-size:12px;color:#57534E;margin:6px 0 0;line-height:1.5;">Export PDF A4 vectoriel de votre carte, pack impression 500 menus, fiche Google 5★ &amp; lancement Instagram/TikTok.</p>
            </div>
            <div style="padding:16px;border-radius:14px;background:#F7F7F8;border:1px solid rgba(28,25,23,0.08);">
                <strong style="display:block;font-size:13.5px;color:#1C1917;">🔧 Informatique &amp; Administratif</strong>
                <p style="font-size:12px;color:#57534E;margin:6px 0 0;line-height:1.5;">Poste back-office, maintenance PC préventive, permis d'exploitation, formation HACCP 14h et DDPP.</p>
            </div>
        </div>
    </div>
    <?php
}
