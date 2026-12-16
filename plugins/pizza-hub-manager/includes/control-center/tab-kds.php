<?php
/**
 * Onglet 5 : Cuisine KDS, Suivi Commande & Boost Avis Google 5★.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
$kds_url = rtrim( (string) ( $ph_hw_opts['node_endpoint'] ?? 'https://pizza.nodecore.dev' ), '/' ) . '/kitchen.kds2.html?tenant=' . rawurlencode( $ph_tid );
?>
<section class="ph-cc-pane <?php echo 'kds' === $active_sub ? 'is-active' : ''; ?>" data-cc-pane="kds">
    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div>
                <h2 class="ph-cc-section-h">Postes Cuisine KDS &amp; Délais SLA</h2>
                <p class="ph-cc-section-p">Contrôle des tickets en préparation et alertes de retard cuisine.</p>
            </div>
            <a class="ph-cc-btn-ghost" href="<?php echo esc_url( $kds_url ); ?>" target="_blank" rel="noopener">Ouvrir la Cuisine KDS</a>
        </div>
        <div class="ph-cc-grid-2">
            <?php
            pizza_hub_cc_render_toggle( 'kdsAllowCancelFromKitchen', $m['kdsAllowCancelFromKitchen'], 'Autoriser Annulation depuis la Cuisine', 'Bouton Annuler / Rupture de stock sur chaque ticket KDS.' );
            pizza_hub_cc_render_toggle( 'kdsAllowPausePriority', $m['kdsAllowPausePriority'], 'Boutons Prioritaire (Rush) & Pause', 'Remonte un ticket en urgence ou le met en attente.' );
            pizza_hub_cc_render_toggle( 'kdsEnableSoundAlerts', $m['kdsEnableSoundAlerts'], 'Alertes sonores KDS', 'Bip sur nouvelle commande, modification ou annulation.' );
            ?>
        </div>
        <div class="ph-cc-field-row">
            <div class="ph-cc-field-meta">
                <label class="ph-label">Seuil Alerte Orange SLA (minutes)</label>
                <div class="ph-cc-toggle-desc">Le ticket passe en orange après ce délai en cuisine.</div>
            </div>
            <div class="ph-cc-field-ctrl">
                <input class="ph-input" type="number" min="2" max="60" name="ph_mod[kdsSlaWarningMin]" value="<?php echo (int) $m['kdsSlaWarningMin']; ?>">
            </div>
        </div>
        <div class="ph-cc-field-row">
            <div class="ph-cc-field-meta">
                <label class="ph-label">Seuil Retard Rouge SLA (minutes)</label>
                <div class="ph-cc-toggle-desc">Alerte critique rouge affichée sur l'écran cuisine.</div>
            </div>
            <div class="ph-cc-field-ctrl">
                <input class="ph-input" type="number" min="5" max="120" name="ph_mod[kdsSlaCriticalMin]" value="<?php echo (int) $m['kdsSlaCriticalMin']; ?>">
            </div>
        </div>
    </div>

    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div>
                <h3 class="ph-cc-section-h">Suivi Commande &amp; Avis Google 5 étoiles</h3>
                <p class="ph-cc-section-p">Redirection post-commande et QR Code d'avis client sur tickets 80mm.</p>
            </div>
        </div>
        <div class="ph-cc-grid-2">
            <?php
            pizza_hub_cc_render_toggle( 'enableTrackingPage', $m['enableTrackingPage'], 'Page Suivi de Commande plein écran', 'Active /suivi-commande/ et la redirection post-commande.' );
            pizza_hub_cc_render_toggle( 'enableGoogleReviewBoost', ! empty( $m['enableGoogleReviewBoost'] ), 'Boost Avis Google 5★ (Ticket 80mm + Suivi)', 'Imprime le QR Code Avis sur les tickets et affiche la carte dès que la commande est prête.' );
            ?>
        </div>
        <div class="ph-cc-field-row">
            <div class="ph-cc-field-meta"><label class="ph-label">Lien direct Avis Google Business (HTTPS)</label></div>
            <div class="ph-cc-field-ctrl"><input class="ph-input" type="url" placeholder="https://g.page/r/VOTRE_CODE/review" name="ph_des[googleReviewUrl]" value="<?php echo esc_attr( $d['googleReviewUrl'] ?? '' ); ?>"></div>
        </div>
        <div class="ph-cc-field-row">
            <div class="ph-cc-field-meta"><label class="ph-label">Phrase d'invitation Avis 5★</label></div>
            <div class="ph-cc-field-ctrl"><input class="ph-input" type="text" name="ph_mod[googleReviewIncentiveText]" value="<?php echo esc_attr( $m['googleReviewIncentiveText'] ?? 'Votre avis 5★ aide énormément notre équipe !' ); ?>"></div>
        </div>
        <div class="ph-cc-info-box" style="margin-top:12px;">
            <strong style="display:block;margin-bottom:4px;color:#0F172A;">Aperçu carte client sur /suivi-commande/</strong>
            <span id="ph-cc-google-prev-txt"><?php echo esc_html( $m['googleReviewIncentiveText'] ?? 'Votre avis 5★ aide énormément notre équipe !' ); ?></span>
        </div>
    </div>
</section>
