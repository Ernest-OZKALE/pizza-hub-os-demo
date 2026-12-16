<?php
/**
 * Design Studio (Phase 5 — ThemeForest Pro Edition) — 4 Thèmes 100 % Indépendants :
 * 1. Flagship Urban      (`flagship-urban`)
 * 2. Trattoria Editorial (`trattoria-editorial`)
 * 3. Dark Atelier        (`dark-atelier`)
 * 4. Express App         (`express-app`)
 *
 * Fonctionnalités :
 * - Galerie 2×2 avec captures PNG haute résolution (switch Desktop 1440×900 / Mobile 390×844 sur chaque carte)
 * - Studio de Prévisualisation Interactive Multi-Appareils (Desktop 100%, Tablette 768px, Mobile 390px)
 *   + Sélecteur de pages réelles (Accueil, La Carte, Formules, Suivi Live, Notre Histoire, Infos & Accès, FAQ, Article SEO)
 * - Réglages Essentiels & Réseaux Sociaux (Nom, Accroche, Logo, Image Hero, Couleur d'accent avec presets par thème,
 *   Adresse, Horaires, Téléphone, Google Maps, Instagram, TikTok, Facebook).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_compute_brand_initials( $brand_name ) {
    $words    = preg_split( '/\s+/', trim( (string) $brand_name ) );
    $initials = '';
    foreach ( array_slice( $words, 0, 2 ) as $w ) {
        if ( '' !== $w ) {
            $initials .= strtoupper( mb_substr( $w, 0, 1 ) );
        }
    }
    return '' !== $initials ? $initials : 'PH';
}

function pizza_hub_sync_branding_and_save( $branding ) {
    update_option( 'pizza_hub_branding', $branding );
    pizza_hub_send_node_webhook( 'branding', $branding );

    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = sanitize_text_field( $hardware['license_key'] ?? '' );

    if ( '' !== $node_url ) {
        $theme_payload = array(
            'themeId'                => pizza_hub_normalize_template_slug( $branding['active_template'] ?? 'american-diner' ),
            'brandName'              => (string) ( $branding['brand_name'] ?? '' ),
            'tagline'                => (string) ( $branding['tagline'] ?? '' ),
            'logoUrl'                => (string) ( $branding['logo_url'] ?? '' ),
            'primaryColorOverride'   => (string) ( $branding['primary_color_override'] ?? '' ),
            'secondaryColorOverride' => (string) ( $branding['secondary_color_override'] ?? '' ),
            'accentColorOverride'    => (string) ( $branding['accent_color_override'] ?? '' ),
            'heroHeadline'           => (string) ( $branding['hero_headline'] ?? '' ),
            'heroSubheadline'        => (string) ( $branding['hero_subheadline'] ?? '' ),
            'deliveryPromoText'      => (string) ( $branding['delivery_promo_text'] ?? '' ),
            'deliveryFreeThreshold'  => (float) ( $branding['delivery_free_threshold'] ?? 25 ),
            'prepTimeText'           => (string) ( $branding['prep_time_text'] ?? '15–20 min' ),
            'phone'                  => (string) ( $branding['phone'] ?? '' ),
            'address'                => (string) ( $branding['address'] ?? '' ),
            'hours'                  => (string) ( $branding['hours'] ?? '' ),
            'showCheckeredRibbon'    => isset( $branding['show_checkered_ribbon'] ) ? (bool) $branding['show_checkered_ribbon'] : true,
            'showFoodPattern'        => isset( $branding['show_food_pattern'] ) ? (bool) $branding['show_food_pattern'] : true,
        );
        wp_remote_post( $node_url . '/api/tenant/theme?tenant=' . rawurlencode( $tenant_id ), array(
            'body'      => wp_json_encode( $theme_payload ),
            'headers'   => array(
                'Content-Type'  => 'application/json',
                'x-license-key' => $license_key,
                'x-tenant-id'   => $tenant_id,
            ),
            'timeout'   => 4,
            'blocking'  => false,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        ) );

        wp_remote_post( $node_url . '/api/settings-updated?tenant=' . rawurlencode( $tenant_id ), array(
            'headers'   => array(
                'x-license-key' => $license_key,
                'x-tenant-id'   => $tenant_id,
            ),
            'timeout'   => 2,
            'blocking'  => false,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        ) );
    }
}

function pizza_hub_apply_theme_preset( $preset_id ) {
    $slug    = pizza_hub_normalize_template_slug( $preset_id );
    $presets = pizza_hub_get_theme_presets();
    if ( ! isset( $presets[ $slug ] ) ) {
        return false;
    }

    $preset  = $presets[ $slug ];
    $current = pizza_hub_get_branding();

    $updated = array_merge( $current, array(
        'active_template' => $preset['id'],
        'theme_preset'    => $preset['id'],
        'bg_color'        => $preset['bg_color'],
        'surface_color'   => $preset['surface_color'],
        'text_color'      => $preset['text_color'],
        'muted_color'     => $preset['muted_color'],
        'border_color'    => $preset['border_color'],
        'primary_color'   => $preset['primary_color'],
        'secondary_color' => $preset['secondary_color'],
        'heading_font'    => $preset['heading_font'],
        'body_font'       => $preset['body_font'],
        'card_radius'     => (int) $preset['card_radius'],
        'shadow_style'    => $preset['shadow_style'],
        'header_style'    => $preset['header_style'],
        'hero_style'      => $preset['hero_style'],
        'grid_cols'       => (int) $preset['grid_cols'],
        'theme_mode'      => $preset['theme_mode'],
    ) );

    pizza_hub_sync_branding_and_save( $updated );
    return $updated;
}

function pizza_hub_sanitize_studio_branding( $input, $base ) {
    $presets = pizza_hub_get_theme_presets();
    $tpl_id  = pizza_hub_normalize_template_slug( $input['active_template'] ?? ( $base['active_template'] ?? 'coral-smash' ) );
    $tpl     = $presets[ $tpl_id ] ?? $presets['coral-smash'];

    $brand_name = sanitize_text_field( $input['brand_name'] ?? $base['brand_name'] );
    if ( '' === trim( $brand_name ) ) {
        $brand_name = $base['brand_name'];
    }

    $primary_color = sanitize_hex_color( (string) ( $input['primary_color'] ?? $base['primary_color'] ) );
    if ( empty( $primary_color ) ) {
        $primary_color = $tpl['primary_color'];
    }

    $logo_id  = absint( $input['logo_id'] ?? $base['logo_id'] );
    $logo_url = esc_url_raw( $input['logo_url'] ?? $base['logo_url'] );
    if ( $logo_id > 0 && '' === $logo_url ) {
        $img = wp_get_attachment_image_url( $logo_id, 'medium' );
        if ( $img ) {
            $logo_url = esc_url_raw( $img );
        }
    }

    $hero_image_id  = absint( $input['hero_image_id'] ?? ( $base['hero_image_id'] ?? 0 ) );
    $hero_image_url = esc_url_raw( $input['hero_image_url'] ?? ( $base['hero_image_url'] ?? '' ) );
    if ( $hero_image_id > 0 && '' === $hero_image_url ) {
        $himg = wp_get_attachment_image_url( $hero_image_id, 'full' );
        if ( $himg ) {
            $hero_image_url = esc_url_raw( $himg );
        }
    }

    $hero_video_url = esc_url_raw( $input['hero_video_url'] ?? ( $base['hero_video_url'] ?? '' ) );

    $primary_override = sanitize_hex_color( (string) ( $input['primary_color_override'] ?? '' ) );
    if ( ! empty( $input['reset_theme_colors'] ) ) {
        $primary_override = '';
    }

    return array_merge( $base, array(
        'brand_name'              => $brand_name,
        'tagline'                 => sanitize_text_field( $input['tagline'] ?? $base['tagline'] ),
        'hero_headline'           => sanitize_text_field( $input['hero_headline'] ?? ( $base['hero_headline'] ?? '' ) ),
        'hero_subheadline'        => sanitize_text_field( $input['hero_subheadline'] ?? ( $base['hero_subheadline'] ?? '' ) ),
        'prep_time_text'          => sanitize_text_field( $input['prep_time_text'] ?? ( $base['prep_time_text'] ?? '15–20 min' ) ),
        'delivery_free_threshold' => max( 0, min( 500, (float) ( $input['delivery_free_threshold'] ?? ( $base['delivery_free_threshold'] ?? 25 ) ) ) ),
        'primary_color_override'  => $primary_override ? strtoupper( $primary_override ) : '',
        'show_checkered_ribbon'   => ! empty( $input['show_checkered_ribbon'] ) ? 1 : 0,
        'show_food_pattern'       => ! empty( $input['show_food_pattern'] ) ? 1 : 0,
        'logo_id'                 => $logo_id,
        'logo_url'                => $logo_url,
        'hero_image_id'           => $hero_image_id,
        'hero_image_url'          => $hero_image_url,
        'hero_video_url'          => $hero_video_url,
        'address'                 => sanitize_text_field( $input['address'] ?? $base['address'] ),
        'hours'                   => sanitize_text_field( $input['hours'] ?? $base['hours'] ),
        'phone'                   => sanitize_text_field( $input['phone'] ?? $base['phone'] ),
        'maps_url'                => esc_url_raw( $input['maps_url'] ?? ( $base['maps_url'] ?? '' ) ),
        'social_instagram'        => esc_url_raw( $input['social_instagram'] ?? ( $base['social_instagram'] ?? '' ) ),
        'social_tiktok'           => esc_url_raw( $input['social_tiktok'] ?? ( $base['social_tiktok'] ?? '' ) ),
        'social_facebook'         => esc_url_raw( $input['social_facebook'] ?? ( $base['social_facebook'] ?? '' ) ),
        'active_template'         => $tpl_id,
        'theme_preset'            => $tpl_id,
        'primary_color'           => strtoupper( $primary_color ),
        'bg_color'                => $tpl['bg_color'],
        'surface_color'           => $tpl['surface_color'],
        'text_color'              => $tpl['text_color'],
        'muted_color'             => $tpl['muted_color'],
        'border_color'            => $tpl['border_color'],
        'secondary_color'         => $tpl['secondary_color'],
        'heading_font'            => $tpl['heading_font'],
        'body_font'               => $tpl['body_font'],
        'card_radius'             => (int) $tpl['card_radius'],
        'shadow_style'            => $tpl['shadow_style'],
        'header_style'            => $tpl['header_style'],
        'hero_style'              => $tpl['hero_style'],
        'grid_cols'               => (int) $tpl['grid_cols'],
        'theme_mode'              => $tpl['theme_mode'],
        'logo_emoji'              => pizza_hub_compute_brand_initials( $brand_name ),
    ) );
}

add_action( 'admin_init', 'pizza_hub_handle_whitelabel_actions' );
function pizza_hub_handle_whitelabel_actions() {
    $is_action = isset( $_POST['pizza_hub_save_whitelabel'] )
        || isset( $_POST['pizza_hub_apply_preset'] );

    if ( ! $is_action || ! check_admin_referer( 'pizza_hub_whitelabel_action', 'pizza_hub_whitelabel_nonce' ) ) {
        return;
    }
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Accès refusé.' );
    }

    $redirect_args = array( 'page' => 'pizza-hub-os', 'tab' => 'whitelabel' );

    if ( isset( $_POST['pizza_hub_apply_preset'] ) ) {
        $preset_id = sanitize_key( wp_unslash( $_POST['preset_id'] ?? 'flagship-urban' ) );
        pizza_hub_apply_theme_preset( $preset_id );
        $redirect_args['saved']    = '1';
        $redirect_args['template'] = $preset_id;
    } elseif ( isset( $_POST['pizza_hub_save_whitelabel'] ) ) {
        $unslashed = array();
        foreach ( $_POST as $k => $v ) {
            if ( is_string( $v ) ) {
                $unslashed[ $k ] = wp_unslash( $v );
            }
        }
        $clean = pizza_hub_sanitize_studio_branding( $unslashed, pizza_hub_get_branding() );
        pizza_hub_sync_branding_and_save( $clean );
        $redirect_args['saved'] = '1';
    }

    wp_safe_redirect( add_query_arg( $redirect_args, admin_url( 'admin.php' ) ) );
    exit;
}

/**
 * Miniature haute résolution (Desktop + Mobile) générée par `scripts/capture-previews.js`.
 */
