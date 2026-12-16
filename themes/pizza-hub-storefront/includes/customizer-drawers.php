<?php
/**
 * Moteur Métier Unifié v4.0 (Wizard McDo / BK / Bistrot + Panier Intelligent + Upsell + Animations GPU 60fps).
 * Partagé automatiquement par les 4 thèmes (`flagship-urban`, `trattoria-editorial`, `dark-atelier`, `express-app`).
 * Toute la logique JS vit dans `assets/js/pizza-hub-order-engine.js`.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

$branding  = ph_sf_get_branding();
$mod_cfg   = function_exists( 'pizza_hub_get_modular_config' ) ? pizza_hub_get_modular_config() : array();
$mod_flags = isset( $mod_cfg['modules'] ) && is_array( $mod_cfg['modules'] ) ? $mod_cfg['modules'] : array();
$ajax_url  = admin_url( 'admin-ajax.php', 'relative' );
$track_url = ph_sf_url( '/suivi-commande/' );
$faq_url   = ph_sf_url( '/faq-allergenes/' );
$stock_url = rest_url( 'pizza-hub-sf/v1/stock' );
$hardware  = get_option( 'pizza_hub_hardware', array() );
$stripe    = get_option( 'pizza_hub_stripe', array() );
$service   = get_option( 'pizza_hub_service', array() );
$node_url  = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
$tenant_id = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
$stripe_pk = (string) ( $stripe['publishable_key'] ?? '' );
$stripe_ok = ! empty( $stripe_pk ) && ! empty( $stripe['has_secret'] );

if ( function_exists( 'wc_get_products' ) ) :
    $all_wc_prods = wc_get_products( array(
        'status'  => 'publish',
        'limit'   => -1,
        'orderby' => 'menu_order title',
        'order'   => 'ASC',
    ) );
    $js_catalog = array_map( 'ph_sf_serialize_product', $all_wc_prods );
    ?>
    <script>
    window.PH_STOREFRONT_CATALOG = <?php echo wp_json_encode( $js_catalog ); ?>;
    window.PH_ENGINE_CONFIG = {
        mode: 'storefront',
        ajaxUrl: <?php echo wp_json_encode( $ajax_url ); ?>,
        ajaxNonce: <?php echo wp_json_encode( wp_create_nonce( 'ph_storefront_order' ) ); ?>,
        trackUrl: <?php echo wp_json_encode( $track_url ); ?>,
        faqUrl: <?php echo wp_json_encode( $faq_url ); ?>,
        stockUrl: <?php echo wp_json_encode( $stock_url ); ?>,
        nodeUrl: <?php echo wp_json_encode( $node_url ); ?>,
        tenantId: <?php echo wp_json_encode( $tenant_id ); ?>,
        stripePublishableKey: <?php echo wp_json_encode( $stripe_ok ? $stripe_pk : '' ); ?>,
        stripeEnabled: <?php echo $stripe_ok ? 'true' : 'false'; ?>,
        prepTimeMinutes: <?php echo (int) ( $service['prep_time_minutes'] ?? 20 ); ?>,
        ordersPaused: <?php echo ! empty( $service['orders_paused'] ) ? 'true' : 'false'; ?>,
        pauseMessage: <?php echo wp_json_encode( (string) ( $service['pause_message'] ?? 'Forte affluence en cuisine — reprise des commandes dans quelques minutes.' ) ); ?>,
        cartKey: 'pizza_hub_sf_cart_v4',
        brandName: <?php echo wp_json_encode( $branding['brand_name'] ?? 'Napoli Crust' ); ?>
    };
    </script>
<?php endif; ?>

<style id="ph-order-engine-css">
/* ===================================================================
   WIZARD CONFIGURATEUR, PANIER INTELLIGENT & MICRO-ANIMATIONS GPU 60FPS
   =================================================================== */
