<?php
/**
 * Onglet 6 : TV Menu Board 4K & App Commande à Table QR.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
$tv_url = rtrim( (string) ( $ph_hw_opts['node_endpoint'] ?? 'https://pizza.nodecore.dev' ), '/' ) . '/tv-menu.html?tenant=' . rawurlencode( $ph_tid );
?>
<section class="ph-cc-pane <?php echo 'tv_table' === $active_sub ? 'is-active' : ''; ?>" data-cc-pane="tv_table">
    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div>
                <h2 class="ph-cc-section-h">TV Menu Board 4K</h2>
                <p class="ph-cc-section-p">Affichage dynamique 16:9 en salle au-dessus du comptoir.</p>
            </div>
            <a class="ph-cc-btn-ghost" href="<?php echo esc_url( $tv_url ); ?>" target="_blank" rel="noopener">Ouvrir le TV Menu Board</a>
        </div>
        <div class="ph-cc-grid-2">
            <?php
            pizza_hub_cc_render_toggle( 'enableTvMenu', $m['enableTvMenu'], 'Écran TV Menu Board 4K actif', 'Active l\'affichage dynamique 16:9 en salle.' );
            pizza_hub_cc_render_toggle( 'tvEnablePromoRotation', $m['tvEnablePromoRotation'], 'Rotation automatique des slides & promos TV', 'Fait défiler les catégories et mises en avant automatiquement.' );
            ?>
        </div>
        <div class="ph-cc-field-row">
            <div class="ph-cc-field-meta">
                <label class="ph-label">Durée d'affichage par slide TV (secondes)</label>
                <div class="ph-cc-toggle-desc">Entre 5 et 60 secondes par écran.</div>
            </div>
            <div class="ph-cc-field-ctrl" style="display:flex;gap:6px;align-items:center;">
                <input class="ph-input" type="number" min="5" max="60" name="ph_mod[tvSlideDurationSec]" value="<?php echo (int) $m['tvSlideDurationSec']; ?>" style="max-width:100px;">
                <button type="button" class="ph-cc-btn-ghost" data-tv-sec="10">10s</button>
                <button type="button" class="ph-cc-btn-ghost" data-tv-sec="15">15s</button>
                <button type="button" class="ph-cc-btn-ghost" data-tv-sec="25">25s</button>
            </div>
        </div>
    </div>

    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div>
                <h3 class="ph-cc-section-h">App Commande à Table QR</h3>
                <p class="ph-cc-section-p">Commande directe depuis le téléphone du client posé sur table.</p>
            </div>
        </div>
        <div class="ph-cc-grid-2">
            <?php
            pizza_hub_cc_render_toggle( 'enableTableQR', $m['enableTableQR'], 'App Commande à Table QR active', 'Permet aux clients de commander depuis leur table.' );
            pizza_hub_cc_render_toggle( 'tableAllowSplitShare', $m['tableAllowSplitShare'], 'Panier partagé multi-convives à table', 'Plusieurs téléphones sur la même table ajoutent dans le même panier.' );
            ?>
        </div>

        <?php
        $app_base_url = rtrim( (string) ( $ph_hw_opts['node_endpoint'] ?? 'https://pizza.nodecore.dev' ), '/' ) . '/app.html?tenant=' . rawurlencode( $ph_tid );
        $brand_opts   = get_option( 'pizza_hub_branding', array() );
        $brand_title  = ! empty( $brand_opts['name'] ) ? (string) $brand_opts['name'] : get_bloginfo( 'name' );
        ?>
        <div style="margin-top:16px;padding-top:16px;border-top:1px solid rgba(28,25,23,0.09);">
            <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
                <div>
                    <h4 style="margin:0 0 3px;font-size:14px;font-weight:700;color:#1C1917;">Générateur de chevalets QR Codes (Planche A4 imprimable)</h4>
                    <p style="margin:0;font-size:12.5px;color:#57534E;">Générez vos QR codes numérotés par table et imprimez-les prêts à découper.</p>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <label style="font-size:12px;font-weight:600;color:#44403C;">Préfixe <input type="text" id="ph-qr-prefix" value="Table" class="ph-input" style="width:92px;padding:6px 8px;margin-left:4px;"></label>
                    <label style="font-size:12px;font-weight:600;color:#44403C;">De <input type="number" id="ph-qr-from" value="1" min="1" max="200" class="ph-input" style="width:64px;padding:6px 8px;margin-left:4px;"></label>
                    <label style="font-size:12px;font-weight:600;color:#44403C;">À <input type="number" id="ph-qr-to" value="12" min="1" max="200" class="ph-input" style="width:64px;padding:6px 8px;margin-left:4px;"></label>
                    <button type="button" id="ph-qr-gen-btn" class="ph-cc-btn-ghost">Aperçu</button>
                    <button type="button" id="ph-qr-print-btn" class="ph-cc-btn-primary">Imprimer la planche A4</button>
                </div>
            </div>
            <div id="ph-qr-preview" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;"></div>
        </div>

        <script>
        (function(){
            const baseUrl = <?php echo wp_json_encode( $app_base_url ); ?>;
            const brandName = <?php echo wp_json_encode( $brand_title ); ?>;
            const box = document.getElementById('ph-qr-preview');
            const genBtn = document.getElementById('ph-qr-gen-btn');
            const printBtn = document.getElementById('ph-qr-print-btn');
            if (!box || !genBtn || !printBtn) return;

            function buildCards() {
                const pref = (document.getElementById('ph-qr-prefix')?.value || 'Table').trim() || 'Table';
                const from = Math.max(1, parseInt(document.getElementById('ph-qr-from')?.value || '1', 10) || 1);
                const to = Math.min(from + 49, Math.max(from, parseInt(document.getElementById('ph-qr-to')?.value || '12', 10) || from));
                const cards = [];
                for (let n = from; n <= to; n++) {
                    const url = baseUrl + '&table=' + encodeURIComponent(String(n));
                    const qr = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=' + encodeURIComponent(url);
                    cards.push({ label: pref + ' ' + n, qr, url });
                }
                return cards;
            }

            function renderPreview() {
                const cards = buildCards();
                box.innerHTML = cards.slice(0, 12).map((c) =>
                    '<div style="border:1px solid rgba(28,25,23,0.12);border-radius:12px;padding:12px;background:#FFFFFF;text-align:center;">' +
                    '<div style="font-size:11px;font-weight:700;color:#78716C;margin-bottom:4px;">' + brandName.replace(/</g,'&lt;') + '</div>' +
                    '<img src="' + c.qr + '" alt="' + c.label + '" style="width:116px;height:116px;margin:4px auto;display:block;border-radius:6px;">' +
                    '<div style="font-size:15px;font-weight:800;color:#1C1917;margin-top:4px;">' + c.label.replace(/</g,'&lt;') + '</div>' +
                    '<div style="font-size:10.5px;color:#57534E;margin-top:2px;">Scannez pour commander</div>' +
                    '</div>'
                ).join('') + (cards.length > 12 ? '<div style="display:flex;align-items:center;justify-content:center;border:1px dashed rgba(28,25,23,0.2);border-radius:12px;padding:12px;font-size:12px;color:#57534E;">+ ' + (cards.length - 12) + ' autre(s) table(s) à l\'impression</div>' : '');
            }

            genBtn.addEventListener('click', renderPreview);
            printBtn.addEventListener('click', () => {
                const cards = buildCards();
                const win = window.open('', '_blank', 'width=900,height=700');
                if (!win) return;
                const htmlCards = cards.map((c) =>
                    '<div class="card">' +
                    '<div class="brand">' + brandName.replace(/</g,'&lt;') + '</div>' +
                    '<img src="' + c.qr + '" alt="">' +
                    '<div class="tbl">' + c.label.replace(/</g,'&lt;') + '</div>' +
                    '<div class="sub">Scannez avec votre téléphone pour consulter la carte et commander à table</div>' +
                    '</div>'
                ).join('');
                win.document.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Chevalets QR Tables</title><style>@page{size:A4;margin:10mm;}body{font-family:system-ui,-apple-system,sans-serif;margin:0;background:#fff;color:#111;}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm;}.card{border:1px dashed #9CA3AF;border-radius:10px;padding:8mm 5mm;text-align:center;page-break-inside:avoid;}.brand{font-size:11px;font-weight:700;color:#6B7280;margin-bottom:4mm;}.card img{width:42mm;height:42mm;display:block;margin:0 auto 4mm;}.tbl{font-size:18px;font-weight:800;margin-bottom:2mm;}.sub{font-size:10px;color:#4B5563;line-height:1.35;}</style></head><body><div class="grid">' + htmlCards + '</div><script>window.onload=function(){setTimeout(function(){window.print();},400);};<\/script></body></html>');
                win.document.close();
            });
            renderPreview();
        })();
        </script>
    </div>
</section>
