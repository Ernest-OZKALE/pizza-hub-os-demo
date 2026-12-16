<?php
/**
 * Pizza Hub OS — Écran « Extensions recommandées, SEO Local & Photos »
 *
 * Permet au restaurateur d'installer et d'activer en 1 clic les extensions officielles WordPress.org
 * les plus fiables (WooCommerce, Stripe CB, FluentSMTP, Rank Math SEO, Complianz RGPD, UpdraftPlus),
 * et de régler le SEO Local Restaurant et l'optimiseur automatique de photos intégrés au plugin.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Catalogue strict (liste blanche) des extensions recommandées pour un restaurant Pizza Hub OS.
 */
function pizza_hub_get_recommended_plugins_catalog() {
    return array(
        'woocommerce' => array(
            'slug'         => 'woocommerce',
            'file'         => 'woocommerce/woocommerce.php',
            'name'         => 'WooCommerce',
            'category'     => 'Obligatoire',
            'required'     => true,
            'description'  => 'Moteur catalogue, gestion de la TVA et commandes en ligne relié à votre Borne, votre Caisse et votre Cuisine.',
            'settings_url' => admin_url( 'admin.php?page=wc-settings' ),
            'guide_time'   => '3 minutes',
            'guide_prep'   => 'L\'adresse postale de votre établissement et vos taux de TVA (10 % restauration immédiate, 5,5 % emballé, 20 % alcool).',
            'guide_steps'  => array(
                'Cliquez sur « Installer et activer » sur cette carte (ignorez l\'assistant WooCommerce payant s\'il s\'ouvre en cliquant sur « Passer la configuration »).',
                'Ouvrez Réglages WooCommerce, vérifiez que la devise est bien en Euro (€) et le pays en France.',
                'Dans l\'onglet TVA, cochez « Activer les taxes et les calculs de taxes » puis choisissez « Oui, je vais saisir les prix toutes taxes comprises (TTC) ».',
                'Dans l\'onglet Paiements, activez « Paiement à la livraison / au comptoir » si vous acceptez les espèces ou le TPE à la remise.',
                'Revenez dans Pizza Hub OS (onglet Ma Carte) pour ajouter vos plats ou importer un pack métier prêt à l\'emploi.',
            ),
            'guide_tip'    => 'Ne modifiez pas la page /commander/ dans les réglages avancés de WooCommerce : Pizza Hub OS gère automatiquement cette page avec votre design.',
        ),
        'woocommerce-gateway-stripe' => array(
            'slug'         => 'woocommerce-gateway-stripe',
            'file'         => 'woocommerce-gateway-stripe/woocommerce-gateway-stripe.php',
            'name'         => 'WooCommerce Stripe Gateway',
            'category'     => 'Paiement CB en ligne',
            'required'     => false,
            'description'  => 'Encaissez par Carte Bancaire, Apple Pay et Google Pay directement sur votre page /commander/ sans redirection externe.',
            'settings_url' => admin_url( 'admin.php?page=wc-settings&tab=checkout&section=stripe' ),
            'guide_time'   => '5 minutes',
            'guide_prep'   => 'Un compte Stripe gratuit (stripe.com), votre SIRET/KBIS et le RIB professionnel sur lequel recevoir vos virements.',
            'guide_steps'  => array(
                'Installez et activez l\'extension puis cliquez sur « Configurer » pour ouvrir les réglages Stripe dans WooCommerce.',
                'Cliquez sur « Créer ou connecter un compte Stripe » et connectez-vous à votre compte Stripe pour relier le site automatiquement.',
                'Activez « Cartes bancaires », « Apple Pay » et « Google Pay » dans les moyens de paiement express.',
                'Testez d\'abord une commande à 1 € en Mode Test (carte 4242 4242 4242 4242), puis décochez « Activer le mode test » avant votre ouverture.',
                'Dans votre tableau de bord Stripe, vérifiez que les virements automatiques vers votre compte bancaire sont actifs.',
            ),
            'guide_tip'    => 'Pour que les paiements par carte fonctionnent, votre site doit impérativement être en HTTPS (cadenas visible dans la barre d\'adresse).',
        ),
        'fluent-smtp' => array(
            'slug'         => 'fluent-smtp',
            'file'         => 'fluent-smtp/fluent-smtp.php',
            'name'         => 'FluentSMTP',
            'category'     => 'Emails fiables',
            'required'     => false,
            'description'  => 'Garantit que les confirmations de commande et reçus clients arrivent en boîte de réception et jamais en spam (100 % gratuit).',
            'settings_url' => admin_url( 'options-general.php?page=fluent-mail#/' ),
            'guide_time'   => '4 minutes',
            'guide_prep'   => 'Les identifiants SMTP de votre hébergeur (OVH, o2switch, Ionos) ou un compte gratuit Brevo / Mailjet (300 emails par jour offerts).',
            'guide_steps'  => array(
                'Installez et activez FluentSMTP puis cliquez sur « Configurer ».',
                'Choisissez votre fournisseur d\'envoi : « Brevo » (recommandé, gratuit jusqu\'à 300 emails/jour) ou « Autre SMTP » pour utiliser votre boîte mail pro.',
                'Renseignez l\'adresse d\'expéditeur (ex. commande@votrerestaurant.fr) et le nom de votre enseigne.',
                'Collez la clé API Brevo (ou serveur SMTP, port 587/465, identifiant et mot de passe) puis enregistrez.',
                'Ouvrez l\'onglet « Email Test » dans FluentSMTP et envoyez un test sur votre propre téléphone pour vérifier qu\'il arrive bien hors spam.',
            ),
            'guide_tip'    => 'Utilisez toujours une adresse d\'expéditeur liée au nom de domaine de votre site (ex. contact@monrestaurant.fr) plutôt qu\'une adresse @gmail.com.',
        ),
        'seo-by-rank-math' => array(
            'slug'         => 'seo-by-rank-math',
            'file'         => 'seo-by-rank-math/rank-math.php',
            'name'         => 'Rank Math SEO',
            'category'     => 'Référencement Google',
            'required'     => false,
            'description'  => 'Référencement gratuit le plus complet sur WordPress : titres Google, plan de site XML, redirections et suivi local. Compatible avec notre Schema Restaurant intégré.',
            'settings_url' => admin_url( 'admin.php?page=rank-math' ),
            'guide_time'   => '5 minutes',
            'guide_prep'   => 'Un compte Google (pour relier Google Search Console si vous le souhaitez) et le logo carré de votre restaurant.',
            'guide_steps'  => array(
                'Installez et activez Rank Math SEO, puis cliquez sur « Configurer » pour lancer son assistant.',
                'Choisissez le mode « Facile » (gratuit) et indiquez que votre site est une « Petite entreprise / Commerce local ».',
                'Ajoutez le nom de votre restaurant, votre logo et votre image de partage par défaut.',
                'À l\'étape Plan du site (Sitemap), laissez l\'activation par défaut afin que Google indexe votre page d\'accueil et votre carte.',
                'Revenez ensuite sur cette page Pizza Hub OS (bloc SEO Local ci-dessous) pour vérifier votre ville, votre spécialité et tester sur Google Rich Results.',
            ),
            'guide_tip'    => 'Pizza Hub OS détecte automatiquement Rank Math : il n\'y a aucun doublon de balises, et votre carte WooCommerce reste transmise à Google.',
        ),
        'complianz-gdpr' => array(
            'slug'         => 'complianz-gdpr',
            'file'         => 'complianz-gdpr/complianz-gpdr.php',
            'name'         => 'Complianz — Cookies & RGPD',
            'category'     => 'Conformité légale',
            'required'     => false,
            'description'  => 'Affiche un bandeau de consentement cookies conforme en France et génère automatiquement votre page Politique de confidentialité.',
            'settings_url' => admin_url( 'admin.php?page=complianz' ),
            'guide_time'   => '4 minutes',
            'guide_prep'   => 'La raison sociale, l\'adresse postale et l\'adresse email de contact légal de votre restaurant.',
            'guide_steps'  => array(
                'Installez et activez Complianz puis cliquez sur « Configurer » pour lancer l\'assistant guidé.',
                'Sélectionnez « Union européenne (RGPD) » et « France » comme pays cible.',
                'Laissez Complianz scanner automatiquement les cookies présents sur votre site (comptez 20 secondes).',
                'À l\'étape Documents, laissez Complianz créer automatiquement votre page « Politique de cookies (UE) » et l\'ajouter au pied de page.',
                'Validez la dernière étape : le bandeau Accepter / Refuser apparaît immédiatement pour vos visiteurs.',
            ),
            'guide_tip'    => 'Les cookies strictement nécessaires au panier de commande restent toujours autorisés même si le visiteur refuse les cookies publicitaires.',
        ),
        'updraftplus' => array(
            'slug'         => 'updraftplus',
            'file'         => 'updraftplus/updraftplus.php',
            'name'         => 'UpdraftPlus Sauvegarde',
            'category'     => 'Sauvegarde auto',
            'required'     => false,
            'description'  => 'Sauvegarde automatiquement votre site, vos photos et votre base de données vers Google Drive, Dropbox ou votre serveur.',
            'settings_url' => admin_url( 'options-general.php?page=updraftplus' ),
            'guide_time'   => '3 minutes',
            'guide_prep'   => 'Un compte Google Drive ou Dropbox gratuit (au moins 2 Go libres) pour stocker vos sauvegardes hors du serveur.',
            'guide_steps'  => array(
                'Installez et activez UpdraftPlus puis cliquez sur « Configurer ».',
                'Ouvrez l\'onglet « Réglages » dans UpdraftPlus.',
                'Réglez la fréquence sur « Hebdomadaire » pour les fichiers (conserver 2 copies) et « Quotidienne » pour la base de données (conserver 7 copies).',
                'Sélectionnez « Google Drive » (ou Dropbox), enregistrez en bas de page puis cliquez sur le lien d\'autorisation pour connecter votre compte.',
                'Revenez sur l\'onglet « Sauvegarder / Restaurer » et cliquez une première fois sur « Sauvegarder maintenant » pour vérifier que tout est envoyé.',
            ),
            'guide_tip'    => 'En cas de fausse manipulation sur WordPress, vous pourrez restaurer votre site complet en 2 clics depuis cet écran.',
        ),
    );
}

