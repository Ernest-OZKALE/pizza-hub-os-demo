<?php
/**
 * Pizza Hub OS — Carte Fidélité Digitale Client (Mon Compte WooCommerce + Shortcode [pizza_hub_loyalty_card])
 *
 * Affiche au client connecté sur le site du restaurant :
 * - Son solde de points fidélité en direct et la progression vers sa prochaine récompense,
 * - Son Code court personnel à 4 chiffres (à saisir sur la borne tactile en salle),
 * - Son QR Code personnel (à présenter au comptoir ou sur mobile).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Récupère le solde et le code membre 4 chiffres depuis le serveur Node.js pour un identifiant (téléphone ou email).
 */
function pizza_hub_fetch_customer_loyalty_card_data( $identifier ) {
    $identifier = trim( (string) $identifier );
    if ( '' === $identifier ) {
        return null;
    }

    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( (string) ( $hardware['tenant_id'] ?? 'default' ) ) ?: 'default';
    $license_key = sanitize_text_field( (string) ( $hardware['license_key'] ?? '' ) );

    if ( '' === $node_url ) {
        return null;
    }

    $res = wp_remote_get( $node_url . '/api/loyalty/' . rawurlencode( $identifier ) . '?tenant=' . rawurlencode( $tenant_id ), array(
        'headers'   => array(
            'Accept'        => 'application/json',
            'x-tenant-id'   => $tenant_id,
            'x-license-key' => $license_key,
        ),
        'timeout'   => 4,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    ) );

    if ( is_wp_error( $res ) || 200 !== (int) wp_remote_retrieve_response_code( $res ) ) {
        return null;
    }

    $json = json_decode( wp_remote_retrieve_body( $res ), true );
    return is_array( $json ) ? $json : null;
}

/**
 * Rendu HTML de la Carte Fidélité Digitale (Apple Craft, sobre et lisible sur mobile et desktop).
 */
