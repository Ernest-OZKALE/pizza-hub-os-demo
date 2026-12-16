<?php
/**
 * Endpoints REST, filtres WooCommerce, routage skip_oven, panier configuré site web & lanceurs OS.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

add_action( 'wp_ajax_pizza_hub_toggle_panic', 'pizza_hub_ajax_toggle_panic' );
function pizza_hub_ajax_toggle_panic() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Non autorisé' ) );
    }

    $current_status = get_option( 'pizza_hub_store_status', 'active' );
    $new_status     = ( 'active' === $current_status ) ? 'paused' : 'active';
    update_option( 'pizza_hub_store_status', $new_status );

    $webhook_res = pizza_hub_send_node_webhook( 'panic', array(
        'status'    => $new_status,
        'timestamp' => time(),
    ) );

    wp_send_json_success( array(
        'status'          => $new_status,
        'label'           => ( 'active' === $new_status ) ? 'Service ouvert' : 'Arrêt d\'urgence (Pause)',
        'webhook_success' => $webhook_res['success'] ?? false,
    ) );
}

add_action( 'wp_ajax_pizza_hub_toggle_86', 'pizza_hub_ajax_toggle_86' );
function pizza_hub_ajax_toggle_86() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Non autorisé' ) );
    }

    $product_id = isset( $_POST['product_id'] ) ? absint( $_POST['product_id'] ) : 0;
    $product    = function_exists( 'wc_get_product' ) ? wc_get_product( $product_id ) : null;
    if ( ! $product ) {
        wp_send_json_error( array( 'message' => 'Produit introuvable' ) );
    }

    $current_stock = $product->get_stock_status();
    $new_stock     = ( 'outofstock' === $current_stock ) ? 'instock' : 'outofstock';
    $product->set_stock_status( $new_stock );
    $product->save();

    $items_86 = get_option( 'pizza_hub_86_items', array() );
    if ( 'outofstock' === $new_stock ) {
        $items_86[ $product_id ] = time();
    } else {
        unset( $items_86[ $product_id ] );
    }
    update_option( 'pizza_hub_86_items', $items_86 );

    pizza_hub_send_node_webhook( 'catalog-86', array(
        'product_id'   => $product_id,
        'product_name' => $product->get_name(),
        'stock_status' => $new_stock,
        'timestamp'    => time(),
    ) );

    wp_send_json_success( array(
        'product_id' => $product_id,
        'new_stock'  => $new_stock,
        'label'      => ( 'outofstock' === $new_stock ) ? 'En rupture' : 'En vente',
    ) );
}

add_action( 'wp_ajax_pizza_hub_test_node', 'pizza_hub_ajax_test_node' );
function pizza_hub_ajax_test_node() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Non autorisé' ) );
    }

    $hardware      = get_option( 'pizza_hub_hardware', array() );
    $node_endpoint = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $tenant_id     = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key   = sanitize_text_field( $hardware['license_key'] ?? '' );

    $start   = microtime( true );
    $res     = wp_remote_get( $node_endpoint . '/api/license/verify?tenant=' . rawurlencode( $tenant_id ), array(
        'timeout'   => 3,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        'headers'   => array(
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
    ) );
    $latency = round( ( microtime( true ) - $start ) * 1000 );

    if ( is_wp_error( $res ) ) {
        wp_send_json_error( array( 'message' => $res->get_error_message() ) );
    }

    $code = (int) wp_remote_retrieve_response_code( $res );
    $body = json_decode( wp_remote_retrieve_body( $res ), true );
    if ( 402 === $code ) {
        wp_send_json_error( array( 'message' => $body['error'] ?? 'Licence suspendue ou expirée (402)' ) );
    }
    if ( $code < 200 || $code >= 400 ) {
        wp_send_json_error( array( 'message' => 'HTTP ' . $code ) );
    }

    wp_send_json_success( array(
        'latency_ms' => $latency,
        'tenant_id'  => $tenant_id,
        'status'     => $body['status'] ?? 'active',
    ) );
}

add_action( 'wp_ajax_pizza_hub_quick_stage_change', 'pizza_hub_ajax_quick_stage_change' );
function pizza_hub_ajax_quick_stage_change() {
    check_ajax_referer( 'pizza_hub_order_nonce', 'nonce' );
    if ( ! current_user_can( 'edit_shop_orders' ) ) {
        wp_send_json_error( array( 'message' => 'Non autorisé' ) );
    }

    $order_id = absint( $_POST['order_id'] ?? 0 );
    $stage    = sanitize_key( $_POST['stage'] ?? '' );
    $order    = function_exists( 'wc_get_order' ) ? wc_get_order( $order_id ) : null;
    if ( ! $order ) {
        wp_send_json_error( array( 'message' => 'Commande introuvable' ) );
    }

    $order->update_meta_data( '_kds_stage', $stage );
    if ( 'ready' === $stage && ! $order->get_meta( '_kds_ready_at', true ) ) {
        $order->update_meta_data( '_kds_ready_at', time() );
    }
    if ( 'completed' === $stage ) {
        $order->set_status( 'completed' );
    }
    $order->save();

    $hardware      = get_option( 'pizza_hub_hardware', array() );
    $node_endpoint = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $tenant_id     = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key   = (string) ( $hardware['license_key'] ?? '' );
    wp_remote_request( $node_endpoint . '/api/orders/' . $order_id . '/stage?tenant=' . rawurlencode( $tenant_id ), array(
        'method'    => 'PATCH',
        'headers'   => array(
            'Content-Type'  => 'application/json',
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'body'      => wp_json_encode( array( 'stage' => $stage ) ),
        'blocking'  => false,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    ) );

    wp_send_json_success( array( 'order_id' => $order_id, 'new_stage' => $stage ) );
}

add_action( 'wp_ajax_pizza_hub_quick_print', 'pizza_hub_ajax_quick_print' );
function pizza_hub_ajax_quick_print() {
    check_ajax_referer( 'pizza_hub_order_nonce', 'nonce' );
    if ( ! current_user_can( 'edit_shop_orders' ) ) {
        wp_send_json_error( array( 'message' => 'Non autorisé' ) );
    }

    $order_id      = absint( $_POST['order_id'] ?? 0 );
    $hardware      = get_option( 'pizza_hub_hardware', array() );
    $node_endpoint = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $tenant_id     = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key   = (string) ( $hardware['license_key'] ?? '' );
    wp_remote_post( $node_endpoint . '/api/orders/' . $order_id . '/print?tenant=' . rawurlencode( $tenant_id ), array(
        'headers'   => array(
            'Content-Type'  => 'application/json',
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'blocking'  => false,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    ) );

    wp_send_json_success( array( 'message' => 'Impression transmise' ) );
}

add_action( 'wp_ajax_pizza_hub_export_z_csv', 'pizza_hub_ajax_export_z_csv' );
function pizza_hub_ajax_export_z_csv() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Non autorisé' );
    }

    $date = isset( $_GET['date'] ) ? sanitize_text_field( wp_unslash( $_GET['date'] ) ) : date( 'Y-m-d' );
    if ( ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $date ) ) {
        $date = date( 'Y-m-d' );
    }

    $orders = function_exists( 'wc_get_orders' ) ? wc_get_orders( array(
        'date_created' => $date . ' 00:00:00...' . $date . ' 23:59:59',
        'status'       => array( 'processing', 'completed', 'on-hold' ),
        'limit'        => -1,
        'orderby'      => 'date',
        'order'        => 'ASC',
    ) ) : array();

    $rows      = array();
    $sum_ht10  = 0.0;
    $sum_tva10 = 0.0;
    $sum_ht20  = 0.0;
    $sum_tva20 = 0.0;
    $sum_ttc   = 0.0;

    foreach ( $orders as $order ) {
        $created = $order->get_date_created();
        $heure   = $created ? $created->date_i18n( 'H:i:s' ) : '';
        $ttc     = (float) $order->get_total();

        $details = array();
        $ttc_10  = 0.0;
        $ttc_20  = 0.0;

        foreach ( $order->get_items() as $item ) {
            $qty       = max( 1, (int) $item->get_quantity() );
            $details[] = $qty . 'x ' . $item->get_name();
            $line_ttc  = (float) $item->get_total() + (float) $item->get_total_tax();
            $tax_class = strtolower( (string) $item->get_tax_class() );
            $is_20     = ( false !== strpos( $tax_class, '20' ) || false !== strpos( strtolower( $item->get_name() ), 'alcool' ) || false !== strpos( strtolower( $item->get_name() ), 'vin' ) );
            if ( $is_20 ) {
                $ttc_20 += $line_ttc;
            } else {
                $ttc_10 += $line_ttc;
            }
        }

        $diff   = $ttc - ( $ttc_10 + $ttc_20 );
        $ttc_10 = max( 0.0, $ttc_10 + $diff );
        if ( ( $ttc_10 + $ttc_20 ) <= 0 && $ttc > 0 ) {
            $ttc_10 = $ttc;
        }

        $ht_10  = round( $ttc_10 / 1.10, 2 );
        $tva_10 = round( $ttc_10 - $ht_10, 2 );
        $ht_20  = round( $ttc_20 / 1.20, 2 );
        $tva_20 = round( $ttc_20 - $ht_20, 2 );

        $sum_ht10  += $ht_10;
        $sum_tva10 += $tva_10;
        $sum_ht20  += $ht_20;
        $sum_tva20 += $tva_20;
        $sum_ttc   += $ttc;

        $detail_str = str_replace( array( ';', "\r", "\n" ), array( ',', ' ', ' ' ), implode( ' | ', $details ) );
        $pay_title  = str_replace( ';', ',', $order->get_payment_method_title() ?: $order->get_payment_method() );
        $staff_name = str_replace( ';', ',', (string) ( $order->get_meta( '_pos_staff_name', true ) ?: $order->get_meta( 'Équipier', true ) ?: 'Automatique' ) );

        $csv_cell = static function( $val ) {
            $s = (string) $val;
            if ( '' !== $s && preg_match( '/^[=+\-@\t\r]/', $s ) ) {
                return "'" . $s;
            }
            return $s;
        };

        $rows[] = implode( ';', array(
            '#' . $order->get_id(),
            $csv_cell( $date ),
            $csv_cell( $heure ),
            $csv_cell( $staff_name ),
            $csv_cell( $pay_title ),
            '"' . str_replace( '"', '""', $csv_cell( $detail_str ) ) . '"',
            number_format( $ht_10, 2, ',', '' ),
            number_format( $tva_10, 2, ',', '' ),
            number_format( $ht_20, 2, ',', '' ),
            number_format( $tva_20, 2, ',', '' ),
            number_format( $ttc, 2, ',', '' ),
        ) );
    }

    $csv_lines = array( 'Numero Commande;Date;Heure;Equipier;Mode Paiement;Detail Articles;HT 10%;TVA 10%;HT 20%;TVA 20%;Total TTC' );
    foreach ( $rows as $r ) {
        $csv_lines[] = $r;
    }
    $csv_lines[] = implode( ';', array(
        'TOTAL JOURNEE',
        $date,
        count( $orders ) . ' cmd',
        '',
        '',
        '',
        number_format( $sum_ht10, 2, ',', '' ),
        number_format( $sum_tva10, 2, ',', '' ),
        number_format( $sum_ht20, 2, ',', '' ),
        number_format( $sum_tva20, 2, ',', '' ),
        number_format( $sum_ttc, 2, ',', '' ),
    ) );

    $filename = 'z-de-caisse-' . $date . '.csv';
    $output   = "\xEF\xBB\xBF" . implode( "\r\n", $csv_lines ) . "\r\n";

    header( 'Content-Type: text/csv; charset=utf-8' );
    header( 'Content-Disposition: attachment; filename="' . $filename . '"' );
    header( 'Content-Length: ' . strlen( $output ) );
    echo $output;
    exit;
}

/**
 * Téléchargement direct des lanceurs Chrome --kiosk (.bat Windows / .desktop Linux)
 */
