<?php
/**
 * Onglet 4 : Caisse POS Pro (Conformité NF525, Encaissement & Service en salle).
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
$pos_url = rtrim( (string) ( $ph_hw_opts['node_endpoint'] ?? 'https://pizza.nodecore.dev' ), '/' ) . '/pos.html?tenant=' . rawurlencode( $ph_tid );
?>
<section class="ph-cc-pane <?php echo 'pos' === $active_sub ? 'is-active' : ''; ?>" data-cc-pane="pos">
    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div>
                <h2 class="ph-cc-section-h">Service en Salle &amp; Livraison</h2>
                <p class="ph-cc-section-p">Masquez les modules dont votre établissement n'a pas besoin.</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="ph-cc-btn-ghost" data-pos-preset="fastfood">Fast-Food Comptoir</button>
                <button type="button" class="ph-cc-btn-ghost" data-pos-preset="table">Restaurant à Table</button>
                <button type="button" class="ph-cc-btn-ghost" data-pos-preset="kiosk_only">Kiosque + Caisse Express</button>
                <a class="ph-cc-btn-ghost" href="<?php echo esc_url( $pos_url ); ?>" target="_blank" rel="noopener">Ouvrir la Caisse POS</a>
            </div>
        </div>
        <div class="ph-cc-grid-2">
            <?php
            pizza_hub_cc_render_toggle( 'posEnableTables', $m['posEnableTables'], 'Gestion des Tables & Plan', 'Onglet Tables, transfert, fusion et additions ouvertes.' );
            pizza_hub_cc_render_toggle( 'posEnableSplitBill', $m['posEnableSplitBill'], 'Partage d\'addition (Split Bill)', 'Division en parts égales, par articles ou montant libre.' );
            pizza_hub_cc_render_toggle( 'posEnableParkingTicket', $m['posEnableParkingTicket'], 'Mise en attente (Parking Ticket)', 'Gare un ticket pour encaisser le client suivant.' );
            pizza_hub_cc_render_toggle( 'posEnableDeliveryDispatch', $m['posEnableDeliveryDispatch'], 'Module Livraison & Livreurs', 'Fiche adresse client, frais et affectation livreur.' );
            ?>
        </div>
    </div>

    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div>
                <h3 class="ph-cc-section-h">Encaissement, Remises &amp; Conformité NF525</h3>
                <p class="ph-cc-section-p">Règles fiscales françaises multi-TVA et sécurité comptoir.</p>
            </div>
        </div>
        <div class="ph-cc-info-box">
            Conformité caisse France : les annulations sont tracées avec motif obligatoire et les clôtures Z restent inaltérables dans le journal fiscal SHA-256.
        </div>
        <div class="ph-cc-grid-2">
            <?php
            pizza_hub_cc_render_toggle( 'posEnableDiscounts', $m['posEnableDiscounts'], 'Remises (% et €)', 'Appliquer une remise sur une ligne ou le total.' );
            pizza_hub_cc_render_toggle( 'posEnableComps', $m['posEnableComps'], 'Offerts / Gestes commerciaux', 'Offrir un produit ou une ligne avec traçabilité.' );
            pizza_hub_cc_render_toggle( 'posEnableTicketResto', $m['posEnableTicketResto'], 'Tickets Restaurant (Carte 25€ & Papier)', 'Règle légale 0,00 € de rendu monnaie.' );
            pizza_hub_cc_render_toggle( 'posEnableCashDrawer', $m['posEnableCashDrawer'], 'Tiroir-Caisse & Mouvements espèces', 'Fond de caisse, entrées/sorties et comptage fin de journée.' );
            pizza_hub_cc_render_toggle( 'posEnablePinLock', $m['posEnablePinLock'], 'Verrouillage par Code PIN équipier', 'Exige un code PIN employé pour ouvrir et encaisser.', 'Sécurité' );
            pizza_hub_cc_render_toggle( 'posEnableXZReports', $m['posEnableXZReports'], 'Bilan X/Z & Clôture Multi-TVA', 'Ventilation TVA 5,5% / 10% / 20% et export CSV/FEC.' );
            ?>
        </div>
    </div>
</section>