function pizza_hub_render_digital_loyalty_card_html( $user_id = 0 ) {
    $cc  = function_exists( 'pizza_hub_get_modular_config' ) ? pizza_hub_get_modular_config() : array();
    $mod = is_array( $cc['modules'] ?? null ) ? $cc['modules'] : array();
    if ( isset( $mod['webEnableLoyalty'] ) && empty( $mod['webEnableLoyalty'] ) ) {
        return '';
    }

    $loy_cfg = function_exists( 'pizza_hub_get_loyalty_config' ) ? pizza_hub_get_loyalty_config() : array( 'enabled' => 1 );
    if ( empty( $loy_cfg['enabled'] ) ) {
        return '';
    }

    if ( ! $user_id ) {
        $user_id = get_current_user_id();
    }
    if ( ! $user_id ) {
        return '';
    }

    $user       = get_userdata( $user_id );
    $phone      = trim( (string) get_user_meta( $user_id, 'billing_phone', true ) );
    $email      = $user ? trim( (string) $user->user_email ) : '';
    $identifier = '' !== $phone ? $phone : $email;
    if ( '' === $identifier ) {
        return '';
    }

    $data = pizza_hub_fetch_customer_loyalty_card_data( $identifier );
    if ( ! is_array( $data ) || empty( $data['enabled'] ) ) {
        return '';
    }

    $branding    = function_exists( 'pizza_hub_get_branding' ) ? pizza_hub_get_branding() : array();
    $brand_name  = ! empty( $branding['brand_name'] ) ? (string) $branding['brand_name'] : get_bloginfo( 'name' );
    $accent      = ! empty( $branding['primary_color'] ) ? (string) $branding['primary_color'] : '#D62828';
    $points      = (int) ( $data['points'] ?? 0 );
    $threshold   = max( 1, (int) ( $data['reward_threshold'] ?? 100 ) );
    $missing     = max( 0, (int) ( $data['points_missing'] ?? ( $threshold - $points ) ) );
    $reward_val  = (float) ( $data['reward_value_eur'] ?? 5 );
    $member_code = preg_replace( '/[^A-Z0-9]/i', '', (string) ( $data['member_code'] ?? '' ) );
    $code_spaced = implode( ' ', str_split( $member_code ?: '0000' ) );
    $pct         = min( 100, (int) round( ( $points / $threshold ) * 100 ) );
    $qr_payload  = home_url( '/commander/?loyalty_code=' . rawurlencode( $member_code ) );
    $qr_img      = 'https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=5&data=' . rawurlencode( $qr_payload );

    ob_start();
    ?>
    <section class="ph-digital-loyalty-card" style="background:#FFFFFF;border:1px solid rgba(20,20,22,0.1);border-radius:20px;padding:24px;margin:0 0 24px;box-shadow:0 10px 30px rgba(20,20,22,0.06);font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:#141416;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:20px;flex-wrap:wrap;">
            <div style="flex:1;min-width:240px;">
                <div style="font-size:12px;font-weight:700;color:#52525B;margin-bottom:4px;"><?php echo esc_html( $brand_name ); ?> — Carte Fidélité Digitale</div>
                <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;">
                    <span style="font-size:36px;font-weight:800;letter-spacing:-0.03em;color:#141416;font-variant-numeric:tabular-nums;"><?php echo esc_html( (string) $points ); ?> pts</span>
                    <?php if ( ! empty( $data['can_redeem'] ) ) : ?>
                        <span style="font-size:13px;font-weight:700;color:#15803D;background:#DCFCE7;padding:4px 10px;border-radius:8px;">
                            Récompense disponible : -<?php echo esc_html( number_format( $reward_val, 2, ',', ' ' ) ); ?> €
                        </span>
                    <?php else : ?>
                        <span style="font-size:13px;font-weight:600;color:#52525B;">
                            Encore <?php echo esc_html( (string) $missing ); ?> pts pour -<?php echo esc_html( number_format( $reward_val, 2, ',', ' ' ) ); ?> €
                        </span>
                    <?php endif; ?>
                </div>

                <div style="height:8px;background:#F4F4F5;border-radius:999px;overflow:hidden;margin:12px 0 18px;max-width:360px;">
                    <div style="height:100%;width:<?php echo esc_attr( (string) $pct ); ?>%;background:<?php echo esc_attr( $accent ); ?>;border-radius:999px;"></div>
                </div>

                <div style="display:inline-flex;flex-direction:column;gap:4px;padding:12px 18px;border-radius:14px;background:#F4F4F5;border:1px solid rgba(20,20,22,0.08);">
                    <span style="font-size:11.5px;font-weight:700;color:#52525B;">Votre code court pour la borne en salle</span>
                    <span style="font-size:28px;font-weight:800;letter-spacing:0.18em;color:#141416;font-variant-numeric:tabular-nums;"><?php echo esc_html( $code_spaced ); ?></span>
                </div>

                <p style="margin:12px 0 0;font-size:12.5px;color:#52525B;line-height:1.5;">
                    En salle, tapez ce code à 4 chiffres (ou votre <?php echo '' !== $phone ? 'téléphone <strong>' . esc_html( $phone ) . '</strong>' : 'adresse email <strong>' . esc_html( $email ) . '</strong>'; ?>) sur le coin fidélité de la borne tactile.
                </p>
            </div>

            <div style="text-align:center;padding:12px;border-radius:16px;background:#F8F9FA;border:1px solid rgba(20,20,22,0.08);flex-shrink:0;">
                <img src="<?php echo esc_url( $qr_img ); ?>" alt="QR Code Carte Fidélité" style="width:136px;height:136px;display:block;border-radius:8px;margin:0 auto 6px;" />
                <div style="font-size:11.5px;font-weight:700;color:#141416;">Mon QR Fidélité</div>
            </div>
        </div>
    </section>
    <?php
    return ob_get_clean();
}

/**
 * Injection automatique dans « Mon Compte » WooCommerce (fonctionne avec tous les thèmes WordPress).
 */
add_action( 'woocommerce_account_dashboard', 'pizza_hub_output_account_loyalty_card', 5 );
function pizza_hub_output_account_loyalty_card() {
    echo pizza_hub_render_digital_loyalty_card_html(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
}

/**
 * Shortcode [pizza_hub_loyalty_card] utilisable sur n'importe quelle page du site.
 */
add_shortcode( 'pizza_hub_loyalty_card', 'pizza_hub_shortcode_loyalty_card' );
function pizza_hub_shortcode_loyalty_card() {
    if ( ! is_user_logged_in() ) {
        $login_url = function_exists( 'wc_get_page_permalink' ) ? wc_get_page_permalink( 'myaccount' ) : wp_login_url();
        return '<div style="padding:18px;border-radius:14px;background:#F8F9FA;border:1px solid rgba(20,20,22,0.1);font-size:14px;">Connectez-vous à votre <a href="' . esc_url( $login_url ) . '" style="font-weight:700;text-decoration:underline;">espace client</a> pour afficher votre carte fidélité, votre code borne à 4 chiffres et vos points.</div>';
    }
    return pizza_hub_render_digital_loyalty_card_html();
}