add_action( 'wp_ajax_pizza_hub_download_launcher', 'pizza_hub_ajax_download_launcher' );
function pizza_hub_ajax_download_launcher() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Non autorisé' );
    }

    $app_key  = isset( $_GET['app'] ) ? sanitize_key( $_GET['app'] ) : 'kiosk';
    $os_type  = isset( $_GET['os'] ) ? sanitize_key( $_GET['os'] ) : 'win';
    $hardware = get_option( 'pizza_hub_hardware', array() );
    $node_url = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $branding = pizza_hub_get_branding();

    $routes = array(
        'kiosk'   => array( 'name' => 'Borne Tactile', 'path' => '/kiosk.html' ),
        'pos'     => array( 'name' => 'Caisse POS', 'path' => '/pos.html' ),
        'kds'     => array( 'name' => 'KDS Cuisine', 'path' => '/kitchen.html' ),
        'pickup'  => array( 'name' => 'Ecran Retrait', 'path' => '/pickup.html' ),
        'tv'      => array( 'name' => 'Ecran TV Menu', 'path' => '/tv-menu.html' ),
        'mobile'  => array( 'name' => 'App Mobile', 'path' => '/app.html' ),
    );
    $spec       = $routes[ $app_key ] ?? $routes['kiosk'];
    $tenant_id  = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $safe_brand = trim( preg_replace( '/[&|<>%\r\n"\'`]+/', ' ', (string) ( $branding['brand_name'] ?? 'Pizza Hub' ) ) ) ?: 'Pizza Hub';
    $target_url = $node_url . $spec['path'] . '?tenant=' . rawurlencode( $tenant_id );

    if ( 'linux' === $os_type ) {
        $content  = "[Desktop Entry]\n";
        $content .= "Version=1.0\n";
        $content .= "Type=Application\n";
        $content .= 'Name=' . $safe_brand . ' - ' . $spec['name'] . "\n";
        $content .= 'Exec=google-chrome --kiosk --noerrdialogs --disable-infobars --no-first-run "' . $target_url . "\"\n";
        $content .= "Terminal=false\n";
        $filename = 'pizza-hub-' . $app_key . '.desktop';
    } else {
        $content  = "@echo off\r\n";
        $content .= 'title ' . $safe_brand . ' - ' . $spec['name'] . "\r\n";
        $content .= "set CHROME=\"%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe\"\r\n";
        $content .= "if not exist %CHROME% set CHROME=\"%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe\"\r\n";
        $content .= 'start "" %CHROME% --kiosk --noerrdialogs --disable-infobars --kiosk-printing "' . $target_url . "\"\r\n";
        $filename = 'pizza-hub-' . $app_key . '.bat';
    }

    header( 'Content-Type: application/octet-stream' );
    header( 'Content-Disposition: attachment; filename="' . $filename . '"' );
    header( 'Content-Length: ' . strlen( $content ) );
    echo $content;
    exit;
}

/**
 * Module 1 : AJAX Live Dashboard — Mise à jour Temps d'Attente, Pause Rush & Créneaux 15 min
 */
