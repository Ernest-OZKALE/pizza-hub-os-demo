<?php
/**
 * Pizza Hub OS — Visual Builder : Store unifié & Synchronisation bidirectionnelle.
 *
 * Source de vérité unique :
 * - Lit et écrit dans `pizza_hub_modular_config` ET `pizza_hub_branding` (avec synchro Node.js)
 *   pour tout ce qui existe déjà dans l'extension (10 thèmes, polices, couleurs, identité,
 *   coordonnées, images, modules Web).
 * - Stocke uniquement les réglages additifs de l'éditeur visuel dans `pizza_hub_vb_globals`
 *   (+ brouillon `pizza_hub_vb_globals_draft`) et les layouts JSON de pages dans
 *   `pizza_hub_vb_front_layout` / `_ph_vb_layout` (+ versions `_draft`).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Catalogue étendu de 18 Google Fonts restauration (titres & texte courant).
 */
function pizza_hub_vb_get_all_fonts() {
    return array(
        'Plus Jakarta Sans' => 'Plus Jakarta Sans (Moderne & Équilibrée)',
        'DM Sans'           => 'DM Sans (Géométrique & Propre)',
        'Outfit'            => 'Outfit (Contemporaine)',
        'Rubik'             => 'Rubik (Food-Tech & Arrondie)',
        'Space Grotesk'     => 'Space Grotesk (Design Studio)',
        'Manrope'           => 'Manrope (Épurée & Lisible)',
        'Poppins'           => 'Poppins (Douce & Universelle)',
        'Montserrat'        => 'Montserrat (Forte & Impactante)',
        'Nunito'            => 'Nunito (Chaleureuse)',
        'Work Sans'         => 'Work Sans (Éditoriale)',
        'Fredoka'           => 'Fredoka (Douce & 3D)',
        'Lilita One'        => 'Lilita One (Gourmande)',
        'Titan One'         => 'Titan One (Diner US)',
        'Changa One'        => 'Changa One (Street & Pizzeria)',
        'Bebas Neue'        => 'Bebas Neue (Affiche & Burger)',
        'Playfair Display'  => 'Playfair Display (Bistrot & Chic)',
        'Fraunces'          => 'Fraunces (Artisanal & Gastronomie)',
        'Lora'              => 'Lora (Trattoria & Élégante)',
    );
}

/**
 * Retourne les valeurs par défaut des réglages globaux additifs (Barre d'annonce, Header, Footer, Typo fine, Rayons).
 */
function pizza_hub_vb_get_default_globals() {
    return array(
        'announcement' => array(
            'enabled'    => false,
            'text'       => 'Livraison offerte dès 25 € — Commande directe sans commission',
            'link_label' => 'Commander',
            'link_url'   => '/commander/',
            'bg_color'   => '#141416',
            'text_color' => '#FFFFFF',
            'font_size'  => 13,
        ),
        'header' => array(
            'layout'         => 'standard',
            'height'         => '',
            'logo_height'    => '',
            'brand_size'     => '',
            'nav_size'       => '',
            'shadow'         => 'border',
            'show_logo'      => true,
            'show_brand'     => true,
            'show_cta'       => true,
            'cta_label'      => 'Commander',
            'cta_url'        => '/commander/',
            'cta_bg'         => '',
            'cta_text'       => '',
            'show_cart'      => true,
            'sticky'         => true,
            'bg_color'       => '',
            'text_color'     => '',
            'nav_links'      => array(
                array( 'label' => 'Accueil', 'url' => '/' ),
                array( 'label' => 'La Carte', 'url' => '/commander/' ),
                array( 'label' => 'Suivre ma commande', 'url' => '/suivi-commande/' ),
                array( 'label' => 'Infos', 'url' => '#infos-acces' ),
            ),
        ),
        'footer' => array(
            'visible'          => true,
            'show_giant_brand' => true,
            'show_socials'     => true,
            'col1_title'       => 'La Carte',
            'col1_links'       => array(
                array( 'label' => 'Toute la carte', 'url' => '/commander/' ),
                array( 'label' => 'Nos Best-Sellers', 'url' => '#best-sellers' ),
                array( 'label' => 'Burgers', 'url' => '/commander/#cat-burgers-smash' ),
                array( 'label' => 'Pizzas', 'url' => '/commander/#cat-pizzas' ),
                array( 'label' => 'Desserts & Boissons', 'url' => '/commander/#cat-desserts' ),
            ),
            'col2_title'       => 'Infos & Légal',
            'col2_links'       => array(
                array( 'label' => 'Suivre ma commande', 'url' => '/suivi-commande/' ),
                array( 'label' => 'Allergènes (UE)', 'url' => '/faq-allergenes/' ),
                array( 'label' => 'Infos & Accès', 'url' => '/infos-acces/' ),
                array( 'label' => 'Mentions légales & CGV', 'url' => '/mentions-legales/' ),
            ),
            'col3_title'       => 'Nous trouver',
            'copyright_text'   => '',
            'bottom_right'     => 'Commande directe — Click & Collect',
            'bg_color'         => '',
            'text_color'       => '',
        ),
        'typography' => array(
            'h1_size'        => '',
            'h2_size'        => '',
            'h3_size'        => '',
            'body_size'      => '',
            'btn_size'       => '',
            'heading_case'   => 'auto',
            'letter_spacing' => 'normal',
            'line_height'    => 'normal',
        ),
        'style' => array(
            'container_max' => '',
            'card_radius'   => '',
            'btn_radius'    => '',
            'card_shadow'   => 'auto',
            'section_gap'   => 'normal',
            'custom_css'    => '',
        ),
        'commander' => array(
            'title'    => '',
            'subtitle' => 'Sélectionnez vos plats, personnalisez en un geste et validez votre commande.',
        ),
    );
}

/**
 * Fusionne récursivement les réglages additifs avec leurs valeurs par défaut.
 */