function pizza_hub_render_skin_screenshot_card( $skin ) {
    $slug       = sanitize_key( $skin['id'] );
    $phase_lbl  = $skin['phase_label'] ?? $skin['badge'];
    $hero_bg    = $skin['hero_bg'] ?? $skin['bg_color'];
    $primary    = $skin['primary_color'] ?? '#D61C1C';
    $accent     = $skin['accent_color'] ?? '#FFD23F';
    $is_dark    = ( 'dark' === ( $skin['theme_mode'] ?? 'light' ) );
    $hero_ink   = ( in_array( $slug, array( 'american-diner', 'midnight-bucket', 'sweet-scoop' ), true ) ) ? '#FFFFFF' : ( $skin['text_color'] ?? '#141414' );
    $swatches   = ! empty( $skin['palette'] ) && is_array( $skin['palette'] ) ? $skin['palette'] : array( $skin['bg_color'], $primary, $accent );

    ob_start();
    ?>
    <div class="ph-shot-stage <?php echo $is_dark ? 'is-dark-stage' : ''; ?>" data-shot-card="<?php echo esc_attr( $slug ); ?>">
        <div class="ph-shot-topbar">
            <span class="ph-shot-phase"><?php echo esc_html( $phase_lbl ); ?></span>
            <?php if ( ! empty( $skin['has_ribbon'] ) || ! empty( $skin['has_pattern'] ) ) : ?>
                <span style="font-size:10.5px;font-weight:800;color:#0F172A;background:#F1F5F9;padding:3px 8px;border-radius:999px;">
                    <?php echo ! empty( $skin['has_ribbon'] ) ? 'Damier / Ruban' : 'Motif subtil'; ?>
                </span>
            <?php endif; ?>
        </div>

        <div style="background:<?php echo esc_attr( $hero_bg ); ?>;color:<?php echo esc_attr( $hero_ink ); ?>;padding:22px 18px;min-height:132px;display:flex;flex-direction:column;justify-content:space-between;position:relative;overflow:hidden;">
            <div style="font-size:24px;font-weight:900;letter-spacing:-0.02em;line-height:1.02;text-transform:uppercase;">
                <?php echo esc_html( $skin['name'] ); ?>
            </div>
            <div style="display:flex;align-items:center;gap:8px;margin-top:14px;">
                <span style="display:inline-block;padding:6px 14px;border-radius:999px;background:<?php echo esc_attr( $primary ); ?>;color:#FFFFFF;font-size:11.5px;font-weight:800;">
                    COMMANDER
                </span>
                <span style="display:inline-block;padding:5px 10px;border-radius:999px;background:<?php echo esc_attr( $accent ); ?>;color:#141414;font-size:11px;font-weight:800;">
                    12,90 &euro;
                </span>
            </div>
        </div>

        <div class="ph-shot-palette">
            <?php foreach ( $swatches as $hex ) : ?>
                <span class="ph-swatch" style="background:<?php echo esc_attr( $hex ); ?>;" title="Couleur <?php echo esc_attr( $hex ); ?>"></span>
            <?php endforeach; ?>
            <span class="ph-shot-fonts"><?php echo esc_html( $skin['heading_font'] . ' + ' . $skin['body_font'] ); ?></span>
        </div>
    </div>
    <?php
    return ob_get_clean();
}

