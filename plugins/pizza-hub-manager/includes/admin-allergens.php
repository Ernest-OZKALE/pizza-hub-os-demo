<?php
/**
 * Module 7 — Les 14 Allergènes Légaux (Conformité France / UE — Règlement INCO 1169/2011).
 * Stockage par produit WooCommerce (`_pizza_hub_allergens`), métabox admin, déduction réaliste & rendu badges.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Retourne le référentiel officiel des 14 allergènes France / UE.
 */
function pizza_hub_get_14_allergens() {
    return array(
        'gluten'         => array( 'label' => 'Gluten',          'short' => 'Gluten',    'icon' => '🌾' ),
        'crustaces'      => array( 'label' => 'Crustacés',       'short' => 'Crustacés', 'icon' => '🦐' ),
        'oeufs'          => array( 'label' => 'Œufs',            'short' => 'Œufs',      'icon' => '🥚' ),
        'poissons'       => array( 'label' => 'Poissons',        'short' => 'Poisson',   'icon' => '🐟' ),
        'arachides'      => array( 'label' => 'Arachides',       'short' => 'Arachide',  'icon' => '🥜' ),
        'soja'           => array( 'label' => 'Soja',            'short' => 'Soja',      'icon' => '🫘' ),
        'lait'           => array( 'label' => 'Lait / Lactose',  'short' => 'Lait',      'icon' => '🥛' ),
        'fruits-a-coque' => array( 'label' => 'Fruits à coque',  'short' => 'Noix',      'icon' => '🌰' ),
        'celeri'         => array( 'label' => 'Céleri',          'short' => 'Céleri',    'icon' => '🥬' ),
        'moutarde'       => array( 'label' => 'Moutarde',        'short' => 'Moutarde',  'icon' => '🟡' ),
        'sesame'         => array( 'label' => 'Graines de sésame', 'short' => 'Sésame',  'icon' => '⚪' ),
        'sulfites'       => array( 'label' => 'Sulfites',        'short' => 'Sulfites',  'icon' => '🧪' ),
        'lupin'          => array( 'label' => 'Lupin',           'short' => 'Lupin',     'icon' => '🌼' ),
        'mollusques'     => array( 'label' => 'Mollusques',      'short' => 'Mollusq.',  'icon' => '🦪' ),
    );
}

/**
 * Déduit de façon réaliste les allergènes d'un produit selon son nom, sa description et son rôle.
 */