function pizza_hub_vb_merge_globals( $saved ) {
    $def = pizza_hub_vb_get_default_globals();
    if ( ! is_array( $saved ) ) {
        return $def;
    }
    return array(
        'announcement' => wp_parse_args( isset( $saved['announcement'] ) && is_array( $saved['announcement'] ) ? $saved['announcement'] : array(), $def['announcement'] ),
        'header'       => wp_parse_args( isset( $saved['header'] ) && is_array( $saved['header'] ) ? $saved['header'] : array(), $def['header'] ),
        'footer'       => wp_parse_args( isset( $saved['footer'] ) && is_array( $saved['footer'] ) ? $saved['footer'] : array(), $def['footer'] ),
        'typography'   => wp_parse_args( isset( $saved['typography'] ) && is_array( $saved['typography'] ) ? $saved['typography'] : array(), $def['typography'] ),
        'style'        => wp_parse_args( isset( $saved['style'] ) && is_array( $saved['style'] ) ? $saved['style'] : array(), $def['style'] ),
        'commander'    => wp_parse_args( isset( $saved['commander'] ) && is_array( $saved['commander'] ) ? $saved['commander'] : array(), $def['commander'] ),
    );
}

/**
 * Retourne vrai si la requête courante est une prévisualisation authentifiée de l'Éditeur Visuel.
 */
function pizza_hub_vb_is_preview_request() {
    if ( empty( $_GET['ph_vb_preview'] ) ) {
        return false;
    }
    if ( ! current_user_can( 'manage_options' ) ) {
        return false;
    }
    $nonce = isset( $_GET['ph_vb_nonce'] ) ? sanitize_text_field( wp_unslash( $_GET['ph_vb_nonce'] ) ) : '';
    return '' !== $nonce && false !== wp_verify_nonce( $nonce, 'pizza_hub_vb_preview' );
}

/**
 * Retourne les réglages globaux additifs en tenant compte du mode Brouillon (en preview admin).
 */
function pizza_hub_vb_get_runtime_globals( $prefer_draft = null ) {
    if ( null === $prefer_draft ) {
        $prefer_draft = pizza_hub_vb_is_preview_request();
    }
    if ( $prefer_draft ) {
        $draft = get_option( 'pizza_hub_vb_globals_draft', null );
        if ( is_array( $draft ) && ! empty( $draft ) ) {
            return pizza_hub_vb_merge_globals( $draft );
        }
    }
    $pub = get_option( 'pizza_hub_vb_globals', array() );
    return pizza_hub_vb_merge_globals( $pub );
}

/**
 * Retourne l'état unifié complet (Design + Branding + Modules Web + Globals) pour l'Éditeur Visuel.
 */
function pizza_hub_vb_get_unified_state( $page_key = 'front', $prefer_draft = true ) {
    $mod_cfg  = function_exists( 'pizza_hub_get_modular_config' ) ? pizza_hub_get_modular_config() : array();
    $design   = isset( $mod_cfg['design'] ) && is_array( $mod_cfg['design'] ) ? $mod_cfg['design'] : array();
    $modules  = isset( $mod_cfg['modules'] ) && is_array( $mod_cfg['modules'] ) ? $mod_cfg['modules'] : array();
    $branding = function_exists( 'pizza_hub_get_branding' ) ? pizza_hub_get_branding() : get_option( 'pizza_hub_branding', array() );
    if ( ! is_array( $branding ) ) {
        $branding = array();
    }

    $blog_name = trim( (string) get_bloginfo( 'name' ) );
    $brand     = trim( (string) ( $design['brandName'] ?? ( $branding['brand_name'] ?? $blog_name ) ) );
    if ( '' === $brand ) {
        $brand = $blog_name ?: 'Mon Restaurant';
    }

    $theme_id = (string) ( $design['themeId'] ?? ( $branding['active_template'] ?? 'american-diner' ) );
    if ( function_exists( 'pizza_hub_normalize_template_slug' ) ) {
        $theme_id = pizza_hub_normalize_template_slug( $theme_id );
    }

    $site = array(
        'themeId'                => $theme_id,
        'brandName'              => $brand,
        'tagline'                => (string) ( $design['tagline'] ?? ( $branding['tagline'] ?? 'Fait minute, servi chaud.' ) ),
        'logoUrl'                => (string) ( $design['logoUrl'] ?? ( $branding['logo_url'] ?? '' ) ),
        'heroImageUrl'           => (string) ( $design['heroImageUrl'] ?? ( $branding['hero_image_url'] ?? '' ) ),
        'storyImageUrl'          => (string) ( $design['storyImageUrl'] ?? ( $branding['story_image_url'] ?? '' ) ),
        'heroHeadline'           => (string) ( $branding['hero_headline'] ?? '' ),
        'heroSubheadline'        => (string) ( $branding['hero_subheadline'] ?? '' ),
        'fontDisplay'            => (string) ( $design['fontDisplay'] ?? 'Plus Jakarta Sans' ),
        'fontDisplayWeight'      => (int) ( $design['fontDisplayWeight'] ?? 700 ),
        'fontBody'               => (string) ( $design['fontBody'] ?? 'Plus Jakarta Sans' ),
        'fontScale'              => (string) ( $design['fontScale'] ?? 'standard' ),
        'primaryColorOverride'   => (string) ( $design['primaryColorOverride'] ?? ( $branding['primary_color_override'] ?? '' ) ),
        'secondaryColorOverride' => (string) ( $design['secondaryColorOverride'] ?? ( $branding['secondary_color_override'] ?? '' ) ),
        'accentColorOverride'    => (string) ( $branding['accent_color_override'] ?? '' ),
        'bgColorOverride'        => (string) ( $design['bgColorOverride'] ?? ( $branding['bg_color_override'] ?? '' ) ),
        'showCheckeredRibbon'    => isset( $branding['show_checkered_ribbon'] ) ? (bool) $branding['show_checkered_ribbon'] : true,
        'showFoodPattern'        => isset( $branding['show_food_pattern'] ) ? (bool) $branding['show_food_pattern'] : true,
        'address'                => (string) ( $branding['address'] ?? '' ),
        'hours'                  => (string) ( $branding['hours'] ?? '' ),
        'phone'                  => (string) ( $branding['phone'] ?? '' ),
        'mapsUrl'                => (string) ( $branding['maps_url'] ?? '' ),
        'googleReviewUrl'        => (string) ( $design['googleReviewUrl'] ?? ( $modules['googleReviewUrl'] ?? '' ) ),
        'instagram'              => (string) ( $branding['instagram'] ?? '' ),
        'tiktok'                 => (string) ( $branding['tiktok'] ?? '' ),
        'facebook'               => (string) ( $branding['facebook'] ?? '' ),
        'webEnableStorySection'  => ! isset( $modules['webEnableStorySection'] ) || ! empty( $modules['webEnableStorySection'] ),
        'webEnableReviewsSection'=> ! isset( $modules['webEnableReviewsSection'] ) || ! empty( $modules['webEnableReviewsSection'] ),
        'webShowBestSellersCount'=> (int) ( $modules['webShowHomepageBestSellersCount'] ?? 6 ),
    );

    if ( $prefer_draft ) {
        $site_draft = get_option( 'pizza_hub_vb_site_draft', null );
        if ( is_array( $site_draft ) && ! empty( $site_draft ) ) {
            $site = wp_parse_args( $site_draft, $site );
        }
    }

    $globals = pizza_hub_vb_get_runtime_globals( $prefer_draft );
    $layout  = pizza_hub_vb_get_page_layout( $page_key, $prefer_draft, true );

    return array(
        'pageKey'     => $page_key,
        'site'        => $site,
        'globals'     => $globals,
        'blocks'      => $layout['blocks'],
        'hasCustom'   => $layout['has_custom'],
        'hasDraft'    => $layout['has_draft'] || is_array( get_option( 'pizza_hub_vb_site_draft', null ) ),
    );
}