/**
 * Rendu de l'onglet Design Studio (Phase 5 — 4 Thèmes ThemeForest Pro + Aperçu Multi-Appareils & Multi-Pages + Réglages).
 */
function pizza_hub_render_whitelabel_tab( $branding ) {
    $presets         = pizza_hub_get_theme_presets();
    $active_template = pizza_hub_normalize_template_slug( $branding['active_template'] ?? ( $branding['theme_preset'] ?? 'coral-smash' ) );
    $active_spec     = $presets[ $active_template ] ?? $presets['coral-smash'];
    $home_preview    = home_url( '/' );

    $preview_pages = array(
        '/'                                  => '🏠 Page d\'Accueil (Front-Page)',
        '/la-carte/'                         => '🍕 La Carte Complète (/la-carte/)',
        '/formules/'                         => '🎁 Formules & Menus (/formules/)',
        '/suivi/'                            => '⏱ Suivi Commande Live (/suivi/)',
        '/notre-histoire/'                   => '📖 Notre Histoire (/notre-histoire/)',
        '/infos-acces/'                      => '📍 Infos & Accès (/infos-acces/)',
        '/faq-allergenes/'                   => '❓ FAQ & Allergènes (/faq-allergenes/)',
        '/contact/'                          => '✉️ Contact & Privatisation (/contact/)',
        '/secret-pate-maturee-48h-four-450/' => '📰 Article Blog SEO (/secret-pate-maturee-48h-four-450/)',
    );
    ?>
    <style>
        .ph-studio-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 22px;
            margin-top: 20px;
        }
        @media (max-width: 1120px) {
            .ph-studio-grid { grid-template-columns: 1fr; }
        }
        .ph-skin-card {
            background: #FFFFFF;
            border: 2px solid #E2E8F0;
            border-radius: 18px;
            padding: 18px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 16px;
            transition: all 0.18s ease;
        }
        .ph-skin-card:hover {
            border-color: #CBD5E1;
            box-shadow: 0 12px 28px rgba(15, 23, 42, 0.06);
        }
        .ph-skin-card.is-active {
            border-color: #D62828;
            box-shadow: 0 14px 32px rgba(214, 40, 40, 0.12);
        }
        .ph-shot-stage {
            border: 1px solid #E2E8F0;
            border-radius: 14px;
            overflow: hidden;
            background: #F8FAFC;
        }
        .ph-shot-stage.is-dark-stage {
            background: #09090B;
            border-color: #27272E;
        }
        .ph-shot-topbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 12px;
            background: #FFFFFF;
            border-bottom: 1px solid #E2E8F0;
        }
        .ph-shot-phase {
            font-size: 11px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            color: #475569;
        }
        .ph-shot-device-toggle {
            display: inline-flex;
            background: #F1F5F9;
            padding: 2px;
            border-radius: 8px;
            gap: 2px;
        }
        .ph-shot-dev-btn {
            border: none;
            background: transparent;
            color: #64748B;
            font-size: 11px;
            font-weight: 700;
            padding: 4px 9px;
            border-radius: 6px;
            cursor: pointer;
        }
        .ph-shot-dev-btn.is-active {
            background: #FFFFFF;
            color: #0F172A;
            box-shadow: 0 1px 2px rgba(0,0,0,0.08);
        }
        .ph-shot-viewport {
            position: relative;
            height: 245px;
            overflow: hidden;
            display: flex;
            align-items: flex-start;
            justify-content: center;
            background: #0F172A;
        }
        .ph-shot-img {
            display: none;
            width: 100%;
            height: 100%;
            object-fit: cover;
            object-position: top center;
        }
        .ph-shot-img.is-mobile-shot {
            width: auto;
            max-width: 165px;
            height: 100%;
            object-fit: contain;
            margin: 0 auto;
        }
        .ph-shot-img.is-visible {
            display: block;
        }
        .ph-shot-palette {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 8px 12px;
            background: #FFFFFF;
            border-top: 1px solid #E2E8F0;
        }
        .ph-swatch {
            width: 16px;
            height: 16px;
            border-radius: 50%;
            border: 1px solid rgba(15, 23, 42, 0.18);
            display: inline-block;
        }
        .ph-shot-fonts {
            margin-left: auto;
            font-size: 11px;
            font-weight: 700;
            color: #64748B;
        }
        .ph-skin-tag {
            display: inline-block;
            background: #F1F5F9;
            color: #334155;
            font-size: 11px;
            font-weight: 700;
            padding: 3px 9px;
            border-radius: 999px;
        }
        /* Modal d'aperçu interactif multi-appareils & multi-pages */
        .ph-live-modal {
            position: fixed;
            inset: 0;
            z-index: 100000;
            background: #0F172A;
            display: none;
            flex-direction: column;
        }
        .ph-live-modal.open {
            display: flex;
        }
        .ph-live-topbar {
            min-height: 62px;
            background: #FFFFFF;
            border-bottom: 1px solid #E2E8F0;
            padding: 8px 18px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 12px;
        }
        .ph-device-pills {
            display: inline-flex;
            background: #F1F5F9;
            padding: 3px;
            border-radius: 10px;
            border: 1px solid #E2E8F0;
            gap: 4px;
        }
        .ph-device-pill {
            border: none;
            background: transparent;
            color: #475569;
            font-size: 12px;
            font-weight: 700;
            padding: 6px 12px;
            border-radius: 8px;
            cursor: pointer;
        }
        .ph-device-pill.is-active {
            background: #0F172A;
            color: #FFFFFF;
        }
        .ph-live-stage {
            flex: 1;
            background: #1E293B;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: auto;
            padding: 0;
            transition: padding 0.2s ease;
        }
        .ph-live-stage.is-framed {
            padding: 20px;
        }
        .ph-live-iframe {
            width: 100%;
            height: 100%;
            border: 0;
            background: #FFFFFF;
            transition: width 0.22s ease, height 0.22s ease, border-radius 0.22s ease;
        }
        .ph-live-iframe.is-tablet {
            width: 768px;
            height: 92%;
            border-radius: 18px;
            box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
        }
        .ph-live-iframe.is-mobile {
            width: 390px;
            height: 844px;
            max-height: 92%;
            border-radius: 28px;
            box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
        }
        .ph-color-preset-btn {
            width: 26px;
            height: 26px;
            border-radius: 50%;
            border: 2px solid #FFFFFF;
            box-shadow: 0 0 0 1px #CBD5E1;
            cursor: pointer;
            padding: 0;
        }
    </style>

    <!-- 1. GALERIE DES 10 THÈMES UNIQUES ZÉRO AI SLOP (AVEC CAPTURES DESKTOP + MOBILE) -->
    <div class="ph-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;font-size:21px;">Studio de Design v8.0 — 10 Thèmes Fast-Food 100 % Marque Blanche</h2>
                <p style="margin:0;color:#64748B;font-size:13.5px;">
                    Activez un thème en 1 clic : il s'applique instantanément sur votre site WordPress, votre Borne tactile, votre App Table QR et votre Écran TV Menu Board.
                </p>
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <span style="background:#FEF2F2;color:#D62828;border:1px solid #FECACA;padding:7px 14px;border-radius:999px;font-size:12.5px;font-weight:800;">
                    Thème actif : <?php echo esc_html( $active_spec['name'] ); ?>
                </span>
                <button
                    type="button"
                    class="ph-btn ph-open-live-preview-btn"
                    data-slug="<?php echo esc_attr( $active_template ); ?>"
                    style="background:#F1F5F9;color:#0F172A;border:1px solid #CBD5E1;"
                >
                    🖥 Aperçu Multi-Appareils
                </button>
                <a href="<?php echo esc_url( home_url( '/' ) ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#111827;color:#FFFFFF;">
                    Ouvrir le site ↗
                </a>
            </div>
        </div>

        <div class="ph-studio-grid">
            <?php foreach ( $presets as $skin ) :
                $is_active = ( $active_template === $skin['id'] );
                ?>
                <div class="ph-skin-card <?php echo $is_active ? 'is-active' : ''; ?>">
                    <div>
                        <?php echo pizza_hub_render_skin_screenshot_card( $skin ); ?>

                        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-top:16px;">
                            <div>
                                <div style="font-family:'Outfit',sans-serif;font-size:19px;font-weight:800;color:#0F172A;">
                                    <?php echo esc_html( $skin['name'] ); ?>
                                </div>
                                <div style="font-size:12.5px;font-weight:600;color:#64748B;margin-top:2px;">
                                    <?php echo esc_html( $skin['subtitle'] ); ?>
                                </div>
                            </div>
                            <?php if ( $is_active ) : ?>
                                <span style="background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;font-size:11px;font-weight:800;padding:4px 11px;border-radius:999px;white-space:nowrap;">
                                    ● Thème Actif
                                </span>
                            <?php endif; ?>
                        </div>

                        <div style="display:flex;flex-wrap:wrap;gap:6px;margin:12px 0;">
                            <?php foreach ( $skin['tags'] as $tag ) : ?>
                                <span class="ph-skin-tag"><?php echo esc_html( $tag ); ?></span>
                            <?php endforeach; ?>
                        </div>

                        <p style="margin:0;font-size:13px;color:#475569;line-height:1.55;">
                            <?php echo esc_html( $skin['description'] ); ?>
                        </p>
                    </div>

                    <div style="display:flex;gap:10px;padding-top:14px;border-top:1px solid #F1F5F9;">
                        <button
                            type="button"
                            class="ph-btn ph-open-live-preview-btn"
                            data-slug="<?php echo esc_attr( $skin['id'] ); ?>"
                            style="flex:1;background:#F8FAFC;color:#0F172A;border:1px solid #CBD5E1;font-size:13px;"
                        >
                            Aperçu Desktop / Mobile
                        </button>

                        <form method="post" action="" style="flex:1;margin:0;">
                            <?php wp_nonce_field( 'pizza_hub_whitelabel_action', 'pizza_hub_whitelabel_nonce' ); ?>
                            <input type="hidden" name="pizza_hub_apply_preset" value="1" />
                            <input type="hidden" name="preset_id" value="<?php echo esc_attr( $skin['id'] ); ?>" />
                            <button
                                type="submit"
                                class="ph-btn"
                                style="width:100%;background:<?php echo $is_active ? '#0F172A' : '#D62828'; ?>;color:#FFFFFF;font-size:13px;"
                            >
                                <?php echo $is_active ? '✓ Actif sur le site' : 'Activer ce thème'; ?>
                            </button>
                        </form>
                    </div>
                </div>
            <?php endforeach; ?>
        </div>
    </div>

    <!-- 2. RÉGLAGES DU SITE WEB PAR ONGLETS CLAIRS -->
    <div class="ph-card" style="margin-bottom:0;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;">Personnaliser mon site web &amp; mes coordonnées</h2>
                <p style="margin:0;color:#57534E;font-size:13px;">
                    Tout ce que vous modifiez ici se met à jour automatiquement sur votre site vitrine, la borne tactile, la caisse POS et l'écran TV.
                </p>
            </div>
            <a href="<?php echo esc_url( home_url( '/' ) ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);text-decoration:none;">
                Ouvrir mon site
            </a>
        </div>

        <style>
            .ph-wl-tabs { display:flex; gap:6px; flex-wrap:wrap; border-bottom:1px solid rgba(28,25,23,0.09); padding-bottom:10px; margin-bottom:16px; }
            .ph-wl-tab { padding:8px 14px; border-radius:9px; border:1px solid transparent; background:transparent; color:#57534E; font-size:13px; font-weight:600; cursor:pointer; }
            .ph-wl-tab:hover { background:#F4F4F5; color:#1C1917; }
            .ph-wl-tab.is-active { background:#1C1917; color:#FFFFFF; }
            .ph-wl-pane { display:none; }
            .ph-wl-pane.is-active { display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:18px; }
        </style>

        <div class="ph-wl-tabs" role="tablist">
            <button type="button" class="ph-wl-tab is-active" data-wl-tab="essential">Essentiel (Nom, Logo &amp; Couleur)</button>
            <button type="button" class="ph-wl-tab" data-wl-tab="hero">Textes &amp; Visuels d'accueil</button>
            <button type="button" class="ph-wl-tab" data-wl-tab="contact">Adresse, Horaires &amp; Réseaux</button>
        </div>

        <form method="post" action="">
            <?php wp_nonce_field( 'pizza_hub_whitelabel_action', 'pizza_hub_whitelabel_nonce' ); ?>
            <input type="hidden" name="pizza_hub_save_whitelabel" value="1" />
            <input type="hidden" name="active_template" value="<?php echo esc_attr( $active_template ); ?>" />

            <!-- ONGLET 1 : ESSENTIEL -->
            <div class="ph-wl-pane is-active" data-wl-pane="essential">
                <div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_brand_name">Nom de votre restaurant</label>
                        <input class="ph-input" type="text" id="wl_brand_name" name="brand_name" value="<?php echo esc_attr( $branding['brand_name'] ); ?>" required />
                    </div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_tagline">Courte phrase sous le nom (signature)</label>
                        <input class="ph-input" type="text" id="wl_tagline" name="tagline" value="<?php echo esc_attr( $branding['tagline'] ); ?>" placeholder="Ex : Pizzas au feu de bois depuis 2014" />
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                        <div class="ph-form-row">
                            <label class="ph-label" for="wl_prep_time_text">Temps de préparation affiché</label>
                            <input class="ph-input" type="text" id="wl_prep_time_text" name="prep_time_text" value="<?php echo esc_attr( $branding['prep_time_text'] ?? '15–20 min' ); ?>" />
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label" for="wl_delivery_free_threshold">Livraison offerte dès (&euro;)</label>
                            <input class="ph-input" type="number" step="0.5" min="0" id="wl_delivery_free_threshold" name="delivery_free_threshold" value="<?php echo esc_attr( $branding['delivery_free_threshold'] ?? 25 ); ?>" />
                        </div>
                    </div>
                </div>
                <div>
                    <div class="ph-form-row">
                        <label class="ph-label">Logo de votre restaurant (optionnel)</label>
                        <input type="hidden" id="wl_logo_id" name="logo_id" value="<?php echo esc_attr( $branding['logo_id'] ); ?>" />
                        <div style="display:flex;gap:8px;align-items:center;">
                            <input class="ph-input" style="flex:1;" type="url" id="wl_logo_url" name="logo_url" value="<?php echo esc_url( $branding['logo_url'] ); ?>" placeholder="Choisissez une image dans votre médiathèque" />
                            <button type="button" id="wl-upload-logo-btn" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">Choisir</button>
                            <button type="button" id="wl-clear-logo-btn" class="ph-btn" style="background:#F4F4F5;color:#334155;">Effacer</button>
                        </div>
                    </div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_primary_color_override">Couleur principale (laisser vide pour garder celle du thème)</label>
                        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                            <input type="color" id="wl_primary_color_picker" value="<?php echo esc_attr( ! empty( $branding['primary_color_override'] ) ? $branding['primary_color_override'] : '#D62828' ); ?>" style="width:42px;height:36px;border-radius:8px;border:1px solid rgba(28,25,23,0.16);cursor:pointer;padding:2px;background:#FFFFFF;" />
                            <input class="ph-input" style="max-width:130px;font-family:monospace;font-weight:700;" type="text" id="wl_primary_color_override" name="primary_color_override" placeholder="#D62828" value="<?php echo esc_attr( $branding['primary_color_override'] ?? '' ); ?>" />
                            <button type="button" class="ph-btn" style="background:#F4F4F5;color:#1C1917;border:1px solid rgba(28,25,23,0.14);font-size:12px;" onclick="document.getElementById('wl_primary_color_override').value='';">Couleur du thème</button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- ONGLET 2 : TEXTES & VISUELS D'ACCUEIL -->
            <div class="ph-wl-pane" data-wl-pane="hero">
                <div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_hero_headline">Grand titre de la page d'accueil</label>
                        <input class="ph-input" type="text" id="wl_hero_headline" name="hero_headline" placeholder="Ex : Cuisiné minute sur place ou à emporter" value="<?php echo esc_attr( $branding['hero_headline'] ?? '' ); ?>" />
                    </div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_hero_subheadline">Phrase d'accroche sous le titre</label>
                        <input class="ph-input" type="text" id="wl_hero_subheadline" name="hero_subheadline" placeholder="Ex : Ingrédients frais, préparé à la commande en 15 min." value="<?php echo esc_attr( $branding['hero_subheadline'] ?? '' ); ?>" />
                    </div>
                    <div class="ph-form-row" style="display:flex;flex-direction:column;gap:8px;padding:12px;background:#F7F7F8;border-radius:10px;border:1px solid rgba(28,25,23,0.08);">
                        <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;cursor:pointer;">
                            <input type="checkbox" name="show_food_pattern" value="1" <?php checked( isset( $branding['show_food_pattern'] ) ? (int) $branding['show_food_pattern'] : 1, 1 ); ?> />
                            <span>Afficher les motifs d'arrière-plan discrets</span>
                        </label>
                        <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;cursor:pointer;">
                            <input type="checkbox" name="show_checkered_ribbon" value="1" <?php checked( isset( $branding['show_checkered_ribbon'] ) ? (int) $branding['show_checkered_ribbon'] : 1, 1 ); ?> />
                            <span>Afficher les bandeaux séparateurs animés</span>
                        </label>
                    </div>
                </div>
                <div>
                    <div class="ph-form-row">
                        <label class="ph-label">Photo principale d'accueil (optionnel)</label>
                        <input type="hidden" id="wl_hero_image_id" name="hero_image_id" value="<?php echo esc_attr( $branding['hero_image_id'] ?? 0 ); ?>" />
                        <div style="display:flex;gap:8px;align-items:center;">
                            <input class="ph-input" style="flex:1;" type="url" id="wl_hero_image_url" name="hero_image_url" value="<?php echo esc_url( $branding['hero_image_url'] ?? '' ); ?>" placeholder="Par défaut : photo de votre carte" />
                            <button type="button" id="wl-upload-hero-btn" class="ph-btn" style="background:#1C1917;color:#FFFFFF;">Choisir</button>
                            <button type="button" id="wl-clear-hero-btn" class="ph-btn" style="background:#F4F4F5;color:#334155;">Effacer</button>
                        </div>
                    </div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_hero_video_url">Vidéo d'accueil MP4 / WebM (optionnel)</label>
                        <input class="ph-input" type="url" id="wl_hero_video_url" name="hero_video_url" value="<?php echo esc_url( $branding['hero_video_url'] ?? '' ); ?>" placeholder="https://.../video-cuisine.mp4" />
                    </div>
                </div>
            </div>

            <!-- ONGLET 3 : ADRESSE, HORAIRES & RÉSEAUX -->
            <div class="ph-wl-pane" data-wl-pane="contact">
                <div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_address">Adresse du restaurant</label>
                        <input class="ph-input" type="text" id="wl_address" name="address" value="<?php echo esc_attr( $branding['address'] ); ?>" />
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                        <div class="ph-form-row">
                            <label class="ph-label" for="wl_hours">Horaires d'ouverture</label>
                            <input class="ph-input" type="text" id="wl_hours" name="hours" value="<?php echo esc_attr( $branding['hours'] ); ?>" />
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label" for="wl_phone">Téléphone</label>
                            <input class="ph-input" type="text" id="wl_phone" name="phone" value="<?php echo esc_attr( $branding['phone'] ); ?>" />
                        </div>
                    </div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_maps_url">Lien Google Maps / Itinéraire (optionnel)</label>
                        <input class="ph-input" type="url" id="wl_maps_url" name="maps_url" value="<?php echo esc_url( $branding['maps_url'] ?? '' ); ?>" placeholder="https://maps.google.com/?q=..." />
                    </div>
                </div>
                <div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_social_instagram">Instagram</label>
                        <input class="ph-input" type="url" id="wl_social_instagram" name="social_instagram" value="<?php echo esc_url( $branding['social_instagram'] ?? '' ); ?>" placeholder="https://instagram.com/..." />
                    </div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_social_tiktok">TikTok</label>
                        <input class="ph-input" type="url" id="wl_social_tiktok" name="social_tiktok" value="<?php echo esc_url( $branding['social_tiktok'] ?? '' ); ?>" placeholder="https://tiktok.com/@..." />
                    </div>
                    <div class="ph-form-row">
                        <label class="ph-label" for="wl_social_facebook">Facebook</label>
                        <input class="ph-input" type="url" id="wl_social_facebook" name="social_facebook" value="<?php echo esc_url( $branding['social_facebook'] ?? '' ); ?>" placeholder="https://facebook.com/..." />
                    </div>
                </div>
            </div>

            <div style="margin-top:16px;padding-top:14px;border-top:1px solid #ECECEF;display:flex;justify-content:flex-end;">
                <button type="submit" class="ph-btn" style="background:#1C1917;color:#FFFFFF;padding:11px 24px;">
                    Enregistrer &amp; Synchroniser
                </button>
            </div>
        </form>
        <script>
        (function(){
            document.querySelectorAll('.ph-wl-tab').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const t = btn.dataset.wlTab;
                    document.querySelectorAll('.ph-wl-tab').forEach((b) => b.classList.toggle('is-active', b === btn));
                    document.querySelectorAll('.ph-wl-pane').forEach((p) => p.classList.toggle('is-active', p.dataset.wlPane === t));
                });
            });
            const pick = document.getElementById('wl_primary_color_picker');
            const hex = document.getElementById('wl_primary_color_override');
            if (pick && hex) {
                pick.addEventListener('input', () => { hex.value = pick.value.toUpperCase(); });
                hex.addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test(hex.value.trim())) pick.value = hex.value.trim(); });
            }
        })();
        </script>
    </div>

    <!-- MODAL D'APERÇU INTERACTIF MULTI-APPAREILS (DESKTOP / TABLETTE / MOBILE) & MULTI-PAGES -->
    <div id="ph-live-preview-modal" class="ph-live-modal" aria-hidden="true">
        <div class="ph-live-topbar">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <button type="button" id="ph-close-live-preview" class="ph-btn" style="background:#F1F5F9;color:#0F172A;padding:8px 14px;">
                    ✕ Fermer
                </button>

                <label for="ph-live-template-select" style="font-size:12px;font-weight:800;color:#64748B;">THÈME :</label>
                <select id="ph-live-template-select" class="ph-select" style="width:210px;padding:7px 10px;font-weight:700;">
                    <?php foreach ( $presets as $skin ) : ?>
                        <option value="<?php echo esc_attr( $skin['id'] ); ?>">
                            <?php echo esc_html( $skin['name'] ); ?>
                        </option>
                    <?php endforeach; ?>
                </select>

                <label for="ph-live-page-select" style="font-size:12px;font-weight:800;color:#64748B;margin-left:4px;">PAGE :</label>
                <select id="ph-live-page-select" class="ph-select" style="width:255px;padding:7px 10px;font-weight:600;">
                    <?php foreach ( $preview_pages as $p_path => $p_label ) : ?>
                        <option value="<?php echo esc_attr( $p_path ); ?>">
                            <?php echo esc_html( $p_label ); ?>
                        </option>
                    <?php endforeach; ?>
                </select>
            </div>

            <div class="ph-device-pills" role="group" aria-label="Format d'écran">
                <button type="button" class="ph-device-pill is-active" data-device="desktop">🖥 Desktop (100%)</button>
                <button type="button" class="ph-device-pill" data-device="tablet">📱 Tablette (768px)</button>
                <button type="button" class="ph-device-pill" data-device="mobile">📲 Mobile (390px)</button>
            </div>

            <div style="display:flex;align-items:center;gap:10px;">
                <a id="ph-live-ext-link" href="<?php echo esc_url( $home_preview ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#F8FAFC;color:#0F172A;border:1px solid #CBD5E1;padding:8px 13px;">
                    Nouvel onglet ↗
                </a>
                <form method="post" action="" style="margin:0;">
                    <?php wp_nonce_field( 'pizza_hub_whitelabel_action', 'pizza_hub_whitelabel_nonce' ); ?>
                    <input type="hidden" name="pizza_hub_apply_preset" value="1" />
                    <input type="hidden" name="preset_id" id="ph-live-publish-slug" value="<?php echo esc_attr( $active_template ); ?>" />
                    <button type="submit" class="ph-btn" style="background:#D62828;color:#FFFFFF;padding:9px 18px;">
                        Activer ce thème
                    </button>
                </form>
            </div>
        </div>

        <div id="ph-live-stage" class="ph-live-stage">
            <iframe id="ph-live-iframe" class="ph-live-iframe" src="about:blank" title="Aperçu interactif du thème"></iframe>
        </div>
    </div>

    <script>
    (function() {
        const HOME_URL = <?php echo wp_json_encode( rtrim( $home_preview, '/' ) ); ?>;
        const modal = document.getElementById('ph-live-preview-modal');
        const stage = document.getElementById('ph-live-stage');
        const iframe = document.getElementById('ph-live-iframe');
        const selectTpl = document.getElementById('ph-live-template-select');
        const selectPage = document.getElementById('ph-live-page-select');
        const publishInput = document.getElementById('ph-live-publish-slug');
        const extLink = document.getElementById('ph-live-ext-link');

        // Switch Desktop / Mobile PNG sur chaque carte de la galerie
        window.phSwitchCardShot = function(btn, mode) {
            const card = btn.closest('.ph-shot-stage');
            if (!card) return;
            card.querySelectorAll('.ph-shot-dev-btn').forEach(b => {
                b.classList.toggle('is-active', b.getAttribute('data-target-view') === mode);
            });
            const deskImg = card.querySelector('.is-desktop-shot');
            const mobImg = card.querySelector('.is-mobile-shot');
            if (deskImg && mobImg) {
                deskImg.classList.toggle('is-visible', mode === 'desktop');
                mobImg.classList.toggle('is-visible', mode === 'mobile');
            }
        };

        function refreshLiveIframe() {
            const slug = selectTpl.value || 'flagship-urban';
            const pagePath = selectPage.value || '/';
            publishInput.value = slug;
            const targetBase = HOME_URL + pagePath;
            const sep = targetBase.includes('?') ? '&' : '?';
            const fullUrl = targetBase + sep + 'ph_preview_template=' + encodeURIComponent(slug);
            iframe.src = fullUrl + '&_t=' + Date.now();
            if (extLink) extLink.href = fullUrl;
        }

        document.querySelectorAll('.ph-open-live-preview-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const slug = btn.getAttribute('data-slug') || 'flagship-urban';
                selectTpl.value = slug;
                modal.classList.add('open');
                modal.setAttribute('aria-hidden', 'false');
                refreshLiveIframe();
            });
        });

        selectTpl.addEventListener('change', refreshLiveIframe);
        selectPage.addEventListener('change', refreshLiveIframe);

        document.querySelectorAll('.ph-device-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                const dev = pill.getAttribute('data-device') || 'desktop';
                document.querySelectorAll('.ph-device-pill').forEach(p => p.classList.toggle('is-active', p === pill));
                iframe.classList.remove('is-tablet', 'is-mobile');
                stage.classList.remove('is-framed');
                if (dev === 'tablet') {
                    iframe.classList.add('is-tablet');
                    stage.classList.add('is-framed');
                } else if (dev === 'mobile') {
                    iframe.classList.add('is-mobile');
                    stage.classList.add('is-framed');
                }
            });
        });

        document.getElementById('ph-close-live-preview').addEventListener('click', () => {
            modal.classList.remove('open');
            modal.setAttribute('aria-hidden', 'true');
            iframe.src = 'about:blank';
        });

        // Sélecteur couleur + presets rapides
        const picker = document.getElementById('wl_primary_color_picker');
        const textInp = document.getElementById('wl_primary_color');
        window.phSetAccentHex = function(hex) {
            if (picker) picker.value = hex;
            if (textInp) textInp.value = hex.toUpperCase();
        };
        if (picker && textInp) {
            picker.addEventListener('input', () => { textInp.value = picker.value.toUpperCase(); });
            textInp.addEventListener('input', () => {
                if (/^#[0-9A-Fa-f]{6}$/.test(textInp.value)) picker.value = textInp.value;
            });
        }

        function bindMediaUploader(upBtnId, clrBtnId, urlInpId, idInpId, title) {
            const upBtn = document.getElementById(upBtnId);
            const clrBtn = document.getElementById(clrBtnId);
            const urlEl = document.getElementById(urlInpId);
            const idEl = document.getElementById(idInpId);
            if (upBtn && urlEl && idEl) {
                upBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    if (typeof wp === 'undefined' || !wp.media) return;
                    const frame = wp.media({ title: title, multiple: false });
                    frame.on('select', () => {
                        const att = frame.state().get('selection').first().toJSON();
                        idEl.value = att.id || 0;
                        urlEl.value = att.url || '';
                    });
                    frame.open();
                });
            }
            if (clrBtn && urlEl && idEl) {
                clrBtn.addEventListener('click', () => { idEl.value = '0'; urlEl.value = ''; });
            }
        }

        bindMediaUploader('wl-upload-logo-btn', 'wl-clear-logo-btn', 'wl_logo_url', 'wl_logo_id', 'Sélectionner le logo');
        bindMediaUploader('wl-upload-hero-btn', 'wl-clear-hero-btn', 'wl_hero_image_url', 'wl_hero_image_id', 'Sélectionner la photo Hero');
    })();
    </script>
    <?php
}