function pizza_hub_infer_allergens_for_product( $product ) {
    if ( ! is_object( $product ) || ! method_exists( $product, 'get_id' ) ) {
        return array();
    }
    $pid   = (int) $product->get_id();
    $name  = strtolower( remove_accents( html_entity_decode( (string) $product->get_name(), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ) );
    $short = strtolower( remove_accents( wp_strip_all_tags( html_entity_decode( (string) $product->get_short_description(), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ) ) );
    $text  = $name . ' ' . $short;
    $role  = sanitize_key( (string) get_post_meta( $pid, '_pizza_hub_role', true ) );
    $terms = wp_get_post_terms( $pid, 'product_cat', array( 'fields' => 'slugs' ) );
    $cat   = ( ! is_wp_error( $terms ) && ! empty( $terms ) ) ? (string) $terms[0] : '';

    if ( 'drink' === $role || 'boissons' === $cat ) {
        return array();
    }

    $found = array();
    $add   = function( $k ) use ( &$found ) {
        if ( ! in_array( $k, $found, true ) ) {
            $found[] = $k;
        }
    };

    // Gluten
    if ( in_array( $role, array( 'pizza', 'burger', 'panuozzo', 'bundle' ), true )
        || in_array( $cat, array( 'pizzas', 'burgers-smash', 'panuozzos-wraps', 'menus-box' ), true )
        || preg_match( '/pate|pasta|tagliolini|lasagne|pain|brioche|wrap|tortilla|panuozzo|tenders|sticks|rings|pane|crouton|cookie|fondant|tiramisu|speculoos|kinder|oreo|pizza|calzone|galette|box chicken/i', $text ) ) {
        $add( 'gluten' );
    }

    // Lait / Lactose
    if ( in_array( $role, array( 'pizza', 'burger', 'sundae', 'milkshake' ), true )
        || preg_match( '/mozzarella|fior di latte|burrata|cheddar|raclette|chevre|gorgonzola|parmesan|parmigiano|ricotta|boursin|creme|beurre|mascarpone|bechamel|yaourt|fromage|glace|lait|milkshake|sundae|nutella|chocolat|kinder|fondant|cookie|blanche|cesar|biggy/i', $text ) ) {
        $add( 'lait' );
    }

    // Œufs
    if ( preg_match( '/oeuf|mayonnaise|mayo|samourai|algerienne|biggy|cesar|tiramisu|fondant|cookie|brioche|pates fraiches|tagliolini|lasagne|panure|tenders|sticks|burger|smash/i', $text ) ) {
        $add( 'oeufs' );
    }

    // Fruits à coque
    if ( preg_match( '/noix|noisette|pistache|amande|nutella|pesto|kinder|cookie|sundae/i', $text ) ) {
        $add( 'fruits-a-coque' );
    }

    // Moutarde
    if ( preg_match( '/moutarde|mayonnaise|mayo|biggy|samourai|algerienne|barbecue|bbq|cesar|burger|smash/i', $text ) ) {
        $add( 'moutarde' );
    }

    // Sésame
    if ( 'burger' === $role || 'burgers-smash' === $cat || preg_match( '/sesame|burger|smash/i', $text ) ) {
        $add( 'sesame' );
    }

    // Soja
    if ( preg_match( '/soja|nutella|kinder|speculoos|chocolat|oreo/i', $text ) ) {
        $add( 'soja' );
    }

    // Poissons
    if ( preg_match( '/saumon|thon|anchois|poisson|cesar/i', $text ) ) {
        $add( 'poissons' );
    }

    // Sulfites
    if ( preg_match( '/balsamique|cornichon|pickles|vinaigre|bbq|barbecue|ketchup/i', $text ) ) {
        $add( 'sulfites' );
    }

    // Céleri
    if ( preg_match( '/ragu|lasagne|bolognaise|celeri|legumes rotis|veggie/i', $text ) ) {
        $add( 'celeri' );
    }

    return $found;
}

/**
 * Retourne les allergènes (clés valides) d'un produit WooCommerce.
 */
function pizza_hub_get_product_allergens( $product_or_id ) {
    $pid = is_object( $product_or_id ) && method_exists( $product_or_id, 'get_id' )
        ? (int) $product_or_id->get_id()
        : absint( $product_or_id );
    if ( $pid <= 0 ) {
        return array();
    }
    $raw   = get_post_meta( $pid, '_pizza_hub_allergens', true );
    $valid = array_keys( pizza_hub_get_14_allergens() );

    if ( is_array( $raw ) ) {
        return array_values( array_intersect( $valid, array_map( 'sanitize_key', $raw ) ) );
    }
    if ( is_string( $raw ) && '' !== trim( $raw ) ) {
        $parts = array_map( 'sanitize_key', explode( ',', $raw ) );
        return array_values( array_intersect( $valid, $parts ) );
    }

    // Fallback non destructif si jamais non encore renseigné
    $prod = is_object( $product_or_id ) ? $product_or_id : ( function_exists( 'wc_get_product' ) ? wc_get_product( $pid ) : null );
    return $prod ? pizza_hub_infer_allergens_for_product( $prod ) : array();
}

/**
 * Retourne les libellés lisibles des allergènes d'un produit (pour KDS / UI).
 */
function pizza_hub_get_product_allergen_labels( $product_or_id ) {
    $keys = pizza_hub_get_product_allergens( $product_or_id );
    $ref  = pizza_hub_get_14_allergens();
    $out  = array();
    foreach ( $keys as $k ) {
        if ( isset( $ref[ $k ] ) ) {
            $out[] = $ref[ $k ]['label'];
        }
    }
    return $out;
}

/**
 * Pré-remplit la métadonnée `_pizza_hub_allergens` sur tous les produits WooCommerce publiés.
 */
function pizza_hub_prefill_all_allergens( $overwrite = false ) {
    if ( ! function_exists( 'wc_get_products' ) ) {
        return 0;
    }
    $products = wc_get_products( array( 'status' => 'publish', 'limit' => -1 ) );
    $count    = 0;
    foreach ( $products as $prod ) {
        $pid      = (int) $prod->get_id();
        $existing = get_post_meta( $pid, '_pizza_hub_allergens', true );
        if ( ! $overwrite && is_array( $existing ) && ! empty( $existing ) ) {
            continue;
        }
        $inferred = pizza_hub_infer_allergens_for_product( $prod );
        update_post_meta( $pid, '_pizza_hub_allergens', $inferred );
        $count++;
    }
    return $count;
}

/**
 * Métabox WooCommerce « Les 14 Allergènes Officiels (UE) » sur l'édition produit.
 */
add_action( 'add_meta_boxes', 'pizza_hub_register_allergens_metabox' );
function pizza_hub_register_allergens_metabox() {
    add_meta_box(
        'pizza_hub_allergens_box',
        'Allergènes Officiels (14 UE — Pizza Hub OS)',
        'pizza_hub_render_allergens_metabox',
        'product',
        'normal',
        'default'
    );
}

function pizza_hub_render_allergens_metabox( $post ) {
    wp_nonce_field( 'pizza_hub_save_allergens', 'pizza_hub_allergens_nonce' );
    $all      = pizza_hub_get_14_allergens();
    $selected = pizza_hub_get_product_allergens( $post->ID );
    echo '<p style="color:#6B7280;margin-top:0;">Cochez les allergènes présents dans ce plat (affichés sur le Site, la Borne, l\'App Mobile, `/faq-allergenes/` et la Fiche Recette KDS).</p>';
    echo '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:8px;">';
    foreach ( $all as $key => $info ) {
        $checked = in_array( $key, $selected, true ) ? 'checked' : '';
        echo '<label style="display:flex;align-items:center;gap:6px;padding:7px 10px;background:#F7F7F8;border:1px solid #E5E7EB;border-radius:8px;font-weight:600;cursor:pointer;">'
            . '<input type="checkbox" name="pizza_hub_allergens[]" value="' . esc_attr( $key ) . '" ' . $checked . '> '
            . '<span>' . esc_html( $info['icon'] . ' ' . $info['label'] ) . '</span>'
            . '</label>';
    }
    echo '</div>';
}

add_action( 'save_post_product', 'pizza_hub_save_allergens_metabox' );
function pizza_hub_save_allergens_metabox( $post_id ) {
    if ( ! isset( $_POST['pizza_hub_allergens_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['pizza_hub_allergens_nonce'] ) ), 'pizza_hub_save_allergens' ) ) {
        return;
    }
    if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
        return;
    }
    if ( ! current_user_can( 'edit_post', $post_id ) ) {
        return;
    }
    $valid = array_keys( pizza_hub_get_14_allergens() );
    $raw   = isset( $_POST['pizza_hub_allergens'] ) && is_array( $_POST['pizza_hub_allergens'] )
        ? array_map( 'sanitize_key', wp_unslash( $_POST['pizza_hub_allergens'] ) )
        : array();
    $clean = array_values( array_intersect( $valid, $raw ) );
    update_post_meta( $post_id, '_pizza_hub_allergens', $clean );
}
