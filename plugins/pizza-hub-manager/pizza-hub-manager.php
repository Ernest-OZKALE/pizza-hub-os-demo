<?php
/**
 * Plugin Name: Pizza Hub OS — Suite Restaurant Tout-en-Un
 * Plugin URI:  https://pizza.nodecore.dev/
 * Description: Pilotez votre restaurant sans commission depuis WordPress : commande en ligne, borne tactile, caisse POS, écran cuisine KDS, TV 4K, studio menu papier A4, SEO local, optimisation auto des photos et formation équipe.
 * Version:     1.0.0
 * Author:      Ernest OZKALE
 * Author URI:  https://www.linkedin.com/in/ernest-ozkale/
 * Text Domain: pizza-hub
 * Requires at least: 6.0
 * Requires PHP: 7.4
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

define( 'PIZZA_HUB_VERSION', '1.0.0' );
define( 'PIZZA_HUB_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'PIZZA_HUB_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

/**
 * Remplace la fenêtre « Afficher les détails » par un lien direct vers la landing page Pizza Hub OS
 * et ajoute un raccourci « Ouvrir Pizza Hub OS » dans la liste des extensions WordPress.
 */
add_filter( 'plugin_row_meta', 'pizza_hub_clean_plugin_row_meta', 20, 2 );
function pizza_hub_clean_plugin_row_meta( $links, $file ) {
    if ( plugin_basename( __FILE__ ) !== $file ) {
        return $links;
    }
    $cleaned = array();
    foreach ( $links as $link ) {
        if ( false !== strpos( $link, 'tab=plugin-information' ) ) {
            continue;
        }
        if ( false !== strpos( $link, 'pizza.nodecore.dev' ) ) {
            continue;
        }
        $cleaned[] = $link;
    }
    $cleaned[] = '<a href="https://pizza.nodecore.dev/" target="_blank" rel="noopener">Aller sur le site</a>';
    return $cleaned;
}

add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), 'pizza_hub_plugin_action_links' );
function pizza_hub_plugin_action_links( $links ) {
    $open_link = '<a href="' . esc_url( admin_url( 'admin.php?page=pizza-hub-os' ) ) . '" style="font-weight:700;color:#1C1917;">Ouvrir Pizza Hub OS</a>';
    array_unshift( $links, $open_link );
    return $links;
}

/**
 * Retourne les réglages Marque Blanche fusionnés avec les valeurs par défaut.
 */
function pizza_hub_get_branding() {
    $defaults = array(
        'brand_name'       => 'Napoli Crust',
        'tagline'          => 'Four Napolitain 450°C • Fait Minute',
        'logo_id'          => 0,
        'logo_url'         => '',
        'hero_image_id'    => 0,
        'hero_image_url'   => '',
        'hero_video_url'   => '',
        'hero_title'       => 'Napoli Crust',
        'hero_subtitle'    => 'Four Napolitain 450°C — Pâte artisanale maturée 48 heures, façonnée à la main et cuite minute à la commande.',
        'show_bestsellers' => 1,
        'show_commitments' => 1,
        'show_infos'       => 1,
        'address'          => '48 Avenue de la République, 93170 Bagnolet',
        'hours'            => 'Lun - Dim : 11h30 - 14h30 • 18h00 - 23h00',
        'phone'            => '01 48 55 12 34',
        'active_template'  => 'coral-smash',
        'theme_preset'     => 'coral-smash',
        'bg_color'         => '#FAFAFA',
        'surface_color'    => '#FFFFFF',
        'text_color'       => '#141416',
        'muted_color'      => '#636773',
        'border_color'     => '#ECEEF2',
        'primary_color'    => '#FF4D1C',
        'secondary_color'  => '#141416',
        'heading_font'     => 'Space Grotesk',
        'body_font'        => 'Plus Jakarta Sans',
        'card_radius'      => 14,
        'shadow_style'     => 'soft',
        'header_style'     => 'sticky-white',
        'hero_style'       => 'fullscreen',
        'grid_cols'        => 4,
        'theme_mode'       => 'light',
        'ticker_text'      => 'PÂTE MATURÉE 48H // 100 % BŒUF & VOLAILLE // CUISSON FOUR PIERRE 450°C',
        'logo_emoji'       => 'NC',
        'social_instagram' => '',
        'social_tiktok'    => '',
        'social_facebook'  => '',
        'maps_url'         => '',
    );
    $saved = get_option( 'pizza_hub_branding', array() );
    if ( ! is_array( $saved ) ) {
        $saved = array();
    }
    $merged = wp_parse_args( $saved, $defaults );
    if ( function_exists( 'pizza_hub_normalize_template_slug' ) ) {
        $tpl_candidate = ! empty( $saved['active_template'] ) ? $saved['active_template'] : ( $saved['theme_preset'] ?? 'flagship-urban' );
        $merged['active_template'] = pizza_hub_normalize_template_slug( $tpl_candidate );
        $merged['theme_preset']    = $merged['active_template'];
    }
    return $merged;
}

/**
 * Activation : options par défaut et page Suivi Commande.
 */
register_activation_hook( __FILE__, 'pizza_hub_activate_plugin' );
function pizza_hub_activate_plugin() {
    if ( false === get_option( 'pizza_hub_store_status' ) ) {
        update_option( 'pizza_hub_store_status', 'active' );
    }

    if ( false === get_option( 'pizza_hub_branding' ) ) {
        update_option( 'pizza_hub_branding', pizza_hub_get_branding() );
    }

    if ( false === get_option( 'pizza_hub_hardware' ) ) {
        update_option( 'pizza_hub_hardware', array(
            'node_endpoint'    => '',
            'tenant_id'        => 'default',
            'license_key'      => '',
            'webhook_secret'   => wp_generate_password( 24, false ),
            'printer_ip'       => '192.168.1.200',
            'printer_port'     => 9100,
            'use_local_bridge' => 1,
        ) );
    }

    pizza_hub_ensure_default_pages();
    if ( function_exists( 'pizza_hub_install_demo_site_pages' ) ) {
        pizza_hub_install_demo_site_pages();
    }
}

add_action( 'init', 'pizza_hub_ensure_default_pages' );
function pizza_hub_ensure_default_pages() {
    if ( ! get_page_by_path( 'commander' ) ) {
        wp_insert_post( array(
            'post_title'   => 'Commander',
            'post_name'    => 'commander',
            'post_status'  => 'publish',
            'post_type'    => 'page',
            'post_content' => '',
        ) );
    }
    if ( ! get_page_by_path( 'suivi-commande' ) ) {
        wp_insert_post( array(
            'post_title'   => 'Suivi de Commande',
            'post_name'    => 'suivi-commande',
            'post_status'  => 'publish',
            'post_type'    => 'page',
            'post_content' => '',
        ) );
    }
    if ( ! get_page_by_path( 'suivi' ) ) {
        wp_insert_post( array(
            'post_title'   => 'Suivi Commande en Direct',
            'post_name'    => 'suivi',
            'post_status'  => 'publish',
            'post_type'    => 'page',
            'post_content' => '[pizza_hub_tracker]',
        ) );
    }
}

/**
 * Générateur idempotent de toutes les pages utiles d'un site complet de restaurant + 2 articles de blog SEO.
 */