/**
 * Retourne les réglages `site` effectifs en front-end (surcharge brouillon uniquement en preview admin).
 */
function pizza_hub_vb_get_runtime_site_overrides() {
    if ( ! pizza_hub_vb_is_preview_request() ) {
        return array();
    }
    $draft = get_option( 'pizza_hub_vb_site_draft', null );
    return is_array( $draft ) ? $draft : array();
}

/**
 * Normalise une clé de page (`front` ou ID numérique de page WordPress).
 */
function pizza_hub_vb_normalize_page_key( $raw ) {
    if ( 'front' === $raw || '' === $raw || 0 === $raw || '0' === $raw ) {
        return 'front';
    }
    $pid = absint( $raw );
    if ( $pid > 0 ) {
        $front_id = (int) get_option( 'page_on_front', 0 );
        if ( $front_id > 0 && $pid === $front_id ) {
            return 'front';
        }
        return (string) $pid;
    }
    return 'front';
}

/**
 * Génère les 6 UX Blocks correspondant exactement à la page d'accueil V9.0 actuelle,
 * pour permettre au restaurateur d'éditer son site existant sans repartir d'une page blanche.
 */
function pizza_hub_vb_build_default_front_blocks() {
    $branding = function_exists( 'pizza_hub_get_branding' ) ? pizza_hub_get_branding() : array();
    $mod_cfg  = function_exists( 'pizza_hub_get_modular_config' ) ? pizza_hub_get_modular_config() : array();
    $design   = $mod_cfg['design'] ?? array();
    $modules  = $mod_cfg['modules'] ?? array();

    $headline = trim( (string) ( $branding['hero_headline'] ?? '' ) );
    if ( '' === $headline ) {
        $headline = 'CUISINÉ MINUTE, SERVI CHAUD.';
    }
    $sub = trim( (string) ( $branding['hero_subheadline'] ?? '' ) );
    if ( '' === $sub ) {
        $sub = 'Recettes généreuses préparées à la commande avec des produits frais du jour.';
    }

    return array(
        array(
            'id'      => 'blk_hero_main',
            'type'    => 'hero_banner',
            'visible' => true,
            'content' => array(
                'variant'          => 'auto',
                'title'            => $headline,
                'subtitle'         => $sub,
                'primary_label'    => 'Voir la carte & Commander',
                'primary_url'      => '/commander/',
                'secondary_label'  => 'Nos Best-Sellers',
                'secondary_url'    => '#best-sellers',
                'image_url'        => (string) ( $design['heroImageUrl'] ?? ( $branding['hero_image_url'] ?? '' ) ),
                'reassurance_1'    => 'Préparé minute',
                'reassurance_2'    => 'Ingrédients frais du jour',
                'reassurance_3'    => 'Sur place ou à emporter',
            ),
            'style'   => array( 'bg' => '', 'text' => '', 'accent' => '', 'padding_y' => 'normal', 'align' => 'left' ),
        ),
        array(
            'id'      => 'blk_bestsellers',
            'type'    => 'wc_products_grid',
            'visible' => true,
            'content' => array(
                'anchor'        => 'best-sellers',
                'title'         => 'Nos Best-Sellers',
                'subtitle'      => 'Les recettes préférées de nos clients, préparées minute à la commande.',
                'source'        => 'bestsellers',
                'category_slug' => '',
                'limit'         => (int) ( $modules['webShowHomepageBestSellersCount'] ?? 6 ),
                'columns'       => 3,
                'layout'        => 'grid',
                'cta_label'     => 'Découvrir toute la carte',
                'cta_url'       => '/commander/',
            ),
            'style'   => array( 'bg' => '', 'text' => '', 'accent' => '', 'padding_y' => 'normal', 'align' => 'left' ),
        ),
        array(
            'id'      => 'blk_categories',
            'type'    => 'wc_categories_bento',
            'visible' => true,
            'content' => array(
                'anchor'   => 'categories',
                'title'    => 'Formules & Catégories',
                'subtitle' => 'Accédez directement à vos envies sur notre carte complète.',
                'limit'    => 4,
                'columns'  => 4,
            ),
            'style'   => array( 'bg' => '', 'text' => '', 'accent' => '', 'padding_y' => 'normal', 'align' => 'left' ),
        ),
        array(
            'id'      => 'blk_story',
            'type'    => 'story_split',
            'visible' => ! isset( $modules['webEnableStorySection'] ) || ! empty( $modules['webEnableStorySection'] ),
            'content' => array(
                'anchor'       => 'notre-cuisine',
                'title'        => 'Notre savoir-faire',
                'subtitle'     => 'Nos engagements de cuisine tenus sur chaque commande.',
                'image_url'    => (string) ( $design['storyImageUrl'] ?? ( $branding['story_image_url'] ?? '' ) ),
                'image_pos'    => 'left',
                'pillar_1_t'   => 'Pâtes & pains frais chaque matin',
                'pillar_1_d'   => 'Préparations artisanales et ingrédients sélectionnés avec soin.',
                'pillar_2_t'   => 'Cuisson minute à la commande',
                'pillar_2_d'   => 'Chaque plat est préparé dès votre validation pour arriver brûlant.',
                'pillar_3_t'   => 'Sauces maison & garnitures généreuses',
                'pillar_3_d'   => 'Fromages affinés, légumes frais tranchés du jour et recettes signatures.',
            ),
            'style'   => array( 'bg' => '', 'text' => '', 'accent' => '', 'padding_y' => 'normal', 'align' => 'left' ),
        ),
        array(
            'id'      => 'blk_reviews',
            'type'    => 'reviews_google',
            'visible' => ! isset( $modules['webEnableReviewsSection'] ) || ! empty( $modules['webEnableReviewsSection'] ),
            'content' => array(
                'title'      => 'Vos avis comptent',
                'subtitle'   => 'Consultez les avis vérifiés de nos clients ou partagez votre expérience sur Google.',
                'cta_label'  => 'Voir nos avis sur Google',
                'review_1_a' => 'Camille R.',
                'review_1_t' => 'Commande prête à l\'heure, produits très frais et accueil chaleureux.',
                'review_2_a' => 'Mehdi K.',
                'review_2_t' => 'On commande chaque vendredi en Click & Collect, jamais déçus.',
                'review_3_a' => 'Sophie L.',
                'review_3_t' => 'Super pratique de personnaliser nos plats directement en ligne.',
            ),
            'style'   => array( 'bg' => '', 'text' => '', 'accent' => '', 'padding_y' => 'normal', 'align' => 'left' ),
        ),
        array(
            'id'      => 'blk_infos',
            'type'    => 'hours_map_access',
            'visible' => true,
            'content' => array(
                'anchor'      => 'infos-acces',
                'title'       => 'Nous trouver & Horaires',
                'cta_label'   => 'Commander maintenant',
                'cta_url'     => '/commander/',
                'maps_label'  => 'Ouvrir dans Maps',
            ),
            'style'   => array( 'bg' => '', 'text' => '', 'accent' => '', 'padding_y' => 'normal', 'align' => 'left' ),
        ),
    );
}

