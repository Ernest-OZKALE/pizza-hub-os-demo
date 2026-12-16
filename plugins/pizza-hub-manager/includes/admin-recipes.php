<?php
/**
 * Module Fiches Recettes Express (Build Cards) — Admin WordPress & Synchronisation KDS Multi-Tenant.
 *
 * Stocke chaque fiche dans la méta WooCommerce `_pizza_hub_recipe` (station, ingredients[], tip, updated_at)
 * et synchronise en temps réel vers Node.js (`POST /api/recipes` avec `x-license-key`).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Normalise une chaîne pour correspondances tolérantes aux accents/casse.
 */
function pizza_hub_recipe_norm( $str ) {
    $s = html_entity_decode( (string) $str, ENT_QUOTES | ENT_HTML5, 'UTF-8' );
    $s = remove_accents( $s );
    return strtolower( trim( $s ) );
}

/**
 * Lit la fiche recette d'un produit WooCommerce.
 */
function pizza_hub_get_product_recipe( $product_id ) {
    $raw = get_post_meta( (int) $product_id, '_pizza_hub_recipe', true );
    if ( is_string( $raw ) && '' !== $raw ) {
        $decoded = json_decode( $raw, true );
        if ( is_array( $decoded ) ) {
            $raw = $decoded;
        }
    }
    if ( ! is_array( $raw ) ) {
        return array(
            'station'     => '',
            'ingredients' => array(),
            'tip'         => '',
            'updated_at'  => '',
        );
    }
    $ings = isset( $raw['ingredients'] ) && is_array( $raw['ingredients'] )
        ? array_values( array_filter( array_map( 'trim', $raw['ingredients'] ), function( $v ) { return '' !== $v; } ) )
        : array();

    return array(
        'station'     => trim( (string) ( $raw['station'] ?? '' ) ),
        'ingredients' => $ings,
        'tip'         => trim( (string) ( $raw['tip'] ?? '' ) ),
        'updated_at'  => (string) ( $raw['updated_at'] ?? '' ),
    );
}

/**
 * Sauvegarde la fiche recette d'un produit WooCommerce.
 */
function pizza_hub_save_product_recipe( $product_id, $station, $ingredients_lines, $tip ) {
    $pid = (int) $product_id;
    if ( $pid <= 0 ) {
        return false;
    }
    if ( is_string( $ingredients_lines ) ) {
        $ingredients_lines = preg_split( '/\r\n|\r|\n/', $ingredients_lines );
    }
    $clean_ings = array();
    if ( is_array( $ingredients_lines ) ) {
        foreach ( $ingredients_lines as $line ) {
            $l = sanitize_text_field( trim( (string) $line ) );
            if ( '' !== $l ) {
                $clean_ings[] = $l;
            }
        }
    }
    $clean_station = sanitize_text_field( trim( (string) $station ) );
    $clean_tip     = sanitize_text_field( trim( (string) $tip ) );

    if ( empty( $clean_ings ) && '' === $clean_station && '' === $clean_tip ) {
        delete_post_meta( $pid, '_pizza_hub_recipe' );
        return array(
            'station'     => '',
            'ingredients' => array(),
            'tip'         => '',
            'updated_at'  => '',
        );
    }

    $data = array(
        'station'     => $clean_station,
        'ingredients' => $clean_ings,
        'tip'         => $clean_tip,
        'updated_at'  => gmdate( 'c' ),
    );
    update_post_meta( $pid, '_pizza_hub_recipe', $data );
    return $data;
}

/**
 * Construit une fiche recette express réaliste pour un produit WooCommerce donné.
 */