function pizza_hub_install_demo_site_pages() {
    $branding   = pizza_hub_get_branding();
    $brand_name = $branding['brand_name'] ?? 'Napoli Crust';
    $address    = $branding['address'] ?? '48 Avenue de la République, 93170 Bagnolet';
    $hours      = $branding['hours'] ?? 'Lun - Dim : 11h30 - 14h30 • 18h00 - 23h00';
    $phone      = $branding['phone'] ?? '01 48 55 12 34';

    $pages = array(
        'la-carte' => array(
            'title'   => 'La Carte',
            'content' => '[pizza_hub_page_catalog mode="full"]',
        ),
        'formules' => array(
            'title'   => 'Formules & Promos',
            'content' => '[pizza_hub_page_catalog mode="formules"]',
        ),
        'notre-histoire' => array(
            'title'   => 'Notre Histoire & Savoir-Faire',
            'content' => '<!-- wp:heading --><h2>L\'exigence d\'une pâte artisanale maturée 48 heures</h2><!-- /wp:heading -->'
                . '<!-- wp:paragraph --><p>Chez <strong>' . esc_html( $brand_name ) . '</strong>, chaque pizza commence par un pétrissage quotidien à partir de farines italiennes sélectionnées, d\'eau filtrée, de sel marin et d\'une pointe de levain naturel. Notre pâte repose ensuite pendant <strong>48 heures à température contrôlée</strong> pour développer des arômes uniques et garantir une légèreté incomparable.</p><!-- /wp:paragraph -->'
                . '<!-- wp:columns --><div class="wp-block-columns"><!-- wp:column --><div class="wp-block-column"><h3>1. Cuisson sur Pierre à 450°C</h3><p>Nos pizzas sont façonnées exclusivement à la main (jamais au rouleau) puis saisies à 450°C pendant 90 secondes pour obtenir une corniche alvéolée et croustillante.</p></div><!-- /wp:column --><!-- wp:column --><div class="wp-block-column"><h3>2. Ingrédients AOP &amp; Produits Frais</h3><p>Toutes nos recettes sont élaborées à partir d\'ingrédients frais et de fromages AOP rigoureusement sélectionnés (Fior di Latte, Burrata des Pouilles, Parmigiano Reggiano).</p></div><!-- /wp:column --></div><!-- /wp:columns -->'
                . '<!-- wp:quote --><blockquote class="wp-block-quote"><p>« Une grande pizza repose sur trois piliers : le temps donné à la pâte, la pureté des ingrédients et la maîtrise du feu. »</p><cite>L\'équipe ' . esc_html( $brand_name ) . '</cite></blockquote><!-- /wp:quote -->',
        ),
        'infos-acces' => array(
            'title'   => 'Infos Pratiques & Accès',
            'content' => '[pizza_hub_page_infos]',
        ),
        'contact' => array(
            'title'   => 'Contact & Privatisation',
            'content' => '[pizza_hub_page_contact]',
        ),
        'faq-allergenes' => array(
            'title'   => 'FAQ & Allergènes',
            'content' => '[pizza_hub_page_faq]',
        ),
        'actualites' => array(
            'title'   => 'Actualités & Secrets du Chef',
            'content' => '[pizza_hub_page_blog]',
        ),
        'suivi' => array(
            'title'   => 'Suivi Commande en Direct',
            'content' => '[pizza_hub_tracker]',
        ),
        'mentions-legales' => array(
            'title'   => 'Mentions Légales',
            'content' => '<h2>1. Éditeur du site</h2><p>Le présent site de commande en ligne est édité par l\'enseigne <strong>' . esc_html( $brand_name ) . '</strong>, située au ' . esc_html( $address ) . ' — Téléphone : ' . esc_html( $phone ) . '.</p>'
                . '<h2>2. Système de commande &amp; KDS</h2><p>Propulsé par la suite logicielle <strong>Pizza Hub OS</strong> (commande Click &amp; Collect, Borne tactile et suivi de préparation cuisine en temps réel).</p>'
                . '<h2>3. Protection des données personnelles (RGPD)</h2><p>Les informations recueillies lors de votre commande (prénom, téléphone) sont strictement limitées à la préparation, l\'appel au comptoir et le suivi de votre ticket de commande.</p>',
        ),
        'cgv' => array(
            'title'   => 'Conditions Générales de Vente (CGV)',
            'content' => '<h2>Article 1 — Objet</h2><p>Les présentes Conditions Générales de Vente régissent l\'ensemble des commandes passées en ligne ou sur borne auprès du restaurant <strong>' . esc_html( $brand_name ) . '</strong>.</p>'
                . '<h2>Article 2 — Prix &amp; Formules</h2><p>Tous nos prix sont affichés en Euros TTC (TVA restauration incluse). Les remises liées aux Formules (Solo, Duo, Famille, Midi, Étudiant, Box Partage) sont appliquées automatiquement dans le panier.</p>'
                . '<h2>Article 3 — Préparation &amp; Retrait</h2><p>Dès validation de votre commande, votre ticket est transmis instantanément sur l\'écran cuisine (KDS). Le délai moyen de préparation est de 12 à 18 minutes.</p>',
        ),
    );

    $created_count = 0;
    foreach ( $pages as $slug => $spec ) {
        $existing = get_page_by_path( $slug );
        if ( ! $existing ) {
            wp_insert_post( array(
                'post_title'   => $spec['title'],
                'post_name'    => $slug,
                'post_status'  => 'publish',
                'post_type'    => 'page',
                'post_content' => $spec['content'],
            ) );
            $created_count++;
        } elseif ( '' === trim( (string) $existing->post_content ) ) {
            wp_update_post( array(
                'ID'           => $existing->ID,
                'post_content' => $spec['content'],
            ) );
        }
    }

    // Création idempotente de 2 articles de blog SEO local
    $demo_posts = array(
        'secret-pate-maturee-48h-four-450' => array(
            'title'   => 'Pourquoi notre pâte à pizza mature 48 heures avant d\'entrer au four à 450°C',
            'excerpt' => 'Découvrez comment la fermentation lente de 48 heures transforme la digestibilité, le croustillant et le goût de nos pizzas artisanales.',
            'content' => '<p>Une pâte à pizza pressée est une pâte difficile à digérer. C\'est pourquoi notre atelier pétrit chaque fournée <strong>48 heures à l\'avance</strong> avec une hydratation élevée (70 %) et une fermentation lente au froid.</p>'
                . '<h3>Que se passe-t-il pendant ces 48 heures ?</h3>'
                . '<ul><li>Les enzymes naturelles prédigèrent les amidons complexes, rendant la pâte ultra-légère.</li><li>Le réseau glutineux s\'assouplit pour permettre un étalage manuel qui préserve toutes les bulles d\'air dans la corniche (le fameux <em>cornicione</em>).</li><li>À 450°C sur pierre réfractaire, la saisie thermique en 90 secondes caramélise l\'extérieur tout en gardant un cœur fondant.</li></ul>'
                . '<p>Venez goûter la différence dès aujourd\'hui sur place ou en Click &amp; Collect !</p>',
        ),
        'nouvelles-recettes-signatures-truffe-burrata' => array(
            'title'   => 'Nouvelles Recettes Signatures : Truffe Noire, Burrata des Pouilles & Pistaches de Bronte',
            'excerpt' => 'Zoom sur nos créations signatures : crème de truffe d\'été, burrata entière déposée après cuisson et pistaches de Bronte.',
            'content' => '<p>Notre carte s\'enrichit de nouvelles recettes signatures élaborées avec des produits frais d\'exception.</p>'
                . '<h3>Les incontournables de la saison</h3>'
                . '<ul><li><strong>La Tartufo &amp; Burrata :</strong> base crème de truffe parfumée, mozzarella fior di latte, champignons frais et burrata crémeuse déposée à la sortie du four.</li><li><strong>La Pistacchio &amp; Bresaola :</strong> bresaola de bœuf affinée, éclats de pistaches torréfiées et copeaux de Parmigiano Reggiano.</li><li><strong>Les Panuozzos Four 450°C :</strong> notre pain à pizza façonné minute, doré au four et garni d\'ingrédients frais.</li></ul>',
        ),
    );

    foreach ( $demo_posts as $post_slug => $pspec ) {
        $found = get_posts( array(
            'name'        => $post_slug,
            'post_type'   => 'post',
            'post_status' => 'any',
            'numberposts' => 1,
        ) );
        if ( empty( $found ) ) {
            wp_insert_post( array(
                'post_title'   => $pspec['title'],
                'post_name'    => $post_slug,
                'post_excerpt' => $pspec['excerpt'],
                'post_content' => $pspec['content'],
                'post_status'  => 'publish',
                'post_type'    => 'post',
            ) );
            $created_count++;
        }
    }

    return $created_count;
}

/**
 * Envoi d'un webhook HTTP vers Node.js (:3000)
 */