/**
 * Lit le layout JSON d'une page (`front` ou ID WP), avec support brouillon en preview.
 */
function pizza_hub_vb_get_page_layout( $page_key = 'front', $prefer_draft = false, $fallback_default_blocks = false ) {
    $key = pizza_hub_vb_normalize_page_key( $page_key );
    $pub = null;
    $drf = null;

    if ( 'front' === $key ) {
        $pub = get_option( 'pizza_hub_vb_front_layout', null );
        $drf = get_option( 'pizza_hub_vb_front_layout_draft', null );
    } else {
        $pid = absint( $key );
        $pub = get_post_meta( $pid, '_ph_vb_layout', true );
        $drf = get_post_meta( $pid, '_ph_vb_layout_draft', true );
    }

    $has_pub   = is_array( $pub ) && ! empty( $pub );
    $has_draft = is_array( $drf ) && ! empty( $drf );

    if ( $prefer_draft && $has_draft ) {
        return array( 'blocks' => array_values( $drf ), 'has_custom' => true, 'has_draft' => true );
    }
    if ( $has_pub ) {
        return array( 'blocks' => array_values( $pub ), 'has_custom' => true, 'has_draft' => $has_draft );
    }
    if ( $fallback_default_blocks && 'front' === $key ) {
        return array( 'blocks' => pizza_hub_vb_build_default_front_blocks(), 'has_custom' => false, 'has_draft' => false );
    }
    return array( 'blocks' => array(), 'has_custom' => false, 'has_draft' => false );
}

/**
 * Retourne vrai si la page dispose d'un layout UX Blocks à afficher en front-end.
 */
function pizza_hub_vb_has_layout( $page_key = 'front' ) {
    $is_prev = pizza_hub_vb_is_preview_request();
    $res     = pizza_hub_vb_get_page_layout( $page_key, $is_prev, $is_prev && 'front' === pizza_hub_vb_normalize_page_key( $page_key ) );
    return ! empty( $res['blocks'] );
}

/**
 * Nettoie un tableau de liens ({label, url}).
 */
function pizza_hub_vb_sanitize_links( $links ) {
    if ( ! is_array( $links ) ) {
        return array();
    }
    $out = array();
    foreach ( $links as $l ) {
        if ( ! is_array( $l ) ) continue;
        $label = sanitize_text_field( (string) ( $l['label'] ?? '' ) );
        $url   = trim( (string) ( $l['url'] ?? '' ) );
        if ( '' === $label ) continue;
        if ( '' === $url ) $url = '#';
        if ( 0 !== strpos( $url, '#' ) && 0 !== strpos( $url, '/' ) ) {
            $url = esc_url_raw( $url );
        } else {
            $url = sanitize_text_field( $url );
        }
        $out[] = array( 'label' => $label, 'url' => $url );
    }
    return array_slice( $out, 0, 12 );
}

/**
 * Valide et nettoie les réglages globaux additifs (`globals`) avec bornes anti-casse.
 */
function pizza_hub_vb_clamp_opt_int( $val, $min, $max ) {
    if ( '' === trim( (string) $val ) || null === $val ) {
        return '';
    }
    return (string) max( $min, min( $max, intval( $val ) ) );
}