function pizza_hub_build_default_recipe_for_product( $product ) {
    $name     = html_entity_decode( (string) $product->get_name(), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
    $norm     = pizza_hub_recipe_norm( $name );
    $short    = wp_strip_all_tags( html_entity_decode( (string) $product->get_short_description(), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
    $role     = (string) get_post_meta( $product->get_id(), '_pizza_hub_role', true );
    $cat_slug = '';
    $terms    = wp_get_post_terms( $product->get_id(), 'product_cat', array( 'fields' => 'slugs' ) );
    if ( ! is_wp_error( $terms ) && ! empty( $terms ) ) {
        $cat_slug = (string) $terms[0];
    }

    // Fiches dédiées haute précision pour tout le catalogue Pizza Hub OS
    $presets = array(
        // PIZZAS ARTISANALES
        'margherita' => array(
            'station'     => 'Four 450°C — 90s',
            'ingredients' => array(
                '1 pâton 260g maturée 48h (étalé main 30cm)',
                '1 louche (80g) Sauce Tomate San Marzano DOP',
                '90g Mozzarella Fior di Latte égouttée',
                '5 feuilles Basilic frais',
                '1 filet Huile d\'olive vierge extra',
            ),
            'tip'         => 'Déposer le basilic frais et le filet d\'huile d\'olive APRÈS cuisson.',
        ),
        'reine' => array(
            'station'     => 'Four 450°C — 90s',
            'ingredients' => array(
                '1 pâton 260g maturée 48h',
                '1 louche (80g) Sauce Tomate San Marzano',
                '90g Mozzarella Fior di Latte',
                '60g Jambon affiné',
                '40g Champignons de Paris frais émincés',
                '6 Olives noires dénoyautées',
            ),
            'tip'         => 'Répartir les champignons crus finement tranchés pour éviter l\'excès d\'eau au four.',
        ),
        '4 fromages' => array(
            'station'     => 'Four 450°C — 90s',
            'ingredients' => array(
                '1 pâton 260g maturée 48h',
                '70g Base Crème Fraîche (ou Tomate selon choix)',
                '70g Mozzarella Fior di Latte',
                '35g Gorgonzola DOP en dés',
                '35g Chèvre affiné en rondelles',
                '20g Parmigiano Reggiano 24 mois râpé',
            ),
            'tip'         => 'Tour de moulin poivre noir et copeaux de parmesan à la sortie du four.',
        ),
        'pepperoni' => array(
            'station'     => 'Four 450°C — 90s',
            'ingredients' => array(
                '1 pâton 260g maturée 48h',
                '1 louche (80g) Sauce Tomate San Marzano',
                '90g Mozzarella Fior di Latte',
                '14 rondelles Pepperoni 100 % Bœuf',
                '1 pincée Origan séché de Sicile',
            ),
            'tip'         => 'Disposer le pepperoni en rosace sur le fromage pour un bord bien croustillant.',
        ),
        'chevre miel' => array(
            'station'     => 'Four 450°C — 90s',
            'ingredients' => array(
                '1 pâton 260g maturée 48h',
                '70g Crème Fraîche de Normandie',
                '80g Mozzarella Fior di Latte',
                '5 rondelles Bûche de chèvre (70g)',
                '20g Cerneaux de noix concassés',
                '25g Miel de fleurs liquide',
            ),
            'tip'         => 'Verser le miel en spirale et parsemer les noix APRÈS cuisson pour éviter qu\'ils ne brûlent.',
        ),
        'truffe & burrata' => array(
            'station'     => 'Four 450°C — 90s',
            'ingredients' => array(
                '1 pâton 260g maturée 48h',
                '70g Crème de truffe noire d\'été',
                '80g Mozzarella Fior di Latte',
                '45g Champignons rôtis',
                '1 Burrata entière des Pouilles (125g)',
                '20g Roquette fraîche',
            ),
            'tip'         => 'Poser la Burrata entière au centre et la roquette APRÈS cuisson, filet d\'huile truffée.',
        ),
        'poulet tandoori' => array(
            'station'     => 'Four 450°C — 90s',
            'ingredients' => array(
                '1 pâton 260g maturée 48h',
                '70g Crème légère au curry doux',
                '85g Mozzarella Fior di Latte',
                '80g Filet de poulet mariné tandoori',
                '25g Oignons rouges émincés',
                '30g Poivrons grillés en lanières',
            ),
            'tip'         => 'Vérifier que les morceaux de poulet sont bien répartis avant enfournement.',
        ),
        'tex-mex' => array(
            'station'     => 'Four 450°C — 90s',
            'ingredients' => array(
                '1 pâton 260g maturée 48h',
                '1 louche (80g) Sauce Tomate San Marzano',
                '85g Mozzarella Fior di Latte',
                '80g Bœuf haché épicé façon tex-mex',
                '25g Poivrons + 20g Maïs doux',
                '8 rondelles Jalapeños verts',
            ),
            'tip'         => 'Parsemer les jalapeños sur le dessus pour une identification visuelle immédiate.',
        ),
        'raclette bresaola' => array(
            'station'     => 'Four 450°C — 90s',
            'ingredients' => array(
                '1 pâton 260g maturée 48h',
                '70g Crème Fraîche de Normandie',
                '70g Pommes de terre vapeur en rondelles',
                '80g Raclette de Savoie tranchée',
                '50g Bresaola de bœuf IGP (6 tranches)',
                '15g Oignons confits',
            ),
            'tip'         => 'Déposer les fines tranches de Bresaola de bœuf en chiffonade APRÈS cuisson.',
        ),
        'calzone' => array(
            'station'     => 'Four 450°C — 2 min 30',
            'ingredients' => array(
                '1 pâton 260g maturée 48h (plié en chausson)',
                '70g Ricotta crémeuse assaisonnée',
                '45g Jeunes pousses d\'épinards',
                '80g Mozzarella Fior di Latte',
                '1 cuillère Sauce Tomate San Marzano (nappage dessus)',
            ),
            'tip'         => 'Bien souder les bords et percer 2 cheminées vapeur avant enfournement.',
        ),

        // BURGERS & SMASH
        'double smash' => array(
            'station'     => 'Plancha — 3 min',
            'ingredients' => array(
                '1 Pain brioché toasté au beurre',
                '2 Steaks smash pur bœuf (2×75g)',
                '2 tranches Cheddar affiné fondant',
                '25g Oignons caramélisés chauds',
                '4 rondelles Cornichons aigres-doux (pickles)',
                '25g Sauce secrète Biggy Burger (haut & bas)',
            ),
            'tip'         => 'Smasher 10s sur plancha brûlante, poser le cheddar dès retournement + cloche 20s.',
        ),
        'crispy chicken' => array(
            'station'     => 'Friteuse 180°C — 4 min',
            'ingredients' => array(
                '1 Pain brioché toasté',
                '1 Filet de poulet mariné pané crispy (130g)',
                '1 tranche Cheddar fondant',
                '25g Salade iceberg émincée',
                '2 rondelles Tomates fraîches',
                '25g Sauce maison crémeuse',
            ),
            'tip'         => 'Égoutter le poulet 15s sur grille avant montage pour garder la panure ultra-croustillante.',
        ),
        'montagnard' => array(
            'station'     => 'Plancha — 4 min',
            'ingredients' => array(
                '1 Pain brioché toasté',
                '1 Steak pur bœuf grillé (150g)',
                '2 tranches Fromage à raclette coulant',
                '1 Galette de pommes de terre dorée (rösti)',
                '25g Oignons confits',
                '20g Sauce burger / poivre',
            ),
            'tip'         => 'Faire fondre la raclette sous cloche directement sur le steak et la galette chaude.',
        ),
        'veggie' => array(
            'station'     => 'Plancha — 3 min 30',
            'ingredients' => array(
                '1 Pain brioché toasté',
                '1 Galette croustillante de légumes rôtis',
                '1/2 Avocat frais tranché en éventail',
                '1 tranche Cheddar doux',
                '20g Salade + 2 rondelles Tomates + 3 Cornichons',
                '25g Sauce yaourt aux herbes fraîches',
            ),
            'tip'         => 'Trancher l\'avocat minute et assaisonner d\'une pointe de fleur de sel avant dressage.',
        ),

        // PANUOZZOS & WRAPS
        'panuozzo poulet boursin' => array(
            'station'     => 'Four 450°C — 2 min',
            'ingredients' => array(
                '1 Pain pizza Panuozzo précuit ouvert en deux',
                '90g Filet de poulet rôti émincé',
                '40g Boursin ail & fines herbes',
                '40g Mozzarella Fior di Latte',
                '25g Oignons confits + 15g Salade fraîche',
            ),
            'tip'         => 'Toaster le pain garni 90s au four pour fondre le Boursin, ajouter la salade à la sortie.',
        ),
        'panuozzo bresaola burrata' => array(
            'station'     => 'Four 450°C — 90s',
            'ingredients' => array(
                '1 Pain pizza Panuozzo doré minute au four',
                '60g Bresaola de bœuf affinée',
                '1/2 Burrata crémeuse des Pouilles (65g)',
                '20g Roquette fraîche',
                '20g Pesto genovese + 4 tomates cerises',
            ),
            'tip'         => 'Cuire le pain à vide 90s puis garnir entièrement à froid dès la sortie du four.',
        ),
        'panuozzo steak cheddar' => array(
            'station'     => 'Plancha & Four — 3 min',
            'ingredients' => array(
                '1 Pain pizza Panuozzo chaud',
                '2 Steaks pur bœuf saisis plancha (2×70g)',
                '2 tranches Cheddar fondant',
                '25g Crudités (salade, tomates, oignons)',
                '30g Sauce Algérienne',
            ),
            'tip'         => 'Passer pain + steaks + cheddar 30s au four, puis ajouter crudités et sauce algérienne.',
        ),
        'wrap crispy' => array(
            'station'     => 'Friteuse & Grill — 3 min',
            'ingredients' => array(
                '1 Grande tortilla de blé (30cm)',
                '3 Aiguillettes de poulet croustillant (110g)',
                '30g Cheddar râpé',
                '25g Salade iceberg + 2 dés tomates + oignons',
                '25g Sauce maison au choix',
            ),
            'tip'         => 'Rouler serré façon burrito puis snacker 30s au grill-panini, couper en biseau.',
        ),

        // PLATS BISTROT & BOWLS
        'salade cesar' => array(
            'station'     => 'Froid & Friteuse — 3 min',
            'ingredients' => array(
                '110g Cœur de laitue romaine lavée',
                '3 Aiguillettes de poulet pané chaudes',
                '25g Copeaux de Parmigiano Reggiano',
                '20g Croûtons dorés à l\'ail',
                '40ml Sauce César maison (en pot ou nappée)',
            ),
            'tip'         => 'Déposer le poulet croustillant bien chaud sur la romaine au tout dernier moment.',
        ),
        'pates fraiches' => array(
            'station'     => 'Sauteuse — 4 min',
            'ingredients' => array(
                '180g Tagliolini frais cuits al dente (2 min)',
                '90ml Velouté de crème fraîche à la truffe noire',
                '25g Parmigiano Reggiano 24 mois',
                '1 noisette Beurre doux + 1 louchette eau de cuisson',
                'Poivre noir concassé & ciboulette',
            ),
            'tip'         => 'Émulsionner les pâtes 30s dans la crème hors du feu avec l\'eau amidonnée.',
        ),
        'lasagnes' => array(
            'station'     => 'Four — 6 min (gratinage)',
            'ingredients' => array(
                '1 Portion Lasagnes au ragù de bœuf maison (360g)',
                '40ml Sauce béchamel onctueuse',
                '30g Mozzarella & Parmesan râpés',
                '1 branche Basilic frais',
            ),
            'tip'         => 'Vérifier cœur brûlant (75°C+) et surface dorée gratinée avant dressage.',
        ),
        'burrata des pouilles' => array(
            'station'     => 'Poste Froid — 1 min',
            'ingredients' => array(
                '1 Burrata fraîche entière (125g)',
                '70g Tomates cerises confites',
                '30g Roquette fraîche',
                '20g Pesto genovese + 1 trait Crème de balsamique',
                'Fleur de sel & huile d\'olive vierge',
            ),
            'tip'         => 'Servir tempérée (sortir du frigo 10 min avant service si possible) avec 2 tranches pain grillé.',
        ),

        // FRITES, SIDES & TAPAS
        'frites maison' => array(
            'station'     => 'Friteuse 180°C — 3 min',
            'ingredients' => array(
                '180g Frites maison double cuisson',
                '1 pincée Fleur de sel',
                '1 Pot Sauce maison au choix (40ml)',
            ),
            'tip'         => 'Saler immédiatement dès la sortie du panier et secouer 3s dans la bassine.',
        ),
        'frites cheddar' => array(
            'station'     => 'Friteuse 180°C — 3 min',
            'ingredients' => array(
                '180g Frites maison croustillantes',
                '60ml Sauce Cheddar chaude fondante (bain-marie)',
                '15g Oignons frits croustillants',
            ),
            'tip'         => 'Napper le cheddar très chaud en zigzag puis parsemer les oignons frits juste avant envoi.',
        ),
        'potatoes' => array(
            'station'     => 'Friteuse 180°C — 3 min 30',
            'ingredients' => array(
                '180g Quartiers de potatoes épicées paprika',
                '1 pincée Herbes de Provence & sel',
                '1 Pot Sauce maison offerte (40ml)',
            ),
            'tip'         => 'Servir en barquette ouverte pour éviter que la vapeur ne ramollisse la peau.',
        ),
        'chicken tenders' => array(
            'station'     => 'Friteuse 180°C — 3 min 30',
            'ingredients' => array(
                '5 Aiguillettes Chicken Tenders panées',
                '1 à 2 Pots Sauces maison incluses',
            ),
            'tip'         => 'Vérifier la coloration dorée uniforme et bien égoutter avant mise en boîte.',
        ),
        'spicy wings' => array(
            'station'     => 'Friteuse / Four — 4 min',
            'ingredients' => array(
                '6 Ailes de poulet Spicy Wings marinées paprika',
                '1 à 2 Pots Sauces maison incluses',
            ),
            'tip'         => 'Accompagner d\'une serviette rince-doigts dans le sac.',
        ),
        'mozzarella sticks' => array(
            'station'     => 'Friteuse 180°C — 2 min 15',
            'ingredients' => array(
                '6 Bâtonnets Mozzarella Sticks panés aux herbes',
                '1 à 2 Pots Sauces maison incluses',
            ),
            'tip'         => 'Ne PAS dépasser 2 min 30 en friteuse sinon la mozzarella éclate hors de la panure.',
        ),
        'onion rings' => array(
            'station'     => 'Friteuse 180°C — 2 min 30',
            'ingredients' => array(
                '8 Rondelles Onion Rings en beignet doré',
                '1 à 2 Pots Sauces maison incluses',
            ),
            'tip'         => 'Dresser bien aérés pour préserver le croquant.',
        ),
        'pain a l\'ail' => array(
            'station'     => 'Four 450°C — 60s',
            'ingredients' => array(
                '1 Base pâte pizza 160g fendue en bâtonnets',
                '30g Beurre d\'ail & persil frais',
                '50g Mozzarella Fior di Latte râpée',
            ),
            'tip'         => 'Couper en 6 bâtonnets dès la sortie du four tant que le fromage file.',
        ),
        'box chicken' => array(
            'station'     => 'Friteuse 180°C — 4 min',
            'ingredients' => array(
                '5 Chicken Tenders croustillants',
                '6 Spicy Wings marinées',
                '6 Mozzarella Sticks filants',
                '3 Pots Sauces maison au choix (selon ticket)',
            ),
            'tip'         => 'Lancer Wings & Tenders d\'abord, ajouter les Mozza Sticks les 2 dernières minutes.',
        ),

        // DESSERTS & GOURMANDISES
        'tiramisu classique' => array(
            'station'     => 'Bar / Froid',
            'ingredients' => array(
                '1 Pot Tiramisu Classique mascarpone & café',
                'Voile de cacao amer saupoudré minute',
                '1 Petite cuillère',
            ),
            'tip'         => 'Saupoudrer le cacao au moment du service pour qu\'il reste sec et velouté.',
        ),
        'tiramisu speculoos' => array(
            'station'     => 'Bar / Froid',
            'ingredients' => array(
                '1 Pot Tiramisu Mascarpone',
                '15g Brisures de Spéculoos caramélisés',
                '1 Trait Coulis caramel',
                '1 Petite cuillère',
            ),
            'tip'         => 'Ajouter les brisures de Spéculoos au dernier moment pour le croquant.',
        ),
        'tiramisu kinder' => array(
            'station'     => 'Bar / Froid',
            'ingredients' => array(
                '1 Pot Tiramisu Crème noisette-cacao',
                '2 Carrés Kinder Bueno concassés',
                '1 Filet Sauce chocolat noisette',
                '1 Petite cuillère',
            ),
            'tip'         => 'Déposer les morceaux de gaufrette Kinder Bueno juste avant remise.',
        ),
        'cookie geant' => array(
            'station'     => 'Four — 45s (tiédir)',
            'ingredients' => array(
                '1 Cookie géant mi-cuit pépites chocolat & noisettes (120g)',
                '1 Feuille papier cuisson individuel',
            ),
            'tip'         => 'Réchauffer 45s en bouche de four pour réveiller le cœur fondant sans durcir les bords.',
        ),
        'fondant au chocolat' => array(
            'station'     => 'Four — 60s (tiédir)',
            'ingredients' => array(
                '1 Fondant chocolat noir 70 % (110g)',
                '1 Pincée Sucre glace (finition)',
                '1 Petite cuillère',
            ),
            'tip'         => 'Servir tiède pour garantir le cœur coulant.',
        ),
        'pizza nutella' => array(
            'station'     => 'Four 450°C — 75s',
            'ingredients' => array(
                '1 Pâton 200g légèrement sucré cuit à blanc',
                '70g Véritable Nutella (légèrement tiédi)',
                '1 Banane fraîche coupée en rondelles',
                '15g Éclats de noisettes torréfiées + sucre glace',
            ),
            'tip'         => 'Cuire la pâte seule d\'abord (piquer le centre), puis tartiner Nutella + banane APRÈS cuisson.',
        ),
        'sundae' => array(
            'station'     => 'Bar / Froid',
            'ingredients' => array(
                '140g Glace Vanille turbine (tourbillon)',
                '30ml Nappage au choix (Caramel, Chocolat, Fraise ou Nutella)',
                'Chantilly (selon choix client sur ticket)',
                '10g Éclats cacahuètes / noisettes + cuillère',
            ),
            'tip'         => 'Napper en spirale chaude/froide juste avant remise au comptoir pour éviter la fonte.',
        ),
        'milkshake' => array(
            'station'     => 'Bar / Blender — 45s',
            'ingredients' => array(
                '3 Boules Glace Vanille (150g)',
                '12cl Lait frais entier bien glacé',
                '4cl Sirop / Coulis ou 3 biscuits selon parfum choisi',
                'Dôme Chantilly (selon ticket) + Gobelet 40cl & paille XXL',
            ),
            'tip'         => 'Mixer 25s à pleine puissance pour une texture épaisse et mousseuse.',
        ),
    );

    foreach ( $presets as $needle => $spec ) {
        if ( false !== strpos( $norm, $needle ) ) {
            return $spec;
        }
    }

    // Catégories Boissons, Sauces, Menus & Box, ou nouveaux produits personnalisés
    if ( 'drink' === $role || 'boissons' === $cat_slug ) {
        $is_large = (bool) preg_match( '/1[.,]25\s*l|\b1\s*l\b/i', $name );
        $is_juice = false !== strpos( $norm, 'jus' ) || false !== strpos( $norm, 'cocktail' ) || false !== strpos( $norm, 'mojito' );
        if ( $is_juice ) {
            return array(
                'station'     => 'Bar / Froid',
                'ingredients' => array(
                    '1 Bouteille / Dose ' . $name . ' (4°C)',
                    'Glaçons & verre / gobelet frais si Sur Place',
                ),
                'tip'         => 'Bien agiter avant de servir et vérifier la fraîcheur (4°C).',
            );
        }
        return array(
            'station'     => 'Comptoir / Froid',
            'ingredients' => array(
                '1 ' . $name . ' sortie frigo (4°C)',
                $is_large ? 'Gobelets selon nombre de convives' : 'Servir bien glacée avec paille si demandé',
            ),
            'tip'         => 'Préparer au poste Comptoir au moment où les plats sortent du four.',
        );
    }

    if ( 'sauce' === $role || 'sauces' === $cat_slug ) {
        $is_hot = false !== strpos( $norm, 'cheddar' );
        return array(
            'station'     => $is_hot ? 'Bain-Marie / Chaud' : 'Comptoir / Froid',
            'ingredients' => array(
                '1 Pot individuel ' . $name . ( $is_hot ? ' (50ml, maintenu à 65°C)' : ' (40ml fermé hermétiquement)' ),
            ),
            'tip'         => $is_hot ? 'Remplir juste avant remise pour garder la sauce cheddar bien fluide.' : 'Vérifier le clip du couvercle avant mise en sac.',
        );
    }

    if ( 'bundle' === $role || 'menus-box' === $cat_slug ) {
        return array(
            'station'     => 'Assemblage / Comptoir',
            'ingredients' => array(
                'Vérifier chaque plat principal personnalisé de la formule',
                'Préparer les accompagnements chauds associés',
                'Joindre les boissons fraîches, desserts et sauces incluses',
            ),
            'tip'         => 'Regrouper toute la formule dans un seul sac / plateau avant d\'appeler le client.',
        );
    }

    // Fallback intelligent basé sur la short_description pour tout nouveau produit créé par le gérant
    $derived_ings = array();
    if ( '' !== $short ) {
        $parts = preg_split( '/[,•+]/', $short );
        foreach ( $parts as $p ) {
            $clean = trim( preg_replace( '/\.$/', '', $p ) );
            if ( strlen( $clean ) >= 3 && count( $derived_ings ) < 8 ) {
                $derived_ings[] = $clean;
            }
        }
    }
    if ( empty( $derived_ings ) ) {
        $derived_ings = array( 'Ingrédients standards de la recette ' . $name );
    }

    $default_station = 'Four 450°C — 90s';
    if ( 'burger' === $role || 'burgers-smash' === $cat_slug ) {
        $default_station = 'Plancha — 3 min';
    } elseif ( 'side' === $role || 'sides-tapas' === $cat_slug ) {
        $default_station = 'Friteuse 180°C — 3 min';
    } elseif ( 'dessert' === $role || 'desserts' === $cat_slug ) {
        $default_station = 'Bar / Froid';
    }

    return array(
        'station'     => $default_station,
        'ingredients' => $derived_ings,
        'tip'         => 'Vérifier les options client (retraits / suppléments) sur le ticket avant dressage.',
    );
}

/**
 * Construit le dictionnaire complet des fiches recettes à synchroniser vers Node.js.
 */
function pizza_hub_collect_all_recipes_map() {
    if ( ! function_exists( 'wc_get_products' ) ) {
        return array();
    }
    $products = wc_get_products( array(
        'status'  => 'publish',
        'limit'   => -1,
        'orderby' => 'title',
        'order'   => 'ASC',
    ) );

    $map = array();
    foreach ( $products as $prod ) {
        $pid    = (int) $prod->get_id();
        $recipe = pizza_hub_get_product_recipe( $pid );
        if ( empty( $recipe['ingredients'] ) && '' === $recipe['station'] && '' === $recipe['tip'] ) {
            continue;
        }
        $cat_names = wp_get_post_terms( $pid, 'product_cat', array( 'fields' => 'names' ) );
        $cat_label = ( ! is_wp_error( $cat_names ) && ! empty( $cat_names ) ) ? html_entity_decode( (string) $cat_names[0], ENT_QUOTES | ENT_HTML5, 'UTF-8' ) : '';
        $map[ (string) $pid ] = array(
            'product_id'  => $pid,
            'name'        => html_entity_decode( (string) $prod->get_name(), ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
            'category'    => $cat_label,
            'station'     => $recipe['station'],
            'ingredients' => $recipe['ingredients'],
            'allergens'   => function_exists( 'pizza_hub_get_product_allergen_labels' ) ? pizza_hub_get_product_allergen_labels( $pid ) : array(),
            'tip'         => $recipe['tip'],
            'updated_at'  => $recipe['updated_at'] ?: gmdate( 'c' ),
        );
    }
    return $map;
}

/**
 * Synchronise toutes les fiches recettes (ou une fiche unique en mode merge) vers Node.js (`POST /api/recipes`).
 */
function pizza_hub_sync_recipes_to_node( $single_recipe = null ) {
    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = sanitize_text_field( $hardware['license_key'] ?? '' );

    if ( is_array( $single_recipe ) && ! empty( $single_recipe['product_id'] ) ) {
        $body = array(
            'mode'   => 'merge',
            'recipe' => $single_recipe,
        );
    } else {
        $map  = pizza_hub_collect_all_recipes_map();
        $body = array(
            'mode'    => 'replace',
            'recipes' => $map,
        );
    }

    $url      = $node_url . '/api/recipes?tenant=' . rawurlencode( $tenant_id );
    $response = wp_remote_post( $url, array(
        'body'      => wp_json_encode( $body ),
        'headers'   => array(
            'Content-Type'  => 'application/json',
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'timeout'   => 6,
        'blocking'  => true,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    ) );

    if ( is_wp_error( $response ) ) {
        return array(
            'ok'     => false,
            'status' => 0,
            'count'  => 0,
            'error'  => $response->get_error_message(),
        );
    }

    $code = (int) wp_remote_retrieve_response_code( $response );
    $json = json_decode( wp_remote_retrieve_body( $response ), true );
    $ok   = ( $code >= 200 && $code < 300 && ! empty( $json['success'] ) );

    $result = array(
        'ok'         => $ok,
        'status'     => $code,
        'count'      => (int) ( $json['count'] ?? 0 ),
        'tenant_id'  => $tenant_id,
        'error'      => $ok ? '' : ( $json['error'] ?? ( 'HTTP ' . $code ) ),
        'synced_at'  => gmdate( 'c' ),
    );
    update_option( 'pizza_hub_recipes_last_sync', $result );
    return $result;
}

/**
 * Pré-remplit automatiquement les fiches recettes manquantes (ou toutes si $overwrite = true) et synchronise Node.js.
 */
function pizza_hub_prefill_default_recipes( $overwrite = false ) {
    if ( ! function_exists( 'wc_get_products' ) ) {
        return array( 'filled' => 0, 'skipped' => 0, 'sync' => array( 'ok' => false, 'error' => 'WooCommerce inactif' ) );
    }
    $products = wc_get_products( array(
        'status' => 'publish',
        'limit'  => -1,
    ) );

    $filled  = 0;
    $skipped = 0;
    foreach ( $products as $prod ) {
        $pid      = (int) $prod->get_id();
        $existing = pizza_hub_get_product_recipe( $pid );
        $has_data = ! empty( $existing['ingredients'] ) || '' !== $existing['station'] || '' !== $existing['tip'];
        if ( $has_data && ! $overwrite ) {
            $skipped++;
            continue;
        }
        $spec = pizza_hub_build_default_recipe_for_product( $prod );
        pizza_hub_save_product_recipe( $pid, $spec['station'], $spec['ingredients'], $spec['tip'] );
        $filled++;
    }

    $sync = pizza_hub_sync_recipes_to_node();
    return array(
        'filled'  => $filled,
        'skipped' => $skipped,
        'total'   => count( $products ),
        'sync'    => $sync,
    );
}

/**
 * Handlers AJAX sécurisés : Enregistrer 1 fiche, Pré-remplir tout, Forcer Sync KDS.
 */
add_action( 'wp_ajax_pizza_hub_save_recipe', 'pizza_hub_ajax_save_recipe' );
function pizza_hub_ajax_save_recipe() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $pid = absint( $_POST['product_id'] ?? 0 );
    $prod = function_exists( 'wc_get_product' ) ? wc_get_product( $pid ) : null;
    if ( ! $prod ) {
        wp_send_json_error( array( 'message' => 'Produit introuvable.' ), 404 );
    }

    $station     = wp_unslash( $_POST['station'] ?? '' );
    $ingredients = wp_unslash( $_POST['ingredients'] ?? '' );
    $tip         = wp_unslash( $_POST['tip'] ?? '' );

    $saved = pizza_hub_save_product_recipe( $pid, $station, $ingredients, $tip );
    $cat_names = wp_get_post_terms( $pid, 'product_cat', array( 'fields' => 'names' ) );
    $cat_label = ( ! is_wp_error( $cat_names ) && ! empty( $cat_names ) ) ? html_entity_decode( (string) $cat_names[0], ENT_QUOTES | ENT_HTML5, 'UTF-8' ) : '';

    $single = array(
        'product_id'  => $pid,
        'name'        => html_entity_decode( (string) $prod->get_name(), ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
        'category'    => $cat_label,
        'station'     => $saved['station'],
        'ingredients' => $saved['ingredients'],
        'allergens'   => function_exists( 'pizza_hub_get_product_allergen_labels' ) ? pizza_hub_get_product_allergen_labels( $pid ) : array(),
        'tip'         => $saved['tip'],
        'updated_at'  => $saved['updated_at'] ?: gmdate( 'c' ),
    );
    $sync = pizza_hub_sync_recipes_to_node( $single );

    wp_send_json_success( array(
        'recipe' => $saved,
        'sync'   => $sync,
    ) );
}

add_action( 'wp_ajax_pizza_hub_prefill_recipes', 'pizza_hub_ajax_prefill_recipes' );
function pizza_hub_ajax_prefill_recipes() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $overwrite = ! empty( $_POST['overwrite'] ) && '1' === (string) $_POST['overwrite'];
    $res       = pizza_hub_prefill_default_recipes( $overwrite );
    wp_send_json_success( $res );
}

add_action( 'wp_ajax_pizza_hub_sync_recipes_now', 'pizza_hub_ajax_sync_recipes_now' );
function pizza_hub_ajax_sync_recipes_now() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $sync = pizza_hub_sync_recipes_to_node();
    if ( $sync['ok'] ) {
        wp_send_json_success( $sync );
    }
    wp_send_json_error( $sync );
}

/**
 * Rendu de l'onglet « Fiches Recettes Express (Build Cards) » dans l'Admin WordPress.
 */
function pizza_hub_render_recipes_tab( $ajax_nonce ) {
    if ( ! function_exists( 'wc_get_products' ) ) {
        echo '<div class="ph-card"><p>WooCommerce doit être activé pour gérer les fiches recettes.</p></div>';
        return;
    }

    $hardware  = get_option( 'pizza_hub_hardware', array() );
    $tenant_id = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $last_sync = get_option( 'pizza_hub_recipes_last_sync', array() );

    $products = wc_get_products( array(
        'status'  => 'publish',
        'limit'   => -1,
        'orderby' => 'menu_order title',
        'order'   => 'ASC',
    ) );

    $categories = get_terms( array(
        'taxonomy'   => 'product_cat',
        'hide_empty' => true,
    ) );
    if ( is_wp_error( $categories ) ) {
        $categories = array();
    }

    $configured_count = 0;
    $rows             = array();
    foreach ( $products as $prod ) {
        $pid    = (int) $prod->get_id();
        $recipe = pizza_hub_get_product_recipe( $pid );
        $has    = ! empty( $recipe['ingredients'] ) || '' !== $recipe['station'] || '' !== $recipe['tip'];
        if ( $has ) {
            $configured_count++;
        }
        $terms     = wp_get_post_terms( $pid, 'product_cat' );
        $cat_slug  = ( ! is_wp_error( $terms ) && ! empty( $terms ) ) ? (string) $terms[0]->slug : 'autre';
        $cat_name  = ( ! is_wp_error( $terms ) && ! empty( $terms ) ) ? html_entity_decode( (string) $terms[0]->name, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) : 'Autre';
        $thumb_url = wp_get_attachment_image_url( $prod->get_image_id(), 'thumbnail' );
        $rows[]    = array(
            'id'       => $pid,
            'name'     => html_entity_decode( (string) $prod->get_name(), ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
            'cat_slug' => $cat_slug,
            'cat_name' => $cat_name,
            'thumb'    => $thumb_url ?: '',
            'recipe'   => $recipe,
            'has'      => $has,
        );
    }

    $station_presets = array(
        'Four 450°C — 90s',
        'Plancha — 3 min',
        'Friteuse 180°C — 3 min',
        'Four — 60s',
        'Sauteuse — 4 min',
        'Bar / Froid',
        'Comptoir / Froid',
    );
    ?>
    <style>
        .phr-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
        .phr-filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 16px; }
        .phr-chip { background: #FFFFFF; border: 1px solid #E5E7EB; color: #374151; padding: 7px 13px; border-radius: 999px; font-size: 12px; font-weight: 700; cursor: pointer; transition: all 0.12s ease; }
        .phr-chip:hover { border-color: #1A1A1A; }
        .phr-chip.active { background: #1A1A1A; color: #FFFFFF; border-color: #1A1A1A; }
        .phr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(460px, 1fr)); gap: 16px; }
        @media (max-width: 780px) { .phr-grid { grid-template-columns: 1fr; } }
        .phr-item { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 14px; padding: 16px; box-shadow: 0 4px 14px rgba(0,0,0,0.04); display: flex; flex-direction: column; gap: 12px; transition: border-color 0.15s ease; }
        .phr-item.has-recipe { border-left: 4px solid #16A34A; }
        .phr-item.no-recipe { border-left: 4px solid #F59E0B; }
        .phr-item-head { display: flex; align-items: center; gap: 12px; }
        .phr-thumb { width: 48px; height: 48px; border-radius: 10px; object-fit: cover; background: #F3F4F6; flex-shrink: 0; }
        .phr-station-pills { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
        .phr-st-btn { background: #F3F4F6; border: 1px solid #E5E7EB; color: #374151; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 6px; cursor: pointer; }
        .phr-st-btn:hover { background: #1A1A1A; color: #FFFFFF; border-color: #1A1A1A; }
        .phr-status { font-size: 12px; font-weight: 700; min-height: 18px; }
        .phr-banner { border-radius: 12px; padding: 12px 16px; font-weight: 700; font-size: 13px; margin-bottom: 16px; display: none; }
        .phr-banner.ok { display: block; background: #ECFDF5; color: #065F46; border: 1px solid #A7F3D0; }
        .phr-banner.err { display: block; background: #FEF2F2; color: #991B1B; border: 1px solid #FECACA; }
    </style>

    <div class="ph-card">
        <div class="phr-toolbar">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;">Fiches Recettes Express (Build Cards KDS)</h2>
                <p style="margin:0;color:#6B7280;font-size:13px;">
                    <strong><span id="phr-configured-count"><?php echo (int) $configured_count; ?></span> / <?php echo count( $rows ); ?></strong> produits documentés
                    • Isolé pour le tenant <code><?php echo esc_html( $tenant_id ); ?></code>
                    <?php if ( ! empty( $last_sync['synced_at'] ) ) : ?>
                        • Dernière synchro KDS : <strong><?php echo ! empty( $last_sync['ok'] ) ? 'OK (' . (int) ( $last_sync['count'] ?? 0 ) . ' fiches)' : esc_html( $last_sync['error'] ?? 'Erreur' ); ?></strong>
                    <?php endif; ?>
                </p>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
                <button type="button" id="phr-prefill-btn" onclick="phrPrefillDefaults(false)" class="ph-btn" style="background:#1A1A1A;color:#FFFFFF;">
                    ⚡ Pré-remplir les fiches de base
                </button>
                <button type="button" id="phr-sync-btn" onclick="phrSyncAllNow()" class="ph-btn" style="background:#D62828;color:#FFFFFF;">
                    🔄 Synchroniser vers KDS
                </button>
            </div>
        </div>

        <div id="phr-global-banner" class="phr-banner"></div>

        <div class="phr-filters">
            <input type="search" id="phr-search" placeholder="Rechercher une pizza, un burger, un cocktail..." oninput="phrFilterCards()" class="ph-input" style="max-width:300px;">
            <button type="button" class="phr-chip active" data-cat="all" onclick="phrSelectCat('all', this)">Tous (<?php echo count( $rows ); ?>)</button>
            <button type="button" class="phr-chip" data-cat="__missing__" onclick="phrSelectCat('__missing__', this)">Sans fiche uniquement</button>
            <?php foreach ( $categories as $cat ) : ?>
                <button type="button" class="phr-chip" data-cat="<?php echo esc_attr( $cat->slug ); ?>" onclick="phrSelectCat('<?php echo esc_js( $cat->slug ); ?>', this)">
                    <?php echo esc_html( html_entity_decode( $cat->name, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ); ?>
                </button>
            <?php endforeach; ?>
        </div>

        <div id="phr-grid" class="phr-grid">
            <?php foreach ( $rows as $row ) :
                $ing_text = implode( "\n", $row['recipe']['ingredients'] );
            ?>
            <div class="phr-item <?php echo $row['has'] ? 'has-recipe' : 'no-recipe'; ?>"
                 data-id="<?php echo (int) $row['id']; ?>"
                 data-cat="<?php echo esc_attr( $row['cat_slug'] ); ?>"
                 data-has="<?php echo $row['has'] ? '1' : '0'; ?>"
                 data-name="<?php echo esc_attr( pizza_hub_recipe_norm( $row['name'] . ' ' . $row['cat_name'] ) ); ?>">

                <div class="phr-item-head">
                    <?php if ( $row['thumb'] ) : ?>
                        <img src="<?php echo esc_url( $row['thumb'] ); ?>" alt="" class="phr-thumb">
                    <?php else : ?>
                        <div class="phr-thumb" style="display:flex;align-items:center;justify-content:center;font-weight:800;color:#9CA3AF;">#<?php echo (int) $row['id']; ?></div>
                    <?php endif; ?>
                    <div style="flex:1;min-width:0;">
                        <div style="font-weight:800;font-size:15px;color:#1A1A1A;line-height:1.25;"><?php echo esc_html( $row['name'] ); ?></div>
                        <div style="font-size:11px;font-weight:700;color:#6B7280;margin-top:2px;">
                            <?php echo esc_html( $row['cat_name'] ); ?> • ID #<?php echo (int) $row['id']; ?>
                        </div>
                    </div>
                    <span class="phr-badge-state" style="font-size:11px;font-weight:800;padding:4px 10px;border-radius:999px;<?php echo $row['has'] ? 'background:#DCFCE7;color:#166534;' : 'background:#FEF3C7;color:#92400E;'; ?>">
                        <?php echo $row['has'] ? 'Fiche prête' : 'À remplir'; ?>
                    </span>
                </div>

                <div>
                    <label class="ph-label">Cuisson / Poste</label>
                    <input type="text" class="ph-input phr-station" style="max-width:100%;" value="<?php echo esc_attr( $row['recipe']['station'] ); ?>" placeholder="Ex: Four 450°C — 90s / Plancha — 3 min / Bar / Froid">
                    <div class="phr-station-pills">
                        <?php foreach ( $station_presets as $st ) : ?>
                            <button type="button" class="phr-st-btn" onclick="phrPickStation(this, '<?php echo esc_js( $st ); ?>')"><?php echo esc_html( $st ); ?></button>
                        <?php endforeach; ?>
                    </div>
                </div>

                <div>
                    <label class="ph-label">Ingrédients &amp; Dosages (1 ligne par ingrédient)</label>
                    <textarea rows="5" class="ph-textarea phr-ingredients" style="max-width:100%;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.45;" placeholder="1 louche Sauce Tomate&#10;90g Mozzarella Fior di Latte&#10;12 rondelles Pepperoni Bœuf"><?php echo esc_textarea( $ing_text ); ?></textarea>
                </div>

                <div>
                    <label class="ph-label">Ordre de montage / Astuce flash (1-2 lignes max)</label>
                    <input type="text" class="ph-input phr-tip" style="max-width:100%;" value="<?php echo esc_attr( $row['recipe']['tip'] ); ?>" placeholder="Ex: Mettre la Burrata et la roquette APRÈS cuisson">
                </div>

                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:2px;">
                    <span class="phr-status" style="color:#6B7280;"></span>
                    <button type="button" onclick="phrSaveCard(<?php echo (int) $row['id']; ?>, this)" class="ph-btn" style="background:#D62828;color:#FFFFFF;padding:8px 16px;">
                        Enregistrer &amp; Sync KDS
                    </button>
                </div>
            </div>
            <?php endforeach; ?>
        </div>
    </div>

    <script>
    (function() {
        const AJAX_URL = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
        const NONCE    = "<?php echo esc_js( $ajax_nonce ); ?>";
        let activeCat  = 'all';

        function showBanner(msg, isOk) {
            const b = document.getElementById('phr-global-banner');
            if (!b) return;
            b.textContent = msg;
            b.className = 'phr-banner ' + (isOk ? 'ok' : 'err');
        }

        function recountConfigured() {
            const cnt = document.querySelectorAll('#phr-grid .phr-item[data-has="1"]').length;
            const el = document.getElementById('phr-configured-count');
            if (el) el.textContent = String(cnt);
        }

        window.phrSelectCat = function(cat, btn) {
            activeCat = cat;
            document.querySelectorAll('.phr-chip').forEach(c => c.classList.remove('active'));
            if (btn) btn.classList.add('active');
            window.phrFilterCards();
        };

        window.phrFilterCards = function() {
            const q = (document.getElementById('phr-search')?.value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
            document.querySelectorAll('#phr-grid .phr-item').forEach(card => {
                const c = card.getAttribute('data-cat') || '';
                const h = card.getAttribute('data-has') || '0';
                const n = card.getAttribute('data-name') || '';
                const matchCat = activeCat === 'all' ? true : (activeCat === '__missing__' ? h === '0' : c === activeCat);
                const matchQ = !q || n.includes(q);
                card.style.display = (matchCat && matchQ) ? 'flex' : 'none';
            });
        };

        window.phrPickStation = function(btn, val) {
            const card = btn.closest('.phr-item');
            const inp = card ? card.querySelector('.phr-station') : null;
            if (inp) inp.value = val;
        };

        window.phrSaveCard = function(pid, btn) {
            const card = btn.closest('.phr-item');
            if (!card) return;
            const station = card.querySelector('.phr-station').value;
            const ingredients = card.querySelector('.phr-ingredients').value;
            const tip = card.querySelector('.phr-tip').value;
            const stEl = card.querySelector('.phr-status');

            btn.disabled = true;
            stEl.style.color = '#6B7280';
            stEl.textContent = 'Enregistrement & synchro KDS...';

            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    action: 'pizza_hub_save_recipe',
                    nonce: NONCE,
                    product_id: String(pid),
                    station: station,
                    ingredients: ingredients,
                    tip: tip
                })
            }).then(r => r.json()).then(res => {
                btn.disabled = false;
                if (res.success) {
                    const hasData = (res.data.recipe.ingredients && res.data.recipe.ingredients.length > 0) || !!res.data.recipe.station || !!res.data.recipe.tip;
                    card.setAttribute('data-has', hasData ? '1' : '0');
                    card.classList.toggle('has-recipe', hasData);
                    card.classList.toggle('no-recipe', !hasData);
                    const badge = card.querySelector('.phr-badge-state');
                    if (badge) {
                        badge.textContent = hasData ? 'Fiche prête' : 'À remplir';
                        badge.style.background = hasData ? '#DCFCE7' : '#FEF3C7';
                        badge.style.color = hasData ? '#166534' : '#92400E';
                    }
                    recountConfigured();
                    const syncOk = res.data.sync && res.data.sync.ok;
                    stEl.style.color = syncOk ? '#16A34A' : '#B45309';
                    stEl.textContent = syncOk
                        ? '✓ Enregistré & diffusé sur le KDS en direct'
                        : '✓ Enregistré WP (Synchro KDS : ' + (res.data.sync?.error || 'hors ligne') + ')';
                } else {
                    stEl.style.color = '#D62828';
                    stEl.textContent = 'Erreur : ' + (res.data?.message || 'Échec');
                }
            }).catch(() => {
                btn.disabled = false;
                stEl.style.color = '#D62828';
                stEl.textContent = 'Erreur réseau lors de la sauvegarde.';
            });
        };

        window.phrPrefillDefaults = function(overwrite) {
            const btn = document.getElementById('phr-prefill-btn');
            if (btn) { btn.disabled = true; btn.textContent = '⏳ Génération & synchro en cours...'; }
            showBanner('Génération automatique des fiches de base et synchronisation KDS...', true);

            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    action: 'pizza_hub_prefill_recipes',
                    nonce: NONCE,
                    overwrite: overwrite ? '1' : '0'
                })
            }).then(r => r.json()).then(res => {
                if (res.success) {
                    const d = res.data;
                    const syncTxt = d.sync && d.sync.ok ? ('Synchronisé sur KDS (' + d.sync.count + ' fiches).') : ('Synchro KDS : ' + (d.sync?.error || 'erreur'));
                    showBanner('✓ ' + d.filled + ' fiches pré-remplies (' + d.skipped + ' déjà existantes conservées). ' + syncTxt + ' Rechargement...', true);
                    setTimeout(() => location.reload(), 900);
                } else {
                    if (btn) { btn.disabled = false; btn.textContent = '⚡ Pré-remplir les fiches de base'; }
                    showBanner('Erreur : ' + (res.data?.message || 'Impossible de pré-remplir.'), false);
                }
            }).catch(() => {
                if (btn) { btn.disabled = false; btn.textContent = '⚡ Pré-remplir les fiches de base'; }
                showBanner('Erreur réseau pendant le pré-remplissage.', false);
            });
        };

        window.phrSyncAllNow = function() {
            const btn = document.getElementById('phr-sync-btn');
            if (btn) { btn.disabled = true; btn.textContent = '⏳ Synchronisation...'; }
            fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    action: 'pizza_hub_sync_recipes_now',
                    nonce: NONCE
                })
            }).then(r => r.json()).then(res => {
                if (btn) { btn.disabled = false; btn.textContent = '🔄 Synchroniser vers KDS'; }
                if (res.success) {
                    showBanner('✓ Synchronisation réussie : ' + res.data.count + ' fiches recettes actives sur le KDS (tenant : ' + res.data.tenant_id + ').', true);
                } else {
                    showBanner('Échec synchro KDS : ' + (res.data?.error || 'Vérifiez l\'endpoint Node.js et la clé de licence.'), false);
                }
            }).catch(() => {
                if (btn) { btn.disabled = false; btn.textContent = '🔄 Synchroniser vers KDS'; }
                showBanner('Erreur réseau lors de la synchronisation KDS.', false);
            });
        };
    })();
    </script>
    <?php
}
