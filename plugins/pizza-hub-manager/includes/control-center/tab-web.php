<?php
/**
 * Onglet 2 : Site Web & Page Commande (/commander/).
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
?>
<section class="ph-cc-pane <?php echo 'web' === $active_sub ? 'is-active' : ''; ?>" data-cc-pane="web">
    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div>
                <h2 class="ph-cc-section-h">Canaux de commande en ligne</h2>
                <p class="ph-cc-section-p">Activez ou coupez la prise de commande sur le site WordPress.</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="ph-cc-btn-ghost" data-web-preset="cc">Click &amp; Collect</button>
                <button type="button" class="ph-cc-btn-ghost" data-web-preset="full">Complet avec Livraison</button>
                <button type="button" class="ph-cc-btn-ghost" data-web-preset="showcase">Vitrine seule</button>
                <a class="ph-cc-btn-ghost" href="<?php echo esc_url( home_url( '/commander/' ) ); ?>" target="_blank" rel="noopener">Voir /commander/</a>
            </div>
        </div>
        <div class="ph-cc-grid-2">
            <?php
            pizza_hub_cc_render_toggle( 'enableWebOrdering', $m['enableWebOrdering'], 'Commande en ligne activée', 'Autorise les commandes depuis le site WordPress.' );
            pizza_hub_cc_render_toggle( 'enableDineIn', $m['enableDineIn'], 'Mode Sur Place', 'Propose le retrait ou consommation sur place.', '', 'data-web-dep="1"' );
            pizza_hub_cc_render_toggle( 'enableTakeaway', $m['enableTakeaway'], 'Mode À Emporter (Click & Collect)', 'Propose la vente à emporter.', '', 'data-web-dep="1"' );
            pizza_hub_cc_render_toggle( 'enableDelivery', $m['enableDelivery'], 'Mode Livraison', 'Active la saisie d\'adresse et les frais de livraison.', '', 'data-web-dep="1"' );
            ?>
        </div>
    </div>

    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div>
                <h3 class="ph-cc-section-h">Vitrine Accueil &amp; Tunnel Panier</h3>
                <p class="ph-cc-section-p">Sections affichées sur la page d'accueil et options du panier.</p>
            </div>
        </div>
        <div class="ph-cc-grid-2">
            <?php
            pizza_hub_cc_render_toggle( 'webEnableStorySection', $m['webEnableStorySection'], 'Bloc Savoir-Faire sur l\'accueil', 'Affiche l\'histoire du restaurant sur la page d\'accueil.' );
            pizza_hub_cc_render_toggle( 'webEnableReviewsSection', $m['webEnableReviewsSection'], 'Bloc Avis Clients sur l\'accueil', 'Affiche les avis vérifiés sur l\'accueil.' );
            pizza_hub_cc_render_toggle( 'webRequirePhoneAtCheckout', $m['webRequirePhoneAtCheckout'], 'Téléphone obligatoire au panier', 'Demande le numéro de téléphone au client.', '', 'data-web-dep="1"' );
            pizza_hub_cc_render_toggle( 'webAllowKitchenNote', $m['webAllowKitchenNote'], 'Note cuisine pliable au panier', 'Permet d\'ajouter une précision (cuisson, allergie).', '', 'data-web-dep="1"' );
            pizza_hub_cc_render_toggle( 'webEnablePromoCodes', $m['webEnablePromoCodes'], 'Codes Promo au panier', 'Affiche la saisie de code promo.', '', 'data-web-dep="1"' );
            pizza_hub_cc_render_toggle( 'webEnableCartUpsell', $m['webEnableCartUpsell'], 'Suggestions gourmandes au panier', 'Propose une boisson ou un dessert complémentaire.', '', 'data-web-dep="1"' );
            pizza_hub_cc_render_toggle( 'webEnableAllergens', $m['webEnableAllergens'], 'Affichage des Allergènes', 'Affiche les badges allergènes réglementaires.' );
            pizza_hub_cc_render_toggle( 'webEnableQuickReorder', $m['webEnableQuickReorder'], 'Bouton Recommander', 'Apparaît uniquement dans la page de suivi commande.', 'OFF par défaut' );
            ?>
        </div>
        <div class="ph-cc-field-row" style="margin-top:8px;">
            <div class="ph-cc-field-meta">
                <label class="ph-label" for="ph_mod_bestsellers">Nombre de Best-Sellers sur l'Accueil</label>
                <div class="ph-cc-toggle-desc">Le reste de la carte est affiché sur /commander/.</div>
            </div>
            <div class="ph-cc-field-ctrl">
                <select class="ph-select" id="ph_mod_bestsellers" name="ph_mod[webShowHomepageBestSellersCount]">
                    <option value="4" <?php selected( (int) $m['webShowHomepageBestSellersCount'], 4 ); ?>>4 Best-Sellers</option>
                    <option value="6" <?php selected( (int) $m['webShowHomepageBestSellersCount'], 6 ); ?>>6 Best-Sellers (Recommandé)</option>
                    <option value="8" <?php selected( (int) $m['webShowHomepageBestSellersCount'], 8 ); ?>>8 Best-Sellers</option>
                </select>
            </div>
        </div>
    </div>
</section>