add_action( 'wp_ajax_pizza_hub_update_service_status', 'pizza_hub_ajax_update_service_status' );
function pizza_hub_ajax_update_service_status() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Non autorisé' ), 403 );
    }

    $cur = get_option( 'pizza_hub_service', array(
        'prep_time_minutes' => 20,
        'orders_paused'     => 0,
        'pause_message'     => 'Forte affluence en cuisine — reprise des commandes dans quelques minutes.',
        'slot_capacity'     => 6,
        'lunch_start'       => '11:30',
        'lunch_end'         => '14:30',
        'dinner_start'      => '18:00',
        'dinner_end'        => '23:00',
    ) );

    if ( isset( $_POST['delta_minutes'] ) ) {
        $cur['prep_time_minutes'] = max( 5, min( 120, (int) ( $cur['prep_time_minutes'] ?? 20 ) + (int) $_POST['delta_minutes'] ) );
    }
    if ( isset( $_POST['prep_time_minutes'] ) ) {
        $cur['prep_time_minutes'] = max( 5, min( 120, absint( $_POST['prep_time_minutes'] ) ) );
    }
    if ( isset( $_POST['orders_paused'] ) ) {
        $cur['orders_paused'] = ( '1' === (string) $_POST['orders_paused'] ) ? 1 : 0;
        update_option( 'pizza_hub_store_status', $cur['orders_paused'] ? 'paused' : 'active' );
    }
    if ( isset( $_POST['pause_message'] ) ) {
        $cur['pause_message'] = sanitize_text_field( wp_unslash( $_POST['pause_message'] ) );
    }
    if ( isset( $_POST['slot_capacity'] ) ) {
        $cur['slot_capacity'] = max( 1, min( 50, absint( $_POST['slot_capacity'] ) ) );
    }
    foreach ( array( 'lunch_start', 'lunch_end', 'dinner_start', 'dinner_end' ) as $k ) {
        if ( isset( $_POST[ $k ] ) ) {
            $cur[ $k ] = sanitize_text_field( wp_unslash( $_POST[ $k ] ) );
        }
    }
    update_option( 'pizza_hub_service', $cur );

    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = sanitize_text_field( $hardware['license_key'] ?? '' );

    wp_remote_post( $node_url . '/api/service?tenant=' . rawurlencode( $tenant_id ), array(
        'body'      => wp_json_encode( array(
            'prep_time_minutes' => (int) $cur['prep_time_minutes'],
            'orders_paused'     => ! empty( $cur['orders_paused'] ),
            'pause_message'     => (string) $cur['pause_message'],
            'slot_capacity'     => (int) $cur['slot_capacity'],
            'opening_hours'     => array(
                'lunch_start'  => $cur['lunch_start'],
                'lunch_end'    => $cur['lunch_end'],
                'dinner_start' => $cur['dinner_start'],
                'dinner_end'   => $cur['dinner_end'],
            ),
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

    wp_send_json_success( $cur );
}

/**
 * Module 3 : Téléchargement direct du lanceur Pont d'Impression 80mm (.bat préconfiguré ou bridge.js)
 */
add_action( 'wp_ajax_pizza_hub_download_print_bridge', 'pizza_hub_ajax_download_print_bridge' );
function pizza_hub_ajax_download_print_bridge() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Non autorisé' );
    }
    $file         = sanitize_key( $_GET['file'] ?? 'bat' );
    $hardware     = get_option( 'pizza_hub_hardware', array() );
    $printer_ip   = preg_replace( '/[^0-9a-zA-Z.\-]/', '', (string) ( $hardware['printer_ip'] ?? '192.168.1.200' ) );
    $printer_port = max( 1, (int) ( $hardware['printer_port'] ?? 9100 ) );

    if ( 'js' === $file ) {
        $bundled_path = PIZZA_HUB_PLUGIN_DIR . 'assets/print-bridge/bridge.js';
        $repo_path    = dirname( PIZZA_HUB_PLUGIN_DIR, 2 ) . '/print-bridge/bridge.js';
        $bridge_path  = file_exists( $bundled_path ) ? $bundled_path : $repo_path;
        $content      = file_exists( $bridge_path )
            ? file_get_contents( $bridge_path )
            : "// Placez bridge.js depuis le dossier print-bridge/ de votre distribution Pizza Hub OS.\n";
        $filename = 'bridge.js';
    } else {
        $content  = "@echo off\r\n";
        $content .= "title Pizza Hub OS - Pont d'Impression 80mm ESC/POS\r\n";
        $content .= "cd /d \"%~dp0\"\r\n";
        $content .= "set PRINTER_IP={$printer_ip}\r\n";
        $content .= "set PRINTER_PORT={$printer_port}\r\n";
        $content .= "set BRIDGE_PORT=9100\r\n";
        $content .= "echo Demarrage Pont Impression Pizza Hub OS (%PRINTER_IP%:%PRINTER_PORT%)...\r\n";
        $content .= "node bridge.js\r\n";
        $content .= "pause\r\n";
        $filename = 'start-bridge.bat';
    }

    header( 'Content-Type: application/octet-stream' );
    header( 'Content-Disposition: attachment; filename="' . $filename . '"' );
    header( 'Content-Length: ' . strlen( $content ) );
    echo $content;
    exit;
}

/**
 * Endpoint Storefront : ajout d'une pizza configurée dans le panier WooCommerce natif
 */
add_action( 'wp_ajax_pizza_hub_storefront_add_configured', 'pizza_hub_ajax_storefront_add_configured' );
add_action( 'wp_ajax_nopriv_pizza_hub_storefront_add_configured', 'pizza_hub_ajax_storefront_add_configured' );
function pizza_hub_ajax_storefront_add_configured() {
    check_ajax_referer( 'ph_storefront_order', 'nonce' );

    if ( ! function_exists( 'WC' ) || ! WC()->cart ) {
        wp_send_json_error( array( 'message' => 'Panier WooCommerce indisponible' ) );
    }

    $product_id   = absint( $_POST['product_id'] ?? 0 );
    $variation_id = absint( $_POST['variation_id'] ?? 0 );
    $product      = wc_get_product( $product_id );
    if ( ! $product || 'publish' !== $product->get_status() || 'outofstock' === $product->get_stock_status() ) {
        wp_send_json_error( array( 'message' => 'Ce produit est actuellement épuisé.' ) );
    }

    $base_price = (float) $product->get_price();
    $valid_variation_id = 0;
    if ( $product->is_type( 'variable' ) && $variation_id > 0 ) {
        $var_obj = wc_get_product( $variation_id );
        if ( ! $var_obj || (int) $var_obj->get_parent_id() !== (int) $product_id || 'outofstock' === $var_obj->get_stock_status() ) {
            wp_send_json_error( array( 'message' => 'Variation invalide ou épuisée.' ), 400 );
        }
        $base_price         = (float) $var_obj->get_price();
        $valid_variation_id = $variation_id;
    }

    $size           = sanitize_text_field( wp_unslash( $_POST['size'] ?? '' ) );
    $crust          = sanitize_text_field( wp_unslash( $_POST['crust'] ?? '' ) );
    $base           = sanitize_text_field( wp_unslash( $_POST['base'] ?? '' ) );
    $removals       = sanitize_text_field( wp_unslash( $_POST['removals'] ?? '' ) );
    $extras         = sanitize_text_field( wp_unslash( $_POST['extras'] ?? '' ) );
    $included_sauce = sanitize_text_field( wp_unslash( $_POST['included_sauce'] ?? '' ) );
    $menu_tier      = sanitize_key( wp_unslash( $_POST['menu_tier'] ?? '' ) );
    $bundle_name    = sanitize_text_field( wp_unslash( $_POST['bundle_name'] ?? '' ) );
    $note           = sanitize_text_field( wp_unslash( $_POST['note'] ?? '' ) );
    $skip_oven      = filter_var( wp_unslash( $_POST['skip_oven'] ?? '' ), FILTER_VALIDATE_BOOLEAN );

    // RT-04 : Recalcul 100 % côté serveur de TOUTES les options transmises au KDS (tailles, pâte, suppléments, formules)
    $extra_p = 0.0;
    if ( 0 === $valid_variation_id && '' !== $size ) {
        if ( false !== stripos( $size, '42cm' ) || false !== stripos( $size, 'XL' ) || false !== stripos( $size, 'famil' ) ) {
            $extra_p += 5.00;
        } elseif ( false !== stripos( $size, '36cm' ) || false !== stripos( $size, 'L -' ) ) {
            $extra_p += 3.00;
        }
    }
    if ( false !== stripos( $crust, 'fromage' ) || false !== stripos( $crust, 'cheesy' ) ) {
        $extra_p += 2.50;
    }

    $clean_extras_list = array();
    if ( '' !== $extras ) {
        $raw_parts = array_slice( array_filter( array_map( 'trim', explode( ',', $extras ) ) ), 0, 10 );
        foreach ( $raw_parts as $ex_item ) {
            $clean_extras_list[] = $ex_item;
            $unit_extra = 1.50;
            if ( preg_match( '/\+\s*(\d+(?:[.,]\d{1,2})?)\s*€/u', $ex_item, $m ) ) {
                $parsed_ex = (float) str_replace( ',', '.', $m[1] );
                if ( $parsed_ex > $unit_extra ) {
                    $unit_extra = $parsed_ex;
                }
            }
            $extra_p += $unit_extra;
        }
        $extras = implode( ', ', $clean_extras_list );
    }

    if ( '' !== $bundle_name && 'solo' !== $menu_tier ) {
        if ( preg_match( '/(max|xl|complet)/i', $bundle_name ) ) {
            $extra_p += 4.50;
        } elseif ( preg_match( '/(duo|midi|enfant)/i', $bundle_name ) ) {
            $extra_p += 3.50;
        } else {
            $extra_p += 3.00;
        }
    }

    $kds_options = array_filter( array(
        'Format'        => $size,
        'Pâte'          => $crust,
        'Base'          => $base,
        'Sauce incluse' => $included_sauce,
        'Retraits'      => $removals,
        'Extras'        => $extras,
        'Formule'       => ( 'solo' !== $menu_tier ) ? $bundle_name : '',
        'Note'          => $note,
    ) );
    if ( $skip_oven ) {
        $kds_options['_skip_oven'] = '1';
    }

    $cart_item_data = array(
        'ph_base_price'  => $base_price,
        'ph_option_extra'=> round( $extra_p, 2 ),
        'ph_kds_options' => $kds_options,
    );

    $added = WC()->cart->add_to_cart( $product_id, 1, $valid_variation_id, array(), $cart_item_data );
    if ( ! $added ) {
        wp_send_json_error( array( 'message' => 'Impossible d\'ajouter ce produit au panier.' ) );
    }

    WC()->cart->calculate_totals();
    wp_send_json_success( array(
        'cart_count' => WC()->cart->get_cart_contents_count(),
        'cart_total' => WC()->cart->get_cart_total(),
    ) );
}

/**
 * Proxy AJAX same-origin Storefront -> Node.js /api/orders (création commande KDS + WooCommerce)
 */
add_action( 'wp_ajax_pizza_hub_storefront_submit_order', 'pizza_hub_ajax_storefront_submit_order' );
add_action( 'wp_ajax_nopriv_pizza_hub_storefront_submit_order', 'pizza_hub_ajax_storefront_submit_order' );
function pizza_hub_ajax_storefront_submit_order() {
    check_ajax_referer( 'ph_storefront_order', 'nonce' );

    $raw_payload = wp_unslash( $_POST['payload'] ?? '' );
    $payload     = json_decode( $raw_payload, true );

    if ( ! is_array( $payload ) || empty( $payload['line_items'] ) || ! is_array( $payload['line_items'] ) ) {
        wp_send_json_error( array( 'message' => 'Panier invalide ou vide.' ), 400 );
    }

    // Liste blanche stricte des articles (aucun prix, total, remise ni flag is_comped accepté depuis le navigateur)
    $sanitized_items = array();
    $allowed_item_str_keys = array( 'name', 'size', 'crust', 'base', 'cooking', 'menu_tier', 'menu_side', 'menu_drink', 'included_sauce', 'bundle_name', 'note', 'flavor', 'chantilly' );
    foreach ( $payload['line_items'] as $li ) {
        if ( ! is_array( $li ) ) {
            continue;
        }
        $qty = isset( $li['quantity'] ) ? (int) $li['quantity'] : 0;
        if ( $qty < 1 || $qty > 50 || (string) $qty !== (string) $li['quantity'] ) {
            wp_send_json_error( array( 'message' => 'Quantité invalide (entier entre 1 et 50 requis).' ), 400 );
        }
        $pid = absint( $li['product_id'] ?? 0 );
        if ( $pid > 0 && function_exists( 'wc_get_product' ) ) {
            $prod = wc_get_product( $pid );
            if ( ! $prod || 'publish' !== $prod->get_status() || 'outofstock' === $prod->get_stock_status() ) {
                wp_send_json_error( array( 'message' => 'Un article du panier est actuellement en rupture de stock.' ), 409 );
            }
        }
        $clean_li = array(
            'product_id' => $pid,
            'quantity'   => $qty,
            'skip_oven'  => ! empty( $li['skip_oven'] ),
        );
        if ( ! empty( $li['variation_id'] ) ) {
            $clean_li['variation_id'] = absint( $li['variation_id'] );
        }
        foreach ( $allowed_item_str_keys as $k ) {
            if ( isset( $li[ $k ] ) && '' !== (string) $li[ $k ] ) {
                $clean_li[ $k ] = sanitize_text_field( (string) $li[ $k ] );
            }
        }
        foreach ( array( 'removals', 'extras' ) as $ak ) {
            if ( isset( $li[ $ak ] ) && is_array( $li[ $ak ] ) ) {
                $clean_li[ $ak ] = array_values( array_filter( array_map( 'sanitize_text_field', $li[ $ak ] ) ) );
            }
        }
        if ( isset( $li['meta_data'] ) && is_array( $li['meta_data'] ) ) {
            $clean_meta = array();
            foreach ( array_slice( $li['meta_data'], 0, 20 ) as $m ) {
                if ( ! is_array( $m ) ) {
                    continue;
                }
                $mk = sanitize_text_field( (string) ( $m['key'] ?? '' ) );
                $mv = sanitize_text_field( (string) ( $m['value'] ?? '' ) );
                if ( '' !== $mk && '' !== $mv ) {
                    $clean_meta[] = array( 'key' => $mk, 'value' => $mv );
                }
            }
            if ( ! empty( $clean_meta ) ) {
                $clean_li['meta_data'] = $clean_meta;
            }
        }
        $sanitized_items[] = $clean_li;
    }
    if ( empty( $sanitized_items ) ) {
        wp_send_json_error( array( 'message' => 'Aucun article valide dans le panier.' ), 400 );
    }

    $hardware      = get_option( 'pizza_hub_hardware', array() );
    $node_endpoint = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id     = sanitize_key( $hardware['tenant_id'] ?? ( $payload['tenant_id'] ?? 'default' ) ) ?: 'default';
    $license_key   = sanitize_text_field( $hardware['license_key'] ?? '' );

    $raw_pm = sanitize_key( (string) ( $payload['payment_method'] ?? 'cod' ) );
    $pm     = in_array( $raw_pm, array( 'cod', 'stripe' ), true ) ? $raw_pm : 'cod';

    $raw_billing = ( isset( $payload['billing'] ) && is_array( $payload['billing'] ) ) ? $payload['billing'] : array();
    $raw_email   = trim( (string) ( $raw_billing['email'] ?? '' ) );
    $safe_email  = ( '' !== $raw_email && is_email( $raw_email ) ) ? sanitize_email( $raw_email ) : 'client@pizzahub.local';

    $clean_payload = array(
        'source'               => 'web',
        'tenant_id'            => $tenant_id,
        'line_items'           => $sanitized_items,
        'payment_method'       => $pm,
        'payment_method_title' => 'stripe' === $pm ? 'Site Web (Stripe CB)' : 'Site Web (Règlement comptoir)',
        'customer_note'        => sanitize_textarea_field( (string) ( $payload['customer_note'] ?? '' ) ),
        'service_mode'         => sanitize_text_field( (string) ( $payload['service_mode'] ?? '' ) ),
        'scheduled_slot'       => sanitize_text_field( (string) ( $payload['scheduled_slot'] ?? 'ASAP' ) ),
        'promo_code'           => sanitize_text_field( (string) ( $payload['promo_code'] ?? '' ) ),
        'loyalty_phone'        => sanitize_text_field( (string) ( $payload['loyalty_phone'] ?? '' ) ),
        'loyalty_redeem'       => ! empty( $payload['loyalty_redeem'] ),
        'billing'              => array(
            'first_name' => sanitize_text_field( (string) ( $raw_billing['first_name'] ?? 'Client' ) ),
            'last_name'  => sanitize_text_field( (string) ( $raw_billing['last_name'] ?? '[WEB]' ) ),
            'phone'      => sanitize_text_field( (string) ( $raw_billing['phone'] ?? '' ) ),
            'email'      => $safe_email,
            'address_1'  => sanitize_text_field( (string) ( $raw_billing['address_1'] ?? '' ) ),
            'postcode'   => sanitize_text_field( (string) ( $raw_billing['postcode'] ?? '' ) ),
            'city'       => sanitize_text_field( (string) ( $raw_billing['city'] ?? '' ) ),
        ),
    );
    if ( 'stripe' === $pm && ! empty( $payload['stripe_payment_intent_id'] ) ) {
        $clean_payload['stripe_payment_intent_id'] = sanitize_text_field( (string) $payload['stripe_payment_intent_id'] );
    }
    if ( ! empty( $payload['client_uuid'] ) ) {
        $clean_payload['client_uuid'] = sanitize_text_field( (string) $payload['client_uuid'] );
    }
    if ( isset( $payload['delivery_info'] ) && is_array( $payload['delivery_info'] ) ) {
        $clean_payload['delivery_info'] = array(
            'address'  => sanitize_text_field( (string) ( $payload['delivery_info']['address'] ?? '' ) ),
            'postcode' => sanitize_text_field( (string) ( $payload['delivery_info']['postcode'] ?? '' ) ),
        );
    }
    $payload = $clean_payload;

    if ( '' !== $node_endpoint ) {
        $target_url = $node_endpoint . '/api/orders?tenant=' . rawurlencode( $tenant_id );
        $response   = wp_remote_post( $target_url, array(
            'body'      => wp_json_encode( $payload ),
            'headers'   => array(
                'Content-Type'  => 'application/json',
                'x-license-key' => $license_key,
                'x-tenant-id'   => $tenant_id,
            ),
            'timeout'   => 15,
            'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
        ) );

        if ( is_wp_error( $response ) ) {
            wp_send_json_error( array( 'message' => 'Serveur cuisine inaccessible : ' . $response->get_error_message() ), 502 );
        }

        $code    = (int) wp_remote_retrieve_response_code( $response );
        $body    = wp_remote_retrieve_body( $response );
        $decoded = json_decode( $body, true );

        if ( $code >= 200 && $code < 300 && is_array( $decoded ) && ! empty( $decoded['id'] ) ) {
            wp_send_json_success( $decoded );
        }

        $err_msg = is_array( $decoded ) ? ( $decoded['error'] ?? $decoded['message'] ?? 'Erreur lors de la création de la commande' ) : 'Erreur API (' . $code . ')';
        wp_send_json_error( array( 'message' => $err_msg, 'status' => $code ), $code >= 400 ? $code : 500 );
    }

    // Fallback local WooCommerce si le serveur Cloud Node.js n'est pas encore renseigné
    if ( function_exists( 'wc_create_order' ) ) {
        try {
            $pm_safe     = sanitize_key( $payload['payment_method'] ?? 'cod' );
            $init_status = ( 'stripe' === $pm_safe ) ? 'pending' : 'processing';
            $order       = wc_create_order( array( 'status' => $init_status ) );
            foreach ( $payload['line_items'] as $li ) {
                $pid  = absint( $li['product_id'] ?? 0 );
                $qty  = max( 1, absint( $li['quantity'] ?? 1 ) );
                $prod = $pid > 0 ? wc_get_product( $pid ) : null;
                if ( $prod ) {
                    $order->add_product( $prod, $qty );
                }
            }
            $order->set_billing_first_name( sanitize_text_field( $payload['billing']['first_name'] ?? 'Client' ) );
            $order->set_billing_last_name( sanitize_text_field( $payload['billing']['last_name'] ?? '[WEB]' ) );
            $order->set_billing_phone( sanitize_text_field( $payload['billing']['phone'] ?? '' ) );
            $order->set_billing_email( sanitize_email( $payload['billing']['email'] ) );
            $order->set_payment_method( $pm_safe );
            $order->set_payment_method_title( sanitize_text_field( $payload['payment_method_title'] ?? 'Paiement au comptoir' ) );
            if ( ! empty( $payload['customer_note'] ) ) {
                $order->set_customer_note( sanitize_textarea_field( $payload['customer_note'] ) );
            }
            $order->calculate_totals();
            $order->save();
            wp_send_json_success( array( 'id' => $order->get_id(), 'status' => $order->get_status() ) );
        } catch ( Exception $e ) {
            wp_send_json_error( array( 'message' => 'Erreur lors de la création de la commande.' ), 500 );
        }
    }

    wp_send_json_error( array( 'message' => 'Serveur Cloud Pizza Hub non configuré dans Réglages.' ), 500 );
}

add_action( 'woocommerce_before_calculate_totals', 'pizza_hub_apply_storefront_configured_price', 20, 1 );
function pizza_hub_apply_storefront_configured_price( $cart ) {
    if ( ( is_admin() && ! defined( 'DOING_AJAX' ) ) || ! is_object( $cart ) ) {
        return;
    }
    foreach ( $cart->get_cart() as $cart_item ) {
        if ( isset( $cart_item['ph_base_price'], $cart_item['ph_option_extra'] ) ) {
            $new_price = (float) $cart_item['ph_base_price'] + (float) $cart_item['ph_option_extra'];
            $cart_item['data']->set_price( max( 0, $new_price ) );
        }
    }
}

add_filter( 'woocommerce_get_item_data', 'pizza_hub_display_storefront_cart_options', 20, 2 );
function pizza_hub_display_storefront_cart_options( $item_data, $cart_item ) {
    if ( ! empty( $cart_item['ph_kds_options'] ) && is_array( $cart_item['ph_kds_options'] ) ) {
        foreach ( $cart_item['ph_kds_options'] as $k => $v ) {
            $item_data[] = array( 'key' => $k, 'value' => $v );
        }
    }
    return $item_data;
}

add_action( 'woocommerce_checkout_create_order_line_item', 'pizza_hub_persist_storefront_cart_options', 15, 4 );
function pizza_hub_persist_storefront_cart_options( $item, $cart_item_key, $values, $order ) {
    if ( ! empty( $values['ph_kds_options'] ) && is_array( $values['ph_kds_options'] ) ) {
        foreach ( $values['ph_kds_options'] as $k => $v ) {
            $item->add_meta_data( $k, $v, true );
        }
    }
}

/**
 * Colonne WooCommerce : poste KDS dans la liste des commandes
 */
add_filter( 'manage_edit-shop_order_columns', 'pizza_hub_add_order_stage_column', 20 );
add_filter( 'manage_woocommerce_page_wc-orders_columns', 'pizza_hub_add_order_stage_column', 20 );
function pizza_hub_add_order_stage_column( $columns ) {
    $new_columns = array();
    foreach ( $columns as $key => $column ) {
        $new_columns[ $key ] = $column;
        if ( 'order_status' === $key ) {
            $new_columns['ph_kds_stage'] = 'Poste KDS Cuisine';
        }
    }
    if ( ! isset( $new_columns['ph_kds_stage'] ) ) {
        $new_columns['ph_kds_stage'] = 'Poste KDS Cuisine';
    }
    return $new_columns;
}

add_action( 'manage_shop_order_posts_custom_column', 'pizza_hub_render_order_stage_column', 20, 2 );
add_action( 'manage_woocommerce_page_wc-orders_custom_column', 'pizza_hub_render_order_stage_column', 20, 2 );
function pizza_hub_render_order_stage_column( $column, $order_or_id ) {
    if ( 'ph_kds_stage' !== $column ) {
        return;
    }
    $order = is_numeric( $order_or_id ) ? wc_get_order( $order_or_id ) : $order_or_id;
    if ( ! $order ) {
        return;
    }

    $order_id = $order->get_id();
    $stage    = $order->get_meta( '_kds_stage' );
    if ( empty( $stage ) ) {
        $stage = ( 'completed' === $order->get_status() ) ? 'completed' : 'prep';
    }

    $badges = array(
        'prep'      => array( 'label' => '1. Garniture', 'bg' => '#F7F7F8', 'color' => '#1A1A1A' ),
        'oven'      => array( 'label' => '2. Au four',   'bg' => '#D62828', 'color' => '#FFFFFF' ),
        'ready'     => array( 'label' => '3. Prêt',      'bg' => '#FEF3C7', 'color' => '#92400E' ),
        'completed' => array( 'label' => 'Remis',        'bg' => '#DCFCE7', 'color' => '#166534' ),
    );
    $badge_info = $badges[ $stage ] ?? $badges['prep'];

    echo '<div style="display:flex; flex-direction:column; gap:6px; min-width:140px;">';
    echo '<span id="ph-badge-' . esc_attr( $order_id ) . '" style="display:inline-block; padding:4px 8px; border-radius:6px; font-weight:700; font-size:11px; background:' . esc_attr( $badge_info['bg'] ) . '; color:' . esc_attr( $badge_info['color'] ) . '; text-align:center;">';
    echo esc_html( $badge_info['label'] );
    echo '</span>';

    if ( 'completed' !== $stage && 'completed' !== $order->get_status() ) {
        echo '<div style="display:flex; gap:4px;">';
        if ( 'prep' === $stage ) {
            echo '<button type="button" class="button button-small" onclick="phQuickStage(' . esc_attr( $order_id ) . ', \'oven\', this)" style="flex:1; font-weight:700; font-size:10px;">Four</button>';
        } elseif ( 'oven' === $stage ) {
            echo '<button type="button" class="button button-small" onclick="phQuickStage(' . esc_attr( $order_id ) . ', \'ready\', this)" style="flex:1; font-weight:700; font-size:10px;">Prêt</button>';
        } elseif ( 'ready' === $stage ) {
            echo '<button type="button" class="button button-small" onclick="phQuickStage(' . esc_attr( $order_id ) . ', \'completed\', this)" style="flex:1; font-weight:700; font-size:10px;">Remis</button>';
        }
        echo '<button type="button" class="button button-small" onclick="phQuickPrint(' . esc_attr( $order_id ) . ', this)">Ticket</button>';
        echo '</div>';
    }
    echo '</div>';
}

add_action( 'admin_footer', 'pizza_hub_order_list_script' );
function pizza_hub_order_list_script() {
    $screen = get_current_screen();
    if ( ! $screen || ( 'shop_order' !== $screen->post_type && false === strpos( $screen->id, 'shop_order' ) && false === strpos( $screen->id, 'wc-orders' ) ) ) {
        return;
    }
    ?>
    <script>
    const PH_ORDER_NONCE = "<?php echo esc_js( wp_create_nonce( 'pizza_hub_order_nonce' ) ); ?>";
    function phQuickStage(orderId, nextStage, btn) {
        const oldText = btn.innerText;
        btn.disabled = true;
        btn.innerText = '...';
        fetch(ajaxurl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ action: 'pizza_hub_quick_stage_change', order_id: orderId, stage: nextStage, nonce: PH_ORDER_NONCE })
        }).then(r => r.json()).then(res => {
            if (res.success) location.reload();
            else {
                btn.innerText = 'ERREUR';
                btn.disabled = false;
                setTimeout(() => { btn.innerText = oldText; }, 2500);
            }
        }).catch(() => {
            btn.innerText = 'ERREUR';
            btn.disabled = false;
            setTimeout(() => { btn.innerText = oldText; }, 2500);
        });
    }
    function phQuickPrint(orderId, btn) {
        btn.disabled = true;
        const oldText = btn.innerText;
        btn.innerText = '...';
        fetch(ajaxurl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ action: 'pizza_hub_quick_print', order_id: orderId, nonce: PH_ORDER_NONCE })
        }).then(() => {
            btn.innerText = 'OK';
            setTimeout(() => { btn.innerText = oldText; btn.disabled = false; }, 2000);
        });
    }
    </script>
    <?php
}