/**
 * Localise le fichier principal exact d'une extension déjà installée dans wp-content/plugins.
 */
function pizza_hub_find_installed_plugin_file( $slug, $default_file ) {
    if ( ! function_exists( 'get_plugins' ) ) {
        require_once ABSPATH . 'wp-admin/includes/plugin.php';
    }
    $all_plugins = get_plugins();
    if ( isset( $all_plugins[ $default_file ] ) ) {
        return $default_file;
    }
    $prefix = trailingslashit( $slug );
    foreach ( array_keys( $all_plugins ) as $plugin_file ) {
        if ( 0 === strpos( $plugin_file, $prefix ) ) {
            return $plugin_file;
        }
    }
    return '';
}

/**
 * Retourne l'état d'une extension recommandée : active | installed | not_installed.
 */
function pizza_hub_get_plugin_install_state( $item ) {
    if ( ! function_exists( 'is_plugin_active' ) ) {
        require_once ABSPATH . 'wp-admin/includes/plugin.php';
    }
    $installed_file = pizza_hub_find_installed_plugin_file( $item['slug'], $item['file'] );
    if ( '' === $installed_file ) {
        return array( 'state' => 'not_installed', 'file' => $item['file'] );
    }
    if ( is_plugin_active( $installed_file ) ) {
        return array( 'state' => 'active', 'file' => $installed_file );
    }
    return array( 'state' => 'installed', 'file' => $installed_file );
}

