<?php
/**
 * Pizza Hub OS v10.7 — Durcissement Sécurité WordPress (Chantier S5).
 * - Désactive l'éditeur de fichiers admin (DISALLOW_FILE_EDIT)
 * - Désactive XML-RPC et supprime l'en-tête X-Pingback
 * - Bloque l'énumération des utilisateurs (/wp-json/wp/v2/users et ?author=N)
 * - Fournit pizza_hub_ssl_verify() (TLS vérifié par défaut sur tout endpoint HTTPS public)
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

if ( ! defined( 'DISALLOW_FILE_EDIT' ) ) {
    define( 'DISALLOW_FILE_EDIT', true );
}

// 1. Désactiver XML-RPC & X-Pingback (bloquer aussi system.listMethods / system.multicall)
if ( defined( 'XMLRPC_REQUEST' ) && XMLRPC_REQUEST ) {
    status_header( 403 );
    header( 'Content-Type: text/plain; charset=utf-8' );
    exit( 'XML-RPC is disabled.' );
}
add_filter( 'xmlrpc_enabled', '__return_false', 999 );
add_filter( 'xmlrpc_methods', '__return_empty_array', 999 );
add_filter( 'wp_headers', function( $headers ) {
    if ( is_array( $headers ) ) {
        unset( $headers['X-Pingback'], $headers['x-pingback'] );
    }
    return $headers;
}, 99 );

// 2. Bloquer l'énumération anonyme des comptes WordPress via REST API
add_filter( 'rest_endpoints', function( $endpoints ) {
    if ( current_user_can( 'list_users' ) ) {
        return $endpoints;
    }
    if ( isset( $endpoints['/wp/v2/users'] ) ) {
        unset( $endpoints['/wp/v2/users'] );
    }
    if ( isset( $endpoints['/wp/v2/users/(?P<id>[\d]+)'] ) ) {
        unset( $endpoints['/wp/v2/users/(?P<id>[\d]+)'] );
    }
    return $endpoints;
} );

// 3. Bloquer l'énumération par ?author=N sur le site public
add_action( 'template_redirect', function() {
    if ( is_admin() ) {
        return;
    }
    if ( is_author() || isset( $_GET['author'] ) ) {
        wp_safe_redirect( home_url( '/' ), 301 );
        exit;
    }
} );

/**
 * Vérification TLS stricte pour les appels HTTP sortants vers le serveur temps réel.
 * Retourne false uniquement pour un endpoint local/réseau privé ou HTTP en dev.
 */
function pizza_hub_ssl_verify() {
    $hw       = get_option( 'pizza_hub_hardware', array() );
    $endpoint = trim( (string) ( $hw['node_endpoint'] ?? '' ) );
    if ( '' === $endpoint ) {
        return (bool) apply_filters( 'pizza_hub_ssl_verify', true );
    }
    $parsed = wp_parse_url( $endpoint );
    $scheme = strtolower( (string) ( $parsed['scheme'] ?? 'https' ) );
    $host   = strtolower( (string) ( $parsed['host'] ?? '' ) );
    if ( 'http' === $scheme ) {
        return false;
    }
    if (
        'localhost' === $host
        || 0 === strpos( $host, '127.' )
        || 0 === strpos( $host, '10.' )
        || 0 === strpos( $host, '192.168.' )
        || preg_match( '/^172\.(1[6-9]|2\d|3[0-1])\./', $host )
    ) {
        return false;
    }
    return (bool) apply_filters( 'pizza_hub_ssl_verify', true );
}