/**
 * Détection & routage skip_oven (Boissons, Desserts froids, Sauces)
 */
function pizza_hub_is_skip_oven_product( $product_or_id ) {
    if ( is_object( $product_or_id ) && method_exists( $product_or_id, 'get_id' ) ) {
        $parent_id  = method_exists( $product_or_id, 'get_parent_id' ) ? (int) $product_or_id->get_parent_id() : 0;
        $product_id = $parent_id > 0 ? $parent_id : (int) $product_or_id->get_id();
    } else {
        $product_id = absint( $product_or_id );
    }

    if ( $product_id <= 0 || ! function_exists( 'wp_get_post_terms' ) ) {
        return false;
    }

    $explicit_skip = get_post_meta( $product_id, '_pizza_hub_skip_oven', true );
    if ( '' !== $explicit_skip && null !== $explicit_skip ) {
        $normalized = strtolower( trim( (string) $explicit_skip ) );
        if ( in_array( $normalized, array( '0', 'false', 'no' ), true ) ) {
            return false;
        }
        if ( in_array( $normalized, array( '1', 'true', 'yes' ), true ) ) {
            return true;
        }
    }

    $terms = wp_get_post_terms( $product_id, 'product_cat' );
    if ( is_wp_error( $terms ) || empty( $terms ) ) {
        return false;
    }

    $title_lower = strtolower( remove_accents( (string) get_the_title( $product_id ) ) );
    $skip_slugs  = array( 'boissons', 'desserts', 'sauces', 'sauces-supplements' );
    foreach ( $terms as $term ) {
        $slug = strtolower( sanitize_title( $term->slug ?? '' ) );
        $name = strtolower( remove_accents( $term->name ?? '' ) );
        if ( ( 'desserts' === $slug || false !== strpos( $slug, 'dessert' ) )
            && ( false !== strpos( $title_lower, 'pizza' ) || false !== strpos( $title_lower, 'cookie' ) || false !== strpos( $title_lower, 'fondant' ) ) ) {
            return false;
        }
        if ( in_array( $slug, $skip_slugs, true ) ) {
            return true;
        }
        foreach ( array( 'boisson', 'dessert', 'drink', 'sauce' ) as $keyword ) {
            if ( false !== strpos( $slug, $keyword ) || false !== strpos( $name, $keyword ) ) {
                return true;
            }
        }
    }

    return false;
}

function pizza_hub_item_has_skip_oven_flag( $item_data ) {
    if ( ! is_array( $item_data ) ) {
        return false;
    }
    if ( isset( $item_data['skip_oven'] ) && filter_var( $item_data['skip_oven'], FILTER_VALIDATE_BOOLEAN ) ) {
        return true;
    }
    if ( ! empty( $item_data['meta_data'] ) && is_array( $item_data['meta_data'] ) ) {
        foreach ( $item_data['meta_data'] as $meta ) {
            $key = is_array( $meta ) ? ( $meta['key'] ?? '' ) : ( $meta->key ?? '' );
            $val = is_array( $meta ) ? ( $meta['value'] ?? '' ) : ( $meta->value ?? '' );
            if ( in_array( $key, array( 'skip_oven', '_skip_oven' ), true ) && filter_var( $val, FILTER_VALIDATE_BOOLEAN ) ) {
                return true;
            }
        }
    }
    return false;
}

function pizza_hub_strip_pizza_options_from_meta( $meta_data ) {
    if ( ! is_array( $meta_data ) ) {
        return array();
    }
    $pizza_option_keys = array( 'format', 'base', 'taille', 'size', 'sauce', 'pâte', 'pate', 'crust' );
    return array_values( array_filter( $meta_data, function( $meta ) use ( $pizza_option_keys ) {
        $key = is_array( $meta ) ? ( $meta['key'] ?? '' ) : ( $meta->key ?? '' );
        return ! in_array( strtolower( trim( (string) $key ) ), $pizza_option_keys, true );
    } ) );
}