function pizza_hub_send_node_webhook( $event, $data = array() ) {
    $hardware      = get_option( 'pizza_hub_hardware', array() );
    $node_endpoint = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $secret        = $hardware['webhook_secret'] ?? '';
    $tenant_id     = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key   = sanitize_text_field( $hardware['license_key'] ?? '' );

    $target_url = $node_endpoint . '/api/webhook/' . sanitize_key( $event ) . '?tenant=' . rawurlencode( $tenant_id );
    $payload    = array(
        'event'     => sanitize_key( $event ),
        'tenant_id' => $tenant_id,
        'timestamp' => time(),
        'secret'    => $secret,
        'data'      => $data,
    );

    $response = wp_remote_post( $target_url, array(
        'body'      => wp_json_encode( $payload ),
        'headers'   => array(
            'Content-Type'  => 'application/json',
            'X-Pizza-Hub'   => 'Webhook',
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'timeout'   => 3,
        'blocking'  => false,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    ) );

    if ( is_wp_error( $response ) ) {
        error_log( '[Pizza Hub Webhook Error] ' . $target_url . ' : ' . $response->get_error_message() );
        return array( 'success' => false, 'error' => $response->get_error_message() );
    }

    return array( 'success' => true );
}

/**
 * Inclusion des modules métier (durcissement sécurité chargé en premier)
 */
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/security-hardening.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/api-endpoints.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-allergens.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-dashboard.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-menu-editor.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-menu-studio.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/visual-builder/bootstrap.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-welcome-tour.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/theme-presets.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-control-center.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-whitelabel.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-apps-hub.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-recipes.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-staff.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-promos.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-loyalty.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/loyalty-digital-card.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-tables.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-onboarding.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-opening-checklist.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-guides.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-inventory.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-delivery.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/seo-and-media-optimizer.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/admin-recommended-plugins.php';
require_once PIZZA_HUB_PLUGIN_DIR . 'includes/auto-updater.php';

/**
 * Chargement médiathèque & QR Code sur les pages Pizza Hub OS
 */
add_action( 'admin_enqueue_scripts', 'pizza_hub_enqueue_admin_assets' );
function pizza_hub_enqueue_admin_assets( $hook ) {
    if ( false === strpos( (string) $hook, 'pizza-hub' ) ) {
        return;
    }
    wp_enqueue_media();
    wp_enqueue_script(
        'pizza-hub-qrcodejs',
        'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
        array(),
        '1.0.0',
        true
    );
}

/**
 * Menus Admin WordPress
 */
add_action( 'admin_menu', 'pizza_hub_register_admin_menu' );
function pizza_hub_register_admin_menu() {
    add_menu_page(
        'Pizza Hub OS',
        'Pizza Hub OS',
        'manage_options',
        'pizza-hub-os',
        'pizza_hub_render_admin_page',
        'dashicons-store',
        2
    );

    // 6 entrées primaires claires dans le menu WordPress (tous les autres outils restent accessibles dans la barre latérale et via Ctrl+K)
    add_submenu_page( 'pizza-hub-os', 'Tableau de bord', 'Tableau de bord', 'manage_options', 'pizza-hub-os', 'pizza_hub_render_admin_page' );
    add_submenu_page( 'pizza-hub-os', 'Mes Écrans (1-Clic)', 'Mes Écrans (1-Clic)', 'manage_options', 'pizza-hub-apps', function() {
        $_GET['tab'] = 'apps';
        pizza_hub_render_admin_page();
    } );
    add_submenu_page( 'pizza-hub-os', 'Studio Borne', 'Studio Borne', 'manage_options', 'pizza-hub-studio-borne', function() {
        $_GET['tab']    = 'control';
        $_GET['subtab'] = 'kiosk';
        pizza_hub_render_admin_page();
    } );
    add_submenu_page( 'pizza-hub-os', 'Éditeur Rapide Carte', 'Ma Carte (Prix)', 'manage_options', 'pizza-hub-menu-editor', function() {
        $_GET['tab'] = 'menu_editor';
        pizza_hub_render_admin_page();
    } );
    add_submenu_page( 'pizza-hub-os', 'Ruptures de stock', 'Ruptures de stock', 'manage_options', 'pizza-hub-ruptures', function() {
        $_GET['tab'] = 'mode86';
        pizza_hub_render_admin_page();
    } );
    add_submenu_page( 'pizza-hub-os', 'Design & Modules', 'Design & Modules', 'manage_options', 'pizza-hub-control-center', function() {
        $_GET['tab'] = 'control';
        pizza_hub_render_admin_page();
    } );
    add_submenu_page( 'pizza-hub-os', 'Réglages & TPE', 'Réglages & TPE', 'manage_options', 'pizza-hub-settings', function() {
        $_GET['tab'] = 'settings';
        pizza_hub_render_admin_page();
    } );
}

/**
 * Traitement des réglages techniques (onglet Réglages)
 */
add_action( 'admin_init', 'pizza_hub_handle_admin_saves' );
function pizza_hub_handle_admin_saves() {
    if ( ! isset( $_POST['pizza_hub_save_settings'] ) || ! check_admin_referer( 'pizza_hub_admin_action', 'pizza_hub_nonce' ) ) {
        return;
    }
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Accès refusé.' );
    }

    $current_hw  = get_option( 'pizza_hub_hardware', array() );
    $tenant_id   = sanitize_key( wp_unslash( $_POST['tenant_id'] ?? ( $current_hw['tenant_id'] ?? 'default' ) ) ) ?: 'default';
    $license_key = sanitize_text_field( wp_unslash( $_POST['license_key'] ?? ( $current_hw['license_key'] ?? '' ) ) );
    $hardware    = array(
        'node_endpoint'    => esc_url_raw( wp_unslash( $_POST['node_endpoint'] ?? ( $current_hw['node_endpoint'] ?? '' ) ) ),
        'tenant_id'        => $tenant_id,
        'license_key'      => $license_key,
        'webhook_secret'   => $current_hw['webhook_secret'] ?? wp_generate_password( 24, false ),
        'printer_ip'       => sanitize_text_field( wp_unslash( $_POST['printer_ip'] ?? ( $current_hw['printer_ip'] ?? '192.168.1.200' ) ) ),
        'printer_port'     => max( 1, absint( $_POST['printer_port'] ?? ( $current_hw['printer_port'] ?? 9100 ) ) ),
        'use_local_bridge' => ! empty( $_POST['use_local_bridge'] ) ? 1 : 0,
    );
    update_option( 'pizza_hub_hardware', $hardware );

    // Module 2 : Paiement Stripe (la clé secrète n'est jamais renvoyée dans le DOM, synchronisée côté Node.js)
    $cur_stripe = get_option( 'pizza_hub_stripe', array() );
    $st_mode    = ( 'live' === ( $_POST['stripe_mode'] ?? 'test' ) ) ? 'live' : 'test';
    $st_pk      = sanitize_text_field( wp_unslash( $_POST['stripe_publishable_key'] ?? '' ) );
    $st_sk      = sanitize_text_field( wp_unslash( $_POST['stripe_secret_key'] ?? '' ) );
    $st_wh      = sanitize_text_field( wp_unslash( $_POST['stripe_webhook_secret'] ?? '' ) );
    $stripe_opt = array(
        'mode'            => $st_mode,
        'publishable_key' => $st_pk,
        'has_secret'      => ( '' !== $st_sk ) ? 1 : ( '' === $st_pk ? 0 : (int) ( $cur_stripe['has_secret'] ?? 0 ) ),
        'has_webhook'     => ( '' !== $st_wh ) ? 1 : ( '' === $st_pk ? 0 : (int) ( $cur_stripe['has_webhook'] ?? 0 ) ),
    );
    update_option( 'pizza_hub_stripe', $stripe_opt );

    // Module 8 : Notifications SMS Webhook & Email Prêt
    $notif_opt = array(
        'sms_webhook_url'    => esc_url_raw( wp_unslash( $_POST['sms_webhook_url'] ?? '' ) ),
        'enable_ready_email' => ! empty( $_POST['enable_ready_email'] ) ? 1 : 0,
    );
    update_option( 'pizza_hub_notifications', $notif_opt );

    $node_url = rtrim( $hardware['node_endpoint'], '/' );
    wp_remote_post( $node_url . '/api/payments/config?tenant=' . rawurlencode( $tenant_id ), array(
        'body'      => wp_json_encode( array(
            'mode'            => $st_mode,
            'publishable_key' => $st_pk,
            'secret_key'      => $st_sk,
            'webhook_secret'  => $st_wh,
            'clear_keys'      => ( '' === $st_pk ),
        ) ),
        'headers'   => array(
            'Content-Type'  => 'application/json',
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'timeout'   => 4,
        'blocking'  => true,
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

    wp_safe_redirect( add_query_arg( array( 'page' => 'pizza-hub-os', 'tab' => 'settings', 'saved' => '1' ), admin_url( 'admin.php' ) ) );
    exit;
}

/**
 * Coque principale de l'administration Pizza Hub OS v10.3 — Navigation latérale gauche catégorisée (Design éditorial harmonisé).
 */
function pizza_hub_render_admin_page() {
    $active_tab   = isset( $_GET['tab'] ) ? sanitize_key( $_GET['tab'] ) : 'dashboard';
    $active_sub   = isset( $_GET['subtab'] ) ? sanitize_key( $_GET['subtab'] ) : '';
    $allowed_tabs = array( 'dashboard', 'menu_editor', 'control', 'onboarding', 'opening_checklist', 'whitelabel', 'apps', 'delivery', 'tables', 'recipes', 'inventory', 'staff', 'promos', 'loyalty', 'mode86', 'cash', 'guides', 'settings', 'training', 'recommended_plugins' );
    if ( ! in_array( $active_tab, $allowed_tabs, true ) ) {
        $active_tab = 'dashboard';
    }

    $store_status = get_option( 'pizza_hub_store_status', 'active' );
    $branding     = pizza_hub_get_branding();
    $hardware     = get_option( 'pizza_hub_hardware', array() );
    $ajax_nonce   = wp_create_nonce( 'pizza_hub_ajax_nonce' );
    $node_url     = rtrim( $hardware['node_endpoint'] ?? '', '/' );

    $ph_active_tenant = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $ph_svc_opt       = get_option( 'pizza_hub_service', array() );
    $ph_is_closed     = ! empty( $ph_svc_opt['orders_paused'] );

    $nav_groups = array(
        'Essentiel quotidien' => array(
            'dashboard' => array(
                'label'    => 'Tableau de bord',
                'note'     => 'CA du jour, modes Rush & mise en route',
                'desc'     => 'Activité en direct, chiffre d\'affaires du jour et ouverture des commandes.',
                'kw'       => 'accueil live ca commandes statistiques resume pause',
                'primary'  => true,
                'icon'     => '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
            ),
            'apps'      => array(
                'label'    => 'Lancer mes écrans',
                'note'     => 'Borne, Caisse POS, Cuisine KDS & TV',
                'desc'     => 'Ouvrez votre Borne tactile, Caisse POS, Cuisine KDS, TV 4K et Écran Livreur.',
                'kw'       => 'ecrans liens borne pos caisse kds cuisine tv livreur table qr',
                'primary'  => true,
                'icon'     => '<rect x="2" y="4" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="18" x2="12" y2="21"/>',
            ),
            'menu_editor' => array(
                'label'    => 'Gérer ma carte & prix',
                'note'     => 'Plats, photos, packs CSV, horaires & upsell',
                'desc'     => 'Ajoutez un plat avec photo, modifiez vos prix, chargez un pack métier CSV, réglez Dayparting et Upsell.',
                'kw'       => 'carte prix tarifs produits plats modifier editeur rapide bestseller csv pack',
                'primary'  => true,
                'icon'     => '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
            ),
            'paper_menu_a4' => array(
                'label'    => 'Créer mon menu papier (PDF)',
                'note'     => 'Studio 14 designs A4, set de table & flyer',
                'desc'     => 'Créez et imprimez votre carte papier A4, set de table ou flyer A5 parmi 14 designs.',
                'url'      => rtrim( $node_url ?: 'https://pizza.nodecore.dev', '/' ) . '/opening-checklist.html?tab=menu-print&tenant=' . rawurlencode( $ph_active_tenant ) . '&return_url=' . rawurlencode( admin_url( 'admin.php?page=pizza-hub-os' ) ),
                'target'   => '_blank',
                'kw'       => 'menu papier a4 flyer set table imprimer pdf canva design carte',
                'primary'  => true,
                'icon'     => '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/>',
            ),
            'mode86'    => array(
                'label'    => 'Ruptures de stock',
                'note'     => 'Couper un plat épuisé en 1 clic',
                'desc'     => 'Coupez ou remettez un plat en stock instantanément sur tous les écrans.',
                'kw'       => 'rupture epuise 86 couper plat indisponible stock rapide',
                'primary'  => true,
                'icon'     => '<circle cx="12" cy="12" r="9"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/>',
            ),
            'studio_kiosk' => array(
                'label'    => 'Design de la borne tactile',
                'note'     => '10 architectures borne avec aperçu direct',
                'desc'     => 'Personnalisez l\'apparence, les couleurs, les écrans et les 10 architectures de votre borne.',
                'url'      => admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=kiosk' ),
                'kw'       => 'borne studio design theme couleurs accueil panier totem ipad',
                'primary'  => true,
                'icon'     => '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
            ),
            'control'   => array(
                'label'    => 'Options par écran (Modules)',
                'note'     => 'Activer / masquer fonctions Web, POS, KDS, TV',
                'desc'     => 'Activez ou masquez chaque option sur le Site Web, la Borne, le POS, le KDS et la TV.',
                'kw'       => 'controle total modules boutons site web theme polices',
                'primary'  => true,
                'icon'     => '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
            ),
            'settings'  => array(
                'label'    => 'Connexion, imprimante & TPE',
                'note'     => 'Licence, 80mm, CB Stripe & diagnostic',
                'desc'     => 'Clé de licence, serveur Node, imprimante 80mm, TPE physique, Stripe et facturation.',
                'kw'       => 'reglages parametres licence serveur imprimante ticket 80mm tpe cb stripe',
                'primary'  => true,
                'icon'     => '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
            ),
            'training'  => array(
                'label'    => 'Formation équipe (A à Z)',
                'note'     => 'Cours POS & modules, quiz et mémos',
                'desc'     => 'Parcours complet avec fiches mémos imprimables et quiz pour former vos équipes sur le POS et chaque module.',
                'kw'       => 'formation academie cours tutoriel aide equipe caissier pos kds borne quiz memo',
                'primary'  => true,
                'icon'     => '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
            ),
        ),
        'Exploitation & Caisse' => array(
            'cash'      => array(
                'label'    => 'Clôture de caisse (2 min)',
                'note'     => 'Comptage espèces, écart & export Z CSV',
                'desc'     => 'Historique journalier, multi-TVA et export comptable CSV / Z.',
                'kw'       => 'caisse cloture z x tva comptabilite export csv fec',
                'icon'     => '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
            ),
            'delivery'  => array(
                'label'    => 'Zones de livraison & Livreurs',
                'note'     => 'Frais par code postal, livreur & HubRise',
                'desc'     => 'Zones et frais par code postal, écran mobile livreur et passerelle HubRise (Uber Eats / Deliveroo).',
                'kw'       => 'livraison zones code postal frais livreur uber eats deliveroo hubrise',
                'icon'     => '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
            ),
            'inventory' => array(
                'label'    => 'Stocks matières & Marges',
                'note'     => 'Ingrédients, alertes stock bas & coût plat',
                'desc'     => 'Suivi des matières premières, alertes seuil bas, auto-rupture et marges par plat.',
                'kw'       => 'stocks matieres premieres food cost marges couts ingredients',
                'icon'     => '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
            ),
            'staff'     => array(
                'label'    => 'Équipe & Codes PIN caisse',
                'note'     => 'Accès caissiers et codes de session POS',
                'desc'     => 'Gérez vos équipiers caisse et activez le code PIN si souhaité.',
                'kw'       => 'equipe personnel employes pin code acces caisse pos',
                'icon'     => '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
            ),
        ),
        'Site Web, Salle & Marketing' => array(
            'whitelabel' => array(
                'label'    => 'Personnaliser mon site web',
                'note'     => '10 ambiances vitrine, logo, couleurs & infos',
                'desc'     => 'Nom d\'enseigne, logo, adresse, horaires, téléphone et liens sociaux.',
                'kw'       => 'marque blanche nom logo adresse horaires telephone reseaux sociaux site vitrine theme',
                'icon'     => '<circle cx="12" cy="12" r="9"/><path d="M12 8v4l2.5 2.5"/>',
            ),
            'tables'    => array(
                'label'    => 'Plan de salle & QR Tables',
                'note'     => 'Chevalets QR à imprimer pour chaque table',
                'desc'     => 'Générez et imprimez les chevalets QR de commande à table.',
                'kw'       => 'tables qr code chevalet salle imprimer',
                'icon'     => '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><path d="M15 15h2v2h-2zm4 0h2v2h-2zm-4 4h2v2h-2zm4 0h2v2h-2z"/>',
            ),
            'recipes'   => array(
                'label'    => 'Fiches Recettes cuisine',
                'note'     => 'Grammages et étapes visibles sur KDS',
                'desc'     => 'Grammages et étapes de dressage consultables sur l\'écran KDS.',
                'kw'       => 'recettes fiches techniques grammages dressage cuisine',
                'icon'     => '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
            ),
            'promos'    => array(
                'label'    => 'Codes Promo & Happy Hour',
                'note'     => 'Coupons de réduction et offres horaires',
                'desc'     => 'Codes de réduction et offres horaires automatiques.',
                'kw'       => 'promos coupons code reduction happy hour remise',
                'icon'     => '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
            ),
            'loyalty'   => array(
                'label'    => 'Programme Fidélité clients',
                'note'     => 'Points par numéro de téléphone',
                'desc'     => 'Points fidélité par numéro de téléphone sans carte plastique.',
                'kw'       => 'fidelite points clients recompenses telephone',
                'icon'     => '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
            ),
        ),
        'Installation & Support' => array(
            'recommended_plugins' => array(
                'label'    => 'Extensions, SEO & Photos',
                'note'     => 'Stripe CB, Emails, Rank Math, RGPD, Backup & Photos',
                'desc'     => 'Installez en 1 clic les extensions recommandées et réglez le SEO Local Restaurant et l\'optimisation automatique des photos.',
                'kw'       => 'extensions plugins recommandes stripe paiement emails fluentsmtp seo rank math rgpd cookies complianz sauvegarde updraftplus photos optimisation',
                'icon'     => '<path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.8 5.5 21l2-7.5L2 9h7z"/>',
            ),
            'opening_checklist' => array(
                'label'    => 'Checklist d\'ouverture 360°',
                'note'     => '31 étapes matériel, 4G, caméras & légal',
                'desc'     => 'Préparation d\'ouverture (Vidéoprotection, Bipeurs, 4G, Démarches) et suivi d\'avancement.',
                'kw'       => 'checklist ouverture 360 bipeurs demarches cameras',
                'icon'     => '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
            ),
            'onboarding' => array(
                'label'    => 'Assistant de démarrage 1-Clic',
                'note'     => 'Relier votre restaurant en 3 étapes',
                'desc'     => 'Mise en route guidée en 3 étapes lors d\'une première installation.',
                'kw'       => 'assistant installation demarrage onboarding 1 clic',
                'icon'     => '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
            ),
            'guides'    => array(
                'label'    => 'Fiches pratiques & Support',
                'note'     => 'Documentation détaillée et aide technique',
                'desc'     => 'Explication de chaque fonction, fiche réflexe cuisine et contrôle technique.',
                'kw'       => 'guides aide formation diagnostic support technique',
                'icon'     => '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
            ),
        ),
    );

    $current_meta = array( 'label' => 'Tableau de bord', 'desc' => '' );
    foreach ( $nav_groups as $items ) {
        if ( 'control' === $active_tab && 'kiosk' === $active_sub && isset( $items['studio_kiosk'] ) ) {
            $current_meta = $items['studio_kiosk'];
            break;
        }
        if ( isset( $items[ $active_tab ] ) ) {
            $current_meta = $items[ $active_tab ];
            break;
        }
    }
    ?>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
    <style>
        .ph-wrap {
            --ph-adm-cream: #F7F7F8;
            --ph-adm-sand: #F4F4F5;
            --ph-adm-surface: #FFFFFF;
            --ph-adm-ink: #1C1917;
            --ph-adm-secondary: #57534E;
            --ph-adm-muted: #78716C;
            --ph-adm-border: rgba(28, 25, 23, 0.09);
            --ph-adm-accent: #B91C1C;
            --ph-adm-ease: cubic-bezier(0.23, 1, 0.32, 1);
            font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
            max-width: 1380px;
            margin: 18px 20px 40px 0;
            background: var(--ph-adm-cream);
            border: 1px solid var(--ph-adm-border);
            border-radius: 18px;
            color: var(--ph-adm-ink);
            box-sizing: border-box;
            overflow: hidden;
            display: grid;
            grid-template-columns: 262px minmax(0, 1fr);
            min-height: 78vh;
        }
        @media (max-width: 1020px) {
            .ph-wrap { grid-template-columns: 1fr; }
            .ph-sidebar { border-right: none !important; border-bottom: 1px solid var(--ph-adm-border); position: static !important; max-height: none !important; }
        }
        .ph-sidebar {
            background: var(--ph-adm-surface);
            border-right: 1px solid var(--ph-adm-border);
            padding: 20px 14px 22px;
            display: flex;
            flex-direction: column;
            gap: 18px;
            position: sticky;
            top: 32px;
            align-self: start;
            max-height: calc(100vh - 54px);
            overflow-y: auto;
        }
        .ph-sb-brand {
            display: flex;
            align-items: center;
            gap: 11px;
            padding: 0 8px 14px;
            border-bottom: 1px solid var(--ph-adm-border);
        }
        .ph-sb-logo {
            width: 38px;
            height: 38px;
            border-radius: 10px;
            background: var(--ph-adm-ink);
            color: #FFFFFF;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-family: 'Plus Jakarta Sans', sans-serif;
            font-weight: 600;
            font-size: 13px;
            overflow: hidden;
            flex-shrink: 0;
        }
        .ph-sb-name {
            font-family: 'Plus Jakarta Sans', sans-serif;
            font-size: 15px;
            font-weight: 600;
            color: var(--ph-adm-ink);
            line-height: 1.2;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .ph-sb-meta {
            font-size: 11.5px;
            color: var(--ph-adm-muted);
            margin-top: 2px;
            font-variant-numeric: tabular-nums;
        }
        .ph-sb-group-title {
            font-size: 11px;
            font-weight: 600;
            color: var(--ph-adm-muted);
            padding: 0 10px 6px;
        }
        .ph-sb-list {
            display: flex;
            flex-direction: column;
            gap: 2px;
        }
        .ph-sb-link {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 9px 10px;
            border-radius: 10px;
            text-decoration: none;
            color: var(--ph-adm-secondary);
            font-size: 13px;
            font-weight: 500;
            transition: background-color 140ms ease, color 140ms ease, transform 110ms var(--ph-adm-ease);
        }
        .ph-sb-link:hover {
            background: var(--ph-adm-sand);
            color: var(--ph-adm-ink);
        }
        .ph-sb-link:active { transform: scale(0.98); }
        .ph-sb-link.active {
            background: var(--ph-adm-ink);
            color: #FFFFFF;
        }
        .ph-sb-link svg {
            width: 16px;
            height: 16px;
            flex-shrink: 0;
            opacity: 0.78;
        }
        .ph-sb-link.active svg { opacity: 1; }
        .ph-sb-footer {
            margin-top: auto;
            padding: 14px 8px 0;
            border-top: 1px solid var(--ph-adm-border);
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .ph-main {
            padding: 24px 28px 34px;
            min-width: 0;
        }
        @media (max-width: 720px) {
            .ph-main { padding: 18px 16px 26px; }
        }
        .ph-topbar {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 16px;
            flex-wrap: wrap;
            padding-bottom: 18px;
            margin-bottom: 20px;
            border-bottom: 1px solid var(--ph-adm-border);
        }
        .ph-page-h1 {
            font-family: 'Plus Jakarta Sans', sans-serif;
            font-size: 22px;
            font-weight: 600;
            letter-spacing: -0.02em;
            color: var(--ph-adm-ink);
            margin: 0;
        }
        .ph-page-sub {
            margin: 4px 0 0;
            font-size: 13px;
            color: var(--ph-adm-secondary);
        }
        .ph-pill-live {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 6px 12px;
            border-radius: 999px;
            font-size: 12px;
            font-weight: 500;
            border: 1px solid var(--ph-adm-border);
            background: var(--ph-adm-surface);
        }
        .ph-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; margin-bottom: 20px; font-variant-numeric: tabular-nums; }
        .ph-two-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 18px; margin-bottom: 20px; }
        .ph-card { background: var(--ph-adm-surface); border: 1px solid var(--ph-adm-border); border-radius: 14px; padding: 22px; margin-bottom: 18px; }
        .ph-stat-card { background: var(--ph-adm-surface); border: 1px solid var(--ph-adm-border); border-radius: 14px; padding: 18px 20px; }
        .ph-label { display: block; font-weight: 500; font-size: 12px; color: var(--ph-adm-secondary); margin-bottom: 6px; }
        .ph-stat-num { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 26px; font-weight: 600; color: var(--ph-adm-ink); line-height: 1.1; margin: 6px 0; font-variant-numeric: tabular-nums; }
        .ph-card-title { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 17px; font-weight: 600; letter-spacing: -0.015em; color: var(--ph-adm-ink); margin: 0 0 14px 0; display: flex; align-items: center; gap: 8px; }
        .ph-table { width: 100%; border-collapse: collapse; }
        .ph-table th, .ph-table td { padding: 11px 12px; border-bottom: 1px solid var(--ph-adm-border); text-align: left; font-size: 13px; }
        .ph-table th { background: var(--ph-adm-cream); color: var(--ph-adm-muted); font-weight: 500; font-size: 12px; }
        .ph-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 16px; border-radius: 10px; border: 1px solid transparent; font-weight: 500; font-size: 13px; text-decoration: none; cursor: pointer; transition: background-color 140ms ease, opacity 140ms ease, transform 110ms var(--ph-adm-ease); }
        .ph-btn:hover { opacity: 0.92; }
        .ph-btn:active { transform: scale(0.97); }
        .ph-input, .ph-select, .ph-textarea { width: 100%; max-width: 520px; padding: 9px 12px; border: 1px solid rgba(28, 25, 23, 0.16); border-radius: 10px; font-weight: 400; font-size: 13px; background: var(--ph-adm-cream); color: var(--ph-adm-ink); }
        .ph-input:focus, .ph-select:focus, .ph-textarea:focus { background: #FFFFFF; border-color: var(--ph-adm-ink); outline: none; }
        .ph-form-row { margin-bottom: 15px; }
        .ph-notice-ok { background: #ECFDF5; color: #065F46; border: 1px solid #A7F3D0; border-radius: 12px; padding: 12px 16px; font-weight: 500; font-size: 13px; margin-bottom: 16px; }
        .ph-sb-search-wrap { position: relative; }
        .ph-sb-search { width: 100%; box-sizing: border-box; padding: 8px 34px 8px 11px; border-radius: 10px; border: 1px solid rgba(28, 25, 23, 0.14); background: #F7F7F8; font-size: 12.5px; font-weight: 500; color: var(--ph-adm-ink); }
        .ph-sb-search:focus { background: #FFFFFF; border-color: var(--ph-adm-ink); outline: none; }
        .ph-sb-kbd { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); font-size: 10px; font-weight: 700; color: #78716C; background: #FFFFFF; border: 1px solid rgba(28, 25, 23, 0.12); border-radius: 5px; padding: 1px 5px; pointer-events: none; }
        .ph-sb-toggle-adv { width: 100%; text-align: left; background: #F7F7F8; border: 1px solid rgba(28, 25, 23, 0.10); border-radius: 9px; padding: 8px 11px; font-size: 12px; font-weight: 600; color: #44403C; cursor: pointer; display: flex; align-items: center; justify-content: space-between; }
        .ph-sb-toggle-adv:hover { background: #EFEFED; color: #1C1917; }
        .ph-sb-group.is-collapsed-adv { display: none; }
        .ph-sb-empty { display: none; font-size: 12px; color: #78716C; padding: 8px 4px; text-align: center; }
        .ph-sb-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
        .ph-sb-lbl { font-size: 13px; font-weight: 600; }
        .ph-sb-note { font-size: 10.5px; font-weight: 400; color: #78716C; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .ph-sb-link.active .ph-sb-note { color: rgba(255, 255, 255, 0.72); }
        .ph-quick-bar { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
        .ph-quick-pill { display: inline-flex; align-items: center; padding: 6px 11px; border-radius: 8px; font-size: 12px; font-weight: 600; text-decoration: none; color: #1C1917; background: #FFFFFF; border: 1px solid rgba(28, 25, 23, 0.12); transition: background-color 140ms ease, border-color 140ms ease; }
        .ph-quick-pill:hover { background: #F4F4F5; border-color: rgba(28, 25, 23, 0.28); color: #1C1917; }
        .ph-quick-pill.is-accent { background: #1C1917; color: #FFFFFF; border-color: #1C1917; }
        .ph-quick-pill.is-accent:hover { opacity: 0.90; color: #FFFFFF; }
        .ph-wrap a:focus-visible, .ph-wrap button:focus-visible, .ph-wrap input:focus-visible, .ph-wrap select:focus-visible { outline: 2px solid var(--ph-adm-accent); outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) { .ph-wrap *, .ph-wrap *::before, .ph-wrap *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }
    </style>

    <div class="ph-wrap">
        <!-- NAVBAR LATÉRALE GAUCHE CATÉGORISÉE -->
        <aside class="ph-sidebar" aria-label="Navigation Pizza Hub OS">
            <div class="ph-sb-brand">
                <div class="ph-sb-logo">
                    <?php if ( ! empty( $branding['logo_url'] ) ) : ?>
                        <img src="<?php echo esc_url( $branding['logo_url'] ); ?>" alt="" style="width:100%;height:100%;object-fit:cover;">
                    <?php else : ?>
                        PH
                    <?php endif; ?>
                </div>
                <div style="min-width:0;">
                    <div class="ph-sb-name"><?php echo esc_html( $branding['brand_name'] ); ?></div>
                    <div class="ph-sb-meta">v<?php echo esc_html( PIZZA_HUB_VERSION ); ?> &middot; <?php echo esc_html( $ph_active_tenant ); ?></div>
                </div>
            </div>

            <div class="ph-sb-search-wrap">
                <input type="search" id="ph-sb-quick-search" class="ph-sb-search" style="padding-right:11px;" placeholder="Rechercher un réglage ou un outil..." autocomplete="off">
            </div>

            <?php
            $is_adv_active = ! in_array( $active_tab, array( 'dashboard', 'apps', 'menu_editor', 'mode86', 'control', 'settings', 'training' ), true );
            $group_idx     = 0;
            foreach ( $nav_groups as $group_title => $items ) :
                $is_primary_group = ( 0 === $group_idx );
                $group_idx++;
                ?>
                <div class="ph-sb-group <?php echo ( ! $is_primary_group && ! $is_adv_active ) ? 'is-collapsed-adv' : ''; ?>" data-ph-sb-group="<?php echo $is_primary_group ? 'primary' : 'advanced'; ?>">
                    <div class="ph-sb-group-title"><?php echo esc_html( $group_title ); ?></div>
                    <nav class="ph-sb-list">
                        <?php foreach ( $items as $slug => $meta ) :
                            $item_url  = ! empty( $meta['url'] ) ? $meta['url'] : admin_url( 'admin.php?page=pizza-hub-os&tab=' . $slug );
                            $is_active = ( 'studio_kiosk' === $slug )
                                ? ( 'control' === $active_tab && 'kiosk' === $active_sub )
                                : ( ( 'control' === $slug ) ? ( 'control' === $active_tab && 'kiosk' !== $active_sub ) : ( $active_tab === $slug ) );
                            $search_blob = strtolower( remove_accents( $meta['label'] . ' ' . ( $meta['desc'] ?? '' ) . ' ' . ( $meta['kw'] ?? '' ) ) );
                            ?>
                            <a href="<?php echo esc_url( $item_url ); ?>" <?php echo ! empty( $meta['target'] ) ? 'target="_blank" rel="noopener"' : ''; ?> class="ph-sb-link <?php echo $is_active ? 'active' : ''; ?>" data-ph-sb-item="<?php echo esc_attr( $search_blob ); ?>">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><?php echo $meta['icon']; ?></svg>
                                <span class="ph-sb-text">
                                    <span class="ph-sb-lbl"><?php echo esc_html( $meta['label'] ); ?></span>
                                    <?php if ( ! empty( $meta['note'] ) ) : ?>
                                        <span class="ph-sb-note"><?php echo esc_html( $meta['note'] ); ?></span>
                                    <?php endif; ?>
                                </span>
                            </a>
                        <?php endforeach; ?>
                    </nav>
                </div>
                <?php if ( $is_primary_group ) : ?>
                    <button type="button" id="ph-sb-toggle-adv" class="ph-sb-toggle-adv" aria-expanded="<?php echo $is_adv_active ? 'true' : 'false'; ?>">
                        <span id="ph-sb-toggle-adv-lbl"><?php echo $is_adv_active ? 'Masquer les outils avancés' : 'Tous les outils avancés (12)'; ?></span>
                        <span id="ph-sb-toggle-adv-ico"><?php echo $is_adv_active ? '−' : '+'; ?></span>
                    </button>
                <?php endif; ?>
            <?php endforeach; ?>
            <div id="ph-sb-empty" class="ph-sb-empty">Aucune section ne correspond à cette recherche.</div>

            <div class="ph-sb-footer">
                <button type="button" id="ph-check-updates-btn" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);padding:8px 12px;font-size:12px;width:100%;">
                    Vérifier les mises à jour
                </button>
                <div id="ph-update-status-msg" style="display:none;font-size:11.5px;font-weight:500;line-height:1.4;"></div>
            </div>
        </aside>

        <!-- ZONE PRINCIPALE -->
        <div class="ph-main">
            <div class="ph-topbar">
                <div>
                    <h1 class="ph-page-h1"><?php echo esc_html( $current_meta['label'] ); ?></h1>
                    <?php if ( ! empty( $current_meta['desc'] ) ) : ?>
                        <p class="ph-page-sub"><?php echo esc_html( $current_meta['desc'] ); ?></p>
                    <?php endif; ?>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <div class="ph-quick-bar" aria-label="Accès rapides">
                        <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=menu_editor' ) ); ?>" class="ph-quick-pill">Ma Carte</a>
                        <a href="<?php echo esc_url( rtrim( $node_url ?: 'https://pizza.nodecore.dev', '/' ) . '/opening-checklist.html?tab=menu-print&tenant=' . rawurlencode( $ph_active_tenant ) . '&return_url=' . rawurlencode( admin_url( 'admin.php?page=pizza-hub-os' ) ) ); ?>" target="_blank" rel="noopener" class="ph-quick-pill">Menu Papier A4</a>
                        <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=mode86' ) ); ?>" class="ph-quick-pill">Ruptures</a>
                        <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=apps' ) ); ?>" class="ph-quick-pill">Mes Écrans</a>
                        <a href="<?php echo esc_url( admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=kiosk' ) ); ?>" class="ph-quick-pill is-accent">Studio Borne</a>
                        <button type="button" id="ph-help-toggle-btn" class="ph-quick-pill" style="cursor:pointer;" aria-expanded="false">Guide</button>
                        <button type="button" id="ph-tour-launch-btn" class="ph-quick-pill" style="cursor:pointer;">Visite guidée</button>
                    </div>
                    <span class="ph-pill-live" id="ph-status-indicator" style="color:<?php echo ! $ph_is_closed ? '#065F46' : '#991B1B'; ?>;">
                        <span style="width:7px;height:7px;border-radius:999px;background:<?php echo ! $ph_is_closed ? '#16A34A' : '#B91C1C'; ?>;"></span>
                        <?php echo ! $ph_is_closed ? 'Commandes ouvertes' : 'Commandes en pause'; ?>
                    </span>
                </div>
            </div>

            <?php
            $ph_guides = array(
                'dashboard' => array(
                    'title' => 'Mode d\'emploi — Tableau de bord',
                    'steps' => array(
                        'Suivez la checklist de mise en route en haut de page pour vérifier que votre licence, vos plats et votre site sont prêts.',
                        'Utilisez les cartes « Que voulez-vous faire ? » pour accéder en 1 clic à votre carte, vos bornes, votre site ou votre formation.',
                        'Pendant le service, cliquez sur Calme, Midi ou Rush pour adapter immédiatement vos délais de préparation et votre capacité.',
                    ),
                    'tip'   => 'En cas de coup de feu imprévu, le bouton Pause Commandes suspend les nouvelles commandes en ligne sans couper la caisse.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=menu_editor' ),
                    'label' => 'Gérer ma carte',
                ),
                'apps' => array(
                    'title' => 'Mode d\'emploi — Installer et lancer vos écrans (Bornes, TV, Cuisine, Caisses)',
                    'steps' => array(
                        'Cliquez sur l\'un des 4 boutons (+ Ajouter une Borne, TV Menu, Écran Cuisine ou Caisse POS) pour créer chaque appareil physique de votre restaurant.',
                        'Choisissez les catégories à afficher (ex. Pizzas sur TV #1, Burgers & Boissons sur TV #2) ou le poste cuisine (Four / Bar), puis enregistrez.',
                        'Cliquez sur le QR code généré pour l\'agrandir et le scanner sur votre tablette/TV, ou cliquez sur Copier pour ouvrir le lien plein écran (F11 sur Windows).',
                    ),
                    'tip'   => 'Pour une Caisse POS ou un KDS Cuisine, générez aussi un code temporaire 10 min dans « Connecter un nouvel appareil sécurisé » pour autoriser l\'appareil.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=kiosk' ),
                    'label' => 'Personnaliser ma borne',
                ),
                'menu_editor' => array(
                    'title' => 'Mode d\'emploi — Gérer ma carte, mes prix et mes packs',
                    'steps' => array(
                        'Cliquez sur « + Ajouter un plat » pour créer un produit avec sa photo, sa catégorie et son prix sans passer par WooCommerce.',
                        'Modifiez un prix ou coupez un plat directement dans le tableau : le changement s\'applique en temps réel sur le site, la borne, la TV et la caisse.',
                        'Utilisez l\'onglet Packs Métier / CSV pour charger une carte complète en 30 secondes, et Horaires Auto (Dayparting) pour les formules midi.',
                    ),
                    'tip'   => 'Vos photos prises au smartphone sont automatiquement redimensionnées et allégées à l\'envoi pour rester rapides sur mobile.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=whitelabel' ),
                    'label' => 'Personnaliser mon site web',
                ),
                'mode86' => array(
                    'title' => 'Mode d\'emploi — Ruptures de stock (Mode 86)',
                    'steps' => array(
                        'Cherchez le plat ou l\'ingrédient épuisé dans la liste ci-dessous.',
                        'Basculez l\'interrupteur sur Épuisé : il disparaît aussitôt de la commande en ligne, de la borne tactile et de la TV.',
                        'En fin de soirée, utilisez la Clôture de caisse pour tout réactiver en un seul clic avant le lendemain.',
                    ),
                    'tip'   => 'Les commandes déjà en cours en cuisine ne sont pas supprimées lorsque vous coupez un plat.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=cash' ),
                    'label' => 'Aller à la clôture de caisse',
                ),
                'control' => array(
                    'title' => 'Mode d\'emploi — Studio Borne & Options par écran',
                    'steps' => array(
                        'Choisissez l\'onglet de l\'écran à régler (Site Web, Borne Tactile, Caisse POS, Cuisine KDS ou TV & App Table).',
                        'Dans l\'onglet Borne Tactile, testez les 10 architectures visuelles avec l\'aperçu en direct à droite.',
                        'Cliquez sur « Enregistrer & Synchroniser » : tous vos écrans ouverts en salle appliquent la modification en quelques secondes.',
                    ),
                    'tip'   => 'Vous pouvez imprimer vos chevalets QR de tables au format A4 directement depuis l\'onglet TV & App Table.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=apps' ),
                    'label' => 'Ouvrir Mes Écrans',
                ),
                'whitelabel' => array(
                    'title' => 'Mode d\'emploi — Personnaliser mon site vitrine',
                    'steps' => array(
                        'Choisissez l\'une des 10 ambiances graphiques dans l\'onglet Thème & Couleurs.',
                        'Renseignez le nom de votre enseigne, votre logo, votre photo d\'accueil, vos horaires, votre téléphone et votre adresse.',
                        'Cliquez sur Enregistrer : votre site vitrine, votre page /commander/, votre borne et vos tickets reprennent aussitôt votre identité.',
                    ),
                    'tip'   => 'Ouvrez votre site vitrine en étant connecté à WordPress : une barre d\'édition rapide en bas d\'écran vous permet d\'ajuster vos textes en direct.',
                    'next'  => home_url( '/' ),
                    'label' => 'Voir mon site vitrine',
                ),
                'settings' => array(
                    'title' => 'Mode d\'emploi — Connexion, Licence, Imprimante & TPE',
                    'steps' => array(
                        'Vérifiez votre Identifiant Restaurant et votre Clé de Licence dans l\'onglet Connexion & Licence.',
                        'Si vous utilisez une imprimante thermique 80 mm ou un TPE physique, renseignez leur adresse réseau locale ou lancez le Print Bridge.',
                        'Cliquez sur « Lancer le diagnostic complet » pour confirmer que le serveur, la licence et la synchronisation sont au vert.',
                    ),
                    'tip'   => 'Si une page /commander/ ne répond plus après un changement de thème, le diagnostic propose un bouton de réparation en 1 clic.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=recommended_plugins' ),
                    'label' => 'Extensions & SEO Local',
                ),
                'training' => array(
                    'title' => 'Mode d\'emploi — Former votre équipe de A à Z',
                    'steps' => array(
                        'Ouvrez le portail de formation ou copiez son lien pour l\'envoyer par WhatsApp / SMS à un nouvel équipier.',
                        'Chaque module (Caisse POS, Cuisine KDS, Borne, Carte, Table & Livraison) contient des leçons illustrées et un quiz de validation.',
                        'Imprimez les fiches mémos synthétiques pour les afficher au-dessus de la caisse et du poste four.',
                    ),
                    'tip'   => 'Un nouvel équipier peut suivre la formation Caisse POS sur son téléphone en 15 minutes avant son premier service.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=staff' ),
                    'label' => 'Gérer l\'équipe & PIN',
                ),
                'cash' => array(
                    'title' => 'Mode d\'emploi — Clôture de caisse en 2 minutes',
                    'steps' => array(
                        'Vérifiez le total du jour ventilé par moyen de paiement (Espèces, CB, Tickets Restaurant) et par taux de TVA (5,5 %, 10 %, 20 %).',
                        'Saisissez le nombre de billets et pièces présents dans le tiroir-caisse pour calculer automatiquement l\'écart éventuel.',
                        'Réactivez vos plats coupés pour le lendemain puis téléchargez l\'export Z CSV pour votre comptable.',
                    ),
                    'tip'   => 'Toutes les annulations de commandes encaissées sont conservées avec leur motif et leur horodatage dans l\'historique fiscal.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=dashboard' ),
                    'label' => 'Retour au Tableau de bord',
                ),
                'delivery' => array(
                    'title' => 'Mode d\'emploi — Zones de livraison, Livreurs & HubRise',
                    'steps' => array(
                        'Ajoutez vos zones de livraison par code postal avec le minimum de commande et les frais de livraison associés.',
                        'Ouvrez l\'écran mobile Livreur (dans Mes Écrans) sur le smartphone de vos livreurs avec un code d\'appairage dédié.',
                        'Si vous utilisez Uber Eats ou Deliveroo, connectez la passerelle HubRise pour recevoir toutes les commandes sur le même KDS.',
                    ),
                    'tip'   => 'Les frais de livraison se calculent automatiquement dès que le client saisit son code postal sur /commander/.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=apps' ),
                    'label' => 'Ouvrir l\'écran Livreur',
                ),
                'inventory' => array(
                    'title' => 'Mode d\'emploi — Stocks matières premières & Marges',
                    'steps' => array(
                        'Créez vos ingrédients clés (pâtons, mozzarella, steaks, boissons) avec leur stock initial et leur seuil d\'alerte bas.',
                        'Associez les ingrédients à vos plats pour suivre automatiquement votre coût matière et votre marge brute par produit.',
                        'Activez l\'auto-rupture sur les ingrédients critiques afin de bloquer un plat dès que son ingrédient tombe à zéro.',
                    ),
                    'tip'   => 'Commencez par vos 5 à 10 ingrédients les plus sensibles (pâtons, pains burger, boissons) avant de détailler toute la carte.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=recipes' ),
                    'label' => 'Fiches Recettes cuisine',
                ),
                'staff' => array(
                    'title' => 'Mode d\'emploi — Équipe & Codes PIN caisse',
                    'steps' => array(
                        'Ajoutez chaque équipier (Caissier, Cuisine, Manager) avec un code PIN personnel à 4 chiffres.',
                        'Attribuez le rôle Manager uniquement aux responsables autorisés à annuler une commande déjà encaissée ou effectuer un avoir.',
                        'Activez le verrouillage PIN sur la caisse si plusieurs personnes partagent le même comptoir.',
                    ),
                    'tip'   => 'Chaque encaissement et chaque clôture enregistre automatiquement le prénom de l\'équipier connecté.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=training' ),
                    'label' => 'Former l\'équipe',
                ),
                'tables' => array(
                    'title' => 'Mode d\'emploi — Plan de salle & QR Codes Tables',
                    'steps' => array(
                        'Indiquez le nombre de tables (ou nommez chaque table : Table 1, Terrasse A, etc.).',
                        'Générez et imprimez la planche de chevalets QR Code prête à découper et poser sur chaque table.',
                        'Lorsqu\'un client scanne le QR code, son numéro de table est reconnu automatiquement et il peut partager l\'addition entre convives.',
                    ),
                    'tip'   => 'Plastifiez vos chevalets ou glissez-les dans des porte-menus acryliques A6 pour qu\'ils résistent au nettoyage.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=control&subtab=tv_table' ),
                    'label' => 'Imprimer les chevalets A4',
                ),
                'recipes' => array(
                    'title' => 'Mode d\'emploi — Fiches Recettes cuisine',
                    'steps' => array(
                        'Sélectionnez un plat de votre carte et renseignez les grammages exacts ainsi que les étapes de cuisson ou de dressage.',
                        'Enregistrez la fiche technique : elle devient immédiatement consultable par vos équipiers sur l\'écran Cuisine KDS.',
                        'Mettez à jour les allergènes du plat pour garantir un affichage conforme sur la borne et le site web.',
                    ),
                    'tip'   => 'Très utile pour former rapidement un nouvel équipier cuisine et garder une qualité constante sur chaque service.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=menu_editor' ),
                    'label' => 'Retour à Ma Carte',
                ),
                'promos' => array(
                    'title' => 'Mode d\'emploi — Codes Promo & Happy Hour',
                    'steps' => array(
                        'Créez un code promotionnel (ex. BIENVENUE10) avec une remise en pourcentage ou en euros et un minimum d\'achat.',
                        'Définissez une date d\'expiration ou une limite d\'utilisation si l\'offre est ponctuelle.',
                        'Le code fonctionne immédiatement sur la page /commander/ et sur la borne tactile.',
                    ),
                    'tip'   => 'Pour dédommager un client mécontent, préférez un avoir nominatif à usage unique (AVOIR-XXXX) créé depuis la Caisse POS.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=loyalty' ),
                    'label' => 'Programme Fidélité',
                ),
                'loyalty' => array(
                    'title' => 'Mode d\'emploi — Programme Fidélité par téléphone',
                    'steps' => array(
                        'Définissez le nombre de points gagnés par euro dépensé et le seuil de récompense (ex. 100 points = 10 € offerts).',
                        'Vos clients cumulent leurs points avec leur simple numéro de téléphone, sans carte plastique à imprimer.',
                        'Consultez et ajustez le solde d\'un client à tout moment depuis ce tableau ou depuis la Caisse POS.',
                    ),
                    'tip'   => 'Proposer la fidélité sur la borne tactile augmente naturellement la fréquence de retour de vos clients habitués.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=promos' ),
                    'label' => 'Codes Promo & Happy Hour',
                ),
                'recommended_plugins' => array(
                    'title' => 'Mode d\'emploi — Extensions 1 clic, SEO Local & Photos',
                    'steps' => array(
                        'Cliquez sur « Guide pas à pas » sur n\'importe quelle carte (Stripe CB, FluentSMTP, Rank Math SEO, Complianz RGPD, UpdraftPlus) pour savoir exactement quoi préparer.',
                        'Cliquez sur « Installer et activer » pour installer l\'extension officielle sans quitter Pizza Hub OS.',
                        'Renseignez votre ville et votre spécialité dans le bloc SEO Local en bas de page : votre carte WooCommerce est transmise automatiquement à Google.',
                    ),
                    'tip'   => 'L\'optimisation automatique des photos de plats est déjà active par défaut : vous n\'avez besoin d\'aucune extension de compression supplémentaire.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=whitelabel' ),
                    'label' => 'Personnaliser mon site web',
                ),
                'opening_checklist' => array(
                    'title' => 'Mode d\'emploi — Checklist d\'ouverture 360°',
                    'steps' => array(
                        'Parcourez les étapes par pôle (Matériel, Réseau 4G, Sécurité, Identité visuelle, Démarches légales) et cochez ce qui est prêt.',
                        'Pour tout besoin matériel ou installation terrain, cliquez sur le bouton de demande d\'accompagnement associé.',
                        'Votre avancement est sauvegardé automatiquement pour votre établissement.',
                    ),
                    'tip'   => 'Pour créer et imprimer votre menu papier A4 ou flyer A5, utilisez le bouton « Créer mon menu papier (PDF) » dans le menu de gauche.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=apps' ),
                    'label' => 'Configurer mes écrans',
                ),
                'onboarding' => array(
                    'title' => 'Mode d\'emploi — Assistant de démarrage en 3 étapes',
                    'steps' => array(
                        'Saisissez l\'adresse du serveur Pizza Hub OS, votre Identifiant Restaurant et votre Clé de Licence.',
                        'Renseignez le nom de votre enseigne, vos horaires et votre couleur principale.',
                        'Validez pour synchroniser automatiquement votre boutique WordPress avec vos écrans temps réel.',
                    ),
                    'tip'   => 'Vous pouvez relancer cet assistant à tout moment si vous changez de clé de licence ou de domaine.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=menu_editor' ),
                    'label' => 'Créer ma carte',
                ),
                'guides' => array(
                    'title' => 'Mode d\'emploi — Fiches pratiques & Support technique',
                    'steps' => array(
                        'Consultez les fiches pratiques par thème (impression 80 mm, coupure internet, connexion TPE, borne tactile).',
                        'Imprimez la fiche réflexe cuisine pour que votre équipe sache réagir en cas de doute pendant le service.',
                        'En cas de blocage technique, lancez le diagnostic dans Réglages avant de contacter le support.',
                    ),
                    'tip'   => 'Le bouton « Visite guidée » en haut à droite vous permet de revoir à tout moment le tour complet de l\'interface.',
                    'next'  => admin_url( 'admin.php?page=pizza-hub-os&tab=training' ),
                    'label' => 'Ouvrir la Formation équipe',
                ),
            );
            $g_cur = $ph_guides[ $active_tab ] ?? $ph_guides['dashboard'];
            ?>
            <div id="ph-screen-help-box" data-ph-help-tab="<?php echo esc_attr( $active_tab ); ?>" style="margin-bottom:16px;padding:14px 18px;border-radius:14px;background:#FFFFFF;border:1px solid rgba(28,25,23,0.12);box-shadow:0 2px 10px rgba(28,25,23,0.04);">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                        <span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:7px;background:#1C1917;color:#FFFFFF;font-size:12px;font-weight:800;flex-shrink:0;">?</span>
                        <strong style="font-size:13.5px;color:#1C1917;"><?php echo esc_html( $g_cur['title'] ); ?></strong>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <a href="<?php echo esc_url( $g_cur['next'] ); ?>" class="ph-btn" style="background:#F4F4F5;color:#1C1917;border-color:rgba(28,25,23,0.12);padding:5px 11px;font-size:11.5px;text-decoration:none;"><?php echo esc_html( $g_cur['label'] ); ?></a>
                        <button type="button" id="ph-help-close-btn" class="ph-btn" style="background:#FFFFFF;color:#57534E;border-color:rgba(28,25,23,0.12);padding:5px 10px;font-size:11.5px;">Masquer</button>
                    </div>
                </div>
                <div id="ph-screen-help-body" style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(28,25,23,0.07);">
                    <ol style="margin:0;padding-left:18px;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px 22px;font-size:12.5px;color:#44403C;line-height:1.5;">
                        <?php foreach ( (array) ( $g_cur['steps'] ?? array() ) as $g_step ) : ?>
                            <li><?php echo esc_html( $g_step ); ?></li>
                        <?php endforeach; ?>
                    </ol>
                    <?php if ( ! empty( $g_cur['tip'] ) ) : ?>
                        <div style="margin-top:10px;padding:8px 12px;border-radius:9px;background:#F8F9FA;font-size:12px;color:#57534E;">
                            <strong style="color:#1C1917;">Conseil :</strong> <?php echo esc_html( $g_cur['tip'] ); ?>
                        </div>
                    <?php endif; ?>
                </div>
            </div>

            <script>
            (function(){
                const hBtn = document.getElementById('ph-help-toggle-btn');
                const hBox = document.getElementById('ph-screen-help-box');
                const hBody = document.getElementById('ph-screen-help-body');
                const hClose = document.getElementById('ph-help-close-btn');
                if (!hBox || !hBody) return;
                const tabKey = 'ph_help_collapsed_' + (hBox.getAttribute('data-ph-help-tab') || 'default');

                function setOpen(open) {
                    hBody.style.display = open ? 'block' : 'none';
                    if (hClose) hClose.textContent = open ? 'Masquer' : 'Afficher le guide';
                    if (hBtn) hBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
                    try { localStorage.setItem(tabKey, open ? '0' : '1'); } catch (_e) {}
                }

                let initOpen = true;
                try {
                    if (localStorage.getItem(tabKey) === '1') initOpen = false;
                } catch (_e) {}
                setOpen(initOpen);

                if (hBtn) {
                    hBtn.addEventListener('click', () => setOpen(hBody.style.display === 'none'));
                }
                if (hClose) {
                    hClose.addEventListener('click', () => setOpen(hBody.style.display === 'none'));
                }
            })();
            </script>

            <script>
            (function(){
                const searchInp = document.getElementById('ph-sb-quick-search');
                const advBtn = document.getElementById('ph-sb-toggle-adv');
                const advLbl = document.getElementById('ph-sb-toggle-adv-lbl');
                const advIco = document.getElementById('ph-sb-toggle-adv-ico');
                const advGroups = Array.from(document.querySelectorAll('.ph-sb-group[data-ph-sb-group="advanced"]'));
                const allGroups = Array.from(document.querySelectorAll('.ph-sb-group'));
                const allItems = Array.from(document.querySelectorAll('[data-ph-sb-item]'));
                const emptyMsg = document.getElementById('ph-sb-empty');
                const STORAGE_KEY = 'ph_admin_show_advanced';
                let showAdv = <?php echo $is_adv_active ? 'true' : 'false'; ?>;
                try {
                    if (!showAdv && localStorage.getItem(STORAGE_KEY) === '1') showAdv = true;
                } catch (_e) {}

                function syncAdvUi() {
                    const q = (searchInp?.value || '').trim();
                    if (q) return;
                    advGroups.forEach((g) => g.classList.toggle('is-collapsed-adv', !showAdv));
                    if (advBtn) advBtn.setAttribute('aria-expanded', showAdv ? 'true' : 'false');
                    if (advLbl) advLbl.textContent = showAdv ? 'Masquer les outils avancés' : 'Tous les outils avancés (12)';
                    if (advIco) advIco.textContent = showAdv ? '−' : '+';
                }
                syncAdvUi();

                if (advBtn) {
                    advBtn.addEventListener('click', () => {
                        showAdv = !showAdv;
                        try { localStorage.setItem(STORAGE_KEY, showAdv ? '1' : '0'); } catch (_e) {}
                        syncAdvUi();
                    });
                }

                function filterNav() {
                    const raw = (searchInp?.value || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                    if (!raw) {
                        allItems.forEach((a) => { a.style.display = ''; });
                        allGroups.forEach((g) => { g.style.display = ''; });
                        if (advBtn) advBtn.style.display = '';
                        if (emptyMsg) emptyMsg.style.display = 'none';
                        syncAdvUi();
                        return;
                    }
                    if (advBtn) advBtn.style.display = 'none';
                    let totalVisible = 0;
                    allGroups.forEach((g) => {
                        g.classList.remove('is-collapsed-adv');
                        let gCount = 0;
                        g.querySelectorAll('[data-ph-sb-item]').forEach((a) => {
                            const match = (a.dataset.phSbItem || '').includes(raw);
                            a.style.display = match ? '' : 'none';
                            if (match) { gCount++; totalVisible++; }
                        });
                        g.style.display = gCount > 0 ? '' : 'none';
                    });
                    if (emptyMsg) emptyMsg.style.display = totalVisible === 0 ? 'block' : 'none';
                }

                if (searchInp) {
                    searchInp.addEventListener('input', filterNav);
                    searchInp.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter') {
                            const first = allItems.find((a) => a.style.display !== 'none' && !a.closest('.is-collapsed-adv'));
                            if (first) { e.preventDefault(); window.location.href = first.href; }
                        } else if (e.key === 'Escape') {
                            searchInp.value = '';
                            filterNav();
                            searchInp.blur();
                        }
                    });
                }
            })();
            </script>

            <script>
            (function(){
                const btn = document.getElementById('ph-check-updates-btn');
                const msg = document.getElementById('ph-update-status-msg');
                if (!btn || !msg) return;
                btn.addEventListener('click', function() {
                    const orig = btn.textContent;
                    btn.disabled = true;
                    btn.textContent = 'Vérification...';
                    msg.style.display = 'none';
                    fetch("<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>", {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({
                            action: 'pizza_hub_check_updates',
                            nonce: "<?php echo esc_js( $ajax_nonce ); ?>"
                        })
                    }).then(r => r.json()).then(res => {
                        btn.disabled = false;
                        btn.textContent = orig;
                        msg.style.display = 'block';
                        if (res && res.success) {
                            msg.style.color = res.data.has_update ? '#92400E' : '#065F46';
                            if (res.data.has_update && res.data.updates_url) {
                                msg.textContent = String(res.data.message || '') + ' ';
                                const link = document.createElement('a');
                                link.href = String(res.data.updates_url || '');
                                link.style.color = '#B91C1C';
                                link.style.textDecoration = 'underline';
                                link.textContent = 'Ouvrir Mises à jour \u2192';
                                msg.appendChild(link);
                            } else {
                                msg.textContent = String(res.data.message || '');
                            }
                        } else {
                            msg.style.color = '#991B1B';
                            msg.textContent = (res && res.data && res.data.message) ? res.data.message : 'Erreur lors de la vérification.';
                        }
                    }).catch(() => {
                        btn.disabled = false;
                        btn.textContent = orig;
                        msg.style.display = 'block';
                        msg.style.color = '#991B1B';
                        msg.textContent = 'Erreur réseau.';
                    });
                });
            })();
            </script>

            <?php if ( empty( $hardware['license_key'] ) && 'onboarding' !== $active_tab ) : ?>
                <div style="background:#FFFBEB;border:1px solid #FDE68A;color:#92400E;border-radius:12px;padding:12px 16px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;font-weight:500;font-size:13px;">
                    <span>Votre clé de licence n'est pas encore renseignée. Lancez l'assistant guidé en 3 étapes pour relier votre établissement.</span>
                    <a href="?page=pizza-hub-os&tab=onboarding" class="ph-btn" style="background:#1C1917;color:#FFFFFF;padding:7px 14px;font-size:12px;">Ouvrir l'Assistant 1-Clic</a>
                </div>
            <?php endif; ?>

            <?php if ( isset( $_GET['saved'] ) ) : ?>
                <div class="ph-notice-ok">Réglages enregistrés et synchronisés en temps réel avec tous vos écrans.</div>
            <?php endif; ?>

            <?php
            if ( 'dashboard' === $active_tab ) {
                pizza_hub_render_dashboard_tab( $ajax_nonce, $store_status, $node_url );
            } elseif ( 'menu_editor' === $active_tab ) {
                pizza_hub_render_menu_editor_tab( $ajax_nonce );
            } elseif ( 'control' === $active_tab ) {
                pizza_hub_render_control_center_tab();
            } elseif ( 'onboarding' === $active_tab ) {
                pizza_hub_render_onboarding_tab( $ajax_nonce, $branding, $hardware, $node_url );
            } elseif ( 'opening_checklist' === $active_tab ) {
                pizza_hub_render_opening_checklist_tab( $node_url, $hardware );
            } elseif ( 'whitelabel' === $active_tab ) {
                pizza_hub_render_whitelabel_tab( $branding );
            } elseif ( 'apps' === $active_tab ) {
                pizza_hub_render_apps_hub_tab( $node_url, $ajax_nonce );
            } elseif ( 'delivery' === $active_tab ) {
                pizza_hub_render_delivery_tab( $node_url );
            } elseif ( 'tables' === $active_tab ) {
                pizza_hub_render_tables_tab( $ajax_nonce, $branding, $hardware );
            } elseif ( 'recipes' === $active_tab ) {
                pizza_hub_render_recipes_tab( $ajax_nonce );
            } elseif ( 'inventory' === $active_tab ) {
                pizza_hub_render_inventory_tab();
            } elseif ( 'staff' === $active_tab ) {
                pizza_hub_render_staff_tab( $ajax_nonce );
            } elseif ( 'promos' === $active_tab ) {
                pizza_hub_render_promos_tab( $ajax_nonce );
            } elseif ( 'loyalty' === $active_tab ) {
                pizza_hub_render_loyalty_tab( $ajax_nonce );
            } elseif ( 'mode86' === $active_tab ) {
                pizza_hub_render_mode86_panel( $ajax_nonce );
            } elseif ( 'guides' === $active_tab ) {
                pizza_hub_render_guides_tab( $node_url, $hardware );
            } elseif ( 'cash' === $active_tab ) {
                pizza_hub_render_cash_tab( $ajax_nonce );
            } elseif ( 'settings' === $active_tab ) {
                pizza_hub_render_settings_tab( $branding, $hardware, $node_url );
            } elseif ( 'recommended_plugins' === $active_tab ) {
                pizza_hub_render_recommended_plugins_tab( $ajax_nonce );
            } elseif ( 'training' === $active_tab ) {
                $form_base = rtrim( $node_url ?: 'https://pizza.nodecore.dev', '/' ) . '/formation.html?tenant=' . rawurlencode( $ph_active_tenant ) . '&return_url=' . rawurlencode( admin_url( 'admin.php?page=pizza-hub-os&tab=training' ) );
                $form_qr   = 'https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=' . rawurlencode( $form_base );
                $tracks    = array(
                    array( 'id' => 'pos', 'title' => 'Caisse POS de A à Z', 'desc' => 'Ouverture, prise de commande, Borne à encaisser, paiements mixtes, avoirs clients, annulation NF525 et clôture Z.', 'count' => '6 leçons + Quiz' ),
                    array( 'id' => 'kds', 'title' => 'Cuisine KDS 2.0', 'desc' => 'Colonnes de production, postes Chaud/Froid, rappel de bon et appel client.', 'count' => '3 leçons + Quiz' ),
                    array( 'id' => 'kiosk', 'title' => 'Borne Tactile & TV 4K', 'desc' => 'Parcours client, 10 designs Studio, horaires automatiques (Dayparting) et Upsell.', 'count' => '3 leçons + Quiz' ),
                    array( 'id' => 'menu', 'title' => 'Ma Carte, Ruptures & Site Web', 'desc' => 'Ajout rapide de plats, packs métier CSV, gestion des ruptures et personnalisation vitrine.', 'count' => '3 leçons + Quiz' ),
                    array( 'id' => 'table', 'title' => 'Table QR, Livraison & Clôture', 'desc' => 'Chevalets QR A4, partage d\'addition, interface livreur et clôture guidée en 2 minutes.', 'count' => '3 leçons + Quiz' ),
                );
                ?>
                <div class="ph-card">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;">
                        <div style="flex:1;min-width:260px;">
                            <h2 class="ph-card-title" style="margin-bottom:6px;font-size:20px;">Académie Pizza Hub — Formation complète de votre équipe</h2>
                            <p style="margin:0 0 14px;font-size:13.5px;color:#57534E;line-height:1.5;">
                                Formez un nouveau caissier, un équipier cuisine ou un gérant en quelques minutes grâce aux parcours guidés, aux fiches mémos imprimables à afficher au poste et aux quiz de validation.
                            </p>
                            <div style="display:flex;gap:10px;flex-wrap:wrap;">
                                <a href="<?php echo esc_url( $form_base ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#1C1917;color:#FFFFFF;text-decoration:none;">Ouvrir le portail de formation</a>
                                <button type="button" onclick="navigator.clipboard && navigator.clipboard.writeText('<?php echo esc_js( $form_base ); ?>'); this.textContent='Lien copié';" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);">Copier le lien pour un équipier</button>
                            </div>
                        </div>
                        <div style="text-align:center;padding:12px;border:1px solid rgba(28,25,23,0.1);border-radius:12px;background:#F7F7F8;">
                            <img src="<?php echo esc_url( $form_qr ); ?>" alt="QR Formation" style="width:124px;height:124px;display:block;border-radius:8px;margin:0 auto 6px;">
                            <div style="font-size:11.5px;font-weight:700;color:#1C1917;">Scanner sur téléphone</div>
                        </div>
                    </div>
                </div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;">
                    <?php foreach ( $tracks as $tk ) : ?>
                        <div class="ph-card" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                            <div>
                                <div style="font-size:11.5px;font-weight:700;color:#78716C;margin-bottom:4px;"><?php echo esc_html( $tk['count'] ); ?></div>
                                <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;color:#1C1917;"><?php echo esc_html( $tk['title'] ); ?></h3>
                                <p style="margin:0;font-size:13px;color:#57534E;line-height:1.45;"><?php echo esc_html( $tk['desc'] ); ?></p>
                            </div>
                            <a href="<?php echo esc_url( $form_base . '&module=' . $tk['id'] ); ?>" target="_blank" rel="noopener" class="ph-btn" style="background:#F7F7F8;color:#1C1917;border-color:rgba(28,25,23,0.14);text-decoration:none;text-align:center;">
                                Démarrer ce module
                            </a>
                        </div>
                    <?php endforeach; ?>
                </div>
                <?php
            }
            ?>
        </div>
    </div>
    <?php
    if ( function_exists( 'pizza_hub_render_welcome_tour_overlay' ) ) {
        pizza_hub_render_welcome_tour_overlay( $ajax_nonce );
    }
    ?>

    <script>
        (function() {
            const PH_AJAX_URL = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
            const PH_NONCE    = "<?php echo esc_js( $ajax_nonce ); ?>";

            window.phTestNode = function() {
                const el = document.getElementById('ph-node-status-text');
                if (!el) return;
                el.textContent = 'Test en cours...';
                el.style.color = '#6B7280';
                fetch(PH_AJAX_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({ action: 'pizza_hub_test_node', nonce: PH_NONCE })
                }).then(r => r.json()).then(res => {
                    if (res.success) {
                        el.style.color = '#16A34A';
                        el.textContent = 'En ligne (' + String(res.data?.latency_ms ?? 0) + ' ms)';
                    } else {
                        el.style.color = '#D62828';
                        el.textContent = 'Hors ligne (' + String(res.data?.message || 'Erreur') + ')';
                    }
                }).catch(() => {
                    el.style.color = '#D62828';
                    el.textContent = 'Erreur réseau';
                });
            };

            window.phExportZCsv = function() {
                const d = document.getElementById('ph-z-csv-date')?.value || '';
                window.location.href = PH_AJAX_URL + '?action=pizza_hub_export_z_csv&date=' + encodeURIComponent(d) + '&nonce=' + encodeURIComponent(PH_NONCE);
            };

            if (document.getElementById('ph-node-status-text')) {
                window.phTestNode();
            }
        })();
    </script>
    <?php
}