function pizza_hub_vb_sanitize_globals( $raw ) {
    $def = pizza_hub_vb_get_default_globals();
    $raw = is_array( $raw ) ? $raw : array();
    $a   = isset( $raw['announcement'] ) && is_array( $raw['announcement'] ) ? $raw['announcement'] : array();
    $h   = isset( $raw['header'] ) && is_array( $raw['header'] ) ? $raw['header'] : array();
    $f   = isset( $raw['footer'] ) && is_array( $raw['footer'] ) ? $raw['footer'] : array();
    $t   = isset( $raw['typography'] ) && is_array( $raw['typography'] ) ? $raw['typography'] : array();
    $s   = isset( $raw['style'] ) && is_array( $raw['style'] ) ? $raw['style'] : array();
    $c   = isset( $raw['commander'] ) && is_array( $raw['commander'] ) ? $raw['commander'] : array();

    $safe_css = trim( str_ireplace( array( '<', '>', 'javascript:', 'expression(', '@import' ), '', (string) ( $s['custom_css'] ?? '' ) ) );

    $h_layout  = (string) ( $h['layout'] ?? 'standard' );
    $h_shadow  = (string) ( $h['shadow'] ?? 'border' );
    $t_case    = (string) ( $t['heading_case'] ?? 'auto' );
    $t_spacing = (string) ( $t['letter_spacing'] ?? 'normal' );
    $t_lheight = (string) ( $t['line_height'] ?? 'normal' );
    $s_shadow  = (string) ( $s['card_shadow'] ?? 'auto' );
    $s_gap     = (string) ( $s['section_gap'] ?? 'normal' );

    return array(
        'announcement' => array(
            'enabled'    => ! empty( $a['enabled'] ),
            'text'       => sanitize_text_field( (string) ( $a['text'] ?? $def['announcement']['text'] ) ),
            'link_label' => sanitize_text_field( (string) ( $a['link_label'] ?? '' ) ),
            'link_url'   => sanitize_text_field( (string) ( $a['link_url'] ?? '/commander/' ) ),
            'bg_color'   => (string) ( sanitize_hex_color( (string) ( $a['bg_color'] ?? '' ) ) ?: '#141416' ),
            'text_color' => (string) ( sanitize_hex_color( (string) ( $a['text_color'] ?? '' ) ) ?: '#FFFFFF' ),
            'font_size'  => max( 11, min( 18, intval( $a['font_size'] ?? 13 ) ) ),
        ),
        'header' => array(
            'layout'      => in_array( $h_layout, array( 'standard', 'left', 'centered' ), true ) ? $h_layout : 'standard',
            'height'      => pizza_hub_vb_clamp_opt_int( $h['height'] ?? '', 56, 110 ),
            'logo_height' => pizza_hub_vb_clamp_opt_int( $h['logo_height'] ?? '', 24, 72 ),
            'brand_size'  => pizza_hub_vb_clamp_opt_int( $h['brand_size'] ?? '', 16, 36 ),
            'nav_size'    => pizza_hub_vb_clamp_opt_int( $h['nav_size'] ?? '', 12, 19 ),
            'shadow'      => in_array( $h_shadow, array( 'none', 'border', 'soft', 'glass' ), true ) ? $h_shadow : 'border',
            'show_logo'   => ! isset( $h['show_logo'] ) || ! empty( $h['show_logo'] ),
            'show_brand'  => ! isset( $h['show_brand'] ) || ! empty( $h['show_brand'] ),
            'show_cta'    => ! isset( $h['show_cta'] ) || ! empty( $h['show_cta'] ),
            'cta_label'   => sanitize_text_field( (string) ( $h['cta_label'] ?? $def['header']['cta_label'] ) ),
            'cta_url'     => sanitize_text_field( (string) ( $h['cta_url'] ?? $def['header']['cta_url'] ) ),
            'cta_bg'      => (string) sanitize_hex_color( (string) ( $h['cta_bg'] ?? '' ) ),
            'cta_text'    => (string) sanitize_hex_color( (string) ( $h['cta_text'] ?? '' ) ),
            'show_cart'   => ! isset( $h['show_cart'] ) || ! empty( $h['show_cart'] ),
            'sticky'      => ! isset( $h['sticky'] ) || ! empty( $h['sticky'] ),
            'bg_color'    => (string) sanitize_hex_color( (string) ( $h['bg_color'] ?? '' ) ),
            'text_color'  => (string) sanitize_hex_color( (string) ( $h['text_color'] ?? '' ) ),
            'nav_links'   => isset( $h['nav_links'] ) ? pizza_hub_vb_sanitize_links( $h['nav_links'] ) : $def['header']['nav_links'],
        ),
        'footer' => array(
            'visible'          => ! isset( $f['visible'] ) || ! empty( $f['visible'] ),
            'show_giant_brand' => ! isset( $f['show_giant_brand'] ) || ! empty( $f['show_giant_brand'] ),
            'show_socials'     => ! isset( $f['show_socials'] ) || ! empty( $f['show_socials'] ),
            'col1_title'       => sanitize_text_field( (string) ( $f['col1_title'] ?? $def['footer']['col1_title'] ) ),
            'col1_links'       => isset( $f['col1_links'] ) ? pizza_hub_vb_sanitize_links( $f['col1_links'] ) : $def['footer']['col1_links'],
            'col2_title'       => sanitize_text_field( (string) ( $f['col2_title'] ?? $def['footer']['col2_title'] ) ),
            'col2_links'       => isset( $f['col2_links'] ) ? pizza_hub_vb_sanitize_links( $f['col2_links'] ) : $def['footer']['col2_links'],
            'col3_title'       => sanitize_text_field( (string) ( $f['col3_title'] ?? $def['footer']['col3_title'] ) ),
            'copyright_text'   => sanitize_text_field( (string) ( $f['copyright_text'] ?? '' ) ),
            'bottom_right'     => sanitize_text_field( (string) ( $f['bottom_right'] ?? $def['footer']['bottom_right'] ) ),
            'bg_color'         => (string) sanitize_hex_color( (string) ( $f['bg_color'] ?? '' ) ),
            'text_color'       => (string) sanitize_hex_color( (string) ( $f['text_color'] ?? '' ) ),
        ),
        'typography' => array(
            'h1_size'        => pizza_hub_vb_clamp_opt_int( $t['h1_size'] ?? '', 28, 76 ),
            'h2_size'        => pizza_hub_vb_clamp_opt_int( $t['h2_size'] ?? '', 20, 52 ),
            'h3_size'        => pizza_hub_vb_clamp_opt_int( $t['h3_size'] ?? '', 15, 32 ),
            'body_size'      => pizza_hub_vb_clamp_opt_int( $t['body_size'] ?? '', 13, 21 ),
            'btn_size'       => pizza_hub_vb_clamp_opt_int( $t['btn_size'] ?? '', 12, 20 ),
            'heading_case'   => in_array( $t_case, array( 'auto', 'none', 'uppercase' ), true ) ? $t_case : 'auto',
            'letter_spacing' => in_array( $t_spacing, array( 'tight', 'normal', 'wide' ), true ) ? $t_spacing : 'normal',
            'line_height'    => in_array( $t_lheight, array( 'compact', 'normal', 'relaxed' ), true ) ? $t_lheight : 'normal',
        ),
        'style' => array(
            'container_max' => pizza_hub_vb_clamp_opt_int( $s['container_max'] ?? '', 960, 1440 ),
            'card_radius'   => pizza_hub_vb_clamp_opt_int( $s['card_radius'] ?? '', 0, 40 ),
            'btn_radius'    => pizza_hub_vb_clamp_opt_int( $s['btn_radius'] ?? '', 0, 999 ),
            'card_shadow'   => in_array( $s_shadow, array( 'auto', 'none', 'soft', 'strong' ), true ) ? $s_shadow : 'auto',
            'section_gap'   => in_array( $s_gap, array( 'compact', 'normal', 'spacious' ), true ) ? $s_gap : 'normal',
            'custom_css'    => $safe_css,
        ),
        'commander' => array(
            'title'    => sanitize_text_field( (string) ( $c['title'] ?? '' ) ),
            'subtitle' => sanitize_text_field( (string) ( $c['subtitle'] ?? $def['commander']['subtitle'] ) ),
        ),
    );
}