add_action( 'rest_api_init', 'pizza_hub_register_rest_routes' );
function pizza_hub_register_rest_routes() {
    register_rest_route( 'pizza-hub/v1', '/status', array(
        'methods'             => 'GET',
        'callback'            => function() {
            return rest_ensure_response( array(
                'store_status' => get_option( 'pizza_hub_store_status', 'active' ),
                'timestamp'    => time(),
            ) );
        },
        'permission_callback' => '__return_true',
    ) );

    register_rest_route( 'pizza-hub/v1', '/settings', array(
        'methods'             => 'GET',
        'callback'            => function( $request ) {
            $hw         = get_option( 'pizza_hub_hardware', array() );
            $stripe     = get_option( 'pizza_hub_stripe', array() );
            $expected   = sanitize_text_field( (string) ( $hw['license_key'] ?? '' ) );
            $provided   = sanitize_text_field( (string) $request->get_header( 'x-license-key' ) );
            $authorized = ( '' !== $expected && '' !== $provided && hash_equals( $expected, $provided ) );
            $svc_raw    = get_option( 'pizza_hub_service', array() );
            $svc        = wp_parse_args( is_array( $svc_raw ) ? $svc_raw : array(), array(
                'prep_time_minutes' => 20,
                'orders_paused'     => 0,
                'pause_message'     => 'Forte affluence en cuisine — reprise des commandes dans quelques minutes.',
                'slot_capacity'     => 6,
                'lunch_start'       => '11:30',
                'lunch_end'         => '14:30',
                'dinner_start'      => '18:00',
                'dinner_end'        => '23:00',
            ) );
            $svc['prep_time_minutes'] = (int) $svc['prep_time_minutes'];
            $svc['orders_paused']     = ! empty( $svc['orders_paused'] );
            $svc['slot_capacity']     = (int) $svc['slot_capacity'];
            $resp = array(
                'store_status' => get_option( 'pizza_hub_store_status', 'active' ),
                'branding'     => pizza_hub_get_branding(),
                'service'      => $svc,
                'stripe'       => array(
                    'mode'            => $stripe['mode'] ?? 'test',
                    'publishable_key' => $stripe['publishable_key'] ?? '',
                    'enabled'         => ! empty( $stripe['publishable_key'] ) && ! empty( $stripe['has_secret'] ),
                ),
                'timestamp'    => time(),
            );
            if ( $authorized ) {
                $resp['hardware'] = array(
                    'node_endpoint'    => $hw['node_endpoint'] ?? '',
                    'tenant_id'        => $hw['tenant_id'] ?? 'default',
                    'printer_ip'       => $hw['printer_ip'] ?? '192.168.1.200',
                    'printer_port'     => (int) ( $hw['printer_port'] ?? 9100 ),
                    'use_local_bridge' => ! empty( $hw['use_local_bridge'] ),
                );
                $resp['notifications'] = get_option( 'pizza_hub_notifications', array() );
            }
            return rest_ensure_response( $resp );
        },
        'permission_callback' => '__return_true',
    ) );

    register_rest_route( 'pizza-hub/v1', '/notify-ready', array(
        'methods'             => 'POST',
        'callback'            => function( $request ) {
            $hw       = get_option( 'pizza_hub_hardware', array() );
            $expected = sanitize_text_field( $hw['license_key'] ?? '' );
            $provided = sanitize_text_field( (string) $request->get_header( 'x-license-key' ) );
            if ( '' === $expected || ! hash_equals( $expected, $provided ) ) {
                return new WP_Error( 'forbidden', 'Clé de licence invalide.', array( 'status' => 403 ) );
            }
            $params   = $request->get_json_params();
            $email    = sanitize_email( $params['email'] ?? '' );
            $order_id = absint( $params['order_id'] ?? 0 );
            $client   = sanitize_text_field( $params['client_name'] ?? 'Client' );
            $brand    = pizza_hub_get_branding()['brand_name'] ?? 'Napoli Crust';
            if ( ! is_email( $email ) || $order_id <= 0 ) {
                return rest_ensure_response( array( 'sent' => false, 'reason' => 'invalid_email_or_order' ) );
            }
            $subject = sprintf( '%s — Votre commande #%d est prête !', $brand, $order_id );
            $message = sprintf( "Bonjour %s,\n\nBonne nouvelle : votre commande #%d est prête au comptoir chez %s !\n\nBon appétit !\n", $client, $order_id, $brand );
            $sent    = wp_mail( $email, $subject, $message );
            return rest_ensure_response( array( 'sent' => (bool) $sent, 'order_id' => $order_id ) );
        },
        'permission_callback' => '__return_true',
    ) );

    register_rest_route( 'pizza-hub-sf/v1', '/stock', array(
        'methods'             => 'GET',
        'callback'            => function() {
            $items = array();
            if ( function_exists( 'wc_get_products' ) ) {
                $prods = wc_get_products( array( 'status' => 'publish', 'limit' => -1 ) );
                foreach ( $prods as $p ) {
                    $items[ (string) $p->get_id() ] = $p->get_stock_status();
                }
            }
            return rest_ensure_response( array(
                'store_status' => get_option( 'pizza_hub_store_status', 'active' ),
                'stock'        => $items,
                'timestamp'    => time(),
            ) );
        },
        'permission_callback' => '__return_true',
    ) );
}

add_filter( 'woocommerce_rest_prepare_product_object', 'pizza_hub_rest_prepare_product_skip_oven', 20, 3 );
function pizza_hub_rest_prepare_product_skip_oven( $response, $object, $request ) {
    $data                    = $response->get_data();
    $pid                     = $object->get_id();
    $data['skip_oven']       = pizza_hub_is_skip_oven_product( $object );
    $data['ph_role']         = sanitize_key( (string) $object->get_meta( '_pizza_hub_role' ) );
    $data['allergens']       = function_exists( 'pizza_hub_get_product_allergens' ) ? pizza_hub_get_product_allergens( $object ) : array();
    $data['allergen_labels'] = function_exists( 'pizza_hub_get_product_allergen_labels' ) ? pizza_hub_get_product_allergen_labels( $object ) : array();

    // Métadonnées enrichies du Studio Carte Zéro-WooCommerce
    $studio_allergens = get_post_meta( $pid, '_ph_allergens', true );
    if ( is_array( $studio_allergens ) && ! empty( $studio_allergens ) && empty( $data['allergens'] ) ) {
        $data['allergens'] = array_values( $studio_allergens );
    }
    $opt_ids = get_post_meta( $pid, '_ph_option_group_ids', true );
    if ( is_array( $opt_ids ) && ! empty( $opt_ids ) && function_exists( 'pizza_hub_studio_get_option_groups' ) ) {
        $all_groups = pizza_hub_studio_get_option_groups();
        $by_id      = array();
        foreach ( $all_groups as $g ) {
            if ( ! empty( $g['id'] ) ) {
                $by_id[ $g['id'] ] = $g;
            }
        }
        $resolved = array();
        foreach ( $opt_ids as $oid ) {
            if ( isset( $by_id[ $oid ] ) ) {
                $resolved[] = $by_id[ $oid ];
            }
        }
        $data['ph_option_groups'] = $resolved;
    } else {
        $data['ph_option_groups'] = array();
    }
    $data['ph_kds_station'] = (string) ( get_post_meta( $pid, '_ph_kds_station', true ) ?: '' );
    $data['ph_prep_time']   = (string) ( get_post_meta( $pid, '_ph_prep_time', true ) ?: '' );
    $data['ph_kcal']        = (string) ( get_post_meta( $pid, '_ph_kcal', true ) ?: '' );
    $data['ph_tax_rate']    = (string) ( get_post_meta( $pid, '_ph_tax_rate', true ) ?: '10' );
    $data['ph_is_formula']            = ( '1' === (string) get_post_meta( $pid, '_ph_is_formula', true ) );
    $data['ph_formula_summary']       = (string) get_post_meta( $pid, '_ph_formula_summary', true );
    $data['ph_formula_regular_total'] = (string) get_post_meta( $pid, '_ph_formula_regular_total', true );
    $data['ph_bestseller']            = ( '1' === (string) get_post_meta( $pid, '_ph_bestseller', true ) );
    $data['ph_daily_special']         = ( '1' === (string) get_post_meta( $pid, '_ph_daily_special', true ) );
    $data['ph_no_photo']              = ( '1' === (string) get_post_meta( $pid, '_ph_no_photo', true ) );
    $data['ph_delivery_price']        = (string) get_post_meta( $pid, '_ph_delivery_price', true );
    $up_ids                           = get_post_meta( $pid, '_ph_upsell_ids', true );
    $data['ph_upsell_ids']            = is_array( $up_ids ) ? array_values( array_map( 'intval', $up_ids ) ) : array();
    $data['ph_translations']          = array(
        'en' => array(
            'name' => (string) get_post_meta( $pid, '_ph_name_en', true ),
            'desc' => (string) get_post_meta( $pid, '_ph_desc_en', true ),
        ),
        'es' => array(
            'name' => (string) get_post_meta( $pid, '_ph_name_es', true ),
            'desc' => (string) get_post_meta( $pid, '_ph_desc_es', true ),
        ),
    );
    $tags                   = get_post_meta( $pid, '_ph_tags', true );
    $data['ph_tags']        = is_array( $tags ) ? array_values( $tags ) : array();
    $channels               = get_post_meta( $pid, '_ph_channels', true );
    $data['ph_channels']    = ( is_array( $channels ) && ! empty( $channels ) ) ? array_values( $channels ) : array( 'web', 'kiosk', 'pos', 'tv' );

    $response->set_data( $data );
    return $response;
}

add_filter( 'woocommerce_rest_prepare_shop_order_object', 'pizza_hub_rest_prepare_order_skip_oven', 20, 3 );
function pizza_hub_rest_prepare_order_skip_oven( $response, $object, $request ) {
    $data = $response->get_data();
    if ( ! empty( $data['line_items'] ) && is_array( $data['line_items'] ) ) {
        foreach ( $data['line_items'] as &$item_data ) {
            $product_id             = absint( $item_data['product_id'] ?? 0 );
            $skip_oven              = ( $product_id > 0 && pizza_hub_is_skip_oven_product( $product_id ) ) || pizza_hub_item_has_skip_oven_flag( $item_data );
            $item_data['skip_oven'] = (bool) $skip_oven;
            if ( $skip_oven && ! empty( $item_data['meta_data'] ) ) {
                $item_data['meta_data'] = pizza_hub_strip_pizza_options_from_meta( $item_data['meta_data'] );
            }
        }
        unset( $item_data );
    }
    $response->set_data( $data );
    return $response;
}

add_filter( 'woocommerce_rest_pre_insert_shop_order_object', 'pizza_hub_rest_pre_insert_order_skip_oven', 20, 3 );
function pizza_hub_rest_pre_insert_order_skip_oven( $order, $request, $creating ) {
    if ( ! is_object( $order ) || ! method_exists( $order, 'get_items' ) ) {
        return $order;
    }

    foreach ( $order->get_items() as $item ) {
        $product_id = method_exists( $item, 'get_product_id' ) ? (int) $item->get_product_id() : 0;
        $skip_meta  = $item->get_meta( '_skip_oven', true );
        $skip_raw   = $item->get_meta( 'skip_oven', true );
        $skip_oven  = ( $product_id > 0 && pizza_hub_is_skip_oven_product( $product_id ) )
            || filter_var( $skip_meta, FILTER_VALIDATE_BOOLEAN )
            || filter_var( $skip_raw, FILTER_VALIDATE_BOOLEAN );

        if ( $skip_oven ) {
            $item->update_meta_data( '_skip_oven', '1' );
            foreach ( array( 'Format', 'Base', 'Taille', 'Pâte', 'format', 'base', 'taille', 'pâte', 'pate', 'crust' ) as $opt_key ) {
                $item->delete_meta_data( $opt_key );
            }
        }
    }

    if ( 'ready' === $order->get_meta( '_kds_stage', true ) && ! $order->get_meta( '_kds_ready_at', true ) ) {
        $order->update_meta_data( '_kds_ready_at', time() );
    }

    return $order;
}