/**
 * Vecteur 11 : Blindage strict des uploads d'images (magic bytes, taille max 3 Mo,
 * blocage PHP/SVG/HTML, renommage UUID aléatoire et désactivation PHP dans uploads/).
 */
add_filter( 'wp_handle_upload_prefilter', 'pizza_hub_harden_image_uploads', 5 );
function pizza_hub_harden_image_uploads( $file ) {
    if ( empty( $file['tmp_name'] ) || ! is_readable( $file['tmp_name'] ) ) {
        return $file;
    }
    $name = strtolower( (string) ( $file['name'] ?? '' ) );
    if ( preg_match( '/\.(php\d*|phtml|phar|svg|html|htm|js|sh|exe)$/i', $name ) ) {
        $file['error'] = 'Type de fichier interdit par la politique de sécurité Pizza Hub OS.';
        return $file;
    }
    if ( ! empty( $file['size'] ) && (int) $file['size'] > 3 * 1024 * 1024 ) {
        $file['error'] = 'Fichier trop volumineux (limite : 3 Mo).';
        return $file;
    }
    $head = @file_get_contents( $file['tmp_name'], false, null, 0, 16 );
    if ( false === $head || strlen( $head ) < 4 ) {
        $file['error'] = 'Impossible de vérifier la signature binaire du fichier.';
        return $file;
    }
    $is_jpeg = ( 0 === strncmp( $head, "\xFF\xD8\xFF", 3 ) );
    $is_png  = ( 0 === strncmp( $head, "\x89PNG\r\n\x1A\n", 8 ) );
    $is_gif  = ( 0 === strncmp( $head, 'GIF8', 4 ) );
    $is_webp = ( 0 === strncmp( $head, 'RIFF', 4 ) && substr( $head, 8, 4 ) === 'WEBP' );
    if ( ! $is_jpeg && ! $is_png && ! $is_gif && ! $is_webp ) {
        $file['error'] = 'Signature binaire invalide : seules les images JPEG, PNG, WebP ou GIF sont autorisées.';
        return $file;
    }
    $ext          = $is_jpeg ? 'jpg' : ( $is_png ? 'png' : ( $is_webp ? 'webp' : 'gif' ) );
    $file['name'] = 'ph-' . wp_generate_uuid4() . '.' . $ext;
    return $file;
}

add_action( 'admin_init', 'pizza_hub_protect_uploads_htaccess' );
function pizza_hub_protect_uploads_htaccess() {
    if ( ! current_user_can( 'manage_options' ) ) {
        return;
    }
    $upload_dir = wp_upload_dir();
    if ( empty( $upload_dir['basedir'] ) || ! is_dir( $upload_dir['basedir'] ) ) {
        return;
    }
    $ht = trailingslashit( $upload_dir['basedir'] ) . '.htaccess';
    if ( ! file_exists( $ht ) ) {
        $rules = "<FilesMatch \"\\.(php|phtml|phar|php5|php7|php8)$\">\n    Require all denied\n</FilesMatch>\n";
        @file_put_contents( $ht, $rules );
    }
}