/**
 * Valide et nettoie les réglages `site` (source de vérité partagée avec l'extension).
 */
function pizza_hub_vb_sanitize_site( $raw ) {
    $raw = is_array( $raw ) ? $raw : array();
    $theme_id = sanitize_key( (string) ( $raw['themeId'] ?? 'american-diner' ) );
    if ( function_exists( 'pizza_hub_normalize_template_slug' ) ) {
        $theme_id = pizza_hub_normalize_template_slug( $theme_id );
    }
    $weight = intval( $raw['fontDisplayWeight'] ?? 700 );
    if ( ! in_array( $weight, array( 500, 600, 700, 800, 900 ), true ) ) {
        $weight = 700;
    }
    $allowed_fonts = array_keys( pizza_hub_vb_get_all_fonts() );
    $font_disp = sanitize_text_field( (string) ( $raw['fontDisplay'] ?? 'Plus Jakarta Sans' ) );
    if ( ! in_array( $font_disp, $allowed_fonts, true ) ) {
        $font_disp = 'Plus Jakarta Sans';
    }
    $font_body = sanitize_text_field( (string) ( $raw['fontBody'] ?? 'Plus Jakarta Sans' ) );
    if ( ! in_array( $font_body, $allowed_fonts, true ) ) {
        $font_body = 'Plus Jakarta Sans';
    }
    $scale = sanitize_key( (string) ( $raw['fontScale'] ?? 'standard' ) );
    if ( ! in_array( $scale, array( 'compact', 'standard', 'large' ), true ) ) {
        $scale = 'standard';
    }
    return array(
        'themeId'                => $theme_id,
        'brandName'              => sanitize_text_field( (string) ( $raw['brandName'] ?? '' ) ),
        'tagline'                => sanitize_text_field( (string) ( $raw['tagline'] ?? '' ) ),
        'logoUrl'                => esc_url_raw( (string) ( $raw['logoUrl'] ?? '' ) ),
        'heroImageUrl'           => esc_url_raw( (string) ( $raw['heroImageUrl'] ?? '' ) ),
        'storyImageUrl'          => esc_url_raw( (string) ( $raw['storyImageUrl'] ?? '' ) ),
        'heroHeadline'           => sanitize_text_field( (string) ( $raw['heroHeadline'] ?? '' ) ),
        'heroSubheadline'        => sanitize_textarea_field( (string) ( $raw['heroSubheadline'] ?? '' ) ),
        'fontDisplay'            => $font_disp,
        'fontDisplayWeight'      => $weight,
        'fontBody'               => $font_body,
        'fontScale'              => $scale,
        'primaryColorOverride'   => (string) sanitize_hex_color( (string) ( $raw['primaryColorOverride'] ?? '' ) ),
        'secondaryColorOverride' => (string) sanitize_hex_color( (string) ( $raw['secondaryColorOverride'] ?? '' ) ),
        'accentColorOverride'    => (string) sanitize_hex_color( (string) ( $raw['accentColorOverride'] ?? '' ) ),
        'bgColorOverride'        => (string) sanitize_hex_color( (string) ( $raw['bgColorOverride'] ?? '' ) ),
        'showCheckeredRibbon'    => ! empty( $raw['showCheckeredRibbon'] ),
        'showFoodPattern'        => ! empty( $raw['showFoodPattern'] ),
        'address'                => sanitize_text_field( (string) ( $raw['address'] ?? '' ) ),
        'hours'                  => sanitize_text_field( (string) ( $raw['hours'] ?? '' ) ),
        'phone'                  => sanitize_text_field( (string) ( $raw['phone'] ?? '' ) ),
        'mapsUrl'                => esc_url_raw( (string) ( $raw['mapsUrl'] ?? '' ) ),
        'googleReviewUrl'        => esc_url_raw( (string) ( $raw['googleReviewUrl'] ?? '' ) ),
        'instagram'              => esc_url_raw( (string) ( $raw['instagram'] ?? '' ) ),
        'tiktok'                 => esc_url_raw( (string) ( $raw['tiktok'] ?? '' ) ),
        'facebook'               => esc_url_raw( (string) ( $raw['facebook'] ?? '' ) ),
        'webEnableStorySection'  => ! empty( $raw['webEnableStorySection'] ),
        'webEnableReviewsSection'=> ! empty( $raw['webEnableReviewsSection'] ),
        'webShowBestSellersCount'=> max( 4, min( 8, intval( $raw['webShowBestSellersCount'] ?? 6 ) ) ),
    );
}

/**
 * Enregistre un brouillon sans impacter les visiteurs publics.
 */
function pizza_hub_vb_save_draft( $page_key, $site_raw, $globals_raw, $blocks_raw ) {
    $key     = pizza_hub_vb_normalize_page_key( $page_key );
    $site    = pizza_hub_vb_sanitize_site( $site_raw );
    $globals = pizza_hub_vb_sanitize_globals( $globals_raw );
    $blocks  = function_exists( 'pizza_hub_vb_sanitize_blocks' ) ? pizza_hub_vb_sanitize_blocks( $blocks_raw ) : array();

    update_option( 'pizza_hub_vb_site_draft', $site, false );
    update_option( 'pizza_hub_vb_globals_draft', $globals, false );

    if ( 'front' === $key ) {
        update_option( 'pizza_hub_vb_front_layout_draft', $blocks, false );
    } else {
        update_post_meta( absint( $key ), '_ph_vb_layout_draft', $blocks );
    }

    return array( 'saved_at' => wp_date( 'H:i:s' ), 'blocks_count' => count( $blocks ) );
}