add_action( 'woocommerce_before_order_object_save', 'pizza_hub_track_kds_ready_timestamp', 20, 1 );
function pizza_hub_track_kds_ready_timestamp( $order ) {
    if ( is_object( $order ) && method_exists( $order, 'get_meta' ) ) {
        if ( 'ready' === $order->get_meta( '_kds_stage', true ) && ! $order->get_meta( '_kds_ready_at', true ) ) {
            $order->update_meta_data( '_kds_ready_at', time() );
        }
    }
}

add_action( 'woocommerce_checkout_create_order_line_item', 'pizza_hub_checkout_create_order_line_item_skip_oven', 20, 4 );
function pizza_hub_checkout_create_order_line_item_skip_oven( $item, $cart_item_key, $values, $order ) {
    $product_id = method_exists( $item, 'get_product_id' ) ? (int) $item->get_product_id() : 0;
    if ( $product_id > 0 && pizza_hub_is_skip_oven_product( $product_id ) ) {
        $item->update_meta_data( '_skip_oven', '1' );
        foreach ( array( 'Format', 'Base', 'Taille', 'Pâte', 'format', 'base', 'taille', 'pâte', 'pate', 'crust' ) as $opt_key ) {
            $item->delete_meta_data( $opt_key );
        }
    }
}

add_filter( 'woocommerce_order_item_display_meta_key', 'pizza_hub_format_order_meta_key', 20, 3 );
function pizza_hub_format_order_meta_key( $display_key, $meta, $item ) {
    $map = array(
        'Menu'            => 'Formule / Menu',
        'Format'          => 'Format',
        'Pâte'            => 'Pâte',
        'Base'            => 'Base',
        'Cuisson'         => 'Cuisson',
        'Accompagnement'  => 'Accompagnement',
        'Boisson'         => 'Boisson',
        'Sauces incluses' => 'Sauces incluses',
        'Sauce incluse'   => 'Sauce incluse',
        'Parfum'          => 'Parfum / Nappage',
        'Chantilly'       => 'Chantilly',
        'Retraits'        => 'Sans',
        'Extras'          => 'Suppléments',
        'Note'            => 'Note cuisine',
        'Formule'         => 'Formule',
    );
    return $map[ $meta->key ] ?? $display_key;
}

add_shortcode( 'pizza_hub_tracker', 'pizza_hub_render_tracker_shortcode' );
function pizza_hub_render_tracker_shortcode( $atts ) {
    $hardware  = get_option( 'pizza_hub_hardware', array() );
    $node_url  = rtrim( $hardware['node_endpoint'] ?? '', '/' );
    $order_id  = isset( $_GET['order_id'] ) ? absint( $_GET['order_id'] ) : ( isset( $_GET['order'] ) ? absint( $_GET['order'] ) : 0 );
    $track_url = $node_url . '/track.html' . ( $order_id > 0 ? '?order=' . $order_id : '' );

    ob_start();
    ?>
    <div style="max-width: 760px; margin: 20px auto; background:#FFFFFF; border-radius:16px; box-shadow:0 8px 24px rgba(0,0,0,0.06); overflow:hidden;">
        <iframe src="<?php echo esc_url( $track_url ); ?>" style="width: 100%; height: 740px; border: 0; display:block;" allow="autoplay"></iframe>
    </div>
    <?php
    return ob_get_clean();
}

/**
 * Shortcode [pizza_hub_page_catalog mode="full|formules"] pour les pages /la-carte/ et /formules/.
 */
add_shortcode( 'pizza_hub_page_catalog', 'pizza_hub_render_page_catalog_shortcode' );
function pizza_hub_render_page_catalog_shortcode( $atts ) {
    $atts = shortcode_atts( array( 'mode' => 'full' ), $atts );
    $mode = sanitize_key( $atts['mode'] );

    $products = function_exists( 'wc_get_products' ) ? wc_get_products( array(
        'status'  => 'publish',
        'limit'   => -1,
        'orderby' => 'menu_order title',
        'order'   => 'ASC',
    ) ) : array();

    ob_start();
    ?>
    <div class="ph-subpage-catalog">
        <?php if ( 'formules' === $mode ) : ?>
            <div style="background:var(--ph-surface-alt);border:1px solid var(--ph-border);border-radius:var(--ph-radius);padding:24px;margin-bottom:28px;">
                <span style="display:inline-block;background:var(--brand-primary);color:#FFF;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;margin-bottom:8px;">Économisez jusqu'à -25 %</span>
                <h2 style="font-family:var(--brand-font);font-size:26px;margin:0 0 8px;">Composez votre Formule en 3 clics</h2>
                <p style="margin:0;color:var(--ph-muted);font-size:14.5px;">Choisissez un menu ci-dessous : notre configurateur guidé vous permet de sélectionner vos pizzas ou panuozzos, vos accompagnements, vos boissons et vos desserts avec remise immédiate.</p>
            </div>
            <div class="ph-product-grid" id="ph-product-grid">
                <?php
                foreach ( $products as $p ) {
                    if ( function_exists( 'ph_sf_product_filter_key' ) && 'menus-box' === ph_sf_product_filter_key( $p ) ) {
                        ph_sf_render_product_card( $p );
                    }
                }
                ?>
            </div>
        <?php else : ?>
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;margin-bottom:24px;">
                <div class="ph-filter-pills" id="ph-category-pills">
                    <button type="button" class="ph-pill-btn active" data-filter="all">Toute la Carte</button>
                    <?php
                    $cats = function_exists( 'ph_sf_get_catalog_categories' ) ? ph_sf_get_catalog_categories() : array();
                    foreach ( $cats as $cslug => $cinfo ) :
                        ?>
                        <button type="button" class="ph-pill-btn" data-filter="<?php echo esc_attr( $cslug ); ?>">
                            <?php echo esc_html( $cinfo['short'] ); ?>
                        </button>
                    <?php endforeach; ?>
                </div>
                <input type="search" class="js-ph-search-input" placeholder="Rechercher un plat ou ingrédient..." style="min-width:250px;padding:10px 14px;border-radius:var(--ph-radius);border:1px solid var(--ph-border);background:var(--ph-surface);color:var(--ph-text);font-size:13.5px;" />
            </div>
            <div class="ph-product-grid ph-filterable-grid" id="ph-product-grid">
                <?php
                foreach ( $products as $p ) {
                    if ( function_exists( 'ph_sf_render_product_card' ) ) {
                        ph_sf_render_product_card( $p );
                    }
                }
                ?>
            </div>
        <?php endif; ?>
    </div>
    <?php
    return ob_get_clean();
}


/**
 * Shortcode [pizza_hub_page_infos] pour la page /infos-acces/.
 */
add_shortcode( 'pizza_hub_page_infos', 'pizza_hub_render_page_infos_shortcode' );
function pizza_hub_render_page_infos_shortcode() {
    $branding = pizza_hub_get_branding();
    $map_q    = rawurlencode( $branding['address'] ?? '48 Avenue de la République, 93170 Bagnolet' );
    ob_start();
    ?>
    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:24px;margin-bottom:28px;">
        <div style="background:var(--ph-surface-alt);border:1px solid var(--ph-border);border-radius:var(--ph-radius);padding:24px;">
            <span style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--brand-primary);letter-spacing:0.06em;">ADRESSE &amp; RETRAIT</span>
            <h3 style="font-family:var(--brand-font);font-size:20px;margin:8px 0;"><?php echo esc_html( $branding['brand_name'] ); ?></h3>
            <p style="margin:0 0 12px;color:var(--ph-muted);"><?php echo esc_html( $branding['address'] ); ?></p>
            <p style="margin:0;font-size:13px;font-weight:700;">Click &amp; Collect rapide • Sur Place • À Emporter</p>
        </div>
        <div style="background:var(--ph-surface-alt);border:1px solid var(--ph-border);border-radius:var(--ph-radius);padding:24px;">
            <span style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--brand-primary);letter-spacing:0.06em;">HORAIRES D'OUVERTURE</span>
            <h3 style="font-family:var(--brand-font);font-size:20px;margin:8px 0;">Service Continu 7j/7</h3>
            <p style="margin:0 0 12px;color:var(--ph-muted);"><?php echo esc_html( $branding['hours'] ); ?></p>
            <p style="margin:0;font-size:13px;font-weight:700;">Préparation minute en 12 à 18 minutes</p>
        </div>
        <div style="background:var(--ph-surface-alt);border:1px solid var(--ph-border);border-radius:var(--ph-radius);padding:24px;">
            <span style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--brand-primary);letter-spacing:0.06em;">CONTACT DIRECT</span>
            <h3 style="font-family:var(--brand-font);font-size:20px;margin:8px 0;"><?php echo esc_html( $branding['phone'] ); ?></h3>
            <p style="margin:0 0 12px;color:var(--ph-muted);">Commande en ligne directe sans commission et suivi cuisson temps réel.</p>
            <a href="<?php echo esc_url( home_url( '/la-carte/' ) ); ?>" class="ph-cta-btn" style="padding:10px 18px;font-size:13px;">Commander en ligne</a>
        </div>
    </div>
    <div style="border-radius:var(--ph-radius);overflow:hidden;border:1px solid var(--ph-border);height:380px;">
        <iframe
            title="Plan d'accès du restaurant"
            width="100%"
            height="380"
            style="border:0;display:block;"
            loading="lazy"
            referrerpolicy="no-referrer-when-downgrade"
            src="https://maps.google.com/maps?q=<?php echo esc_attr( $map_q ); ?>&amp;t=&amp;z=15&amp;ie=UTF8&amp;iwloc=&amp;output=embed">
        </iframe>
    </div>
    <?php
    return ob_get_clean();
}

/**
 * AJAX & Shortcode [pizza_hub_page_contact] pour la page /contact/ (avec validation inline).
 */
add_action( 'wp_ajax_pizza_hub_submit_contact', 'pizza_hub_ajax_submit_contact' );
add_action( 'wp_ajax_nopriv_pizza_hub_submit_contact', 'pizza_hub_ajax_submit_contact' );
function pizza_hub_ajax_submit_contact() {
    check_ajax_referer( 'ph_contact_form', 'nonce' );

    $ip_raw   = sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ?? 'unknown' ) );
    $rl_key   = 'ph_contact_rl_' . md5( $ip_raw );
    $rl_count = (int) get_transient( $rl_key );
    if ( $rl_count >= 5 ) {
        wp_send_json_error( array( 'message' => 'Trop de demandes envoyées. Merci de réessayer dans 15 minutes.' ), 429 );
    }
    set_transient( $rl_key, $rl_count + 1, 15 * MINUTE_IN_SECONDS );

    $name    = sanitize_text_field( wp_unslash( $_POST['name'] ?? '' ) );
    $email   = sanitize_email( wp_unslash( $_POST['email'] ?? '' ) );
    $phone   = sanitize_text_field( wp_unslash( $_POST['phone'] ?? '' ) );
    $subject = sanitize_text_field( wp_unslash( $_POST['subject'] ?? 'Demande client' ) );
    $message = sanitize_textarea_field( wp_unslash( $_POST['message'] ?? '' ) );

    if ( empty( $name ) || empty( $email ) || ! is_email( $email ) || empty( $message ) ) {
        wp_send_json_error( array( 'message' => 'Merci de renseigner votre nom, une adresse email valide et votre message.' ), 400 );
    }

    $leads   = get_option( 'pizza_hub_contact_leads', array() );
    $leads[] = array(
        'date'    => current_time( 'mysql' ),
        'name'    => $name,
        'email'   => $email,
        'phone'   => $phone,
        'subject' => $subject,
        'message' => $message,
    );
    update_option( 'pizza_hub_contact_leads', array_slice( $leads, -100 ) );

    wp_send_json_success( array( 'message' => 'Votre demande a bien été transmise à notre équipe. Nous vous répondrons sous 24h.' ) );
}