/**
 * Sauvegarde du formulaire SEO Local & Optimiseur Photos.
 */
add_action( 'admin_init', 'pizza_hub_handle_seo_media_save' );
function pizza_hub_handle_seo_media_save() {
    if ( ! isset( $_POST['pizza_hub_save_seo_media'] ) || ! check_admin_referer( 'pizza_hub_seo_media_action', 'pizza_hub_seo_media_nonce' ) ) {
        return;
    }
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Accès refusé.' );
    }

    $price_range = sanitize_text_field( wp_unslash( $_POST['price_range'] ?? '€€' ) );
    if ( ! in_array( $price_range, array( '€', '€€', '€€€', '€€€€' ), true ) ) {
        $price_range = '€€';
    }

    $data = array(
        'enable_local_schema'   => ! empty( $_POST['enable_local_schema'] ) ? 1 : 0,
        'enable_og_fallback'    => ! empty( $_POST['enable_og_fallback'] ) ? 1 : 0,
        'cuisine_type'          => sanitize_text_field( wp_unslash( $_POST['cuisine_type'] ?? 'Pizzeria & Restauration rapide' ) ),
        'price_range'           => $price_range,
        'city'                  => sanitize_text_field( wp_unslash( $_POST['city'] ?? '' ) ),
        'postal_code'           => sanitize_text_field( wp_unslash( $_POST['postal_code'] ?? '' ) ),
        'seo_description'       => sanitize_textarea_field( wp_unslash( $_POST['seo_description'] ?? '' ) ),
        'enable_auto_image_opt' => ! empty( $_POST['enable_auto_image_opt'] ) ? 1 : 0,
        'image_max_dim'         => max( 800, min( 2560, absint( $_POST['image_max_dim'] ?? 1600 ) ) ),
        'image_quality'         => max( 65, min( 95, absint( $_POST['image_quality'] ?? 82 ) ) ),
    );

    update_option( 'pizza_hub_seo_media', $data );
    if ( function_exists( 'pizza_hub_flush_seo_schema_cache' ) ) {
        pizza_hub_flush_seo_schema_cache();
    }

    wp_safe_redirect( add_query_arg( array( 'page' => 'pizza-hub-os', 'tab' => 'recommended_plugins', 'saved' => '1' ), admin_url( 'admin.php' ) ) );
    exit;
}

/**
 * Handler AJAX : Installer et/ou activer en 1 clic une extension de la liste blanche.
 */
add_action( 'wp_ajax_pizza_hub_manage_recommended_plugin', 'pizza_hub_ajax_manage_recommended_plugin' );
function pizza_hub_ajax_manage_recommended_plugin() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );

    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Autorisation insuffisante.' ), 403 );
    }

    $slug    = sanitize_key( wp_unslash( $_POST['slug'] ?? '' ) );
    $catalog = pizza_hub_get_recommended_plugins_catalog();
    if ( ! isset( $catalog[ $slug ] ) ) {
        wp_send_json_error( array( 'message' => 'Extension non autorisée.' ), 400 );
    }

    $item  = $catalog[ $slug ];
    $state = pizza_hub_get_plugin_install_state( $item );

    if ( 'active' === $state['state'] ) {
        wp_send_json_success( array(
            'state'        => 'active',
            'message'      => $item['name'] . ' est déjà active.',
            'settings_url' => $item['settings_url'],
        ) );
    }

    require_once ABSPATH . 'wp-admin/includes/plugin.php';

    // 1. Installation depuis WordPress.org si pas encore présente
    if ( 'not_installed' === $state['state'] ) {
        if ( ! current_user_can( 'install_plugins' ) ) {
            wp_send_json_error( array( 'message' => 'Votre compte WordPress ne dispose pas du droit d\'installer des extensions.' ), 403 );
        }

        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/misc.php';
        require_once ABSPATH . 'wp-admin/includes/plugin-install.php';
        require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';

        $api = plugins_api( 'plugin_information', array(
            'slug'   => $slug,
            'fields' => array(
                'short_description' => false,
                'sections'          => false,
                'requires'          => false,
                'rating'            => false,
                'ratings'           => false,
                'downloaded'        => false,
                'last_updated'      => false,
                'added'             => false,
                'tags'              => false,
                'compatibility'     => false,
                'homepage'          => false,
                'donate_link'       => false,
            ),
        ) );

        if ( is_wp_error( $api ) || empty( $api->download_link ) ) {
            wp_send_json_error( array(
                'message' => 'Impossible de joindre WordPress.org pour ' . $item['name'] . '. Vérifiez la connexion sortante de l\'hébergement.',
            ) );
        }

        $skin     = new Automatic_Upgrader_Skin();
        $upgrader = new Plugin_Upgrader( $skin );
        $result   = $upgrader->install( $api->download_link );

        if ( is_wp_error( $result ) ) {
            wp_send_json_error( array( 'message' => $result->get_error_message() ) );
        }
        if ( ! $result ) {
            wp_send_json_error( array( 'message' => 'L\'installation de ' . $item['name'] . ' a échoué (vérifiez les droits d\'écriture sur wp-content/plugins).' ) );
        }

        // Rafraîchit le cache des plugins installés
        wp_clean_plugins_cache( false );
        $installed_file = pizza_hub_find_installed_plugin_file( $item['slug'], $item['file'] );
    } else {
        $installed_file = $state['file'];
    }

    if ( '' === $installed_file ) {
        wp_send_json_error( array( 'message' => 'Extension installée mais fichier principal introuvable.' ) );
    }

    // 2. Activation
    if ( ! current_user_can( 'activate_plugins' ) ) {
        wp_send_json_error( array( 'message' => 'Droits insuffisants pour activer cette extension.' ), 403 );
    }

    $activated = activate_plugin( $installed_file, '', false, true );
    if ( is_wp_error( $activated ) ) {
        wp_send_json_error( array( 'message' => 'Installée mais erreur d\'activation : ' . $activated->get_error_message() ) );
    }

    wp_send_json_success( array(
        'state'        => 'active',
        'message'      => $item['name'] . ' installée et activée.',
        'settings_url' => $item['settings_url'],
    ) );
}