.ph-drawer-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.38);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    z-index: 220;
    display: flex;
    justify-content: flex-end;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.ph-drawer-backdrop.open {
    opacity: 1;
    pointer-events: auto;
}
.ph-drawer {
    width: 100%;
    max-width: 500px;
    height: 100%;
    background: var(--ph-surface, #FFFFFF);
    color: var(--ph-text, #0F172A);
    display: flex;
    flex-direction: column;
    border-left: 1px solid rgba(15, 23, 42, 0.08);
    box-shadow: -20px 0 48px rgba(15, 23, 42, 0.14);
    transform: translate3d(100%, 0, 0);
    transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
    will-change: transform;
}
.ph-drawer-backdrop.open .ph-drawer {
    transform: translate3d(0, 0, 0);
}
.ph-drawer-wide {
    max-width: 560px;
}
.ph-drawer-head {
    padding: 18px 22px;
    border-bottom: 1px solid rgba(15, 23, 42, 0.07);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    background: var(--ph-surface, #FFFFFF);
}
.ph-drawer-close-btn {
    background: #F1F5F9;
    border: 1px solid rgba(15, 23, 42, 0.07);
    border-radius: 999px;
    width: 36px;
    height: 36px;
    cursor: pointer;
    font-weight: 700;
    font-size: 20px;
    line-height: 1;
    color: var(--ph-text, #0F172A);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.14s ease, background 0.14s ease;
}
.ph-drawer-close-btn:hover {
    background: #E2E8F0;
}
.ph-drawer-close-btn:active {
    transform: scale(0.95);
}
.ph-drawer-body {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 18px 22px 24px;
    scroll-behavior: smooth;
}
.ph-drawer-foot {
    padding: 16px 22px 18px;
    border-top: 1px solid rgba(15, 23, 42, 0.07);
    background: var(--ph-surface, #FFFFFF);
    box-shadow: 0 -6px 20px rgba(15, 23, 42, 0.03);
}

/* Barre de progression Wizard */
.ph-wiz-progress-wrap {
    padding: 10px 22px 12px;
    background: var(--ph-surface-alt, #F8FAFC);
    border-bottom: 1px solid var(--ph-border, #E2E8F0);
}
.ph-wiz-steps-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    margin-bottom: 8px;
}
.ph-wiz-step-chip {
    flex: 1;
    font-size: 11px;
    font-weight: 800;
    text-align: center;
    padding: 5px 6px;
    border-radius: 8px;
    color: var(--ph-muted, #64748B);
    background: transparent;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: all 0.2s ease;
}
.ph-wiz-step-chip.is-active {
    background: var(--brand-primary, #D62828);
    color: #FFFFFF;
}
.ph-wiz-step-chip.is-done {
    background: rgba(22, 163, 74, 0.14);
    color: #15803D;
}
.ph-wiz-track {
    height: 4px;
    border-radius: 999px;
    background: var(--ph-border, #E2E8F0);
    overflow: hidden;
}
.ph-wiz-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--brand-primary, #D62828);
    transition: width 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

/* Slide horizontal entre étapes */
@keyframes ph-slide-in-right {
    from { opacity: 0; transform: translate3d(26px, 0, 0); }
    to   { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes ph-slide-in-left {
    from { opacity: 0; transform: translate3d(-26px, 0, 0); }
    to   { opacity: 1; transform: translate3d(0, 0, 0); }
}
.ph-wiz-pane-next { animation: ph-slide-in-right 0.28s cubic-bezier(0.16, 1, 0.3, 1) both; }
.ph-wiz-pane-prev { animation: ph-slide-in-left 0.28s cubic-bezier(0.16, 1, 0.3, 1) both; }

/* Cartes Seul vs En Menu (façon McDo / Burger King) */
.ph-mode-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 16px;
}
@media (max-width: 460px) {
    .ph-mode-grid { grid-template-columns: 1fr; }
}
.ph-mode-card {
    position: relative;
    border: 2px solid var(--ph-border, #E2E8F0);
    background: var(--ph-surface-alt, #F8FAFC);
    color: var(--ph-text, #0F172A);
    border-radius: 16px;
    padding: 16px 14px;
    text-align: left;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 6px;
    transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}
.ph-mode-card:hover {
    transform: translateY(-2px);
    border-color: var(--brand-primary, #D62828);
}
.ph-mode-card.selected {
    border-color: var(--brand-primary, #D62828);
    background: color-mix(in srgb, var(--brand-primary, #D62828) 8%, var(--ph-surface, #FFFFFF));
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.08);
}
.ph-mode-badge {
    position: absolute;
    top: -10px;
    right: 12px;
    background: #F59E0B;
    color: #111111;
    font-size: 10px;
    font-weight: 900;
    padding: 3px 9px;
    border-radius: 999px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    box-shadow: 0 3px 10px rgba(245, 158, 11, 0.35);
}
.ph-mode-check {
    position: absolute;
    top: 12px;
    left: 12px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 2px solid var(--ph-border, #CBD5E1);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 900;
    color: transparent;
    transition: all 0.18s ease;
}
.ph-mode-card.selected .ph-mode-check {
    border-color: var(--brand-primary, #D62828);
    background: var(--brand-primary, #D62828);
    color: #FFFFFF;
    transform: scale(1.06);
}
.ph-menu-tier-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-top: 8px;
}

/* Groupes d'options & Cartes Visuelles */
.ph-opt-group { margin-bottom: 18px; }
.ph-opt-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11.5px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--ph-muted, #64748B);
    margin-bottom: 8px;
}
.ph-opt-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}
.ph-opt-grid-3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
}
.ph-opt-btn {
    position: relative;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1.5px solid var(--ph-border, #E2E8F0);
    background: var(--ph-surface-alt, #F8FAFC);
    color: var(--ph-text, #0F172A);
    font-family: inherit;
    font-size: 13px;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    transition: border-color 0.15s ease, background 0.15s ease, transform 0.12s ease;
}
.ph-opt-btn:active { transform: scale(0.97); }
.ph-opt-btn.selected {
    border-color: var(--brand-primary, #D62828);
    background: color-mix(in srgb, var(--brand-primary, #D62828) 10%, var(--ph-surface, #FFFFFF));
    color: var(--brand-primary, #D62828);
}
.ph-opt-btn.is-removal.selected {
    border-color: #DC2626;
    background: rgba(220, 38, 38, 0.11);
    color: #DC2626;
}

/* Cartes visuelles avec photo (Accompagnements, Boissons, Sauces, Choix Plats) */
.ph-visual-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
}
.ph-visual-card {
    position: relative;
    border: 1.5px solid var(--ph-border, #E2E8F0);
    background: var(--ph-surface-alt, #F8FAFC);
    color: var(--ph-text, #0F172A);
    border-radius: 14px;
    padding: 10px;
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    cursor: pointer;
    transition: all 0.15s ease;
}
.ph-visual-card:hover { border-color: var(--brand-primary, #D62828); }
.ph-visual-card.selected {
    border-color: var(--brand-primary, #D62828);
    background: color-mix(in srgb, var(--brand-primary, #D62828) 10%, var(--ph-surface, #FFFFFF));
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
}
.ph-visual-card img {
    width: 48px;
    height: 48px;
    border-radius: 10px;
    object-fit: cover;
    flex-shrink: 0;
    background: #E2E8F0;
}
.ph-visual-check {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--brand-primary, #D62828);
    color: #FFFFFF;
    font-size: 11px;
    font-weight: 900;
    display: none;
    align-items: center;
    justify-content: center;
}
.ph-visual-card.selected .ph-visual-check { display: inline-flex; }

/* Compteur Suppléments `- 0 +` */
.ph-extra-stepper-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 12px;
    border-radius: 12px;
    border: 1.5px solid var(--ph-border, #E2E8F0);
    background: var(--ph-surface-alt, #F8FAFC);
    transition: border-color 0.15s ease, background 0.15s ease;
}
.ph-extra-stepper-row.has-qty {
    border-color: #16A34A;
    background: rgba(22, 163, 74, 0.08);
}
.ph-stepper-ctrl {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: var(--ph-surface, #FFFFFF);
    border: 1px solid var(--ph-border, #CBD5E1);
    border-radius: 999px;
    padding: 2px 6px;
}
.ph-stepper-btn {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: none;
    background: transparent;
    color: var(--ph-text, #0F172A);
    font-weight: 900;
    font-size: 15px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
.ph-stepper-btn:hover { background: var(--ph-surface-alt, #F1F5F9); }
.ph-stepper-val {
    min-width: 18px;
    text-align: center;
    font-size: 12.5px;
    font-weight: 800;
}

/* Validation inline rouge + Shake */
@keyframes ph-shake {
    0%, 100% { transform: translateX(0); }
    20% { transform: translateX(-7px); }
    40% { transform: translateX(7px); }
    60% { transform: translateX(-5px); }
    80% { transform: translateX(5px); }
}
.ph-drawer-error {
    display: none;
    background: #FEF2F2;
    color: #991B1B;
    border: 1.5px solid #FCA5A5;
    border-radius: 12px;
    padding: 11px 14px;
    font-size: 13px;
    font-weight: 800;
    margin-bottom: 14px;
}
.ph-field-error {
    border: 2px solid #DC2626 !important;
    border-radius: 14px;
    padding: 10px;
    background: rgba(220, 38, 38, 0.06);
    animation: ph-shake 0.34s ease-in-out;
}
.ph-subgrp-title {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    color: var(--ph-muted, #64748B);
    letter-spacing: 0.05em;
    margin: 12px 0 6px;
}
.ph-note-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.ph-note-chip {
    padding: 5px 11px;
    border-radius: 999px;
    border: 1px solid var(--ph-border, #E2E8F0);
    background: var(--ph-surface-alt, #F1F5F9);
    color: var(--ph-text, #0F172A);
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
}
.ph-wiz-foot-row {
    display: flex;
    gap: 10px;
    align-items: center;
}
.ph-btn-ghost {
    padding: 13px 16px;
    border-radius: 12px;
    border: 1.5px solid var(--ph-border, #CBD5E1);
    background: var(--ph-surface-alt, #F8FAFC);
    color: var(--ph-text, #0F172A);
    font-family: inherit;
    font-size: 13.5px;
    font-weight: 800;
    cursor: pointer;
}
.ph-btn-primary {
    flex: 1;
    padding: 14px 18px;
    border-radius: 12px;
    border: none;
    background: var(--brand-primary, #D62828);
    color: #FFFFFF;
    font-family: inherit;
    font-size: 14.5px;
    font-weight: 800;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    transition: transform 0.12s ease, opacity 0.14s ease;
}
.ph-btn-primary:active { transform: scale(0.97); }
body.skin-dark-atelier, body.ph-theme-midnight-smoke .ph-btn-primary { color: #09090B; }

/* Cart Rows + Menu Indentation + Animations */
@keyframes ph-row-enter {
    from { opacity: 0; transform: translate3d(0, 10px, 0) scale(0.98); }
    to   { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}
.ph-cart-row {
    background: var(--ph-bg, #F8FAFC);
    color: var(--ph-text, #141416);
    border: 1.5px solid var(--ph-border, rgba(15, 23, 42, 0.1));
    border-radius: 14px;
    padding: 12px 14px;
    margin-bottom: 10px;
    opacity: 1;
    transition: opacity 0.18s ease, transform 0.18s ease;
}
.ph-cart-row.is-removing {
    opacity: 0;
    transform: translate3d(28px, 0, 0);
}
.ph-menu-subitems {
    margin: 6px 0 4px 10px;
    padding-left: 10px;
    border-left: 2px solid var(--brand-primary, #D62828);
    font-size: 12px;
    color: var(--ph-muted, #64748B);
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.ph-qty-box {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: var(--ph-surface, #FFFFFF);
    border: 1px solid var(--ph-border, #E2E8F0);
    border-radius: 999px;
    padding: 3px 9px;
}
.ph-qty-btn {
    background: none;
    border: none;
    font-weight: 900;
    font-size: 15px;
    cursor: pointer;
    color: var(--ph-text, #0F172A);
    padding: 0 4px;
}
.ph-tag-list { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
.ph-tag-pill {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 800;
}
.ph-tag-red { background: #FEF2F2; color: #B91C1C; border: 1px solid #FECACA; }
.ph-tag-green { background: #ECFDF5; color: #065F46; border: 1px solid #A7F3D0; }
.ph-tag-amber { background: #FEF3C7; color: #92400E; border: 1px solid #FDE68A; }
.ph-tag-neutral { background: rgba(148, 163, 184, 0.2); color: var(--ph-text, #1F2937); }

/* Module Upsell Automatique dans le Panier */
.ph-upsell-section {
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px dashed var(--ph-border, #CBD5E1);
}
.ph-upsell-title {
    font-size: 12px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ph-muted, #64748B);
    margin-bottom: 10px;
}
.ph-upsell-rail {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
}
.ph-upsell-card {
    min-width: 0;
    background: var(--ph-surface-alt, #F8FAFC);
    border: 1px solid var(--ph-border, #E2E8F0);
    border-radius: 12px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.ph-upsell-card img {
    width: 100%;
    height: 76px;
    border-radius: 9px;
    object-fit: cover;
}
.ph-upsell-name {
    font-size: 12px;
    font-weight: 800;
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    min-height: 30px;
}
.ph-upsell-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: auto;
}
.ph-upsell-add {
    padding: 5px 10px;
    border-radius: 999px;
    border: none;
    background: var(--brand-primary, #D62828);
    color: #FFFFFF;
    font-size: 11px;
    font-weight: 800;
    cursor: pointer;
    transition: transform 0.12s ease;
}
.ph-upsell-add:active { transform: scale(0.93); }
body.skin-dark-atelier, body.ph-theme-midnight-smoke .ph-upsell-add { color: #09090B; }

/* Fly-to-Cart, Spring Bounce, Bouton Check Vert & Mode 86 */
.ph-fly-dot {
    position: fixed;
    z-index: 99999;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    overflow: hidden;
    border: 2.5px solid var(--brand-primary, #D62828);
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
    pointer-events: none;
    will-change: transform, opacity;
}
.ph-fly-dot img { width: 100%; height: 100%; object-fit: cover; display: block; }

@keyframes ph-cart-spring {
    0%   { transform: scale(1); }
    30%  { transform: scale(1.26); }
    55%  { transform: scale(0.92); }
    80%  { transform: scale(1.08); }
    100% { transform: scale(1); }
}
.ph-cart-bouncing { animation: ph-cart-spring 0.46s cubic-bezier(0.34, 1.56, 0.64, 1); }

.ph-btn-added-flash {
    background: #16A34A !important;
    color: #FFFFFF !important;
    border-color: #16A34A !important;
    transform: scale(0.95);
    transition: all 0.16s ease;
}

/* Mode 86 badge live */
.ph-card.is-outofstock,
.da-sig-card.is-outofstock,
.te-formula-card.is-outofstock {
    opacity: 0.56 !important;
    filter: grayscale(0.75);
    cursor: not-allowed !important;
}
.ph-86-live-ribbon {
    position: absolute;
    inset: auto 8px 8px 8px;
    background: rgba(15, 23, 42, 0.88);
    color: #FFFFFF;
    font-size: 11px;
    font-weight: 800;
    text-align: center;
    padding: 5px 10px;
    border-radius: 999px;
    z-index: 6;
    pointer-events: none;
}

/* Toast élégant non bloquant */
.ph-toast {
    position: fixed;
    bottom: 24px;
    right: 24px;
    z-index: 260;
    background: #111827;
    color: #FFFFFF;
    padding: 10px 16px 10px 10px;
    border-radius: 16px;
    font-weight: 700;
    font-size: 13.5px;
    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.28);
    display: flex;
    align-items: center;
    gap: 11px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    opacity: 0;
    transform: translate3d(0, 18px, 0) scale(0.96);
    pointer-events: none;
    transition: opacity 0.24s ease, transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
}
.ph-toast.is-visible {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
    pointer-events: auto;
}
.ph-toast-thumb {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    object-fit: cover;
    flex-shrink: 0;
}
.ph-toast-cta {
    background: var(--brand-primary, #D62828);
    color: #FFFFFF;
    border: none;
    border-radius: 999px;
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
}
body.skin-dark-atelier, body.ph-theme-midnight-smoke .ph-toast-cta { color: #09090B; }

@media (prefers-reduced-motion: reduce) {
    .ph-drawer, .ph-drawer-backdrop, .ph-cart-row, .ph-toast, .ph-wiz-fill,
    .ph-wiz-pane-next, .ph-wiz-pane-prev, .ph-cart-bouncing {
        animation: none !important;
        transition: none !important;
    }
}

/* Modules Enterprise v4.0 (Créneaux, Pause Rush, Promo, Fidélité, Allergènes, Stripe) */
.ph-eta-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(22, 163, 74, 0.14);
    color: #15803D;
    font-size: 11.5px;
    font-weight: 800;
    margin-top: 4px;
}
body.skin-dark-atelier, body.ph-theme-midnight-smoke .ph-eta-pill {
    background: rgba(212, 175, 55, 0.18);
    color: #E5C158;
}
.ph-pause-banner {
    background: #FEF2F2;
    color: #991B1B;
    border: 1.5px solid #FCA5A5;
    border-radius: 12px;
    padding: 11px 14px;
    font-size: 12.5px;
    font-weight: 800;
    margin-bottom: 14px;
    line-height: 1.4;
}
.ph-global-pause-bar {
    position: fixed;
    top: 12px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 210;
    background: #991B1B;
    color: #FFFFFF;
    padding: 10px 18px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 800;
    box-shadow: 0 12px 28px rgba(153, 27, 27, 0.35);
    display: none;
    align-items: center;
    gap: 8px;
    max-width: calc(100vw - 24px);
    text-align: center;
}
.ph-v4-card {
    border: 1.5px solid var(--ph-border, #E2E8F0);
    background: var(--ph-surface-alt, #F8FAFC);
    border-radius: 13px;
    padding: 12px;
    margin-bottom: 14px;
}
.ph-v4-inline-row {
    display: flex;
    gap: 8px;
    align-items: center;
}
.ph-v4-mini-btn {
    padding: 10px 14px;
    border-radius: 10px;
    border: none;
    background: var(--brand-primary, #D62828);
    color: #FFFFFF;
    font-size: 12.5px;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
}
body.skin-dark-atelier, body.ph-theme-midnight-smoke .ph-v4-mini-btn { color: #09090B; }
.ph-allergen-strip {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    padding: 9px 11px;
    border-radius: 12px;
    border: 1px solid rgba(217, 119, 6, 0.35);
    background: rgba(245, 158, 11, 0.09);
    margin-bottom: 14px;
    font-size: 11.5px;
    color: var(--ph-text, #0F172A);
}
.ph-allergen-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.22);
    color: #92400E;
    font-weight: 800;
    font-size: 11px;
}
body.skin-dark-atelier, body.ph-theme-midnight-smoke .ph-allergen-badge {
    background: rgba(245, 158, 11, 0.24);
    color: #FCD34D;
}
.ph-stripe-box {
    border: 1.5px solid var(--ph-border, #CBD5E1);
    background: var(--ph-surface, #FFFFFF);
    border-radius: 12px;
    padding: 12px;
    margin-bottom: 14px;
}
</style>

<!-- BANNIÈRE PAUSE RUSH LIVE (MODULE 1) -->
<div id="ph-global-pause-bar" class="ph-global-pause-bar" role="status" aria-live="polite"></div>

<!-- 1. WIZARD UNIFIÉ DE PERSONNALISATION & MENUS (FAÇON MCDO / BURGER KING / BISTROT) -->
<div class="ph-drawer-backdrop" id="ph-config-drawer" aria-hidden="true">
    <div class="ph-drawer ph-drawer-wide" role="dialog" aria-modal="true" aria-labelledby="ph-wiz-title">
        <div class="ph-drawer-head">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;">
                <img id="ph-wiz-thumb" src="" alt="" style="width:48px;height:48px;border-radius:12px;object-fit:cover;display:none;flex-shrink:0;" />
                <div style="min-width:0;">
                    <h3 id="ph-wiz-title" style="font-family:var(--brand-font);font-size:19px;font-weight:800;margin:0;line-height:1.2;">Personnaliser</h3>
                    <span id="ph-wiz-sub" style="font-size:12.5px;color:var(--ph-muted);font-weight:700;"></span>
                </div>
            </div>
            <button type="button" id="ph-wiz-close" class="ph-drawer-close-btn" aria-label="Fermer">&times;</button>
        </div>

        <div class="ph-wiz-progress-wrap" id="ph-wiz-progress-wrap" style="display:none;">
            <div class="ph-wiz-steps-row" id="ph-wiz-steps-row"></div>
            <div class="ph-wiz-track"><div class="ph-wiz-fill" id="ph-wiz-fill" style="width:25%;"></div></div>
        </div>

        <div class="ph-drawer-body" id="ph-wiz-body">
            <div id="ph-wiz-error" class="ph-drawer-error"></div>
            <div class="v8-wiz-split">
                <div id="ph-wiz-content"></div>
                <aside class="v8-live-ticket" id="v8-live-ticket" aria-label="Ticket récapitulatif en direct">
                    <div class="v8-ticket-head">
                        <img id="v8-ticket-thumb" src="" alt="" style="display:none;" />
                        <div>
                            <div style="font-size:11.5px;font-weight:800;color:var(--ph-text-muted);text-transform:uppercase;">Ticket en direct</div>
                            <div id="v8-ticket-name" style="font-weight:800;font-size:15px;">Votre plat</div>
                        </div>
                    </div>
                    <ul class="v8-ticket-lines" id="v8-ticket-lines">
                        <li>Recette standard sélectionnée</li>
                    </ul>
                    <div class="v8-ticket-total-row">
                        <span>Total plat</span>
                        <strong id="v8-ticket-total">0,00 &euro;</strong>
                    </div>
                </aside>
            </div>
        </div>

        <div class="ph-drawer-foot">
            <div class="ph-wiz-foot-row">
                <button type="button" id="ph-wiz-prev" class="ph-btn-ghost" style="display:none;">Retour</button>
                <button type="button" id="ph-wiz-next" class="ph-btn-primary">
                    <span id="ph-wiz-next-label">Ajouter au panier</span>
                    <span id="ph-wiz-live-price">0,00 &euro;</span>
                </button>
            </div>
        </div>
    </div>
</div>

<!-- 2. TIROIR PANIER PEAUFINÉ (ZÉRO JARGON KDS, CONTRÔLE PAR MODULES RESTAURATEUR) -->
<div class="ph-drawer-backdrop" id="ph-cart-drawer" aria-hidden="true">
    <div class="ph-drawer" role="dialog" aria-modal="true" aria-labelledby="ph-cart-title">
        <div class="ph-drawer-head">
            <div>
                <h3 id="ph-cart-title" style="font-family:var(--ph-font-display,var(--brand-font));font-weight:var(--ph-font-display-weight,700);font-size:20px;margin:0;">Votre panier</h3>
                <span style="font-size:12.5px;color:var(--ph-text-muted,var(--ph-muted));font-weight:600;">Vérifiez vos articles avant de commander</span>
            </div>
            <button type="button" id="ph-cart-close" class="ph-drawer-close-btn" aria-label="Fermer le panier">&times;</button>
        </div>

        <div class="ph-drawer-body">
            <div class="v8-delivery-gauge" id="v8-delivery-gauge">
                <div class="v8-delivery-gauge-text">Plus que 25,00 &euro; pour la livraison offerte !</div>
                <div class="v8-delivery-gauge-track"><div class="v8-delivery-gauge-fill" style="width:0%;"></div></div>
            </div>
            <div id="ph-cart-pause-banner" class="ph-pause-banner" style="display:none;"></div>
            <div id="ph-cart-error" class="ph-drawer-error"></div>

            <div id="ph-cart-success" style="display:none;background:rgba(22,163,74,0.1);border:1.5px solid #16A34A;border-radius:16px;padding:24px;text-align:center;">
                <div style="font-size:12px;font-weight:800;color:#15803D;text-transform:uppercase;">Commande enregistrée</div>
                <div id="ph-cart-order-num" style="font-family:var(--ph-font-display);font-size:38px;font-weight:800;margin:6px 0;">#--</div>
                <div id="ph-cart-loyalty-earned" style="display:none;font-size:13px;font-weight:800;color:#15803D;margin-bottom:8px;"></div>
                <p style="font-size:13.5px;color:var(--ph-text-muted,var(--ph-muted));margin:0 0 18px;">Redirection vers votre page de suivi en direct...</p>
                <a id="ph-cart-track-link" href="<?php echo esc_url( $track_url ); ?>" class="ph-btn-primary" style="text-decoration:none;justify-content:center;width:100%;">
                    Suivre ma commande
                </a>
            </div>

            <div id="ph-cart-items-list"></div>

            <?php if ( ! isset( $mod_flags['webEnableCartUpsell'] ) || ! empty( $mod_flags['webEnableCartUpsell'] ) ) : ?>
            <div id="ph-cart-upsell" class="ph-upsell-section" style="display:none;">
                <div class="ph-upsell-title">Pour accompagner votre repas</div>
                <div id="ph-cart-upsell-rail" class="ph-upsell-rail"></div>
            </div>
            <?php else : ?>
            <div id="ph-cart-upsell" style="display:none !important;"><div id="ph-cart-upsell-rail"></div></div>
            <?php endif; ?>

            <div id="ph-cart-checkout-fields" style="display:none;margin-top:18px;padding-top:16px;border-top:1px solid var(--ph-border);">
                <?php
                $en_dine = ! isset( $mod_flags['enableDineIn'] ) || ! empty( $mod_flags['enableDineIn'] );
                $en_take = ! isset( $mod_flags['enableTakeaway'] ) || ! empty( $mod_flags['enableTakeaway'] );
                $en_del  = ! isset( $mod_flags['enableDelivery'] ) || ! empty( $mod_flags['enableDelivery'] );
                $en_promo = ! isset( $mod_flags['webEnablePromoCodes'] ) || ! empty( $mod_flags['webEnablePromoCodes'] );
                $en_note  = ! isset( $mod_flags['webAllowKitchenNote'] ) || ! empty( $mod_flags['webAllowKitchenNote'] );
                $req_phone = ! isset( $mod_flags['webRequirePhoneAtCheckout'] ) || ! empty( $mod_flags['webRequirePhoneAtCheckout'] );
                ?>
                <div class="ph-opt-group">
                    <label class="ph-opt-label">Mode de retrait</label>
                    <div class="ph-opt-grid" style="grid-template-columns:repeat(auto-fit,minmax(100px,1fr));">
                        <?php if ( $en_take ) : ?>
                        <button type="button" class="ph-opt-btn selected" id="ph-svc-take" onclick="window.phSetCartService('À Emporter')">À emporter</button>
                        <?php endif; ?>
                        <?php if ( $en_dine ) : ?>
                        <button type="button" class="ph-opt-btn <?php echo ! $en_take ? 'selected' : ''; ?>" id="ph-svc-dine" onclick="window.phSetCartService('Sur Place')">Sur place</button>
                        <?php endif; ?>
                        <?php if ( $en_del ) : ?>
                        <button type="button" class="ph-opt-btn" id="ph-svc-delivery" onclick="window.phSetCartService('Livraison')">Livraison</button>
                        <?php endif; ?>
                    </div>
                </div>

                <!-- Champ Table conditionnel (Sur place) -->
                <div class="ph-opt-group" id="ph-grp-table" style="display:none;">
                    <label class="ph-opt-label" for="ph-client-table">Numéro de table (optionnel)</label>
                    <input type="text" id="ph-client-table" placeholder="Ex : Table 4" style="width:100%;padding:10px 12px;border-radius:11px;border:1.5px solid var(--ph-border);background:var(--ph-surface-alt);color:var(--ph-text);font-size:13.5px;font-weight:600;" />
                </div>

                <!-- Champ Adresse conditionnel (Livraison) -->
                <div class="ph-opt-group" id="ph-grp-address" style="display:none;">
                    <label class="ph-opt-label" for="ph-client-address">Adresse de livraison, code / étage *</label>
                    <input type="text" id="ph-client-address" placeholder="Ex : 12 rue de la Paix, Bât B, 2e étage, code 45A" style="width:100%;padding:10px 12px;border-radius:11px;border:1.5px solid var(--ph-border);background:var(--ph-surface-alt);color:var(--ph-text);font-size:13.5px;font-weight:600;" />
                </div>

                <!-- Coordonnées client épurées -->
                <div class="ph-opt-grid" style="margin-bottom:14px;">
                    <div id="ph-grp-client-name">
                        <label class="ph-opt-label" for="ph-client-name">Prénom / Nom *</label>
                        <input type="text" id="ph-client-name" placeholder="Ex : Sarah" style="width:100%;padding:10px 12px;border-radius:11px;border:1.5px solid var(--ph-border);background:var(--ph-surface-alt);color:var(--ph-text);font-size:13.5px;font-weight:600;" />
                    </div>
                    <div id="ph-grp-client-phone">
                        <label class="ph-opt-label" for="ph-client-phone">Téléphone <?php echo $req_phone ? '*' : '(optionnel)'; ?></label>
                        <input type="tel" id="ph-client-phone" placeholder="06 12 34 56 78" oninput="window.phOnPhoneInput(this.value)" style="width:100%;padding:10px 12px;border-radius:11px;border:1.5px solid var(--ph-border);background:var(--ph-surface-alt);color:var(--ph-text);font-size:13.5px;font-weight:600;" />
                    </div>
                </div>
                <div id="ph-loyalty-status" style="font-size:12px;font-weight:700;margin:-6px 0 10px;display:none;"></div>
                <label id="ph-loyalty-redeem-wrap" style="display:none;align-items:center;gap:8px;margin:0 0 12px;padding:8px 10px;border-radius:9px;background:rgba(22,163,74,0.12);color:#15803D;font-size:12.5px;font-weight:800;cursor:pointer;">
                    <input type="checkbox" id="ph-loyalty-redeem-chk" onchange="window.phToggleLoyaltyRedeem(this.checked)" />
                    <span id="ph-loyalty-redeem-lbl">Utiliser ma récompense fidélité</span>
                </label>

                <!-- Moyen de paiement clair -->
                <div class="ph-opt-group">
                    <label class="ph-opt-label" for="ph-client-pay">Moyen de paiement</label>
                    <select id="ph-client-pay" onchange="window.phOnPaymentMethodChange(this.value)" style="width:100%;padding:11px 12px;border-radius:11px;border:1.5px solid var(--ph-border);background:var(--ph-surface-alt);color:var(--ph-text);font-size:13.5px;font-weight:700;">
                        <option value="cod">Paiement au comptoir</option>
                        <option value="online_cb">Carte Bancaire en ligne / Apple Pay</option>
                    </select>
                </div>

                <div id="ph-stripe-box" class="ph-stripe-box" style="display:none;">
                    <div id="ph-stripe-demo-note" style="display:none;font-size:12px;font-weight:700;color:#B45309;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.35);border-radius:9px;padding:9px 11px;">
                        Paiement sécurisé (mode test).
                    </div>
                    <div id="ph-stripe-express-el" style="margin-bottom:8px;"></div>
                    <div id="ph-stripe-payment-el"></div>
                    <div id="ph-stripe-msg" style="font-size:12px;color:#DC2626;font-weight:700;margin-top:6px;display:none;"></div>
                </div>

                <!-- Note pour la cuisine (pliable pour alléger) -->
                <?php if ( $en_note ) : ?>
                <div style="margin-bottom:10px;">
                    <button type="button" onclick="var b=document.getElementById('ph-note-collapse'); b.style.display=b.style.display==='none'?'block':'none';" style="background:none;border:none;padding:4px 0;color:var(--ph-primary);font-size:13px;font-weight:700;cursor:pointer;">+ Ajouter une précision (allergie, cuisson...)</button>
                    <div id="ph-note-collapse" style="display:none;margin-top:6px;">
                        <input type="text" id="ph-client-note" placeholder="Allergie, cuisson, couverts, serviettes..." style="width:100%;padding:10px 12px;border-radius:11px;border:1.5px solid var(--ph-border);background:var(--ph-surface-alt);color:var(--ph-text);font-size:13px;" />
                    </div>
                </div>
                <?php endif; ?>

                <!-- Code promo (pliable discret, uniquement si activé) -->
                <?php if ( $en_promo ) : ?>
                <div style="margin-bottom:6px;">
                    <button type="button" onclick="var b=document.getElementById('ph-promo-collapse'); b.style.display=b.style.display==='none'?'block':'none';" style="background:none;border:none;padding:4px 0;color:var(--ph-text-muted,var(--ph-muted));font-size:13px;font-weight:700;cursor:pointer;">+ J'ai un code promo</button>
                    <div id="ph-promo-collapse" style="display:none;margin-top:6px;">
                        <div class="ph-v4-inline-row">
                            <input type="text" id="ph-promo-input" placeholder="Code promo" style="flex:1;padding:9px 11px;border-radius:10px;border:1.5px solid var(--ph-border);background:var(--ph-surface);color:var(--ph-text);font-size:13px;font-weight:700;text-transform:uppercase;" />
                            <button type="button" class="ph-v4-mini-btn" onclick="window.phApplyStorefrontPromo()">Appliquer</button>
                        </div>
                        <div id="ph-promo-msg" style="font-size:12px;font-weight:700;margin-top:6px;display:none;"></div>
                    </div>
                </div>
                <?php endif; ?>

                <input type="hidden" id="ph-client-email" value="" />
            </div>
        </div>

        <div class="ph-drawer-foot" id="ph-cart-foot" style="display:none;">
            <div id="ph-cart-totals-box" style="margin-bottom:12px;font-size:13.5px;"></div>
            <button type="button" id="ph-cart-submit-btn" class="ph-btn-primary" style="width:100%;" onclick="window.phSubmitStorefrontOrder()">
                <span>Commander</span>
                <span id="ph-cart-final-total">0,00 &euro;</span>
            </button>
        </div>
    </div>
</div>

<!-- 3. TOAST ÉLÉGANT NON-BLOQUANT -->
<div id="ph-toast" class="ph-toast" role="status" aria-live="polite">
    <img id="ph-toast-img" class="ph-toast-thumb" src="" alt="" style="display:none;" />
    <span id="ph-toast-msg">Ajouté au panier</span>
    <button type="button" class="ph-toast-cta" onclick="window.phOpenCartDrawer()">Voir le panier</button>
</div>