/**
 * Publie de façon atomique et bidirectionnelle vers la source de vérité unique :
 * `pizza_hub_modular_config` + `pizza_hub_branding` + Node.js + `pizza_hub_vb_globals` + layout de page.
 */
function pizza_hub_vb_publish( $page_key, $site_raw, $globals_raw, $blocks_raw, $save_layout = true ) {
    $key     = pizza_hub_vb_normalize_page_key( $page_key );
    $site    = pizza_hub_vb_sanitize_site( $site_raw );
    $globals = pizza_hub_vb_sanitize_globals( $globals_raw );
    $blocks  = function_exists( 'pizza_hub_vb_sanitize_blocks' ) ? pizza_hub_vb_sanitize_blocks( $blocks_raw ) : array();

    // Synchronisation bidirectionnelle : si le bloc Hero ou Story d'accueil est modifié, répercuter dans site/branding
    if ( 'front' === $key && ! empty( $blocks ) ) {
        foreach ( $blocks as $b ) {
            if ( 'hero_banner' === ( $b['type'] ?? '' ) && ! empty( $b['content'] ) ) {
                if ( ! empty( $b['content']['title'] ) ) $site['heroHeadline'] = sanitize_text_field( (string) $b['content']['title'] );
                if ( isset( $b['content']['subtitle'] ) ) $site['heroSubheadline'] = sanitize_textarea_field( (string) $b['content']['subtitle'] );
                if ( ! empty( $b['content']['image_url'] ) ) $site['heroImageUrl'] = esc_url_raw( (string) $b['content']['image_url'] );
            } elseif ( 'story_split' === ( $b['type'] ?? '' ) && ! empty( $b['content']['image_url'] ) ) {
                $site['storyImageUrl'] = esc_url_raw( (string) $b['content']['image_url'] );
            }
        }
    }

    // 1. Écriture dans `pizza_hub_modular_config` + synchro Node `/api/tenant/config`
    if ( function_exists( 'pizza_hub_get_modular_config' ) && function_exists( 'pizza_hub_save_and_sync_modular_config' ) ) {
        $mod = pizza_hub_get_modular_config();
        $mod['design']['themeId']                = $site['themeId'];
        $mod['design']['brandName']              = $site['brandName'];
        $mod['design']['tagline']                = $site['tagline'];
        $mod['design']['logoUrl']                = $site['logoUrl'];
        $mod['design']['heroImageUrl']           = $site['heroImageUrl'];
        $mod['design']['storyImageUrl']          = $site['storyImageUrl'];
        $mod['design']['fontDisplay']            = $site['fontDisplay'];
        $mod['design']['fontDisplayWeight']      = $site['fontDisplayWeight'];
        $mod['design']['fontBody']               = $site['fontBody'];
        $mod['design']['fontScale']              = $site['fontScale'];
        $mod['design']['primaryColorOverride']   = $site['primaryColorOverride'];
        $mod['design']['secondaryColorOverride'] = $site['secondaryColorOverride'];
        $mod['design']['bgColorOverride']        = $site['bgColorOverride'];
        $mod['design']['googleReviewUrl']        = $site['googleReviewUrl'];

        $mod['modules']['webEnableStorySection']           = $site['webEnableStorySection'];
        $mod['modules']['webEnableReviewsSection']         = $site['webEnableReviewsSection'];
        $mod['modules']['webShowHomepageBestSellersCount'] = $site['webShowBestSellersCount'];
        $mod['modules']['googleReviewUrl']                 = $site['googleReviewUrl'];

        pizza_hub_save_and_sync_modular_config( $mod );
    }

    // 2. Compléter `pizza_hub_branding` (coordonnées, réseaux, textes hero, ruban/motif, accent) + synchro Node `/api/tenant/theme`
    $branding = function_exists( 'pizza_hub_get_branding' ) ? pizza_hub_get_branding() : get_option( 'pizza_hub_branding', array() );
    if ( ! is_array( $branding ) ) {
        $branding = array();
    }
    $branding['active_template']          = $site['themeId'];
    $branding['theme_preset']             = $site['themeId'];
    $branding['brand_name']               = $site['brandName'];
    $branding['tagline']                  = $site['tagline'];
    $branding['logo_url']                 = $site['logoUrl'];
    $branding['hero_image_url']           = $site['heroImageUrl'];
    $branding['story_image_url']          = $site['storyImageUrl'];
    $branding['hero_headline']            = $site['heroHeadline'];
    $branding['hero_subheadline']         = $site['heroSubheadline'];
    $branding['heading_font']             = $site['fontDisplay'];
    $branding['heading_font_weight']      = $site['fontDisplayWeight'];
    $branding['body_font']                = $site['fontBody'];
    $branding['font_scale']               = $site['fontScale'];
    $branding['primary_color_override']   = $site['primaryColorOverride'];
    $branding['secondary_color_override'] = $site['secondaryColorOverride'];
    $branding['accent_color_override']    = $site['accentColorOverride'];
    $branding['bg_color_override']        = $site['bgColorOverride'];
    $branding['show_checkered_ribbon']    = $site['showCheckeredRibbon'] ? 1 : 0;
    $branding['show_food_pattern']        = $site['showFoodPattern'] ? 1 : 0;
    $branding['address']                  = $site['address'];
    $branding['hours']                    = $site['hours'];
    $branding['phone']                    = $site['phone'];
    $branding['maps_url']                 = $site['mapsUrl'];
    $branding['instagram']                = $site['instagram'];
    $branding['tiktok']                   = $site['tiktok'];
    $branding['facebook']                 = $site['facebook'];

    if ( function_exists( 'pizza_hub_sync_branding_and_save' ) ) {
        pizza_hub_sync_branding_and_save( $branding );
    } else {
        update_option( 'pizza_hub_branding', $branding );
    }

    // 3. Publier les réglages globaux additifs & purger les brouillons
    update_option( 'pizza_hub_vb_globals', $globals );
    delete_option( 'pizza_hub_vb_site_draft' );
    delete_option( 'pizza_hub_vb_globals_draft' );

    // 4. Publier le layout UX Blocks de la page active
    if ( $save_layout && ! empty( $blocks ) ) {
        if ( 'front' === $key ) {
            update_option( 'pizza_hub_vb_front_layout', $blocks );
            delete_option( 'pizza_hub_vb_front_layout_draft' );
        } else {
            $pid = absint( $key );
            update_post_meta( $pid, '_ph_vb_layout', $blocks );
            delete_post_meta( $pid, '_ph_vb_layout_draft' );
        }
    }

    if ( function_exists( 'pizza_hub_flush_seo_schema_cache' ) ) {
        pizza_hub_flush_seo_schema_cache();
    }

    // 5. Enregistrer automatiquement un point de restauration (Snapshot horodaté, 10 max)
    pizza_hub_vb_create_snapshot( $key, $site, $globals, $blocks, 'Publication du ' . wp_date( 'd/m à H:i' ) );

    return array(
        'published_at' => wp_date( 'd/m/Y à H:i:s' ),
        'blocks_count' => count( $blocks ),
        'snapshots'    => pizza_hub_vb_list_snapshots_meta(),
    );
}

