<?php
/**
 * Template Name: Suivi Commande Plein Écran
 * Page dédiée `/suivi-commande/` (et `/suivi/`) — Hérite à 100 % du thème actif.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

get_header();

$branding   = function_exists( 'ph_sf_get_branding' ) ? ph_sf_get_branding() : array();
$brand_name = function_exists( 'ph_sf_get_brand_display_name' ) ? ph_sf_get_brand_display_name( $branding ) : ( get_bloginfo( 'name' ) ?: 'Mon Restaurant' );
$hardware   = get_option( 'pizza_hub_hardware', array() );
$node_url   = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
$tenant_id  = sanitize_key( $hardware['tenant_id'] ?? 'default' ) ?: 'default';
$address    = ! empty( $branding['address'] ) ? $branding['address'] : '';
$hours      = ! empty( $branding['hours'] ) ? $branding['hours'] : '';
$phone      = ! empty( $branding['phone'] ) ? $branding['phone'] : '';
$maps_url   = ! empty( $branding['maps_url'] ) ? $branding['maps_url'] : ( $address ? 'https://www.google.com/maps/search/?api=1&query=' . rawurlencode( $address ) : '' );
$order_url  = function_exists( 'ph_sf_url' ) ? ph_sf_url( '/commander/' ) : home_url( '/commander/' );
$init_order = sanitize_text_field( wp_unslash( $_GET['order'] ?? ( $_GET['id'] ?? '' ) ) );
?>

<style>
.ph-track-page { padding: 42px 0 72px; min-height: 70vh; }
.ph-track-wrap { max-width: 820px; margin: 0 auto; padding: 0 20px; display: flex; flex-direction: column; gap: 22px; }
.ph-track-card {
    background: var(--ph-surface, #FFFFFF);
    border: 1px solid var(--ph-border, rgba(15,23,42,0.08));
    border-radius: var(--ph-radius-card, 22px);
    box-shadow: var(--ph-shadow-card, 0 12px 32px rgba(15,23,42,0.06));
    padding: 30px;
}
.ph-track-search-card { max-width: 540px; width: 100%; margin: 28px auto; text-align: center; }
.ph-track-form { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; }
.ph-track-input {
    flex: 1; min-width: 190px; padding: 14px 16px; border-radius: 14px;
    border: 1.5px solid var(--ph-border, rgba(15,23,42,0.14));
    background: var(--ph-bg, #F8F8FA); color: var(--ph-text);
    font-size: 17px; font-weight: 700; outline: none; font-variant-numeric: tabular-nums;
}
.ph-track-input:focus { border-color: var(--ph-primary); background: var(--ph-surface); }
.ph-track-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 24px; }
@media (max-width: 600px) { .ph-track-steps { grid-template-columns: 1fr; } }
.ph-track-step {
    padding: 16px; border-radius: 16px; border: 1.5px solid var(--ph-border);
    background: var(--ph-bg); opacity: 0.55;
    transition: opacity 220ms cubic-bezier(0.23,1,0.32,1), border-color 180ms ease, background-color 180ms ease, box-shadow 220ms cubic-bezier(0.23,1,0.32,1);
}
.ph-track-step.is-done { opacity: 1; border-color: #16A34A; background: #F0FDF4; }
.ph-track-step.is-active { opacity: 1; border-color: var(--ph-primary); background: var(--ph-surface); box-shadow: 0 8px 22px rgba(0,0,0,0.06); }
.ph-track-step-num {
    width: 30px; height: 30px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center;
    font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; background: rgba(15,23,42,0.08); margin-bottom: 8px;
}
.ph-track-page button:active, .ph-track-page a.v8-btn-cta:active { transform: scale(0.97); }
.ph-track-page button:focus-visible, .ph-track-page input:focus-visible, .ph-track-page a:focus-visible { outline: 2px solid var(--ph-primary); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
    .ph-track-step { transition: none !important; }
}
.ph-track-step.is-done .ph-track-step-num { background: #16A34A; color: #FFFFFF; }
.ph-track-step.is-active .ph-track-step-num { background: var(--ph-primary); color: #FFFFFF; }
.ph-track-badge { display: inline-flex; align-items: center; padding: 7px 14px; border-radius: 999px; font-size: 13px; font-weight: 800; background: var(--ph-primary-soft); color: var(--ph-primary); }
.ph-track-badge--ok { background: #DCFCE7; color: #15803D; }
.ph-track-badge--warn { background: #FEF3C7; color: #B45309; }
.ph-track-badge--cancel { background: #FEE2E2; color: #B91C1C; }
.ph-track-items { list-style: none; padding: 0; margin: 0; }
.ph-track-items li { display: flex; justify-content: space-between; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--ph-border); font-size: 15px; }
.ph-track-items li:last-child { border-bottom: none; }
</style>

<main id="main-content" class="ph-track-page">
    <div class="ph-track-wrap">
        <!-- Recherche manuelle centrée -->
        <section id="wpt-search-card" class="ph-track-card ph-track-search-card">
            <h1 style="font-size:clamp(1.7rem,3vw,2.2rem);margin:0 0 8px;">Suivre ma commande</h1>
            <p style="margin:0;color:var(--ph-text-muted);font-size:15.5px;">Entrez votre numéro de commande pour suivre sa préparation en direct.</p>
            <form id="wpt-search-form" class="ph-track-form">
                <input id="wpt-order-input" class="ph-track-input" type="text" inputmode="numeric" value="<?php echo esc_attr( $init_order ); ?>" placeholder="Ex : #1042" autocomplete="off" />
                <button type="submit" class="v8-btn-cta" style="min-height:50px;">Suivre ma commande</button>
            </form>
            <div id="wpt-error" style="display:none;margin-top:16px;padding:12px 14px;border-radius:12px;background:#FEF2F2;color:#991B1B;border:1px solid #FCA5A5;font-weight:700;font-size:14px;">
                Commande introuvable. Vérifiez votre numéro de commande.
            </div>
        </section>

        <!-- Vue suivi plein écran -->
        <section id="wpt-order-view" style="display:none;flex-direction:column;gap:20px;">
            <div class="ph-track-card">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;padding-bottom:20px;border-bottom:1px solid var(--ph-border);">
                    <div>
                        <h1 id="wpt-order-title" style="font-size:clamp(2rem,4vw,2.8rem);margin:0;line-height:1;font-variant-numeric:tabular-nums;">Commande #--</h1>
                        <div id="wpt-order-meta" style="font-size:15px;font-weight:500;color:var(--ph-text-muted);margin-top:6px;"></div>
                    </div>
                    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;">
                        <span id="wpt-badge" class="ph-track-badge">Validée</span>
                        <button type="button" id="wpt-other-btn" style="background:none;border:none;color:var(--ph-text-muted);font-size:13px;font-weight:600;cursor:pointer;text-decoration:underline;text-underline-offset:4px;">Chercher une autre commande</button>
                    </div>
                </div>

                <div id="wpt-awaiting" style="display:none;margin-top:20px;padding:18px 20px;border-radius:16px;background:#FFFBEB;border:1.5px solid #F59E0B;color:#92400E;">
                    <div style="font-weight:800;font-size:16px;margin-bottom:4px;">À régler au comptoir</div>
                    <div id="wpt-awaiting-msg" style="font-size:14.5px;"></div>
                </div>

                <div id="wpt-cancelled" style="display:none;margin-top:20px;padding:18px 20px;border-radius:16px;background:#FEF2F2;border:1.5px solid #EF4444;color:#991B1B;">
                    <div style="font-weight:800;font-size:16px;margin-bottom:4px;">Commande annulée</div>
                    <div id="wpt-cancelled-msg" style="font-size:14.5px;margin-bottom:12px;"></div>
                    <?php if ( $phone ) : ?>
                        <a href="tel:<?php echo esc_attr( preg_replace( '/\s+/', '', $phone ) ); ?>" class="v8-btn-cta" style="min-height:42px;padding:10px 18px;font-size:14px;">Appeler le restaurant</a>
                    <?php endif; ?>
                </div>

                <div id="wpt-timeline" class="ph-track-steps">
                    <div class="ph-track-step" id="wpt-s1">
                        <span class="ph-track-step-num">1</span>
                        <strong style="display:block;font-size:15px;">Validée</strong>
                        <span style="font-size:13px;color:var(--ph-text-muted);">Commande enregistrée</span>
                    </div>
                    <div class="ph-track-step" id="wpt-s2">
                        <span class="ph-track-step-num">2</span>
                        <strong style="display:block;font-size:15px;">En préparation</strong>
                        <span style="font-size:13px;color:var(--ph-text-muted);">Préparée minute</span>
                    </div>
                    <div class="ph-track-step" id="wpt-s3">
                        <span class="ph-track-step-num">3</span>
                        <strong style="display:block;font-size:15px;">Prête</strong>
                        <span style="font-size:13px;color:var(--ph-text-muted);">Disponible au retrait</span>
                    </div>
                </div>
            </div>

            <div class="ph-track-card">
                <h2 style="font-size:19px;margin:0 0 12px;">Articles commandés</h2>
                <ul id="wpt-items" class="ph-track-items"></ul>
                <div style="display:flex;justify-content:space-between;align-items:center;padding-top:16px;margin-top:8px;border-top:1.5px solid var(--ph-border);font-size:19px;font-weight:800;font-variant-numeric:tabular-nums;">
                    <span>Total TTC</span>
                    <span id="wpt-total" style="color:var(--ph-primary);">0,00 &euro;</span>
                </div>
            </div>

            <div id="wpt-google-review" class="ph-track-card" style="display:none;background:linear-gradient(145deg,#FFFBEB,#FFFFFF);border-color:rgba(245,158,11,0.35);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;">
                    <div>
                        <div style="color:#F59E0B;font-size:18px;letter-spacing:2px;margin-bottom:4px;">&#9733;&#9733;&#9733;&#9733;&#9733;</div>
                        <strong style="font-size:17px;display:block;">Vous vous êtes régalé ?</strong>
                        <div id="wpt-google-inc" style="font-size:14px;color:var(--ph-text-muted);margin-top:2px;">Votre avis 5★ aide énormément notre équipe !</div>
                    </div>
                    <a id="wpt-google-btn" href="#" target="_blank" rel="noopener noreferrer" class="v8-btn-cta">Laisser un avis 5★ sur Google</a>
                </div>
            </div>

            <div class="ph-track-card" style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;">
                <div>
                    <strong style="font-size:16px;display:block;"><?php echo esc_html( $brand_name ); ?></strong>
                    <?php if ( $address ) : ?><div style="font-size:14px;color:var(--ph-text-muted);margin-top:2px;"><?php echo esc_html( $address ); ?></div><?php endif; ?>
                    <?php if ( $hours ) : ?><div style="font-size:13px;color:var(--ph-text-muted);margin-top:2px;"><?php echo esc_html( $hours ); ?></div><?php endif; ?>
                </div>
                <div style="display:flex;gap:10px;flex-wrap:wrap;">
                    <?php if ( $maps_url ) : ?>
                        <a href="<?php echo esc_url( $maps_url ); ?>" target="_blank" rel="noopener noreferrer" class="v8-btn-outline" style="color:var(--ph-text);border-color:var(--ph-border);">Itinéraire</a>
                    <?php endif; ?>
                    <?php if ( $phone ) : ?>
                        <a href="tel:<?php echo esc_attr( preg_replace( '/\s+/', '', $phone ) ); ?>" class="v8-btn-cta">Appeler</a>
                    <?php endif; ?>
                    <a href="<?php echo esc_url( $order_url ); ?>" class="v8-btn-outline" style="color:var(--ph-text);border-color:var(--ph-border);">Retour à la carte</a>
                </div>
            </div>
        </section>
    </div>
</main>

<script>
(function () {
    const NODE_URL = <?php echo wp_json_encode( $node_url ); ?>;
    const TENANT_ID = <?php echo wp_json_encode( $tenant_id ); ?>;
    let activeOrderId = <?php echo wp_json_encode( preg_replace( '/[^a-zA-Z0-9_-]/', '', ltrim( $init_order, '#' ) ), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ); ?>;
    if (!activeOrderId) {
        try { activeOrderId = localStorage.getItem('ph_last_tracked_order_' + TENANT_ID) || localStorage.getItem('ph_last_tracked_order') || ''; } catch (e) {}
    }

    const searchCard = document.getElementById('wpt-search-card');
    const orderView = document.getElementById('wpt-order-view');
    const errEl = document.getElementById('wpt-error');
    const inp = document.getElementById('wpt-order-input');

    function esc(s) { return String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m])); }
    function fmtEur(v) { return (parseFloat(v || 0) || 0).toFixed(2).replace('.', ',') + ' €'; }

    function render(o) {
        searchCard.style.display = 'none';
        orderView.style.display = 'flex';
        errEl.style.display = 'none';
        const num = String(o.order_number || o.id);
        const bipLabel = o.bipper_number ? (' • 🔔 Bipeur #' + String(o.bipper_number)) : '';
        document.getElementById('wpt-order-title').textContent = 'Commande #' + num;
        document.getElementById('wpt-order-meta').textContent = (o.table_number ? ('Table ' + o.table_number) : (o.service || 'À emporter')) + (o.client_name ? (' • ' + o.client_name) : '') + bipLabel;

        const lc = String(o.lifecycle_status || '').toUpperCase();
        const st = String(o.kds_stage || o.stage || 'prep').toLowerCase();
        const isAwaiting = lc === 'AWAITING_PAYMENT' || st === 'awaiting_payment';
        const isCancelled = lc === 'CANCELLED' || o.status === 'cancelled';
        const isReady = !isCancelled && !isAwaiting && (st === 'ready' || st === 'completed' || lc === 'READY' || lc === 'COMPLETED');

        document.getElementById('wpt-awaiting').style.display = isAwaiting ? 'block' : 'none';
        document.getElementById('wpt-cancelled').style.display = isCancelled ? 'block' : 'none';
        document.getElementById('wpt-timeline').style.display = (isAwaiting || isCancelled) ? 'none' : 'grid';

        const badge = document.getElementById('wpt-badge');
        if (isAwaiting) {
            badge.className = 'ph-track-badge ph-track-badge--warn';
            badge.textContent = 'À régler au comptoir';
            document.getElementById('wpt-awaiting-msg').textContent = `Présentez le numéro #${num} en caisse pour lancer la préparation.`;
        } else if (isCancelled) {
            badge.className = 'ph-track-badge ph-track-badge--cancel';
            badge.textContent = 'Annulée';
            document.getElementById('wpt-cancelled-msg').textContent = o.cancel_reason ? `Motif : ${o.cancel_reason}.` : 'Votre commande a été annulée.';
        } else if (isReady) {
            badge.className = 'ph-track-badge ph-track-badge--ok';
            badge.textContent = st === 'completed' ? 'Remise — Bon appétit' : 'Prête';
        } else {
            badge.className = 'ph-track-badge';
            badge.textContent = st === 'oven' ? 'En préparation' : 'Validée';
        }

        const s1 = document.getElementById('wpt-s1');
        const s2 = document.getElementById('wpt-s2');
        const s3 = document.getElementById('wpt-s3');
        [s1, s2, s3].forEach(el => { el.className = 'ph-track-step'; });
        if (isReady) { s1.classList.add('is-done'); s2.classList.add('is-done'); s3.classList.add('is-done'); }
        else if (st === 'oven') { s1.classList.add('is-done'); s2.classList.add('is-active'); }
        else { s1.classList.add('is-active'); }

        const items = Array.isArray(o.items) && o.items.length ? o.items : (Array.isArray(o.line_items) ? o.line_items : []);
        document.getElementById('wpt-items').innerHTML = items.map(it => {
            const sub = [it.format || it.size, it.crust, it.menu_tier, it.menu_side, it.menu_drink, it.note].filter(Boolean).join(' • ');
            return `<li><div><strong>${Number(it.quantity || 1)}× ${esc(it.name)}</strong>${sub ? `<div style="font-size:13px;color:var(--ph-text-muted);">${esc(sub)}</div>` : ''}</div><strong class="ph-tabular">${fmtEur(it.total || it.price)}</strong></li>`;
        }).join('');
        document.getElementById('wpt-total').textContent = fmtEur(o.total);
        const gBox = document.getElementById('wpt-google-review');
        const gBtn = document.getElementById('wpt-google-btn');
        const gInc = document.getElementById('wpt-google-inc');
        const revUrl = String(o.google_review_url || '').trim();
        if (gBox && gBtn) {
            if (isReady && /^https:\/\//i.test(revUrl)) {
                gBtn.href = revUrl;
                if (gInc && o.google_review_incentive) gInc.textContent = o.google_review_incentive;
                gBox.style.display = 'block';
            } else {
                gBox.style.display = 'none';
            }
        }
    }

    async function fetchTrack(id) {
        const clean = String(id || '').replace(/^#/, '').trim();
        if (!clean || !NODE_URL) return;
        activeOrderId = clean;
        try {
            const res = await fetch(NODE_URL + '/api/orders/' + encodeURIComponent(clean) + '/track?tenant=' + encodeURIComponent(TENANT_ID));
            if (!res.ok) throw new Error('404');
            const data = await res.json();
            try { localStorage.setItem('ph_last_tracked_order_' + TENANT_ID, clean); } catch (e) {}
            render(data);
        } catch (e) {
            orderView.style.display = 'none';
            searchCard.style.display = 'block';
            errEl.style.display = 'block';
        }
    }

    document.getElementById('wpt-search-form').addEventListener('submit', function (e) {
        e.preventDefault();
        if (inp.value.trim()) fetchTrack(inp.value.trim());
    });
    document.getElementById('wpt-other-btn').addEventListener('click', function () {
        orderView.style.display = 'none';
        searchCard.style.display = 'block';
        inp.value = '';
        inp.focus();
    });

    if (activeOrderId) {
        inp.value = activeOrderId;
        fetchTrack(activeOrderId);
    }
    setInterval(() => { if (activeOrderId && orderView.style.display !== 'none') fetchTrack(activeOrderId); }, 10000);
})();
</script>

<?php get_footer(); ?>