add_shortcode( 'pizza_hub_page_contact', 'pizza_hub_render_page_contact_shortcode' );
function pizza_hub_render_page_contact_shortcode() {
    $branding = pizza_hub_get_branding();
    ob_start();
    ?>
    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));gap:32px;align-items:start;">
        <div>
            <h2 style="font-family:var(--brand-font);font-size:26px;margin:0 0 12px;">Une question, un événement ou une privatisation ?</h2>
            <p style="color:var(--ph-muted);line-height:1.65;margin:0 0 20px;">
                Buffet entreprise, anniversaire, commande groupe ou question sur notre carte : écrivez-nous directement via ce formulaire.
            </p>
            <div style="background:var(--ph-surface-alt);border:1px solid var(--ph-border);border-radius:var(--ph-radius);padding:20px;display:flex;flex-direction:column;gap:12px;">
                <div><strong>Adresse :</strong> <?php echo esc_html( $branding['address'] ); ?></div>
                <div><strong>Téléphone :</strong> <?php echo esc_html( $branding['phone'] ); ?></div>
                <div><strong>Horaires :</strong> <?php echo esc_html( $branding['hours'] ); ?></div>
            </div>
        </div>

        <form id="ph-contact-form" style="background:var(--ph-surface-alt);border:1px solid var(--ph-border);border-radius:var(--ph-radius);padding:26px;" novalidate>
            <div id="ph-contact-feedback" style="display:none;padding:12px 14px;border-radius:10px;font-weight:700;font-size:13px;margin-bottom:16px;"></div>

            <div style="margin-bottom:14px;">
                <label style="display:block;font-size:12px;font-weight:800;text-transform:uppercase;margin-bottom:6px;">Votre Nom / Entreprise *</label>
                <input type="text" id="ph-c-name" required placeholder="Ex : Karim B." style="width:100%;padding:11px 14px;border-radius:10px;border:1px solid var(--ph-border);background:var(--ph-surface);color:var(--ph-text);" />
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
                <div>
                    <label style="display:block;font-size:12px;font-weight:800;text-transform:uppercase;margin-bottom:6px;">Email *</label>
                    <input type="email" id="ph-c-email" required placeholder="vous@email.fr" style="width:100%;padding:11px 14px;border-radius:10px;border:1px solid var(--ph-border);background:var(--ph-surface);color:var(--ph-text);" />
                </div>
                <div>
                    <label style="display:block;font-size:12px;font-weight:800;text-transform:uppercase;margin-bottom:6px;">Téléphone</label>
                    <input type="tel" id="ph-c-phone" placeholder="06 12 34 56 78" style="width:100%;padding:11px 14px;border-radius:10px;border:1px solid var(--ph-border);background:var(--ph-surface);color:var(--ph-text);" />
                </div>
            </div>

            <div style="margin-bottom:14px;">
                <label style="display:block;font-size:12px;font-weight:800;text-transform:uppercase;margin-bottom:6px;">Objet de la demande</label>
                <select id="ph-c-subject" style="width:100%;padding:11px 14px;border-radius:10px;border:1px solid var(--ph-border);background:var(--ph-surface);color:var(--ph-text);">
                    <option value="Devis Privatisation / Événement">Devis Privatisation / Événement / Groupe</option>
                    <option value="Question sur une commande">Question sur une commande</option>
                    <option value="Partenariat / Recrutement">Partenariat / Recrutement</option>
                    <option value="Autre">Autre demande</option>
                </select>
            </div>

            <div style="margin-bottom:18px;">
                <label style="display:block;font-size:12px;font-weight:800;text-transform:uppercase;margin-bottom:6px;">Votre message *</label>
                <textarea id="ph-c-message" rows="4" required placeholder="Indiquez la date souhaitée, le nombre de convives ou votre question..." style="width:100%;padding:11px 14px;border-radius:10px;border:1px solid var(--ph-border);background:var(--ph-surface);color:var(--ph-text);"></textarea>
            </div>

            <button type="submit" id="ph-c-submit" class="ph-cta-btn" style="width:100%;padding:14px;">
                Envoyer ma demande
            </button>
        </form>
    </div>
    <script>
    (function() {
        const form = document.getElementById('ph-contact-form');
        const fb = document.getElementById('ph-contact-feedback');
        if (!form || !fb) return;
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = document.getElementById('ph-c-name').value.trim();
            const email = document.getElementById('ph-c-email').value.trim();
            const phone = document.getElementById('ph-c-phone').value.trim();
            const subject = document.getElementById('ph-c-subject').value;
            const message = document.getElementById('ph-c-message').value.trim();

            if (!name || !email || !message) {
                fb.style.display = 'block';
                fb.style.background = '#FEF2F2';
                fb.style.color = '#991B1B';
                fb.style.border = '1px solid #FECACA';
                fb.textContent = 'Merci de remplir tous les champs obligatoires (*).';
                return;
            }
            const btn = document.getElementById('ph-c-submit');
            btn.disabled = true;
            btn.textContent = 'Envoi en cours...';
            try {
                const res = await fetch('<?php echo esc_url( admin_url( 'admin-ajax.php' ) ); ?>', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({ action: 'pizza_hub_submit_contact', nonce: '<?php echo esc_js( wp_create_nonce( 'ph_contact_form' ) ); ?>', name, email, phone, subject, message })
                });
                const json = await res.json();
                if (!res.ok || !json.success) throw new Error(json.data?.message || 'Erreur lors de l\'envoi');
                fb.style.display = 'block';
                fb.style.background = '#ECFDF5';
                fb.style.color = '#065F46';
                fb.style.border = '1px solid #A7F3D0';
                fb.textContent = json.data.message;
                form.reset();
            } catch (err) {
                fb.style.display = 'block';
                fb.style.background = '#FEF2F2';
                fb.style.color = '#991B1B';
                fb.style.border = '1px solid #FECACA';
                fb.textContent = err.message;
            } finally {
                btn.disabled = false;
                btn.textContent = 'Envoyer ma demande';
            }
        });
    })();
    </script>
    <?php
    return ob_get_clean();
}

/**
 * Shortcode [pizza_hub_page_faq] pour la page /faq-allergenes/.
 */
add_shortcode( 'pizza_hub_page_faq', 'pizza_hub_render_page_faq_shortcode' );
function pizza_hub_render_page_faq_shortcode() {
    $faqs = array(
        array(
            'q' => 'Comment sont préparées vos pâtes et recettes ?',
            'a' => 'Toutes nos pâtes sont pétries chaque jour dans notre atelier et maturées 48 heures à froid pour une légèreté maximale, puis garnies minute à la commande avec des produits frais sélectionnés.',
        ),
        array(
            'q' => 'Quel est le délai de préparation en Click & Collect ?',
            'a' => 'Dès validation de votre commande sur le site, votre ticket s\'affiche en temps réel sur l\'écran de notre cuisine (KDS). Le temps moyen de préparation et cuisson à 450°C est de 12 à 18 minutes. Vous pouvez suivre chaque étape (Garniture, Four, Prêt) sur la page Suivi Commande.',
        ),
        array(
            'q' => 'Puis-je retirer un ingrédient ou personnaliser ma pizza ?',
            'a' => 'Bien sûr ! En cliquant sur n\'importe quelle pizza ou panuozzo, notre configurateur vous permet de choisir le format (30cm, 36cm, 42cm), la pâte (Napolitaine, Fine, Bord Farci Fromage), la sauce de base, des retraits gratuits (« SANS oignons, SANS olives... ») et des suppléments gourmands.',
        ),
        array(
            'q' => 'Quels sont les allergènes présents dans vos recettes ?',
            'a' => 'Nos pâtes à pizza et panuozzos contiennent du gluten (blé). Nos fromages et sauces blanches contiennent du lactose. Certaines recettes signatures (Pistache, Pesto, Nutella) contiennent des fruits à coque. N\'hésitez pas à préciser toute allergie dans le champ « Note cuisine » de votre panier.',
        ),
        array(
            'q' => 'Quels moyens de paiement acceptez-vous ?',
            'a' => 'Vous pouvez régler en ligne par Carte Bancaire ou choisir le règlement au comptoir lors du retrait (Carte Bancaire, Sans Contact, Espèces et Titres-Restaurant).',
        ),
    );
    ob_start();
    ?>
    <div style="display:flex;flex-direction:column;gap:14px;margin-bottom:32px;">
        <?php foreach ( $faqs as $idx => $item ) : ?>
            <details <?php echo 0 === $idx ? 'open' : ''; ?> style="background:var(--ph-surface-alt);border:1px solid var(--ph-border);border-radius:var(--ph-radius);padding:18px 22px;">
                <summary style="font-family:var(--brand-font);font-size:17px;font-weight:800;cursor:pointer;color:var(--ph-text);">
                    <?php echo esc_html( $item['q'] ); ?>
                </summary>
                <p style="margin:12px 0 0;color:var(--ph-muted);line-height:1.65;font-size:14.5px;">
                    <?php echo esc_html( $item['a'] ); ?>
                </p>
            </details>
        <?php endforeach; ?>
    </div>

    <?php if ( function_exists( 'pizza_hub_get_14_allergens' ) && function_exists( 'wc_get_products' ) ) :
        $ref_all   = pizza_hub_get_14_allergens();
        $all_prods = wc_get_products( array( 'status' => 'publish', 'limit' => -1, 'orderby' => 'menu_order title', 'order' => 'ASC' ) );
    ?>
    <section style="background:var(--ph-surface);border:1px solid var(--ph-border);border-radius:var(--ph-radius);padding:24px;">
        <span style="display:inline-block;background:var(--brand-primary);color:#FFF;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;margin-bottom:10px;">Conformité INCO — Règlement UE 1169/2011</span>
        <h2 style="font-family:var(--brand-font);font-size:24px;margin:0 0 8px;">Tableau Officiel des 14 Allergènes par Produit</h2>
        <p style="margin:0 0 18px;color:var(--ph-muted);font-size:13.5px;">Retrouvez ci-dessous la liste exhaustive des allergènes majeurs déclarés sur l'ensemble de notre carte.</p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:18px;">
            <?php foreach ( $ref_all as $k => $info ) : ?>
                <span style="background:var(--ph-surface-alt);border:1px solid var(--ph-border);border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700;">
                    <?php echo esc_html( $info['icon'] . ' ' . $info['label'] ); ?>
                </span>
            <?php endforeach; ?>
        </div>
        <div style="overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead>
                    <tr style="border-bottom:2px solid var(--ph-border);text-align:left;">
                        <th style="padding:10px 8px;">Produit</th>
                        <th style="padding:10px 8px;">Allergènes déclarés</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ( $all_prods as $prod ) :
                        $al_keys = pizza_hub_get_product_allergens( $prod );
                    ?>
                    <tr style="border-bottom:1px solid var(--ph-border);">
                        <td style="padding:10px 8px;font-weight:700;"><?php echo esc_html( html_entity_decode( $prod->get_name(), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ); ?></td>
                        <td style="padding:10px 8px;">
                            <?php if ( empty( $al_keys ) ) : ?>
                                <span style="color:#16A34A;font-weight:700;font-size:12px;">Aucun des 14 allergènes majeurs</span>
                            <?php else : ?>
                                <div style="display:flex;flex-wrap:wrap;gap:5px;">
                                    <?php foreach ( $al_keys as $ak ) : if ( ! isset( $ref_all[ $ak ] ) ) continue; ?>
                                        <span style="background:rgba(214,40,40,0.09);color:#B91C1C;border:1px solid rgba(214,40,40,0.22);border-radius:6px;padding:2px 8px;font-size:11.5px;font-weight:700;">
                                            <?php echo esc_html( $ref_all[ $ak ]['icon'] . ' ' . $ref_all[ $ak ]['short'] ); ?>
                                        </span>
                                    <?php endforeach; ?>
                                </div>
                            <?php endif; ?>
                        </td>
                    </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        </div>
    </section>
    <?php endif; ?>
    <?php
    return ob_get_clean();
}

/**
 * Shortcode [pizza_hub_page_blog] pour la page /actualites/.
 */
add_shortcode( 'pizza_hub_page_blog', 'pizza_hub_render_page_blog_shortcode' );
function pizza_hub_render_page_blog_shortcode() {
    $posts = get_posts( array(
        'post_type'   => 'post',
        'post_status' => 'publish',
        'numberposts' => 12,
    ) );
    ob_start();
    ?>
    <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(310px, 1fr));gap:24px;">
        <?php if ( empty( $posts ) ) : ?>
            <p>Aucun article publié pour le moment.</p>
        <?php else : ?>
            <?php foreach ( $posts as $p ) :
                $link = get_permalink( $p->ID );
                $date = get_the_date( 'd/m/Y', $p->ID );
                $exc  = has_excerpt( $p->ID ) ? $p->post_excerpt : wp_trim_words( wp_strip_all_tags( $p->post_content ), 24 );
                ?>
                <article style="background:var(--ph-surface-alt);border:1px solid var(--ph-border);border-radius:var(--ph-radius);padding:24px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;">
                    <div>
                        <span style="font-size:11px;font-weight:800;color:var(--brand-primary);text-transform:uppercase;letter-spacing:0.06em;">JOURNAL DU CHEF &bull; <?php echo esc_html( $date ); ?></span>
                        <h3 style="font-family:var(--brand-font);font-size:21px;margin:8px 0 10px;line-height:1.25;">
                            <a href="<?php echo esc_url( $link ); ?>"><?php echo esc_html( get_the_title( $p->ID ) ); ?></a>
                        </h3>
                        <p style="margin:0;color:var(--ph-muted);font-size:14px;line-height:1.6;"><?php echo esc_html( $exc ); ?></p>
                    </div>
                    <div>
                        <a href="<?php echo esc_url( $link ); ?>" class="ph-cta-btn" style="padding:9px 16px;font-size:13px;">Lire l'article</a>
                    </div>
                </article>
            <?php endforeach; ?>
        <?php endif; ?>
    </div>
    <?php
    return ob_get_clean();
}