/**
 * Crée un point de restauration horodaté (conserve les 10 derniers snapshots).
 */
function pizza_hub_vb_create_snapshot( $page_key, $site, $globals, $blocks, $label = '' ) {
    $snaps = get_option( 'pizza_hub_vb_snapshots', array() );
    if ( ! is_array( $snaps ) ) {
        $snaps = array();
    }
    $entry = array(
        'id'       => 'snap_' . substr( md5( uniqid( '', true ) ), 0, 8 ),
        'label'    => sanitize_text_field( '' !== trim( $label ) ? $label : ( 'Sauvegarde du ' . wp_date( 'd/m à H:i' ) ) ),
        'at'       => wp_date( 'd/m/Y H:i' ),
        'pageKey'  => pizza_hub_vb_normalize_page_key( $page_key ),
        'site'     => $site,
        'globals'  => $globals,
        'blocks'   => $blocks,
    );
    array_unshift( $snaps, $entry );
    $snaps = array_slice( $snaps, 0, 10 );
    update_option( 'pizza_hub_vb_snapshots', $snaps, false );
    return $entry;
}

/**
 * Retourne la liste légère (métadonnées) des points de restauration disponibles.
 */
function pizza_hub_vb_list_snapshots_meta() {
    $snaps = get_option( 'pizza_hub_vb_snapshots', array() );
    if ( ! is_array( $snaps ) ) {
        return array();
    }
    return array_values( array_map( function( $s ) {
        return array(
            'id'      => $s['id'] ?? '',
            'label'   => $s['label'] ?? 'Sauvegarde',
            'at'      => $s['at'] ?? '',
            'pageKey' => $s['pageKey'] ?? 'front',
            'count'   => is_array( $s['blocks'] ?? null ) ? count( $s['blocks'] ) : 0,
        );
    }, $snaps ) );
}

/**
 * Restaure un point de restauration complet (site + globals + blocs de la page) en 1 clic.
 */
function pizza_hub_vb_restore_snapshot( $snap_id ) {
    $snaps = get_option( 'pizza_hub_vb_snapshots', array() );
    if ( ! is_array( $snaps ) ) {
        return false;
    }
    foreach ( $snaps as $s ) {
        if ( ( $s['id'] ?? '' ) === $snap_id ) {
            $key = pizza_hub_vb_normalize_page_key( $s['pageKey'] ?? 'front' );
            pizza_hub_vb_save_draft( $key, $s['site'] ?? array(), $s['globals'] ?? array(), $s['blocks'] ?? array() );
            return $s;
        }
    }
    return false;
}

/**
 * Réinitialise uniquement les surcharges globales de design (couleurs, typo, header/footer)
 * vers les valeurs propres du thème actif, sans toucher aux produits WooCommerce.
 */
function pizza_hub_vb_reset_all_design() {
    delete_option( 'pizza_hub_vb_globals' );
    delete_option( 'pizza_hub_vb_globals_draft' );
    delete_option( 'pizza_hub_vb_site_draft' );

    if ( function_exists( 'pizza_hub_get_modular_config' ) && function_exists( 'pizza_hub_save_and_sync_modular_config' ) ) {
        $mod = pizza_hub_get_modular_config();
        $mod['design']['fontDisplay']            = 'Plus Jakarta Sans';
        $mod['design']['fontDisplayWeight']      = 700;
        $mod['design']['fontBody']               = 'Plus Jakarta Sans';
        $mod['design']['fontScale']              = 'standard';
        $mod['design']['primaryColorOverride']   = '';
        $mod['design']['secondaryColorOverride'] = '';
        $mod['design']['bgColorOverride']        = '';
        pizza_hub_save_and_sync_modular_config( $mod );
    }
    $branding = get_option( 'pizza_hub_branding', array() );
    if ( is_array( $branding ) ) {
        $branding['primary_color_override']   = '';
        $branding['secondary_color_override'] = '';
        $branding['accent_color_override']    = '';
        $branding['bg_color_override']        = '';
        $branding['heading_font']             = 'Plus Jakarta Sans';
        $branding['body_font']                = 'Plus Jakarta Sans';
        $branding['heading_font_weight']      = 700;
        if ( function_exists( 'pizza_hub_sync_branding_and_save' ) ) {
            pizza_hub_sync_branding_and_save( $branding );
        } else {
            update_option( 'pizza_hub_branding', $branding );
        }
    }
    return true;
}

/**
 * Réinitialise le layout personnalisé d'une page vers son rendu natif d'origine.
 */
function pizza_hub_vb_reset_page_layout( $page_key = 'front' ) {
    $key = pizza_hub_vb_normalize_page_key( $page_key );
    if ( 'front' === $key ) {
        delete_option( 'pizza_hub_vb_front_layout' );
        delete_option( 'pizza_hub_vb_front_layout_draft' );
    } else {
        $pid = absint( $key );
        delete_post_meta( $pid, '_ph_vb_layout' );
        delete_post_meta( $pid, '_ph_vb_layout_draft' );
    }
    return true;
}
