<?php
/**
 * Pizza Hub OS — Store, Validation, Synchronisation Node.js & Endpoints AJAX du Contrôle Total.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_get_allowed_display_fonts() {
    if ( function_exists( 'pizza_hub_vb_get_all_fonts' ) ) {
        return pizza_hub_vb_get_all_fonts();
    }
    return array(
        'Plus Jakarta Sans' => 'Plus Jakarta Sans (Moderne & Équilibrée)',
        'Fredoka'           => 'Fredoka (Douce & Arrondie 3D)',
        'Rubik'             => 'Rubik (Startup Food-Tech)',
        'DM Sans'           => 'DM Sans (Épurée & Géométrique)',
        'Outfit'            => 'Outfit (Contemporaine)',
        'Lilita One'        => 'Lilita One (Gourmande & Expressive)',
        'Titan One'         => 'Titan One (Diner US Impact)',
        'Changa One'        => 'Changa One (Pizzeria / Street)',
        'Playfair Display'  => 'Playfair Display (Bistrot / Chic)',
    );
}

function pizza_hub_get_allowed_body_fonts() {
    if ( function_exists( 'pizza_hub_vb_get_all_fonts' ) ) {
        return pizza_hub_vb_get_all_fonts();
    }
    return array(
        'Plus Jakarta Sans' => 'Plus Jakarta Sans (Recommandée)',
        'DM Sans'           => 'DM Sans',
        'Nunito'            => 'Nunito',
        'Inter'             => 'Inter',
        'Work Sans'         => 'Work Sans',
    );
}

function pizza_hub_get_default_modular_config() {
    $branding  = function_exists( 'pizza_hub_get_branding' ) ? pizza_hub_get_branding() : array();
    $tpl       = function_exists( 'pizza_hub_normalize_template_slug' )
        ? pizza_hub_normalize_template_slug( $branding['active_template'] ?? 'american-diner' )
        : 'american-diner';
    $blog_name = trim( (string) get_bloginfo( 'name' ) );
    $brand     = trim( (string) ( $branding['brand_name'] ?? '' ) );
    if ( '' === $brand || 'napoli crust' === strtolower( $brand ) || 'wordpress' === strtolower( $brand ) ) {
        $brand = ( '' !== $blog_name && 'wordpress' !== strtolower( $blog_name ) ) ? $blog_name : 'Mon Restaurant';
    }

    return array(
        'modules' => array(
            // Canaux
            'enableWebOrdering'               => true,
            'enableKiosk'                     => true,
            'enableTableQR'                   => true,
            'enableTvMenu'                    => true,
            'enableTrackingPage'              => true,
            // Modes de commande
            'enableDineIn'                    => true,
            'enableTakeaway'                  => true,
            'enableDelivery'                  => true,
            // Caisse POS
            'posEnableTables'                 => true,
            'posEnableSplitBill'              => true,
            'posEnableParkingTicket'          => true,
            'posEnableDiscounts'              => true,
            'posEnableComps'                  => true,
            'posEnableTicketResto'            => true,
            'posEnableDeliveryDispatch'       => true,
            'posEnableCashDrawer'             => true,
            'posEnablePinLock'                => false,
            'posEnableXZReports'              => true,
            // Borne Tactile
            'kioskAllowCounterPayment'        => true,
            'kioskSendUnpaidToKitchen'        => false,
            'kioskEnableUpsell'               => true,
            'kioskAskBipperOrName'            => true,
            'kioskIdleTimeoutSec'             => 90,
            'kioskShowAttractScreen'          => true,
            'kioskUnpaidExpireMin'            => 30,
            'kioskWelcomeHeadline'            => 'Envie de vous régaler ?',
            'kioskAttractTemplate'            => 'split-promo',
            'kioskAttractPromoTag'            => 'Offre du jour en salle',
            'kioskAttractVideoUrl'            => '',
            'kioskAttractAccentColor'         => '#D62828',
            'kioskEnableServiceChoice'        => true,
            'kioskDineInMode'                 => 'ticket_caisse',
            'kioskGridCols'                   => 3,
            'kioskCardRadius'                 => 20,
            'kioskBtnRadius'                  => 14,
            'kioskSidebarBg'                  => '#FFFFFF',
            'kioskPhotoHeight'                => 176,
            'kioskGridGap'                    => 16,
            'kioskThemePreset'                => 'classic',
            'kioskShowLunchPromoBtn'          => false,
            'kioskLunchStart'                 => '11:30',
            'kioskLunchEnd'                   => '14:30',
            'kioskDailyPromoSchedule'         => '',
            'kioskNightClosedMsg'             => '',
            'kioskOpenTime'                   => '11:00',
            'kioskCloseTime'                  => '23:00',
            'kioskShowAttractBestSellers'     => true,
            'kioskCategoryOrder'              => '',
            'kioskPersistentRightCart'        => true,
            'kioskEnableStaffHelpBtn'         => true,
            'kioskEnableTicketPrinter'        => true,
            'kioskDevicesJson'                => '',
            'kioskPrimaryColor'               => '#D62828',
            'kioskBgColor'                    => '#F7F7F8',
            'kioskCardBgColor'                => '#FFFFFF',
            'kioskTextColor'                  => '#0F172A',
            'kioskFontFamily'                 => 'Plus Jakarta Sans',
            'kioskFontScale'                  => 'standard',
            'kioskSidebarWidth'               => 224,
            'kioskNavPosition'                => 'left',
            'kioskCardStyle'                  => 'photo-top',
            'kioskShowAttractLogo'            => true,
            'kioskAttractSubheadline'         => '',
            'kioskAttractImageUrl'            => '',
            'kioskEnablePmr'                  => true,
            'kioskEnableLangs'                => true,
            'kioskCtaLabel'                   => 'TOUCHER POUR COMMANDER',
            'kioskServiceHeadline'            => 'Où souhaitez-vous déguster ?',
            'kioskDineInLabel'                => 'SUR PLACE',
            'kioskTakeawayLabel'              => 'À EMPORTER',
            'kioskCheckoutLabel'              => 'TERMINER MA COMMANDE',
            'kioskAttractOverlayOpacity'      => 55,
            'kioskCatStyle'                   => 'pill-slide',
            'kioskImgFit'                     => 'cover',
            'kioskPriceColor'                 => '',
            'kioskShowBestSellersRail'        => true,
            'kioskShowTagFilters'             => true,
            'kioskShowDietBar'                => true,
            'kioskStudioSchemaVersion'        => 4,
            'kioskDeviceLabel'                => 'Borne Salle',
            'kioskCtaAnim'                    => 'pulse',
            'kioskHeaderStyle'                => 'clean',
            'kioskHeaderHeight'               => 68,
            'kioskShowHeaderLogo'             => true,
            'kioskShowHeaderServiceSwitch'    => true,
            'kioskHeaderBg'                   => '#FFFFFF',
            'kioskHeaderTextColor'            => '#0F172A',
            'kioskDockStyle'                  => 'full',
            'kioskDockBg'                     => '#FFFFFF',
            'kioskDockTextColor'              => '#0F172A',
            'kioskShowCartSummary'            => true,
            'kioskCtaStyle'                   => 'solid',
            'kioskAttractKenBurnsSpeed'       => 'normal',
            'kioskShowAttractDots'            => true,
            'kioskAttractOverlayDir'          => 'bottom',
            'kioskAttractGalleryJson'         => '[]',
            'kioskServiceLayout'              => 'cards-2col',
            'kioskDineInSub'                  => 'Servi chaud sur plateau en salle',
            'kioskTakeawaySub'                => 'Sac kraft & boîte isotherme express',
            'kioskShowServiceIcons'           => true,
            'kioskShowCatThumbs'              => true,
            'kioskHiddenCategories'           => '',
            'kioskChevaletMax'                => 30,
            'kioskHeadingWeight'              => 800,
            'kioskPriceBadgeStyle'            => 'plain',
            'kioskShowCardDesc'               => true,
            'kioskDefaultLang'                => 'fr',
            // Nouvelles options avancées Studio Borne
            'kioskSurfaceMaterial'            => 'soft-3d',
            'kioskAddBtnColor'                => '',
            'kioskAddBtnStyle'                => 'solid',
            'kioskAddBtnLabel'                => '+ AJOUTER',
            'kioskPhotoRadius'                => 14,
            'kioskCardPadding'                => 'normal',
            'kioskBadgeStyle'                 => 'tag',
            'kioskAttractAlign'               => 'center',
            'kioskPromoBannerStyle'           => 'bar',
            'kioskShowAttractQr'              => false,
            'kioskAttractQrLabel'             => 'Scannez pour commander sur mobile',
            'kioskAttractSlideSec'            => 6,
            'kioskShowPaymentLogos'           => true,
            'kioskPaymentBadgesLabel'         => 'Carte Bancaire • Apple Pay • Tickets Restaurant',
            'kioskThankYouHeadline'           => 'Merci pour votre commande !',
            'kioskThankYouSub'                => 'Surveillez votre numéro sur l\'écran de suivi en salle',
            'kioskShowCartTaxBreakdown'       => true,
            'kioskShowAllergens'              => true,
            'kioskMaxCartItems'               => 40,
            'kioskEnableSearch'               => true,
            'kioskShowCardTags'               => true,
            'kioskShowCardQtyBadge'           => true,
            'kioskPriceAlign'                 => 'left',
            'kioskBestSellersLimit'           => 5,
            'kioskKioskLockMode'              => false,
            'kioskEnableTouchSound'           => false,
            'kioskCardOrientation'            => 'vertical',
            'kioskCardHoverEffect'            => 'lift',
            'kioskCatThumbStyle'              => 'rounded',
            'kioskFilterBarStyle'             => 'card',
            'kioskModalStyle'                 => 'rounded-3d',
            'kioskHeaderTagline'              => '',
            'kioskCartBumpAnim'               => true,
            // Pack Boost +36 Fonctionnalités Éditeur Borne
            'kioskBgImageUrl'                 => '',
            'kioskBgImageOpacity'             => 15,
            'kioskCardShadowLevel'            => 'soft',
            'kioskCardBorderWidth'            => 1,
            'kioskCardBorderColor'            => '',
            'kioskCatRadius'                  => 14,
            'kioskAutoDarkStart'              => '',
            'kioskAutoDarkEnd'                => '',
            'kioskAttractStatusBadge'         => 'Service continu • Commande rapide',
            'kioskShowAttractHours'           => false,
            'kioskAttractTransition'          => 'fade',
            'kioskAttractTitleSize'           => 'large',
            'kioskAttractTextColor'           => '',
            'kioskAttractSecondaryLabel'      => '',
            'kioskHideLangOnSplash'           => false,
            'kioskAttractTickerText'          => '',
            'kioskShowHeaderBrandName'        => true,
            'kioskShowHeaderHomeBtn'          => true,
            'kioskShowHeaderResetBtn'         => true,
            'kioskCatThumbSize'               => 'medium',
            'kioskCatGap'                     => 8,
            'kioskShowCatCount'               => false,
            'kioskShowCalories'               => true,
            'kioskShowPrepTime'               => true,
            'kioskPriceFormat'                => 'euro_after',
            'kioskFeatureFirstItem'           => false,
            'kioskChefPickKeyword'            => '',
            'kioskAddBtnFullWidth'            => true,
            'kioskInlineQtyControls'          => true,
            'kioskCartTitle'                  => 'Votre commande',
            'kioskCartPromoBanner'            => '',
            'kioskEnablePromoCode'            => false,
            'kioskEnableLoyaltyInput'         => true,
            'kioskEnableWelcomeLoyaltyPrompt' => true,
            'kioskLoyaltyAuthPhone'           => true,
            'kioskLoyaltyAuthCode'            => true,
            'kioskLoyaltyAuthEmail'           => true,
            'kioskLoyaltyAuthQr'              => true,
            'webEnableLoyalty'                => true,
            'posEnableLoyalty'                => true,
            'kioskEnableSlotPicker'           => false,
            'kioskShowMobilePayOption'        => true,
            // Pack Clarté & Confort Restaurateur (+10 options)
            'kioskProductTitleSize'           => 'normal',
            'kioskBackBtnStyle'               => 'pill',
            'kioskCatalogTopBannerText'       => '',
            'kioskCatalogTopBannerBg'         => '',
            'kioskShowStarRating'             => true,
            'kioskCartThumbRadius'            => 'rounded',
            'kioskShowHeaderWaitTime'         => true,
            'kioskBadgeColor'                 => '',
            'kioskTpeWaitHeadline'            => 'Suivez les instructions sur le terminal de paiement',
            'kioskAddFlashEffect'             => true,
            // Pack Personnalisation Totale (+16 options)
            'kioskServiceCardBg'              => '',
            'kioskServiceAccentColor'         => '',
            'kioskServiceCardRadius'          => 24,
            'kioskWizardBtnColor'             => '',
            'kioskShowWizardProgress'         => true,
            'kioskShowWizardImage'            => true,
            'kioskUpsellTitle'                => 'Un petit extra pour accompagner ?',
            'kioskUpsellSubtitle'             => 'Complétez votre commande en 1 geste',
            'kioskUpsellSkipLabel'            => 'Non merci, passer au paiement',
            'kioskCheckoutBtnColor'           => '',
            'kioskShowCartClearBtn'           => true,
            'kioskCardPayLabel'               => 'Carte Bancaire',
            'kioskCounterPayLabel'            => 'Paiement au Comptoir',
            'kioskShowTrackQrOnConfirm'       => true,
            'kioskSearchPlaceholder'          => 'Rechercher un plat...',
            'kioskCustomCss'                  => '',
            // Site & Panier
            'webEnableQuickReorder'           => false,
            'webEnablePromoCodes'             => true,
            'webEnableCartUpsell'             => true,
            'webEnableAllergens'              => true,
            'webEnableReviewsSection'         => true,
            'webEnableStorySection'           => true,
            'webShowHomepageBestSellersCount' => 6,
            'webRequirePhoneAtCheckout'       => true,
            'webAllowKitchenNote'             => true,
            // KDS
            'kdsAllowCancelFromKitchen'       => true,
            'kdsAllowPausePriority'           => true,
            'kdsEnableSoundAlerts'            => true,
            'kdsSlaWarningMin'                => 8,
            'kdsSlaCriticalMin'               => 15,
            // TV & App Table
            'tvEnablePromoRotation'           => true,
            'tvSlideDurationSec'              => 12,
            'tableAllowSplitShare'            => true,
            // Boost Avis Google 5★
            'enableGoogleReviewBoost'         => true,
            'googleReviewIncentiveText'       => 'Votre avis 5★ aide énormément notre équipe !',
        ),
        'design'  => array(
            'themeId'                => $tpl,
            'fontDisplay'            => 'Plus Jakarta Sans',
            'fontDisplayWeight'      => 700,
            'fontBody'               => 'Plus Jakarta Sans',
            'fontScale'              => 'standard',
            'heroImageUrl'           => (string) ( $branding['hero_image_url'] ?? '' ),
            'storyImageUrl'          => (string) ( $branding['story_image_url'] ?? '' ),
            'logoUrl'                => (string) ( $branding['logo_url'] ?? '' ),
            'brandName'              => $brand,
            'tagline'                => (string) ( $branding['tagline'] ?? 'Fait minute, servi chaud.' ),
            'primaryColorOverride'   => (string) ( $branding['primary_color_override'] ?? '' ),
            'secondaryColorOverride' => (string) ( $branding['secondary_color_override'] ?? '' ),
            'bgColorOverride'        => (string) ( $branding['bg_color_override'] ?? '' ),
            'googleReviewUrl'        => '',
        ),
    );
}

function pizza_hub_get_modular_config() {
    $defaults = pizza_hub_get_default_modular_config();
    $saved    = get_option( 'pizza_hub_modular_config', array() );
    if ( ! is_array( $saved ) ) {
        $saved = array();
    }
    return array(
        'modules' => wp_parse_args( isset( $saved['modules'] ) && is_array( $saved['modules'] ) ? $saved['modules'] : array(), $defaults['modules'] ),
        'design'  => wp_parse_args( isset( $saved['design'] ) && is_array( $saved['design'] ) ? $saved['design'] : array(), $defaults['design'] ),
    );
}

function pizza_hub_sanitize_modular_payload( $raw_mod, $raw_des, $base_cfg = null ) {
    $defaults = pizza_hub_get_default_modular_config();
    $cur      = is_array( $base_cfg ) ? $base_cfg : $defaults;
    $raw_mod  = is_array( $raw_mod ) ? $raw_mod : array();
    $raw_des  = is_array( $raw_des ) ? $raw_des : array();

    $modules = array();
    foreach ( $defaults['modules'] as $key => $def_val ) {
        if ( is_bool( $def_val ) ) {
            $modules[ $key ] = ! empty( $raw_mod[ $key ] );
        } elseif ( is_int( $def_val ) ) {
            $v = isset( $raw_mod[ $key ] ) ? intval( $raw_mod[ $key ] ) : ( $cur['modules'][ $key ] ?? $def_val );
            $modules[ $key ] = max( 0, min( 999, $v ) );
        } elseif ( 'kioskCustomCss' === $key ) {
            $css_raw         = (string) ( $raw_mod[ $key ] ?? ( $cur['modules'][ $key ] ?? $def_val ) );
            $modules[ $key ] = trim( str_ireplace( array( '<', '>', 'javascript:', 'expression(' ), '', $css_raw ) );
        } else {
            $modules[ $key ] = sanitize_text_field( (string) ( $raw_mod[ $key ] ?? ( $cur['modules'][ $key ] ?? $def_val ) ) );
        }
    }

    $allowed_disp = array_keys( pizza_hub_get_allowed_display_fonts() );
    $allowed_body = array_keys( pizza_hub_get_allowed_body_fonts() );
    $font_disp    = sanitize_text_field( (string) ( $raw_des['fontDisplay'] ?? ( $cur['design']['fontDisplay'] ?? 'Plus Jakarta Sans' ) ) );
    if ( ! in_array( $font_disp, $allowed_disp, true ) ) {
        $font_disp = 'Plus Jakarta Sans';
    }
    $font_body = sanitize_text_field( (string) ( $raw_des['fontBody'] ?? ( $cur['design']['fontBody'] ?? 'Plus Jakarta Sans' ) ) );
    if ( ! in_array( $font_body, $allowed_body, true ) ) {
        $font_body = 'Plus Jakarta Sans';
    }
    $font_weight = intval( $raw_des['fontDisplayWeight'] ?? ( $cur['design']['fontDisplayWeight'] ?? 700 ) );
    if ( ! in_array( $font_weight, array( 600, 700, 800, 900 ), true ) ) {
        $font_weight = 700;
    }
    $font_scale = sanitize_key( (string) ( $raw_des['fontScale'] ?? ( $cur['design']['fontScale'] ?? 'standard' ) ) );
    if ( ! in_array( $font_scale, array( 'compact', 'standard', 'large' ), true ) ) {
        $font_scale = 'standard';
    }

    $theme_id = function_exists( 'pizza_hub_normalize_template_slug' )
        ? pizza_hub_normalize_template_slug( $raw_des['themeId'] ?? ( $cur['design']['themeId'] ?? 'american-diner' ) )
        : sanitize_key( (string) ( $raw_des['themeId'] ?? 'american-diner' ) );

    $design = array(
        'themeId'                => $theme_id,
        'fontDisplay'            => $font_disp,
        'fontDisplayWeight'      => $font_weight,
        'fontBody'               => $font_body,
        'fontScale'              => $font_scale,
        'heroImageUrl'           => esc_url_raw( (string) ( $raw_des['heroImageUrl'] ?? '' ) ),
        'storyImageUrl'          => esc_url_raw( (string) ( $raw_des['storyImageUrl'] ?? '' ) ),
        'logoUrl'                => esc_url_raw( (string) ( $raw_des['logoUrl'] ?? '' ) ),
        'brandName'              => sanitize_text_field( (string) ( $raw_des['brandName'] ?? $defaults['design']['brandName'] ) ),
        'tagline'                => sanitize_text_field( (string) ( $raw_des['tagline'] ?? $defaults['design']['tagline'] ) ),
        'primaryColorOverride'   => ! empty( $raw_des['clearPrimary'] ) ? '' : (string) sanitize_hex_color( (string) ( $raw_des['primaryColorOverride'] ?? '' ) ),
        'secondaryColorOverride' => ! empty( $raw_des['clearSecondary'] ) ? '' : (string) sanitize_hex_color( (string) ( $raw_des['secondaryColorOverride'] ?? '' ) ),
        'bgColorOverride'        => ! empty( $raw_des['clearBg'] ) ? '' : (string) sanitize_hex_color( (string) ( $raw_des['bgColorOverride'] ?? '' ) ),
        'googleReviewUrl'        => esc_url_raw( (string) ( $raw_des['googleReviewUrl'] ?? '' ) ),
    );

    return array( 'modules' => $modules, 'design' => $design );
}

function pizza_hub_save_and_sync_modular_config( $cfg ) {
    $defaults = pizza_hub_get_default_modular_config();
    $modules  = wp_parse_args( $cfg['modules'] ?? array(), $defaults['modules'] );
    $design   = wp_parse_args( $cfg['design'] ?? array(), $defaults['design'] );

    $clean = array(
        'modules'   => $modules,
        'design'    => $design,
        'updatedAt' => gmdate( 'c' ),
    );
    update_option( 'pizza_hub_modular_config', $clean );

    $branding = function_exists( 'pizza_hub_get_branding' ) ? pizza_hub_get_branding() : array();
    $branding['active_template']          = $design['themeId'];
    $branding['theme_preset']             = $design['themeId'];
    $branding['brand_name']               = $design['brandName'];
    $branding['tagline']                  = $design['tagline'];
    $branding['logo_url']                 = $design['logoUrl'];
    $branding['hero_image_url']           = $design['heroImageUrl'];
    $branding['story_image_url']          = $design['storyImageUrl'];
    $branding['heading_font']             = $design['fontDisplay'];
    $branding['heading_font_weight']      = (int) $design['fontDisplayWeight'];
    $branding['body_font']                = $design['fontBody'];
    $branding['font_scale']               = $design['fontScale'];
    $branding['primary_color_override']   = $design['primaryColorOverride'];
    $branding['secondary_color_override'] = $design['secondaryColorOverride'];
    $branding['bg_color_override']        = $design['bgColorOverride'];
    update_option( 'pizza_hub_branding', $branding );

    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = sanitize_text_field( $hardware['license_key'] ?? '' );
    $sync_status = array( 'ok' => false, 'code' => 0, 'at' => gmdate( 'c' ) );

    if ( '' !== $node_url ) {
        $resp = wp_remote_post( $node_url . '/api/tenant/config?tenant=' . rawurlencode( $tenant_id ), array(
            'body'      => wp_json_encode( $clean ),
            'headers'   => array(
                'Content-Type'  => 'application/json',
                'x-license-key' => $license_key,
                'x-tenant-id'   => $tenant_id,
            ),
            'timeout'   => 5,
            'blocking'  => true,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        ) );
        if ( ! is_wp_error( $resp ) ) {
            $code                = (int) wp_remote_retrieve_response_code( $resp );
            $sync_status['code'] = $code;
            $sync_status['ok']   = ( $code >= 200 && $code < 300 );
        }
    }
    update_option( 'pizza_hub_last_node_sync', $sync_status );
    $clean['nodeSync'] = $sync_status;

    return $clean;
}

add_action( 'wp_ajax_ph_save_control_center', 'pizza_hub_ajax_save_control_center' );
function pizza_hub_ajax_save_control_center() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    if ( ! check_ajax_referer( 'pizza_hub_control_center_nonce', 'ph_cc_nonce', false ) ) {
        wp_send_json_error( array( 'message' => 'Nonce invalide.' ), 403 );
    }
    $raw_mod = isset( $_POST['ph_mod'] ) && is_array( $_POST['ph_mod'] ) ? wp_unslash( $_POST['ph_mod'] ) : array();
    $raw_des = isset( $_POST['ph_des'] ) && is_array( $_POST['ph_des'] ) ? wp_unslash( $_POST['ph_des'] ) : array();
    $clean   = pizza_hub_sanitize_modular_payload( $raw_mod, $raw_des, pizza_hub_get_modular_config() );
    $saved   = pizza_hub_save_and_sync_modular_config( $clean );
    wp_send_json_success( array(
        'updatedAt' => $saved['updatedAt'],
        'nodeSync'  => $saved['nodeSync'],
    ) );
}

add_action( 'wp_ajax_ph_save_kiosk_studio', 'pizza_hub_ajax_save_kiosk_studio' );
function pizza_hub_ajax_save_kiosk_studio() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    if ( ! check_ajax_referer( 'pizza_hub_control_center_nonce', 'ph_cc_nonce', false ) ) {
        wp_send_json_error( array( 'message' => 'Nonce invalide.' ), 403 );
    }
    $cur      = pizza_hub_get_modular_config();
    $defaults = pizza_hub_get_default_modular_config();
    $raw_mod  = isset( $_POST['ph_mod'] ) && is_array( $_POST['ph_mod'] ) ? wp_unslash( $_POST['ph_mod'] ) : array();
    $modules  = $cur['modules'];
    foreach ( $defaults['modules'] as $key => $def_val ) {
        if ( 0 !== strpos( $key, 'kiosk' ) && 'enableKiosk' !== $key ) {
            continue;
        }
        if ( is_bool( $def_val ) ) {
            $modules[ $key ] = ! empty( $raw_mod[ $key ] );
        } elseif ( is_int( $def_val ) ) {
            $v = isset( $raw_mod[ $key ] ) ? intval( $raw_mod[ $key ] ) : ( $modules[ $key ] ?? $def_val );
            $modules[ $key ] = max( 0, min( 999, $v ) );
        } else {
            $modules[ $key ] = sanitize_text_field( (string) ( $raw_mod[ $key ] ?? ( $modules[ $key ] ?? $def_val ) ) );
        }
    }
    $saved = pizza_hub_save_and_sync_modular_config( array(
        'modules' => $modules,
        'design'  => $cur['design'],
    ) );
    wp_send_json_success( array(
        'updatedAt' => $saved['updatedAt'],
        'nodeSync'  => $saved['nodeSync'],
    ) );
}

add_action( 'wp_ajax_ph_force_sync_node', 'pizza_hub_ajax_force_sync_node' );
function pizza_hub_ajax_force_sync_node() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    if ( ! check_ajax_referer( 'pizza_hub_control_center_nonce', 'ph_cc_nonce', false ) ) {
        wp_send_json_error( array( 'message' => 'Nonce invalide.' ), 403 );
    }
    $saved = pizza_hub_save_and_sync_modular_config( pizza_hub_get_modular_config() );
    wp_send_json_success( array(
        'updatedAt' => $saved['updatedAt'],
        'nodeSync'  => $saved['nodeSync'],
    ) );
}

add_action( 'wp_ajax_ph_reload_kiosks', 'pizza_hub_ajax_reload_kiosks' );
function pizza_hub_ajax_reload_kiosks() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    if ( ! check_ajax_referer( 'pizza_hub_control_center_nonce', 'ph_cc_nonce', false ) ) {
        wp_send_json_error( array( 'message' => 'Nonce invalide.' ), 403 );
    }
    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = sanitize_text_field( $hardware['license_key'] ?? '' );
    if ( '' === $node_url ) {
        wp_send_json_error( array( 'message' => 'URL Node manquante.' ), 400 );
    }
    $resp = wp_remote_post( $node_url . '/api/kiosk/reload?tenant=' . rawurlencode( $tenant_id ), array(
        'body'      => '{}',
        'headers'   => array(
            'Content-Type'  => 'application/json',
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'timeout'   => 5,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    ) );
    $code = is_wp_error( $resp ) ? 0 : (int) wp_remote_retrieve_response_code( $resp );
    if ( $code >= 200 && $code < 300 ) {
        wp_send_json_success( array( 'ok' => true ) );
    }
    wp_send_json_error( array( 'code' => $code ), 502 );
}

add_action( 'admin_init', 'pizza_hub_handle_control_center_post' );
function pizza_hub_handle_control_center_post() {
    if ( ! isset( $_POST['pizza_hub_control_action'] ) ) {
        return;
    }
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Accès refusé.' );
    }
    check_admin_referer( 'pizza_hub_control_center_nonce', 'ph_cc_nonce' );

    $action   = sanitize_key( wp_unslash( $_POST['pizza_hub_control_action'] ) );
    $subtab   = sanitize_key( wp_unslash( $_POST['ph_cc_subtab'] ?? 'identity' ) );
    $defaults = pizza_hub_get_default_modular_config();

    if ( 'reset' === $action ) {
        pizza_hub_save_and_sync_modular_config( $defaults );
        wp_safe_redirect( add_query_arg( array( 'page' => 'pizza-hub-os', 'tab' => 'control', 'subtab' => $subtab, 'reset' => '1' ), admin_url( 'admin.php' ) ) );
        exit;
    }

    $raw_mod = isset( $_POST['ph_mod'] ) && is_array( $_POST['ph_mod'] ) ? wp_unslash( $_POST['ph_mod'] ) : array();
    $raw_des = isset( $_POST['ph_des'] ) && is_array( $_POST['ph_des'] ) ? wp_unslash( $_POST['ph_des'] ) : array();
    $clean   = pizza_hub_sanitize_modular_payload( $raw_mod, $raw_des, $defaults );
    pizza_hub_save_and_sync_modular_config( $clean );

    wp_safe_redirect( add_query_arg( array( 'page' => 'pizza-hub-os', 'tab' => 'control', 'subtab' => $subtab, 'saved' => '1' ), admin_url( 'admin.php' ) ) );
    exit;
}