/**
 * Exporte l'intégralité du catalogue WooCommerce (simple + variable, limit => -1)
 * avec variations, attributs, options/suppléments, allergènes et images.
 */
function pizza_hub_export_full_catalog_payload() {
    if ( ! function_exists( 'wc_get_products' ) ) {
        return array( 'categories' => array(), 'products' => array() );
    }

    $cats_out = array();
    $terms    = get_terms( array( 'taxonomy' => 'product_cat', 'hide_empty' => false ) );
    if ( ! is_wp_error( $terms ) && is_array( $terms ) ) {
        foreach ( $terms as $t ) {
            if ( in_array( $t->slug, array( 'uncategorized', 'non-classe' ), true ) ) {
                continue;
            }
            $thumb_id = (int) get_term_meta( $t->term_id, 'thumbnail_id', true );
            $cats_out[] = array(
                'id'    => (int) $t->term_id,
                'name'  => html_entity_decode( $t->name, ENT_QUOTES, 'UTF-8' ),
                'slug'  => $t->slug,
                'order' => (int) get_term_meta( $t->term_id, 'order', true ),
                'image' => $thumb_id > 0 ? (string) wp_get_attachment_image_url( $thumb_id, 'medium' ) : '',
            );
        }
        usort( $cats_out, function ( $a, $b ) {
            return ( $a['order'] === $b['order'] ) ? strcmp( $a['name'], $b['name'] ) : ( $a['order'] <=> $b['order'] );
        } );
    }

    $wc_products = wc_get_products( array(
        'status'  => 'publish',
        'limit'   => -1,
        'type'    => array( 'simple', 'variable' ),
        'orderby' => 'menu_order title',
        'order'   => 'ASC',
    ) );

    $prods_out = array();
    foreach ( $wc_products as $p ) {
        $pid   = $p->get_id();
        $type  = $p->get_type();
        $price = $p->get_price();
        if ( '' === $price || null === $price ) {
            $price = $p->get_regular_price();
        }
        $price_str = is_numeric( $price ) ? number_format( (float) $price, 2, '.', '' ) : '0.00';

        $p_cats = array();
        foreach ( $p->get_category_ids() as $cid ) {
            $term = get_term( $cid, 'product_cat' );
            if ( $term && ! is_wp_error( $term ) && ! in_array( $term->slug, array( 'uncategorized', 'non-classe' ), true ) ) {
                $p_cats[] = array(
                    'id'   => (int) $term->term_id,
                    'name' => html_entity_decode( $term->name, ENT_QUOTES, 'UTF-8' ),
                    'slug' => $term->slug,
                );
            }
        }

        $img_id  = (int) $p->get_image_id();
        $img_url = $img_id > 0 ? (string) wp_get_attachment_image_url( $img_id, 'large' ) : '';
        $images  = '' !== $img_url ? array( array( 'src' => $img_url ) ) : array();

        $allergens       = function_exists( 'pizza_hub_get_product_allergens' ) ? pizza_hub_get_product_allergens( $pid ) : array();
        $allergen_labels = function_exists( 'pizza_hub_get_product_allergen_labels' ) ? pizza_hub_get_product_allergen_labels( $pid ) : array();
        $options         = get_post_meta( $pid, '_pizza_hub_options', true );
        $var_type        = (string) get_post_meta( $pid, '_pizza_hub_variation_type', true );
        $savings_label   = (string) get_post_meta( $pid, '_pizza_hub_savings_label', true );
        $savings_amount  = (float) get_post_meta( $pid, '_pizza_hub_savings_amount', true );

        // Attributs WooCommerce
        $attrs_out = array();
        foreach ( $p->get_attributes() as $attr ) {
            if ( ! is_object( $attr ) ) {
                continue;
            }
            $a_name    = wc_attribute_label( $attr->get_name() );
            $a_options = $attr->is_taxonomy() ? wc_get_product_terms( $pid, $attr->get_name(), array( 'fields' => 'names' ) ) : $attr->get_options();
            $attrs_out[] = array(
                'name'      => $a_name,
                'slug'      => $attr->get_name(),
                'variation' => (bool) $attr->get_variation(),
                'options'   => array_values( array_map( 'strval', (array) $a_options ) ),
            );
        }

        // Variations WooCommerce (pour les produits variables)
        $variations_out = array();
        if ( 'variable' === $type && method_exists( $p, 'get_available_variations' ) ) {
            $raw_vars = $p->get_available_variations();
            foreach ( $raw_vars as $rv ) {
                $vid = (int) ( $rv['variation_id'] ?? 0 );
                if ( $vid <= 0 ) {
                    continue;
                }
                $v_obj   = wc_get_product( $vid );
                $v_price = $v_obj ? $v_obj->get_price() : ( $rv['display_price'] ?? $price_str );
                $v_attrs = array();
                if ( is_array( $rv['attributes'] ?? null ) ) {
                    foreach ( $rv['attributes'] as $ak => $av ) {
                        $clean_k = str_replace( 'attribute_', '', (string) $ak );
                        $v_attrs[ wc_attribute_label( $clean_k ) ] = (string) $av;
                    }
                }
                $variations_out[] = array(
                    'id'            => $vid,
                    'sku'           => $v_obj ? (string) $v_obj->get_sku() : '',
                    'price'         => is_numeric( $v_price ) ? number_format( (float) $v_price, 2, '.', '' ) : $price_str,
                    'regular_price' => $v_obj && is_numeric( $v_obj->get_regular_price() ) ? number_format( (float) $v_obj->get_regular_price(), 2, '.', '' ) : $price_str,
                    'stock_status'  => $v_obj ? (string) $v_obj->get_stock_status() : 'instock',
                    'attributes'    => $v_attrs,
                );
            }
        }

        $prods_out[] = array(
            'id'                => (int) $pid,
            'name'              => html_entity_decode( $p->get_name(), ENT_QUOTES, 'UTF-8' ),
            'slug'              => $p->get_slug(),
            'sku'               => (string) $p->get_sku(),
            'type'              => $type,
            'price'             => $price_str,
            'regular_price'     => is_numeric( $p->get_regular_price() ) ? number_format( (float) $p->get_regular_price(), 2, '.', '' ) : $price_str,
            'short_description' => wp_strip_all_tags( html_entity_decode( $p->get_short_description(), ENT_QUOTES, 'UTF-8' ) ),
            'description'       => wp_strip_all_tags( html_entity_decode( $p->get_description(), ENT_QUOTES, 'UTF-8' ) ),
            'stock_status'      => (string) $p->get_stock_status(),
            'featured'          => (bool) $p->is_featured(),
            'categories'        => $p_cats,
            'images'            => $images,
            'allergens'         => is_array( $allergens ) ? array_values( $allergens ) : array(),
            'allergen_labels'   => is_array( $allergen_labels ) ? array_values( $allergen_labels ) : array(),
            'variation_type'    => $var_type ?: ( ! empty( $variations_out ) ? 'variable' : 'simple' ),
            'has_variations'    => ( ! empty( $variations_out ) || ( is_array( $options ) && ! empty( $options ) ) ),
            'savings_label'     => $savings_label,
            'savings_amount'    => $savings_amount,
            'options'           => is_array( $options ) ? $options : null,
            'attributes'        => $attrs_out,
            'variations'        => $variations_out,
        );
    }

    return array(
        'categories' => $cats_out,
        'products'   => $prods_out,
    );
}

/**
 * Synchronise 100 % du catalogue WooCommerce (produits, variations, options) vers server.kds2.js.
 */
function pizza_hub_sync_catalog_to_node() {
    $hardware    = get_option( 'pizza_hub_hardware', array() );
    $node_url    = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
    $license_key = sanitize_text_field( $hardware['license_key'] ?? '' );

    if ( '' === $node_url ) {
        return array( 'ok' => false, 'count' => 0, 'error' => 'node_endpoint_empty' );
    }

    $payload = pizza_hub_export_full_catalog_payload();
    $count   = count( $payload['products'] );
    $target  = $node_url . '/api/catalog/sync?tenant=' . rawurlencode( $tenant_id );

    $res = wp_remote_post( $target, array(
        'body'      => wp_json_encode( $payload ),
        'headers'   => array(
            'Content-Type'  => 'application/json',
            'x-license-key' => $license_key,
            'x-tenant-id'   => $tenant_id,
        ),
        'timeout'   => 20,
        'sslverify' => ( function_exists( 'pizza_hub_ssl_verify' ) ? pizza_hub_ssl_verify() : true ),
    ) );

    if ( is_wp_error( $res ) ) {
        return array( 'ok' => false, 'count' => $count, 'error' => $res->get_error_message() );
    }
    $code = (int) wp_remote_retrieve_response_code( $res );
    return array( 'ok' => ( $code >= 200 && $code < 300 ), 'count' => $count, 'status' => $code );
}

add_action( 'woocommerce_update_product', 'pizza_hub_schedule_catalog_sync_on_save', 30 );
add_action( 'woocommerce_new_product', 'pizza_hub_schedule_catalog_sync_on_save', 30 );
function pizza_hub_schedule_catalog_sync_on_save() {
    if ( defined( 'PIZZA_HUB_BULK_SEEDING' ) && PIZZA_HUB_BULK_SEEDING ) {
        return;
    }
    if ( ! get_transient( 'ph_catalog_sync_debounce' ) ) {
        set_transient( 'ph_catalog_sync_debounce', 1, 5 );
        pizza_hub_sync_catalog_to_node();
    }
}