/**
 * Rendu de l'onglet « Extensions, SEO Local & Photos ».
 */
function pizza_hub_render_recommended_plugins_tab( $ajax_nonce ) {
    $catalog  = pizza_hub_get_recommended_plugins_catalog();
    $seo      = function_exists( 'pizza_hub_get_seo_media_settings' ) ? pizza_hub_get_seo_media_settings() : array();
    $branding = function_exists( 'pizza_hub_get_branding' ) ? pizza_hub_get_branding() : array();
    $ext_seo  = function_exists( 'pizza_hub_detect_external_seo_plugin' ) ? pizza_hub_detect_external_seo_plugin() : '';
    $stats    = get_option( 'pizza_hub_media_opt_stats', array( 'count' => 0, 'saved_bytes' => 0 ) );

    $active_count = 0;
    $states       = array();
    foreach ( $catalog as $slug => $item ) {
        $st              = pizza_hub_get_plugin_install_state( $item );
        $states[ $slug ] = $st;
        if ( 'active' === $st['state'] ) {
            $active_count++;
        }
    }

    $saved_mb   = round( ( absint( $stats['saved_bytes'] ?? 0 ) ) / 1048576, 2 );
    $opt_count  = absint( $stats['count'] ?? 0 );
    $brand_name = ! empty( $branding['brand_name'] ) ? $branding['brand_name'] : get_bloginfo( 'name' );
    $preview_t  = $brand_name . ( ! empty( $seo['city'] ) ? ' — ' . $seo['city'] : '' );
    $preview_d  = ! empty( $seo['seo_description'] ) ? $seo['seo_description'] : ( $branding['hero_subtitle'] ?? get_bloginfo( 'description' ) );
    $rich_url   = 'https://search.google.com/test/rich-results?url=' . rawurlencode( home_url( '/' ) );
    ?>
    <style>
        .ph-rec-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 14px; margin-bottom: 20px; }
        .ph-rec-card { background: #FFFFFF; border: 1px solid rgba(28,25,23,0.1); border-radius: 14px; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; }
        .ph-rec-card.is-required { border-color: rgba(28,25,23,0.28); }
        .ph-rec-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
        .ph-rec-cat { font-size: 11px; font-weight: 700; color: #57534E; background: #F4F4F5; padding: 3px 8px; border-radius: 6px; }
        .ph-rec-cat.req { background: #1C1917; color: #FFFFFF; }
        .ph-rec-status { font-size: 11.5px; font-weight: 700; }
        .ph-rec-status.ok { color: #047857; }
        .ph-rec-status.wait { color: #B45309; }
        .ph-rec-status.none { color: #78716C; }
        .ph-rec-title { margin: 0 0 6px; font-size: 15.5px; font-weight: 700; color: #1C1917; }
        .ph-rec-desc { margin: 0; font-size: 12.8px; color: #57534E; line-height: 1.5; }
        .ph-rec-actions { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-top: 10px; border-top: 1px solid rgba(28,25,23,0.07); }
        .ph-rec-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 14px; border-radius: 9px; font-size: 12.5px; font-weight: 700; cursor: pointer; text-decoration: none; border: 1px solid rgba(28,25,23,0.14); background: #1C1917; color: #FFFFFF; transition: opacity .15s ease; }
        .ph-rec-btn:hover { opacity: .9; color: #FFFFFF; }
        .ph-rec-btn:disabled { opacity: .55; cursor: wait; }
        .ph-rec-btn.secondary { background: #F4F4F5; color: #1C1917; }
        .ph-rec-btn.secondary:hover { background: #E7E5E4; color: #1C1917; }
        .ph-google-preview { background: #F8F9FA; border: 1px solid rgba(28,25,23,0.09); border-radius: 12px; padding: 14px 16px; margin-top: 12px; }
        .ph-google-url { font-size: 12px; color: #4D5156; margin-bottom: 3px; word-break: break-all; }
        .ph-google-title { font-size: 17px; color: #1A0DAB; font-weight: 500; margin-bottom: 4px; }
        .ph-google-desc { font-size: 13px; color: #4D5156; line-height: 1.45; }
        .ph-seo-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 12px; }
        .ph-seo-field label { display: block; font-size: 12px; font-weight: 600; color: #44403C; margin-bottom: 5px; }
        .ph-seo-field input[type="text"], .ph-seo-field select, .ph-seo-field textarea { width: 100%; border: 1px solid rgba(28,25,23,0.16); border-radius: 9px; padding: 8px 10px; font-size: 13px; background: #FFFFFF; color: #1C1917; box-sizing: border-box; }
        .ph-toggle-row { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border: 1px solid rgba(28,25,23,0.09); border-radius: 10px; background: #FAFAFA; margin-bottom: 10px; }
        .ph-toggle-row input[type="checkbox"] { margin-top: 3px; }
        .ph-guide-backdrop { position: fixed; inset: 0; background: rgba(20,20,22,0.48); z-index: 100050; display: none; align-items: center; justify-content: center; padding: 20px; }
        .ph-guide-backdrop.is-open { display: flex; }
        .ph-guide-modal { width: 100%; max-width: 600px; max-height: 88vh; overflow-y: auto; background: #FFFFFF; border-radius: 18px; border: 1px solid rgba(28,25,23,0.1); box-shadow: 0 24px 60px rgba(0,0,0,0.22); padding: 24px; color: #1C1917; }
        .ph-guide-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; padding-bottom: 14px; border-bottom: 1px solid rgba(28,25,23,0.08); }
        .ph-guide-close { background: #F4F4F5; border: none; width: 32px; height: 32px; border-radius: 9px; font-size: 18px; line-height: 1; cursor: pointer; color: #1C1917; flex-shrink: 0; }
        .ph-guide-close:hover { background: #E7E5E4; }
        .ph-guide-prep { background: #F8F9FA; border: 1px solid rgba(28,25,23,0.08); border-radius: 11px; padding: 11px 13px; margin: 14px 0; font-size: 12.8px; color: #44403C; line-height: 1.5; }
        .ph-guide-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
        .ph-guide-step { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border: 1px solid rgba(28,25,23,0.08); border-radius: 11px; background: #FFFFFF; font-size: 13px; line-height: 1.5; cursor: pointer; transition: background-color 140ms ease; }
        .ph-guide-step:hover { background: #FAFAFA; }
        .ph-guide-step.is-done { background: #F0FDF4; border-color: #BBF7D0; color: #166534; }
        .ph-guide-step input[type="checkbox"] { margin-top: 3px; flex-shrink: 0; }
        .ph-guide-tip { margin-top: 14px; padding: 11px 13px; border-radius: 11px; background: #FFFBEB; border: 1px solid #FDE68A; color: #92400E; font-size: 12.5px; line-height: 1.5; }
        .ph-guide-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 18px; padding-top: 14px; border-top: 1px solid rgba(28,25,23,0.08); }
    </style>

    <div class="ph-card" style="margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;">Extensions recommandées (installation en 1 clic)</h2>
                <p style="margin:0;font-size:13px;color:#57534E;">
                    Installez uniquement les extensions utiles à votre restaurant depuis le répertoire officiel WordPress.org, sans publicité superflue.
                </p>
            </div>
            <div style="font-size:12.5px;font-weight:700;color:#1C1917;background:#F4F4F5;padding:7px 12px;border-radius:9px;">
                <?php echo esc_html( $active_count . ' / ' . count( $catalog ) . ' actives' ); ?>
            </div>
        </div>
    </div>

    <div class="ph-rec-grid">
        <?php foreach ( $catalog as $slug => $item ) :
            $st = $states[ $slug ];
            $status_label = 'Non installée';
            $status_class = 'none';
            if ( 'active' === $st['state'] ) {
                $status_label = 'Installée et active';
                $status_class = 'ok';
            } elseif ( 'installed' === $st['state'] ) {
                $status_label = 'Installée (inactive)';
                $status_class = 'wait';
            }
            ?>
            <div class="ph-rec-card <?php echo $item['required'] ? 'is-required' : ''; ?>" data-ph-plugin-card="<?php echo esc_attr( $slug ); ?>">
                <div>
                    <div class="ph-rec-top">
                        <span class="ph-rec-cat <?php echo $item['required'] ? 'req' : ''; ?>"><?php echo esc_html( $item['category'] ); ?></span>
                        <span class="ph-rec-status <?php echo esc_attr( $status_class ); ?>" data-ph-plugin-status><?php echo esc_html( $status_label ); ?></span>
                    </div>
                    <h3 class="ph-rec-title"><?php echo esc_html( $item['name'] ); ?></h3>
                    <p class="ph-rec-desc"><?php echo esc_html( $item['description'] ); ?></p>
                </div>

                <div class="ph-rec-actions">
                    <button type="button" class="ph-rec-btn secondary" data-ph-open-guide="<?php echo esc_attr( $slug ); ?>">Guide pas à pas</button>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
                        <span data-ph-plugin-msg style="font-size:11.5px;color:#57534E;"></span>
                        <?php if ( 'active' === $st['state'] ) : ?>
                            <a href="<?php echo esc_url( $item['settings_url'] ); ?>" class="ph-rec-btn secondary">Configurer</a>
                        <?php elseif ( 'installed' === $st['state'] ) : ?>
                            <button type="button" class="ph-rec-btn" data-ph-install-slug="<?php echo esc_attr( $slug ); ?>">Activer</button>
                        <?php else : ?>
                            <button type="button" class="ph-rec-btn" data-ph-install-slug="<?php echo esc_attr( $slug ); ?>">Installer et activer</button>
                        <?php endif; ?>
                    </div>
                </div>
            </div>
        <?php endforeach; ?>
    </div>

    <form method="post" action="">
        <?php wp_nonce_field( 'pizza_hub_seo_media_action', 'pizza_hub_seo_media_nonce' ); ?>
        <input type="hidden" name="pizza_hub_save_seo_media" value="1" />

        <div class="ph-two-cols">
            <!-- Bloc SEO Local Restaurant intégré -->
            <div class="ph-card" style="margin-bottom:0;">
                <h2 class="ph-card-title" style="margin-bottom:6px;">SEO Local Restaurant intégré (Google & Réseaux sociaux)</h2>
                <p style="margin:0 0 12px;font-size:12.8px;color:#57534E;line-height:1.5;">
                    Pizza Hub OS transmet automatiquement à Google le nom, l'adresse, le téléphone, la commande en ligne et la liste de vos plats WooCommerce au format officiel Schema.org Restaurant.
                </p>

                <?php if ( '' !== $ext_seo ) : ?>
                    <div style="background:#F0FDF4;border:1px solid #BBF7D0;color:#166534;border-radius:10px;padding:10px 12px;font-size:12.5px;margin-bottom:12px;">
                        <strong><?php echo esc_html( $ext_seo ); ?> est détecté.</strong> Pizza Hub OS lui laisse la main sur les titres et balises OpenGraph pour éviter tout doublon, tout en ajoutant le balisage Google de votre carte restaurant.
                    </div>
                <?php else : ?>
                    <div style="background:#F8F9FA;border:1px solid rgba(28,25,23,0.1);color:#44403C;border-radius:10px;padding:10px 12px;font-size:12.5px;margin-bottom:12px;">
                        Aucun plugin SEO tiers actif : Pizza Hub OS gère aussi votre description Google et les aperçus de partage WhatsApp / Facebook. Vous pouvez installer <strong>Rank Math SEO</strong> ci-dessus quand vous souhaiterez aller plus loin.
                    </div>
                <?php endif; ?>

                <label class="ph-toggle-row">
                    <input type="checkbox" name="enable_local_schema" value="1" <?php checked( ! empty( $seo['enable_local_schema'] ) ); ?> />
                    <div>
                        <div style="font-size:13px;font-weight:700;color:#1C1917;">Activer le balisage Google Restaurant + Carte (Schema.org)</div>
                        <div style="font-size:12px;color:#57534E;">Aide Google à comprendre votre spécialité, votre ville et vos plats avec leurs prix.</div>
                    </div>
                </label>

                <label class="ph-toggle-row">
                    <input type="checkbox" name="enable_og_fallback" value="1" <?php checked( ! empty( $seo['enable_og_fallback'] ) ); ?> />
                    <div>
                        <div style="font-size:13px;font-weight:700;color:#1C1917;">Aperçu de partage réseaux sociaux (OpenGraph)</div>
                        <div style="font-size:12px;color:#57534E;">Affiche votre photo et votre résumé lors d'un partage sur WhatsApp, Facebook ou Instagram (désactivé automatiquement si Rank Math est actif).</div>
                    </div>
                </label>

                <div class="ph-seo-grid">
                    <div class="ph-seo-field">
                        <label for="ph-seo-cuisine">Spécialité / Type de cuisine</label>
                        <input type="text" id="ph-seo-cuisine" name="cuisine_type" value="<?php echo esc_attr( $seo['cuisine_type'] ?? '' ); ?>" placeholder="Ex: Pizzeria napolitaine, Smash Burgers" />
                    </div>
                    <div class="ph-seo-field">
                        <label for="ph-seo-price">Fourchette de prix</label>
                        <select id="ph-seo-price" name="price_range">
                            <option value="€" <?php selected( $seo['price_range'] ?? '€€', '€' ); ?>>€ (Économique)</option>
                            <option value="€€" <?php selected( $seo['price_range'] ?? '€€', '€€' ); ?>>€€ (Modéré)</option>
                            <option value="€€€" <?php selected( $seo['price_range'] ?? '€€', '€€€' ); ?>>€€€ (Gastronomique)</option>
                        </select>
                    </div>
                    <div class="ph-seo-field">
                        <label for="ph-seo-city">Ville principale (SEO local)</label>
                        <input type="text" id="ph-seo-city" name="city" value="<?php echo esc_attr( $seo['city'] ?? '' ); ?>" placeholder="Ex: Lyon 6e, Bagnolet" />
                    </div>
                    <div class="ph-seo-field">
                        <label for="ph-seo-zip">Code postal</label>
                        <input type="text" id="ph-seo-zip" name="postal_code" value="<?php echo esc_attr( $seo['postal_code'] ?? '' ); ?>" placeholder="Ex: 93170" />
                    </div>
                </div>

                <div class="ph-seo-field" style="margin-top:12px;">
                    <label for="ph-seo-desc">Description Google courte (140 à 160 caractères recommandés)</label>
                    <textarea id="ph-seo-desc" name="seo_description" rows="2" placeholder="Laissez vide pour réutiliser automatiquement la présentation de votre site."><?php echo esc_textarea( $seo['seo_description'] ?? '' ); ?></textarea>
                </div>

                <div class="ph-google-preview">
                    <div style="font-size:11px;font-weight:700;color:#78716C;margin-bottom:6px;">Aperçu indicatif sur Google</div>
                    <div class="ph-google-url"><?php echo esc_html( home_url( '/' ) ); ?></div>
                    <div class="ph-google-title"><?php echo esc_html( $preview_t ); ?></div>
                    <div class="ph-google-desc"><?php echo esc_html( wp_trim_words( wp_strip_all_tags( (string) $preview_d ), 26, '...' ) ); ?></div>
                </div>

                <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
                    <a href="<?php echo esc_url( $rich_url ); ?>" target="_blank" rel="noopener" class="ph-rec-btn secondary">Vérifier sur l'outil Google Rich Results</a>
                </div>
            </div>

            <!-- Bloc Optimisation automatique des photos de plats -->
            <div class="ph-card" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;">
                <div>
                    <h2 class="ph-card-title" style="margin-bottom:6px;">Optimisation automatique des photos de plats</h2>
                    <p style="margin:0 0 12px;font-size:12.8px;color:#57534E;line-height:1.5;">
                        Les photos prises au smartphone pèsent souvent 4 à 8 Mo chacune et ralentissent la commande sur 4G. Ce module intégré redimensionne et compresse automatiquement chaque nouvelle photo envoyée dans WordPress, sans extension supplémentaire.
                    </p>

                    <label class="ph-toggle-row">
                        <input type="checkbox" name="enable_auto_image_opt" value="1" <?php checked( ! empty( $seo['enable_auto_image_opt'] ) ); ?> />
                        <div>
                            <div style="font-size:13px;font-weight:700;color:#1C1917;">Activer l'optimisation automatique à l'envoi</div>
                            <div style="font-size:12px;color:#57534E;">Traite automatiquement les formats JPEG, PNG surdimensionnés et WebP dès l'ajout dans Ma Carte ou la Médiathèque.</div>
                        </div>
                    </label>

                    <div class="ph-seo-grid">
                        <div class="ph-seo-field">
                            <label for="ph-img-max">Largeur / hauteur maximale</label>
                            <select id="ph-img-max" name="image_max_dim">
                                <option value="1200" <?php selected( (int) ( $seo['image_max_dim'] ?? 1600 ), 1200 ); ?>>1200 px (Ultra rapide sur mobile)</option>
                                <option value="1600" <?php selected( (int) ( $seo['image_max_dim'] ?? 1600 ), 1600 ); ?>>1600 px (Équilibré — Recommandé)</option>
                                <option value="2000" <?php selected( (int) ( $seo['image_max_dim'] ?? 1600 ), 2000 ); ?>>2000 px (Haute définition écrans 4K)</option>
                            </select>
                        </div>
                        <div class="ph-seo-field">
                            <label for="ph-img-qual">Qualité de compression</label>
                            <select id="ph-img-qual" name="image_quality">
                                <option value="75" <?php selected( (int) ( $seo['image_quality'] ?? 82 ), 75 ); ?>>75 % (Poids minimal)</option>
                                <option value="82" <?php selected( (int) ( $seo['image_quality'] ?? 82 ), 82 ); ?>>82 % (Netteté et vitesse — Recommandé)</option>
                                <option value="90" <?php selected( (int) ( $seo['image_quality'] ?? 82 ), 90 ); ?>>90 % (Qualité maximale)</option>
                            </select>
                        </div>
                    </div>

                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px;">
                        <div style="background:#F8F9FA;border:1px solid rgba(28,25,23,0.08);border-radius:10px;padding:12px;">
                            <div style="font-size:11.5px;color:#57534E;">Photos optimisées</div>
                            <div style="font-size:22px;font-weight:700;color:#1C1917;margin-top:2px;font-variant-numeric:tabular-nums;"><?php echo esc_html( (string) $opt_count ); ?></div>
                        </div>
                        <div style="background:#F8F9FA;border:1px solid rgba(28,25,23,0.08);border-radius:10px;padding:12px;">
                            <div style="font-size:11.5px;color:#57534E;">Poids économisé</div>
                            <div style="font-size:22px;font-weight:700;color:#047857;margin-top:2px;font-variant-numeric:tabular-nums;"><?php echo esc_html( number_format( $saved_mb, 2, ',', ' ' ) . ' Mo' ); ?></div>
                        </div>
                    </div>
                </div>

                <div style="margin-top:18px;padding-top:14px;border-top:1px solid rgba(28,25,23,0.08);display:flex;justify-content:flex-end;">
                    <button type="submit" class="ph-rec-btn">Enregistrer SEO Local & Optimiseur Photos</button>
                </div>
            </div>
        </div>
    </form>

    <!-- Fenêtre modale Guide pas à pas par extension -->
    <div id="ph-plugin-guide-backdrop" class="ph-guide-backdrop" role="dialog" aria-modal="true" aria-labelledby="ph-guide-title">
        <div class="ph-guide-modal">
            <div class="ph-guide-head">
                <div>
                    <div id="ph-guide-meta" style="font-size:11.5px;font-weight:700;color:#78716C;margin-bottom:3px;"></div>
                    <h3 id="ph-guide-title" style="margin:0;font-size:18px;font-weight:700;color:#1C1917;"></h3>
                </div>
                <button type="button" id="ph-guide-close-btn" class="ph-guide-close" aria-label="Fermer">&times;</button>
            </div>
            <div id="ph-guide-prep" class="ph-guide-prep"></div>
            <div style="font-size:12px;font-weight:700;color:#57534E;margin-bottom:8px;">Étapes de configuration (cochez au fur et à mesure)</div>
            <ul id="ph-guide-steps" class="ph-guide-steps"></ul>
            <div id="ph-guide-tip" class="ph-guide-tip"></div>
            <div class="ph-guide-foot">
                <button type="button" id="ph-guide-done-close" class="ph-rec-btn secondary">Fermer</button>
                <div id="ph-guide-cta-wrap"></div>
            </div>
        </div>
    </div>

    <script>
    (function() {
        const AJAX_URL = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
        const NONCE    = "<?php echo esc_js( $ajax_nonce ); ?>";
        const GUIDES   = <?php
            $js_guides = array();
            foreach ( $catalog as $g_slug => $g_item ) {
                $js_guides[ $g_slug ] = array(
                    'slug'         => $g_slug,
                    'name'         => $g_item['name'],
                    'category'     => $g_item['category'],
                    'time'         => $g_item['guide_time'] ?? '3 minutes',
                    'prep'         => $g_item['guide_prep'] ?? '',
                    'steps'        => $g_item['guide_steps'] ?? array(),
                    'tip'          => $g_item['guide_tip'] ?? '',
                    'settings_url' => $g_item['settings_url'],
                    'state'        => $states[ $g_slug ]['state'] ?? 'not_installed',
                );
            }
            echo wp_json_encode( $js_guides, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
        ?>;

        const backdrop = document.getElementById('ph-plugin-guide-backdrop');
        const titleEl  = document.getElementById('ph-guide-title');
        const metaEl   = document.getElementById('ph-guide-meta');
        const prepEl   = document.getElementById('ph-guide-prep');
        const stepsEl  = document.getElementById('ph-guide-steps');
        const tipEl    = document.getElementById('ph-guide-tip');
        const ctaWrap  = document.getElementById('ph-guide-cta-wrap');

        function getChecks(slug) {
            try { return JSON.parse(localStorage.getItem('ph_rec_guide_' + slug) || '{}') || {}; }
            catch (_e) { return {}; }
        }
        function saveChecks(slug, obj) {
            try { localStorage.setItem('ph_rec_guide_' + slug, JSON.stringify(obj)); } catch (_e) {}
        }

        function closeGuide() {
            if (backdrop) backdrop.classList.remove('is-open');
        }

        function openGuide(slug) {
            const g = GUIDES[slug];
            if (!g || !backdrop) return;
            titleEl.textContent = 'Configurer ' + g.name;
            metaEl.textContent  = g.category + ' — Durée estimée : ' + g.time;
            prepEl.innerHTML    = '<strong>À préparer avant de commencer :</strong> ' + String(g.prep || '').replace(/</g, '&lt;');
            tipEl.innerHTML     = '<strong>Conseil Pizza Hub OS :</strong> ' + String(g.tip || '').replace(/</g, '&lt;');

            const saved = getChecks(slug);
            stepsEl.innerHTML = '';
            (g.steps || []).forEach(function(stepText, idx) {
                const li  = document.createElement('li');
                const lbl = document.createElement('label');
                lbl.className = 'ph-guide-step' + (saved[idx] ? ' is-done' : '');
                const cb  = document.createElement('input');
                cb.type   = 'checkbox';
                cb.checked = !!saved[idx];
                cb.addEventListener('change', function() {
                    const cur = getChecks(slug);
                    cur[idx] = cb.checked ? 1 : 0;
                    saveChecks(slug, cur);
                    lbl.classList.toggle('is-done', cb.checked);
                });
                const span = document.createElement('span');
                span.textContent = (idx + 1) + '. ' + stepText;
                lbl.appendChild(cb);
                lbl.appendChild(span);
                li.appendChild(lbl);
                stepsEl.appendChild(li);
            });

            ctaWrap.innerHTML = '';
            if (g.state === 'active') {
                const a = document.createElement('a');
                a.href = g.settings_url;
                a.className = 'ph-rec-btn';
                a.textContent = 'Ouvrir les réglages de ' + g.name;
                ctaWrap.appendChild(a);
            } else {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'ph-rec-btn';
                b.textContent = g.state === 'installed' ? 'Activer maintenant' : 'Installer et activer maintenant';
                b.addEventListener('click', function() {
                    closeGuide();
                    const cardBtn = document.querySelector('[data-ph-install-slug="' + slug + '"]');
                    if (cardBtn) cardBtn.click();
                });
                ctaWrap.appendChild(b);
            }

            backdrop.classList.add('is-open');
        }

        document.querySelectorAll('[data-ph-open-guide]').forEach(function(btn) {
            btn.addEventListener('click', function() {
                openGuide(btn.getAttribute('data-ph-open-guide'));
            });
        });

        const closeBtn1 = document.getElementById('ph-guide-close-btn');
        const closeBtn2 = document.getElementById('ph-guide-done-close');
        if (closeBtn1) closeBtn1.addEventListener('click', closeGuide);
        if (closeBtn2) closeBtn2.addEventListener('click', closeGuide);
        if (backdrop) {
            backdrop.addEventListener('click', function(e) {
                if (e.target === backdrop) closeGuide();
            });
        }
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') closeGuide();
        });

        document.querySelectorAll('[data-ph-install-slug]').forEach(function(btn) {
            btn.addEventListener('click', function() {
                const slug = btn.getAttribute('data-ph-install-slug');
                const card = btn.closest('[data-ph-plugin-card]');
                const msgEl = card ? card.querySelector('[data-ph-plugin-msg]') : null;
                const statusEl = card ? card.querySelector('[data-ph-plugin-status]') : null;
                const origLabel = btn.textContent;

                btn.disabled = true;
                btn.textContent = 'Installation...';
                if (msgEl) {
                    msgEl.style.color = '#57534E';
                    msgEl.textContent = 'Téléchargement en cours...';
                }

                fetch(AJAX_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({
                        action: 'pizza_hub_manage_recommended_plugin',
                        nonce: NONCE,
                        slug: slug
                    })
                })
                .then(function(r) { return r.json(); })
                .then(function(res) {
                    if (res && res.success) {
                        if (GUIDES[slug]) GUIDES[slug].state = 'active';
                        if (statusEl) {
                            statusEl.textContent = 'Installée et active';
                            statusEl.className = 'ph-rec-status ok';
                        }
                        if (msgEl) {
                            msgEl.style.color = '#047857';
                            msgEl.textContent = res.data && res.data.message ? res.data.message : 'Active';
                        }
                        const link = document.createElement('a');
                        link.className = 'ph-rec-btn secondary';
                        link.href = (res.data && res.data.settings_url) ? res.data.settings_url : '#';
                        link.textContent = 'Configurer';
                        btn.replaceWith(link);
                    } else {
                        btn.disabled = false;
                        btn.textContent = origLabel;
                        if (msgEl) {
                            msgEl.style.color = '#B91C1C';
                            msgEl.textContent = (res && res.data && res.data.message) ? res.data.message : 'Erreur lors de l\'installation.';
                        }
                    }
                })
                .catch(function() {
                    btn.disabled = false;
                    btn.textContent = origLabel;
                    if (msgEl) {
                        msgEl.style.color = '#B91C1C';
                        msgEl.textContent = 'Erreur réseau.';
                    }
                });
            });
        });
    })();
    </script>
    <?php
}
