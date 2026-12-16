<?php
/**
 * Pizza Hub OS — Visual Builder : Registre & Validation des 26 UX Blocks + 5 Modèles de Pages.
 *
 * Chaque bloc est 100 % agnostique du thème : ses réglages de style par défaut sont vides
 * pour hériter automatiquement des Design Tokens (--ph-*) du thème actif parmi les 10 thèmes.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Retourne le catalogue complet des 26 UX Blocks disponibles dans la bibliothèque.
 */
function pizza_hub_vb_get_block_registry() {
    return array(
        'hero_banner' => array(
            'type'        => 'hero_banner',
            'label'       => 'Hero Marque & Commande',
            'category'    => 'Vitrine',
            'description' => 'Grand bloc d\'ouverture avec titre, accroche, photo produit et double bouton d\'action.',
            'defaults'    => array(
                'variant'         => 'auto',
                'title'           => 'CUISINÉ MINUTE, SERVI CHAUD.',
                'subtitle'        => 'Ingrédients frais et recettes généreuses préparées à la commande.',
                'primary_label'   => 'Voir la carte & Commander',
                'primary_url'     => '/commander/',
                'secondary_label' => 'Nos Best-Sellers',
                'secondary_url'   => '#best-sellers',
                'image_url'       => '',
                'reassurance_1'   => 'Préparé minute',
                'reassurance_2'   => 'Ingrédients frais du jour',
                'reassurance_3'   => 'Sur place ou à emporter',
            ),
            'fields'      => array(
                array( 'key' => 'variant', 'label' => 'Style du Hero', 'type' => 'select', 'options' => array( 'auto' => 'Automatique selon le thème', 'bold' => 'Plein cadre couleur', 'soft' => 'Carte douce lumineuse', 'photo' => 'Photo plein fond' ) ),
                array( 'key' => 'title', 'label' => 'Titre principal', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'image_url', 'label' => 'Image / Photo Hero', 'type' => 'image' ),
                array( 'key' => 'primary_label', 'label' => 'Bouton principal (texte)', 'type' => 'text' ),
                array( 'key' => 'primary_url', 'label' => 'Bouton principal (lien)', 'type' => 'text' ),
                array( 'key' => 'secondary_label', 'label' => 'Bouton secondaire (texte)', 'type' => 'text' ),
                array( 'key' => 'secondary_url', 'label' => 'Bouton secondaire (lien)', 'type' => 'text' ),
                array( 'key' => 'reassurance_1', 'label' => 'Point fort 1', 'type' => 'text' ),
                array( 'key' => 'reassurance_2', 'label' => 'Point fort 2', 'type' => 'text' ),
                array( 'key' => 'reassurance_3', 'label' => 'Point fort 3', 'type' => 'text' ),
            ),
        ),

        'wc_products_grid' => array(
            'type'        => 'wc_products_grid',
            'label'       => 'Grille / Liste Produits WooCommerce',
            'category'    => 'WooCommerce',
            'description' => 'Affiche vos plats WooCommerce en direct (prix, promos, variantes, rupture et ajout au panier).',
            'defaults'    => array(
                'anchor'        => 'best-sellers',
                'title'         => 'Nos Best-Sellers',
                'subtitle'      => 'Les recettes préférées de nos clients, préparées minute à la commande.',
                'source'        => 'bestsellers',
                'category_slug' => '',
                'limit'         => 6,
                'columns'       => 3,
                'layout'        => 'grid',
                'cta_label'     => 'Découvrir toute la carte',
                'cta_url'       => '/commander/',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre de section', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'source', 'label' => 'Produits à afficher', 'type' => 'select', 'options' => array( 'bestsellers' => 'Best-Sellers', 'category' => 'Une catégorie précise', 'daily_special' => 'Plats du jour', 'formulas' => 'Formules / Menus', 'on_sale' => 'Promotions en cours', 'all' => 'Tous les plats' ) ),
                array( 'key' => 'category_slug', 'label' => 'Catégorie WooCommerce', 'type' => 'wc_category' ),
                array( 'key' => 'limit', 'label' => 'Nombre de plats max', 'type' => 'number', 'min' => 2, 'max' => 24 ),
                array( 'key' => 'columns', 'label' => 'Colonnes sur ordinateur', 'type' => 'select', 'options' => array( '2' => '2 colonnes', '3' => '3 colonnes', '4' => '4 colonnes' ) ),
                array( 'key' => 'layout', 'label' => 'Présentation', 'type' => 'select', 'options' => array( 'grid' => 'Grille visuelle', 'list' => 'Liste horizontale compacte' ) ),
                array( 'key' => 'cta_label', 'label' => 'Bouton bas de section (texte)', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Bouton bas de section (lien)', 'type' => 'text' ),
                array( 'key' => 'anchor', 'label' => 'Ancre HTML (ex : best-sellers)', 'type' => 'text' ),
            ),
        ),

        'wc_categories_bento' => array(
            'type'        => 'wc_categories_bento',
            'label'       => 'Catégories WooCommerce',
            'category'    => 'WooCommerce',
            'description' => 'Tuiles visuelles reliées directement aux rayons de votre page /commander/.',
            'defaults'    => array(
                'anchor'   => 'categories',
                'title'    => 'Formules & Catégories',
                'subtitle' => 'Accédez directement à vos envies sur notre carte complète.',
                'limit'    => 4,
                'columns'  => 4,
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre de section', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'limit', 'label' => 'Nombre de catégories', 'type' => 'number', 'min' => 2, 'max' => 12 ),
                array( 'key' => 'columns', 'label' => 'Colonnes', 'type' => 'select', 'options' => array( '2' => '2 colonnes', '3' => '3 colonnes', '4' => '4 colonnes' ) ),
                array( 'key' => 'anchor', 'label' => 'Ancre HTML', 'type' => 'text' ),
            ),
        ),

        'promo_banner' => array(
            'type'        => 'promo_banner',
            'label'       => 'Bandeau Promo / Happy Hour',
            'category'    => 'Conversion',
            'description' => 'Annoncez une offre du midi, un Happy Hour ou la livraison offerte avec un bouton direct.',
            'defaults'    => array(
                'title'      => 'Offre Midi & Click & Collect',
                'subtitle'   => 'Formule plat + accompagnement + boisson préparée à la commande sans frais de plateforme.',
                'cta_label'  => 'Profiter de l\'offre',
                'cta_url'    => '/commander/',
                'image_url'  => '',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre de l\'offre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Détail de l\'offre', 'type' => 'textarea' ),
                array( 'key' => 'cta_label', 'label' => 'Texte du bouton', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Lien du bouton', 'type' => 'text' ),
                array( 'key' => 'image_url', 'label' => 'Photo facultative', 'type' => 'image' ),
            ),
        ),

        'story_split' => array(
            'type'        => 'story_split',
            'label'       => 'À propos / Notre Cuisine',
            'category'    => 'Vitrine',
            'description' => 'Mettez en avant votre savoir-faire, vos ingrédients et votre équipe en 2 colonnes.',
            'defaults'    => array(
                'anchor'     => 'notre-cuisine',
                'title'      => 'Notre savoir-faire',
                'subtitle'   => 'Nos engagements de cuisine tenus sur chaque commande.',
                'image_url'  => '',
                'image_pos'  => 'left',
                'pillar_1_t' => 'Pâtes & pains frais chaque matin',
                'pillar_1_d' => 'Préparations artisanales et ingrédients sélectionnés avec soin.',
                'pillar_2_t' => 'Cuisson minute à la commande',
                'pillar_2_d' => 'Chaque plat est préparé dès votre validation pour arriver brûlant.',
                'pillar_3_t' => 'Sauces maison & garnitures généreuses',
                'pillar_3_d' => 'Fromages affinés, légumes frais tranchés du jour et recettes signatures.',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Introduction', 'type' => 'textarea' ),
                array( 'key' => 'image_url', 'label' => 'Photo cuisine / plat', 'type' => 'image' ),
                array( 'key' => 'image_pos', 'label' => 'Position de la photo', 'type' => 'select', 'options' => array( 'left' => 'Photo à gauche', 'right' => 'Photo à droite' ) ),
                array( 'key' => 'pillar_1_t', 'label' => 'Engagement 1 (titre)', 'type' => 'text' ),
                array( 'key' => 'pillar_1_d', 'label' => 'Engagement 1 (texte)', 'type' => 'text' ),
                array( 'key' => 'pillar_2_t', 'label' => 'Engagement 2 (titre)', 'type' => 'text' ),
                array( 'key' => 'pillar_2_d', 'label' => 'Engagement 2 (texte)', 'type' => 'text' ),
                array( 'key' => 'pillar_3_t', 'label' => 'Engagement 3 (titre)', 'type' => 'text' ),
                array( 'key' => 'pillar_3_d', 'label' => 'Engagement 3 (texte)', 'type' => 'text' ),
            ),
        ),

        'reviews_google' => array(
            'type'        => 'reviews_google',
            'label'       => 'Avis Clients & Google',
            'category'    => 'Confiance',
            'description' => 'Témoignages clients sélectionnés + lien vers votre fiche d\'avis Google.',
            'defaults'    => array(
                'title'      => 'Vos avis comptent',
                'subtitle'   => 'Consultez les retours de nos clients ou partagez votre expérience sur Google.',
                'cta_label'  => 'Voir nos avis sur Google',
                'review_1_a' => 'Camille R.',
                'review_1_t' => 'Commande prête à l\'heure, produits frais et accueil chaleureux.',
                'review_2_a' => 'Mehdi K.',
                'review_2_t' => 'On commande chaque semaine en Click & Collect, jamais déçus.',
                'review_3_a' => 'Sophie L.',
                'review_3_t' => 'Très pratique de personnaliser nos plats directement en ligne.',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'cta_label', 'label' => 'Texte bouton Google', 'type' => 'text' ),
                array( 'key' => 'review_1_a', 'label' => 'Avis 1 — Prénom', 'type' => 'text' ),
                array( 'key' => 'review_1_t', 'label' => 'Avis 1 — Commentaire', 'type' => 'textarea' ),
                array( 'key' => 'review_2_a', 'label' => 'Avis 2 — Prénom', 'type' => 'text' ),
                array( 'key' => 'review_2_t', 'label' => 'Avis 2 — Commentaire', 'type' => 'textarea' ),
                array( 'key' => 'review_3_a', 'label' => 'Avis 3 — Prénom', 'type' => 'text' ),
                array( 'key' => 'review_3_t', 'label' => 'Avis 3 — Commentaire', 'type' => 'textarea' ),
            ),
        ),

        'hours_map_access' => array(
            'type'        => 'hours_map_access',
            'label'       => 'Horaires, Adresse & Accès',
            'category'    => 'Infos Pratiques',
            'description' => 'Synchronisé automatiquement avec l\'adresse, les horaires et le téléphone de votre fiche restaurant.',
            'defaults'    => array(
                'anchor'     => 'infos-acces',
                'title'      => 'Nous trouver & Horaires',
                'cta_label'  => 'Commander maintenant',
                'cta_url'    => '/commander/',
                'maps_label' => 'Ouvrir dans Maps',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre facultatif', 'type' => 'text' ),
                array( 'key' => 'maps_label', 'label' => 'Bouton itinéraire', 'type' => 'text' ),
                array( 'key' => 'cta_label', 'label' => 'Bouton commande', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Lien commande', 'type' => 'text' ),
                array( 'key' => 'anchor', 'label' => 'Ancre HTML', 'type' => 'text' ),
            ),
        ),

        'photo_gallery' => array(
            'type'        => 'photo_gallery',
            'label'       => 'Galerie Photos',
            'category'    => 'Vitrine',
            'description' => 'Présentez votre salle, votre cuisine et vos créations en grille 2, 3 ou 4 photos.',
            'defaults'    => array(
                'title'   => 'En images',
                'subtitle'=> 'Un aperçu de notre cuisine et de nos plats préparés chaque jour.',
                'columns' => 4,
                'img_1'   => '',
                'img_2'   => '',
                'img_3'   => '',
                'img_4'   => '',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'columns', 'label' => 'Colonnes', 'type' => 'select', 'options' => array( '2' => '2 colonnes', '3' => '3 colonnes', '4' => '4 colonnes' ) ),
                array( 'key' => 'img_1', 'label' => 'Photo 1', 'type' => 'image' ),
                array( 'key' => 'img_2', 'label' => 'Photo 2', 'type' => 'image' ),
                array( 'key' => 'img_3', 'label' => 'Photo 3', 'type' => 'image' ),
                array( 'key' => 'img_4', 'label' => 'Photo 4', 'type' => 'image' ),
            ),
        ),

        'faq_allergens' => array(
            'type'        => 'faq_allergens',
            'label'       => 'FAQ & Allergènes UE',
            'category'    => 'Infos Pratiques',
            'description' => 'Questions fréquentes en accordéon + lien vers les informations allergènes.',
            'defaults'    => array(
                'title'      => 'Questions fréquentes',
                'subtitle'   => 'Tout savoir sur nos commandes, le retrait et les allergènes.',
                'q1'         => 'Comment fonctionne le retrait Click & Collect ?',
                'a1'         => 'Commandez sur notre site, choisissez votre créneau ou dès que possible, et récupérez votre commande chaude au comptoir sans attente.',
                'q2'         => 'Quels moyens de paiement acceptez-vous ?',
                'a2'         => 'Nous acceptons la carte bancaire en ligne, ainsi que les espèces et titres-restaurant au comptoir selon les options activées.',
                'q3'         => 'Où consulter la liste des 14 allergènes ?',
                'a3'         => 'Les allergènes sont indiqués sur les fiches plats et disponibles dans notre page dédiée ou sur demande au comptoir.',
                'show_alg'   => true,
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'q1', 'label' => 'Question 1', 'type' => 'text' ),
                array( 'key' => 'a1', 'label' => 'Réponse 1', 'type' => 'textarea' ),
                array( 'key' => 'q2', 'label' => 'Question 2', 'type' => 'text' ),
                array( 'key' => 'a2', 'label' => 'Réponse 2', 'type' => 'textarea' ),
                array( 'key' => 'q3', 'label' => 'Question 3', 'type' => 'text' ),
                array( 'key' => 'a3', 'label' => 'Réponse 3', 'type' => 'textarea' ),
                array( 'key' => 'show_alg', 'label' => 'Afficher le lien Page Allergènes', 'type' => 'toggle' ),
            ),
        ),

        'cta_ordering' => array(
            'type'        => 'cta_ordering',
            'label'       => 'Appel à l\'Action Commande',
            'category'    => 'Conversion',
            'description' => 'Bloc fort de conversion vers la commande directe (Click & Collect / Livraison).',
            'defaults'    => array(
                'title'           => 'Envie de commander ce soir ?',
                'subtitle'        => 'Commandez directement auprès du restaurant avec 0 % de commission intermédiaire et suivi en direct.',
                'primary_label'   => 'Commander maintenant',
                'primary_url'     => '/commander/',
                'secondary_label' => 'Suivre ma commande',
                'secondary_url'   => '/suivi-commande/',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Texte', 'type' => 'textarea' ),
                array( 'key' => 'primary_label', 'label' => 'Bouton principal', 'type' => 'text' ),
                array( 'key' => 'primary_url', 'label' => 'Lien principal', 'type' => 'text' ),
                array( 'key' => 'secondary_label', 'label' => 'Bouton secondaire', 'type' => 'text' ),
                array( 'key' => 'secondary_url', 'label' => 'Lien secondaire', 'type' => 'text' ),
            ),
        ),

        'rich_section' => array(
            'type'        => 'rich_section',
            'label'       => 'Bloc Libre (Texte & Image)',
            'category'    => 'Vitrine',
            'description' => 'Section polyvalente pour annoncer un événement, un service traiteur ou un recrutement.',
            'defaults'    => array(
                'title'     => 'Événements & Service Traiteur',
                'body'      => 'Privatisez notre savoir-faire pour vos repas d\'équipe, anniversaires ou soirées privées. Contactez-nous pour établir un devis sur mesure.',
                'image_url' => '',
                'cta_label' => 'Nous contacter',
                'cta_url'   => '#infos-acces',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'body', 'label' => 'Contenu texte', 'type' => 'textarea' ),
                array( 'key' => 'image_url', 'label' => 'Image facultative', 'type' => 'image' ),
                array( 'key' => 'cta_label', 'label' => 'Bouton (texte)', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Bouton (lien)', 'type' => 'text' ),
            ),
        ),

        'counters_highlights' => array(
            'type'        => 'counters_highlights',
            'label'       => 'Chiffres & Engagements Clés',
            'category'    => 'Confiance',
            'description' => 'Mettez en avant vos faits marquants (température du four, maturation, 0 % commission, ouverture).',
            'defaults'    => array(
                'title'   => '',
                'item1_v' => '450°C',
                'item1_l' => 'Cuisson minute au four',
                'item2_v' => '48h',
                'item2_l' => 'Maturation lente de la pâte',
                'item3_v' => '0 %',
                'item3_l' => 'Commission sur commande directe',
                'item4_v' => '7j/7',
                'item4_l' => 'Ouvert midi et soir',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre facultatif', 'type' => 'text' ),
                array( 'key' => 'item1_v', 'label' => 'Repère 1 — Valeur', 'type' => 'text' ),
                array( 'key' => 'item1_l', 'label' => 'Repère 1 — Libellé', 'type' => 'text' ),
                array( 'key' => 'item2_v', 'label' => 'Repère 2 — Valeur', 'type' => 'text' ),
                array( 'key' => 'item2_l', 'label' => 'Repère 2 — Libellé', 'type' => 'text' ),
                array( 'key' => 'item3_v', 'label' => 'Repère 3 — Valeur', 'type' => 'text' ),
                array( 'key' => 'item3_l', 'label' => 'Repère 3 — Libellé', 'type' => 'text' ),
                array( 'key' => 'item4_v', 'label' => 'Repère 4 — Valeur', 'type' => 'text' ),
                array( 'key' => 'item4_l', 'label' => 'Repère 4 — Libellé', 'type' => 'text' ),
            ),
        ),

        'video_embed' => array(
            'type'        => 'video_embed',
            'label'       => 'Vidéo Ambiance / Cuisine',
            'category'    => 'Vitrine',
            'description' => 'Intégrez une vidéo YouTube, Vimeo ou MP4 pour présenter votre cuisine en mouvement.',
            'defaults'    => array(
                'title'     => 'Dans nos cuisines',
                'subtitle'  => 'Découvrez notre préparation minute et l\'ambiance du restaurant.',
                'video_url' => '',
                'cta_label' => 'Voir la carte',
                'cta_url'   => '/commander/',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'video_url', 'label' => 'Lien YouTube, Vimeo ou MP4', 'type' => 'text' ),
                array( 'key' => 'cta_label', 'label' => 'Texte du bouton', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Lien du bouton', 'type' => 'text' ),
            ),
        ),

        'map_embed' => array(
            'type'        => 'map_embed',
            'label'       => 'Carte Google Maps Interactive',
            'category'    => 'Infos Pratiques',
            'description' => 'Affiche la carte interactive de votre restaurant à partir de votre adresse (zéro code à coller).',
            'defaults'    => array(
                'title'      => 'Nous localiser',
                'subtitle'   => 'Retrouvez-nous facilement pour manger sur place ou retirer votre commande.',
                'address_ov' => '',
                'height'     => 340,
                'cta_label'  => 'Ouvrir l\'itinéraire',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'address_ov', 'label' => 'Adresse (vide = adresse du restaurant)', 'type' => 'text' ),
                array( 'key' => 'height', 'label' => 'Hauteur de la carte (px)', 'type' => 'number', 'min' => 220, 'max' => 560 ),
                array( 'key' => 'cta_label', 'label' => 'Texte bouton itinéraire', 'type' => 'text' ),
            ),
        ),

        'reservation_contact' => array(
            'type'        => 'reservation_contact',
            'label'       => 'Réservation & Contact Direct',
            'category'    => 'Conversion',
            'description' => 'Bloc dédié pour réserver une table, privatiser ou appeler le restaurant en 1 clic.',
            'defaults'    => array(
                'title'      => 'Réserver une table ou un événement',
                'subtitle'   => 'Pour un dîner en groupe, un anniversaire ou une commande traiteur, contactez notre équipe.',
                'email'      => '',
                'book_label' => 'Appeler le restaurant',
                'book_url'   => '',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Description', 'type' => 'textarea' ),
                array( 'key' => 'email', 'label' => 'Email de contact (facultatif)', 'type' => 'text' ),
                array( 'key' => 'book_label', 'label' => 'Texte du bouton', 'type' => 'text' ),
                array( 'key' => 'book_url', 'label' => 'Lien réservation externe (vide = appel tél.)', 'type' => 'text' ),
            ),
        ),

        'spacer_divider' => array(
            'type'        => 'spacer_divider',
            'label'       => 'Espaceur / Séparateur',
            'category'    => 'Mise en page',
            'description' => 'Ajoutez une respiration verticale ou un filet fin entre deux sections.',
            'defaults'    => array(
                'height' => 40,
                'line'   => 'thin',
            ),
            'fields'      => array(
                array( 'key' => 'height', 'label' => 'Hauteur (px)', 'type' => 'number', 'min' => 12, 'max' => 140 ),
                array( 'key' => 'line', 'label' => 'Style du séparateur', 'type' => 'select', 'options' => array( 'none' => 'Espace vide uniquement', 'thin' => 'Filet fin centré', 'full' => 'Ligne pleine largeur' ) ),
            ),
        ),

        'menu_formulas' => array(
            'type'        => 'menu_formulas',
            'label'       => 'Formules & Menus (Midi / Duo / Famille)',
            'category'    => 'Carte & Offres',
            'description' => 'Présentez 3 formules structurées avec prix, composition et bouton de commande directe.',
            'defaults'    => array(
                'title'      => 'Nos Formules',
                'subtitle'   => 'Des menus pensés pour le déjeuner, le soir à deux ou les grandes tablées.',
                'f1_name'    => 'Menu Midi Express',
                'f1_price'   => '12,90 €',
                'f1_desc'    => '1 plat au choix + 1 accompagnement + 1 boisson 33 cl',
                'f1_cta'     => 'Choisir cette formule',
                'f1_url'     => '/commander/',
                'f2_name'    => 'Formule Duo',
                'f2_price'   => '26,90 €',
                'f2_desc'    => '2 plats au choix + 1 entrée à partager + 2 boissons',
                'f2_cta'     => 'Commander en Duo',
                'f2_url'     => '/commander/',
                'f3_name'    => 'Pack Famille',
                'f3_price'   => '44,90 €',
                'f3_desc'    => '4 plats au choix + 2 accompagnements + 1 grande bouteille',
                'f3_cta'     => 'Commander le Pack',
                'f3_url'     => '/commander/',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre de section', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'f1_name', 'label' => 'Formule 1 — Nom', 'type' => 'text' ),
                array( 'key' => 'f1_price', 'label' => 'Formule 1 — Prix', 'type' => 'text' ),
                array( 'key' => 'f1_desc', 'label' => 'Formule 1 — Composition', 'type' => 'textarea' ),
                array( 'key' => 'f1_cta', 'label' => 'Formule 1 — Bouton', 'type' => 'text' ),
                array( 'key' => 'f1_url', 'label' => 'Formule 1 — Lien', 'type' => 'text' ),
                array( 'key' => 'f2_name', 'label' => 'Formule 2 — Nom (mise en avant)', 'type' => 'text' ),
                array( 'key' => 'f2_price', 'label' => 'Formule 2 — Prix', 'type' => 'text' ),
                array( 'key' => 'f2_desc', 'label' => 'Formule 2 — Composition', 'type' => 'textarea' ),
                array( 'key' => 'f2_cta', 'label' => 'Formule 2 — Bouton', 'type' => 'text' ),
                array( 'key' => 'f2_url', 'label' => 'Formule 2 — Lien', 'type' => 'text' ),
                array( 'key' => 'f3_name', 'label' => 'Formule 3 — Nom', 'type' => 'text' ),
                array( 'key' => 'f3_price', 'label' => 'Formule 3 — Prix', 'type' => 'text' ),
                array( 'key' => 'f3_desc', 'label' => 'Formule 3 — Composition', 'type' => 'textarea' ),
                array( 'key' => 'f3_cta', 'label' => 'Formule 3 — Bouton', 'type' => 'text' ),
                array( 'key' => 'f3_url', 'label' => 'Formule 3 — Lien', 'type' => 'text' ),
            ),
        ),

        'menu_list_editorial' => array(
            'type'        => 'menu_list_editorial',
            'label'       => 'Carte Brasserie / Liste de Plats',
            'category'    => 'WooCommerce',
            'description' => 'Affichage éditorial façon carte papier sur 2 colonnes, connecté en direct à vos produits WooCommerce.',
            'defaults'    => array(
                'title'         => 'À la Carte',
                'subtitle'      => 'Sélection du moment préparée à la commande avec des produits frais.',
                'category_slug' => '',
                'limit'         => 8,
                'cta_label'     => 'Personnaliser & Commander',
                'cta_url'       => '/commander/',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre de section', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'category_slug', 'label' => 'Catégorie WooCommerce', 'type' => 'wc_category' ),
                array( 'key' => 'limit', 'label' => 'Nombre de plats affichés', 'type' => 'number', 'min' => 2, 'max' => 24 ),
                array( 'key' => 'cta_label', 'label' => 'Bouton bas de liste', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Lien du bouton', 'type' => 'text' ),
            ),
        ),

        'loyalty_club' => array(
            'type'        => 'loyalty_club',
            'label'       => 'Club Fidélité & Points',
            'category'    => 'Conversion',
            'description' => 'Valorisez votre programme fidélité (cumul de points sur site et borne, récompenses directes).',
            'defaults'    => array(
                'title'     => 'Rejoignez notre Club Fidélité',
                'subtitle'  => 'Cumulez des points à chaque commande sur le site ou sur nos bornes en salle et transformez-les en remises.',
                'perk_1_t'  => 'Points cumulés automatiquement',
                'perk_1_d'  => 'Chaque euro dépensé crédite votre cagnotte fidélité sans carte plastique.',
                'perk_2_t'  => 'Utilisable en ligne et au restaurant',
                'perk_2_d'  => 'Retrouvez votre solde avec votre téléphone ou votre code client sur nos bornes.',
                'perk_3_t'  => 'Offres réservées aux membres',
                'perk_3_d'  => 'Accès prioritaire aux recettes éphémères et récompenses exclusives.',
                'cta_label' => 'Créer mon compte fidélité',
                'cta_url'   => '/commander/',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Accroche', 'type' => 'textarea' ),
                array( 'key' => 'perk_1_t', 'label' => 'Avantage 1 — Titre', 'type' => 'text' ),
                array( 'key' => 'perk_1_d', 'label' => 'Avantage 1 — Texte', 'type' => 'text' ),
                array( 'key' => 'perk_2_t', 'label' => 'Avantage 2 — Titre', 'type' => 'text' ),
                array( 'key' => 'perk_2_d', 'label' => 'Avantage 2 — Texte', 'type' => 'text' ),
                array( 'key' => 'perk_3_t', 'label' => 'Avantage 3 — Titre', 'type' => 'text' ),
                array( 'key' => 'perk_3_d', 'label' => 'Avantage 3 — Texte', 'type' => 'text' ),
                array( 'key' => 'cta_label', 'label' => 'Texte du bouton', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Lien du bouton', 'type' => 'text' ),
            ),
        ),

        'delivery_zones' => array(
            'type'        => 'delivery_zones',
            'label'       => 'Livraison & Click & Collect',
            'category'    => 'Infos Pratiques',
            'description' => 'Affichez clairement vos modes de retrait, les zones livrées et les conditions de livraison.',
            'defaults'    => array(
                'title'     => 'Sur place, à emporter ou en livraison',
                'subtitle'  => 'Commandez directement sur notre site sans frais d\'intermédiaire.',
                'm1_title'  => 'Click & Collect express',
                'm1_desc'   => 'Commandez en ligne, choisissez votre créneau et retirez au comptoir sans attendre.',
                'm2_title'  => 'Livraison directe',
                'm2_desc'   => 'Livraison chaude dans nos quartiers partenaires dès 15 € de commande.',
                'm3_title'  => 'Sur place au restaurant',
                'm3_desc'   => 'Installez-vous en salle ou en terrasse, service continu midi et soir.',
                'zones_txt' => 'Zones desservies : Centre-ville et communes limitrophes dans un rayon de 5 km.',
                'cta_label' => 'Commander maintenant',
                'cta_url'   => '/commander/',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'm1_title', 'label' => 'Mode 1 — Titre', 'type' => 'text' ),
                array( 'key' => 'm1_desc', 'label' => 'Mode 1 — Description', 'type' => 'textarea' ),
                array( 'key' => 'm2_title', 'label' => 'Mode 2 — Titre', 'type' => 'text' ),
                array( 'key' => 'm2_desc', 'label' => 'Mode 2 — Description', 'type' => 'textarea' ),
                array( 'key' => 'm3_title', 'label' => 'Mode 3 — Titre', 'type' => 'text' ),
                array( 'key' => 'm3_desc', 'label' => 'Mode 3 — Description', 'type' => 'textarea' ),
                array( 'key' => 'zones_txt', 'label' => 'Détail des zones & frais', 'type' => 'text' ),
                array( 'key' => 'cta_label', 'label' => 'Bouton (texte)', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Bouton (lien)', 'type' => 'text' ),
            ),
        ),

        'chef_team' => array(
            'type'        => 'chef_team',
            'label'       => 'Le Chef & L\'Équipe',
            'category'    => 'Confiance',
            'description' => 'Présentez jusqu\'à 3 visages de votre cuisine avec photo, rôle et biographie courte.',
            'defaults'    => array(
                'title'    => 'Celles et ceux qui cuisinent pour vous',
                'subtitle' => 'Une équipe passionnée aux fourneaux chaque jour.',
                'm1_name'  => 'Marco Rossi',
                'm1_role'  => 'Chef & Fondateur',
                'm1_bio'   => 'Formé en boulangerie artisanale, il veille chaque matin sur la fermentation et les sauces maison.',
                'm1_img'   => '',
                'm2_name'  => 'Léa Bernard',
                'm2_role'  => 'Responsable Cuisine',
                'm2_bio'   => 'Sélectionne nos producteurs locaux et signe les recettes saisonnières de la carte.',
                'm2_img'   => '',
                'm3_name'  => 'Karim Mansouri',
                'm3_role'  => 'Responsable Salle & Accueil',
                'm3_bio'   => 'Orchestre le service en salle et la préparation fluide des commandes Click & Collect.',
                'm3_img'   => '',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre de section', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 'm1_name', 'label' => 'Membre 1 — Nom', 'type' => 'text' ),
                array( 'key' => 'm1_role', 'label' => 'Membre 1 — Poste', 'type' => 'text' ),
                array( 'key' => 'm1_bio', 'label' => 'Membre 1 — Bio', 'type' => 'textarea' ),
                array( 'key' => 'm1_img', 'label' => 'Membre 1 — Photo', 'type' => 'image' ),
                array( 'key' => 'm2_name', 'label' => 'Membre 2 — Nom', 'type' => 'text' ),
                array( 'key' => 'm2_role', 'label' => 'Membre 2 — Poste', 'type' => 'text' ),
                array( 'key' => 'm2_bio', 'label' => 'Membre 2 — Bio', 'type' => 'textarea' ),
                array( 'key' => 'm2_img', 'label' => 'Membre 2 — Photo', 'type' => 'image' ),
                array( 'key' => 'm3_name', 'label' => 'Membre 3 — Nom', 'type' => 'text' ),
                array( 'key' => 'm3_role', 'label' => 'Membre 3 — Poste', 'type' => 'text' ),
                array( 'key' => 'm3_bio', 'label' => 'Membre 3 — Bio', 'type' => 'textarea' ),
                array( 'key' => 'm3_img', 'label' => 'Membre 3 — Photo', 'type' => 'image' ),
            ),
        ),

        'marquee_ticker' => array(
            'type'        => 'marquee_ticker',
            'label'       => 'Ruban Défilant (Spécialités)',
            'category'    => 'Vitrine',
            'description' => 'Bandeau typographique fluide qui fait défiler vos spécialités ou engagements (pause au survol).',
            'defaults'    => array(
                'item_1' => 'CUISINÉ MINUTE À LA COMMANDE',
                'item_2' => 'INGRÉDIENTS FRAIS DU JOUR',
                'item_3' => 'CLICK & COLLECT SANS ATTENTE',
                'item_4' => 'COMMANDE DIRECTE 0 % COMMISSION',
                'speed'  => 'normal',
            ),
            'fields'      => array(
                array( 'key' => 'item_1', 'label' => 'Message 1', 'type' => 'text' ),
                array( 'key' => 'item_2', 'label' => 'Message 2', 'type' => 'text' ),
                array( 'key' => 'item_3', 'label' => 'Message 3', 'type' => 'text' ),
                array( 'key' => 'item_4', 'label' => 'Message 4', 'type' => 'text' ),
                array( 'key' => 'speed', 'label' => 'Vitesse de défilement', 'type' => 'select', 'options' => array( 'slow' => 'Lente', 'normal' => 'Normale', 'fast' => 'Dynamique' ) ),
            ),
        ),

        'promo_split_cards' => array(
            'type'        => 'promo_split_cards',
            'label'       => 'Double Mise en Avant (2 Cartes Photo)',
            'category'    => 'Carte & Offres',
            'description' => 'Deux grandes cartes visuelles côte à côte pour mettre en lumière vos catégories phares ou offres.',
            'defaults'    => array(
                'title'    => '',
                'c1_title' => 'Nos Recettes Signatures',
                'c1_sub'   => 'Garnitures généreuses et cuisson minute dès la commande.',
                'c1_cta'   => 'Découvrir la carte',
                'c1_url'   => '/commander/',
                'c1_img'   => '',
                'c2_title' => 'Desserts & Boissons Maison',
                'c2_sub'   => 'Complétez votre repas avec nos douceurs préparées sur place.',
                'c2_cta'   => 'Voir les desserts',
                'c2_url'   => '/commander/',
                'c2_img'   => '',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre de section (facultatif)', 'type' => 'text' ),
                array( 'key' => 'c1_title', 'label' => 'Carte gauche — Titre', 'type' => 'text' ),
                array( 'key' => 'c1_sub', 'label' => 'Carte gauche — Accroche', 'type' => 'textarea' ),
                array( 'key' => 'c1_cta', 'label' => 'Carte gauche — Bouton', 'type' => 'text' ),
                array( 'key' => 'c1_url', 'label' => 'Carte gauche — Lien', 'type' => 'text' ),
                array( 'key' => 'c1_img', 'label' => 'Carte gauche — Photo', 'type' => 'image' ),
                array( 'key' => 'c2_title', 'label' => 'Carte droite — Titre', 'type' => 'text' ),
                array( 'key' => 'c2_sub', 'label' => 'Carte droite — Accroche', 'type' => 'textarea' ),
                array( 'key' => 'c2_cta', 'label' => 'Carte droite — Bouton', 'type' => 'text' ),
                array( 'key' => 'c2_url', 'label' => 'Carte droite — Lien', 'type' => 'text' ),
                array( 'key' => 'c2_img', 'label' => 'Carte droite — Photo', 'type' => 'image' ),
            ),
        ),

        'catering_events' => array(
            'type'        => 'catering_events',
            'label'       => 'Traiteur, Groupes & Privatisation',
            'category'    => 'Conversion',
            'description' => 'Attirez les commandes d\'entreprises, anniversaires et privatisations de salle avec un appel direct.',
            'defaults'    => array(
                'title'     => 'Commandes groupes, entreprises & privatisation',
                'subtitle'  => 'Déjeuner d\'équipe, soirée privée ou événement associatif : nous préparons des plateaux et menus adaptés à votre nombre de convives.',
                'opt_1'     => 'Plateaux partage & grands formats sur mesure',
                'opt_2'     => 'Facturation entreprise avec TVA détaillée',
                'opt_3'     => 'Retrait planifié à l\'heure exacte ou privatisation',
                'image_url' => '',
                'cta_label' => 'Demander un devis par téléphone',
                'cta_url'   => '#infos-acces',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Description', 'type' => 'textarea' ),
                array( 'key' => 'opt_1', 'label' => 'Prestation 1', 'type' => 'text' ),
                array( 'key' => 'opt_2', 'label' => 'Prestation 2', 'type' => 'text' ),
                array( 'key' => 'opt_3', 'label' => 'Prestation 3', 'type' => 'text' ),
                array( 'key' => 'image_url', 'label' => 'Photo d\'ambiance / plateau', 'type' => 'image' ),
                array( 'key' => 'cta_label', 'label' => 'Texte du bouton', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Lien ou tel:/mailto:', 'type' => 'text' ),
            ),
        ),

        'social_feed_showcase' => array(
            'type'        => 'social_feed_showcase',
            'label'       => 'Vitrine Instagram & Réseaux',
            'category'    => 'Confiance',
            'description' => 'Grille photo carrée mettant en valeur vos créations du jour avec lien direct vers votre compte Instagram.',
            'defaults'    => array(
                'title'     => 'En direct de nos cuisines',
                'handle'    => '@monrestaurant',
                'cta_label' => 'Suivre sur Instagram',
                'cta_url'   => '',
                'img_1'     => '',
                'img_2'     => '',
                'img_3'     => '',
                'img_4'     => '',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'handle', 'label' => 'Identifiant (ex : @monrestaurant)', 'type' => 'text' ),
                array( 'key' => 'cta_label', 'label' => 'Texte du bouton', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Lien Instagram (vide = profil global)', 'type' => 'text' ),
                array( 'key' => 'img_1', 'label' => 'Photo carrée 1', 'type' => 'image' ),
                array( 'key' => 'img_2', 'label' => 'Photo carrée 2', 'type' => 'image' ),
                array( 'key' => 'img_3', 'label' => 'Photo carrée 3', 'type' => 'image' ),
                array( 'key' => 'img_4', 'label' => 'Photo carrée 4', 'type' => 'image' ),
            ),
        ),

        'steps_how_it_works' => array(
            'type'        => 'steps_how_it_works',
            'label'       => 'Comment commander (Parcours Client)',
            'category'    => 'Infos Pratiques',
            'description' => 'Expliquez le parcours de commande directe en ligne, du choix des plats jusqu\'au retrait chaud.',
            'defaults'    => array(
                'title'     => 'Votre commande prête en quelques minutes',
                'subtitle'  => 'Commandez directement auprès du restaurant, au prix de la carte.',
                's1_title'  => 'Choisissez vos plats',
                's1_desc'   => 'Parcourez notre carte, ajustez tailles, sauces et suppléments selon vos envies.',
                's2_title'  => 'Cuisine lancée à la validation',
                's2_desc'   => 'Votre commande part immédiatement sur nos écrans cuisine pour une préparation minute.',
                's3_title'  => 'Suivez et savourez chaud',
                's3_desc'   => 'Suivez l\'avancement en direct puis retirez sans file d\'attente ou recevez chez vous.',
                'cta_label' => 'Accéder à la carte',
                'cta_url'   => '/commander/',
            ),
            'fields'      => array(
                array( 'key' => 'title', 'label' => 'Titre', 'type' => 'text' ),
                array( 'key' => 'subtitle', 'label' => 'Sous-titre', 'type' => 'textarea' ),
                array( 'key' => 's1_title', 'label' => 'Étape 1 — Titre', 'type' => 'text' ),
                array( 'key' => 's1_desc', 'label' => 'Étape 1 — Texte', 'type' => 'textarea' ),
                array( 'key' => 's2_title', 'label' => 'Étape 2 — Titre', 'type' => 'text' ),
                array( 'key' => 's2_desc', 'label' => 'Étape 2 — Texte', 'type' => 'textarea' ),
                array( 'key' => 's3_title', 'label' => 'Étape 3 — Titre', 'type' => 'text' ),
                array( 'key' => 's3_desc', 'label' => 'Étape 3 — Texte', 'type' => 'textarea' ),
                array( 'key' => 'cta_label', 'label' => 'Bouton (texte)', 'type' => 'text' ),
                array( 'key' => 'cta_url', 'label' => 'Bouton (lien)', 'type' => 'text' ),
            ),
        ),
    );
}

/**
 * Retourne 5 modèles complets de pages prêts à appliquer en 1 clic dans la bibliothèque.
 */
function pizza_hub_vb_get_page_templates() {
    $reg = pizza_hub_vb_get_block_registry();
    $mk  = function( $type, $overrides = array(), $style = array() ) use ( $reg ) {
        $def = isset( $reg[ $type ]['defaults'] ) ? $reg[ $type ]['defaults'] : array();
        return array(
            'id'      => 'tpl_' . $type . '_' . substr( md5( $type . wp_json_encode( $overrides ) ), 0, 6 ),
            'type'    => $type,
            'visible' => true,
            'content' => array_merge( $def, $overrides ),
            'style'   => array_merge( array( 'padding_y' => 'normal', 'align' => 'left' ), $style ),
        );
    };

    return array(
        array(
            'id'          => 'pizzeria-artisanale',
            'name'        => 'Pizzeria Artisanale',
            'description' => 'Hero marque, ruban défilant, best-sellers WooCommerce, formules Duo/Famille, histoire four & pâte, avis Google et carte interactive.',
            'blocks'      => array(
                $mk( 'hero_banner', array( 'title' => 'PÂTE MATURÉE 48H, CUITE AU FOUR BRÛLANT.', 'subtitle' => 'Pizzas artisanales garnies à la commande avec des produits italiens frais.' ) ),
                $mk( 'marquee_ticker', array( 'item_1' => 'PÂTE MATURÉE 48H', 'item_2' => 'MOZZARELLA FIOR DI LATTE', 'item_3' => 'CUISSON MINUTE', 'item_4' => 'CLICK & COLLECT DIRECT' ) ),
                $mk( 'wc_products_grid', array( 'title' => 'Nos Pizzas Best-Sellers', 'limit' => 6, 'columns' => 3 ) ),
                $mk( 'menu_formulas', array( 'title' => 'Nos Formules Midi & Soir' ) ),
                $mk( 'story_split' ),
                $mk( 'reviews_google' ),
                $mk( 'map_embed' ),
                $mk( 'hours_map_access' ),
            ),
        ),
        array(
            'id'          => 'smash-burger-street',
            'name'        => 'Smash Burger & Street-Food',
            'description' => 'Hero photo plein fond, double mise en avant visuelle, grille produits WooCommerce, club fidélité, vitrine Instagram et accès.',
            'blocks'      => array(
                $mk( 'hero_banner', array( 'variant' => 'photo', 'title' => 'SMASHÉS MINUTE, CROUSTILLANTS SUR LES BORDS.', 'subtitle' => 'Steaks frais écrasés à la plancha, pain brioché toasté et sauces maison.' ) ),
                $mk( 'promo_split_cards' ),
                $mk( 'wc_products_grid', array( 'title' => 'Nos Smash Burgers & Sides', 'limit' => 6, 'columns' => 3 ) ),
                $mk( 'loyalty_club' ),
                $mk( 'social_feed_showcase' ),
                $mk( 'hours_map_access' ),
            ),
        ),
        array(
            'id'          => 'bistrot-cuisine-jour',
            'name'        => 'Bistrot & Cuisine du Jour',
            'description' => 'Hero lumineux, carte liste éditoriale connectée WooCommerce, l\'équipe & le chef, privatisation/traiteur, réservation directe et carte.',
            'blocks'      => array(
                $mk( 'hero_banner', array( 'variant' => 'soft', 'title' => 'CUISINE DE SAISON & PRODUITS DU MARCHÉ.', 'subtitle' => 'Une carte courte renouvelée au fil des saisons, sur place ou à emporter.' ) ),
                $mk( 'menu_list_editorial', array( 'title' => 'La Carte du Moment', 'limit' => 8 ) ),
                $mk( 'chef_team' ),
                $mk( 'catering_events' ),
                $mk( 'reservation_contact' ),
                $mk( 'map_embed' ),
            ),
        ),
        array(
            'id'          => 'click-collect-express',
            'name'        => 'Click & Collect & Livraison Express',
            'description' => 'Pensé pour la conversion commande directe : parcours client, catégories bento, zones de livraison, best-sellers, FAQ allergènes et CTA.',
            'blocks'      => array(
                $mk( 'hero_banner' ),
                $mk( 'steps_how_it_works' ),
                $mk( 'wc_categories_bento' ),
                $mk( 'wc_products_grid', array( 'limit' => 6, 'columns' => 3 ) ),
                $mk( 'delivery_zones' ),
                $mk( 'faq_allergens' ),
                $mk( 'cta_ordering' ),
            ),
        ),
        array(
            'id'          => 'promo-evenement',
            'name'        => 'Page Offre Spéciale / Privatisation',
            'description' => 'Idéal pour créer une page dédiée Traiteur, Menu de Fêtes ou Offre Entreprise sur n\'importe quelle page WordPress.',
            'blocks'      => array(
                $mk( 'promo_banner' ),
                $mk( 'menu_formulas', array( 'title' => 'Nos Formules Événementielles' ) ),
                $mk( 'counters_highlights' ),
                $mk( 'catering_events' ),
                $mk( 'reservation_contact' ),
            ),
        ),
    );
}

/**
 * Valide et nettoie une liste de UX Blocks JSON.
 */
function pizza_hub_vb_sanitize_blocks( $raw_blocks ) {
    if ( ! is_array( $raw_blocks ) ) {
        return array();
    }
    $registry = pizza_hub_vb_get_block_registry();
    $clean    = array();

    foreach ( $raw_blocks as $blk ) {
        if ( ! is_array( $blk ) ) continue;
        $type = sanitize_key( (string) ( $blk['type'] ?? '' ) );
        if ( ! isset( $registry[ $type ] ) ) continue;

        $spec    = $registry[ $type ];
        $raw_c   = isset( $blk['content'] ) && is_array( $blk['content'] ) ? $blk['content'] : array();
        $raw_s   = isset( $blk['style'] ) && is_array( $blk['style'] ) ? $blk['style'] : array();
        $content = array();

        foreach ( $spec['defaults'] as $k => $def_val ) {
            if ( is_bool( $def_val ) ) {
                $content[ $k ] = isset( $raw_c[ $k ] ) ? (bool) $raw_c[ $k ] : $def_val;
            } elseif ( is_int( $def_val ) ) {
                $max_int       = ( 'height' === $k ) ? 560 : 24;
                $content[ $k ] = isset( $raw_c[ $k ] ) ? max( 1, min( $max_int, intval( $raw_c[ $k ] ) ) ) : $def_val;
            } elseif ( false !== strpos( $k, 'image' ) || preg_match( '/(?:^img_\d+|_img)$/', $k ) ) {
                $content[ $k ] = esc_url_raw( (string) ( $raw_c[ $k ] ?? '' ) );
            } elseif ( false !== strpos( $k, 'url' ) ) {
                $u = trim( (string) ( $raw_c[ $k ] ?? $def_val ) );
                if ( '' !== $u && 0 !== strpos( $u, '#' ) && 0 !== strpos( $u, '/' ) ) {
                    $u = esc_url_raw( $u );
                } else {
                    $u = sanitize_text_field( $u );
                }
                $content[ $k ] = $u;
            } else {
                $content[ $k ] = sanitize_textarea_field( (string) ( $raw_c[ $k ] ?? $def_val ) );
            }
        }

        $bid = sanitize_key( (string) ( $blk['id'] ?? '' ) );
        if ( '' === $bid ) {
            $bid = 'blk_' . substr( md5( uniqid( '', true ) ), 0, 8 );
        }

        $allowed_fonts = function_exists( 'pizza_hub_vb_get_all_fonts' ) ? array_keys( pizza_hub_vb_get_all_fonts() ) : array();
        $tf            = sanitize_text_field( (string) ( $raw_s['title_font'] ?? '' ) );
        if ( '' !== $tf && ! in_array( $tf, $allowed_fonts, true ) ) {
            $tf = '';
        }

        $s_pady = (string) ( $raw_s['padding_y'] ?? 'normal' );
        $s_bdr  = (string) ( $raw_s['border_style'] ?? 'none' );
        $s_aln  = (string) ( $raw_s['align'] ?? 'left' );

        $style = array(
            'bg'             => (string) sanitize_hex_color( (string) ( $raw_s['bg'] ?? '' ) ),
            'bg2'            => (string) sanitize_hex_color( (string) ( $raw_s['bg2'] ?? '' ) ),
            'text'           => (string) sanitize_hex_color( (string) ( $raw_s['text'] ?? '' ) ),
            'accent'         => (string) sanitize_hex_color( (string) ( $raw_s['accent'] ?? '' ) ),
            'title_font'     => $tf,
            'title_size'     => function_exists( 'pizza_hub_vb_clamp_opt_int' ) ? pizza_hub_vb_clamp_opt_int( $raw_s['title_size'] ?? '', 20, 72 ) : '',
            'body_size'      => function_exists( 'pizza_hub_vb_clamp_opt_int' ) ? pizza_hub_vb_clamp_opt_int( $raw_s['body_size'] ?? '', 13, 22 ) : '',
            'padding_y'      => in_array( $s_pady, array( 'compact', 'normal', 'spacious' ), true ) ? $s_pady : 'normal',
            'padding_top'    => function_exists( 'pizza_hub_vb_clamp_opt_int' ) ? pizza_hub_vb_clamp_opt_int( $raw_s['padding_top'] ?? '', 0, 120 ) : '',
            'padding_bottom' => function_exists( 'pizza_hub_vb_clamp_opt_int' ) ? pizza_hub_vb_clamp_opt_int( $raw_s['padding_bottom'] ?? '', 0, 120 ) : '',
            'border_style'   => in_array( $s_bdr, array( 'none', 'thin', 'shadow' ), true ) ? $s_bdr : 'none',
            'align'          => in_array( $s_aln, array( 'left', 'center' ), true ) ? $s_aln : 'left',
            'hide_desktop'   => ! empty( $raw_s['hide_desktop'] ),
            'hide_mobile'    => ! empty( $raw_s['hide_mobile'] ),
        );

        $clean[] = array(
            'id'      => $bid,
            'type'    => $type,
            'visible' => ! isset( $blk['visible'] ) || ! empty( $blk['visible'] ),
            'content' => $content,
            'style'   => $style,
        );
    }

    return array_slice( $clean, 0, 30 );
}
