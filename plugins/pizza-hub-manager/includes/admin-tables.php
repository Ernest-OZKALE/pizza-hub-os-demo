<?php
/**
 * Onglet « Tables & QR Codes » — Commande à table par QR Code & Chevalets imprimables.
 * Multi-Tenant : utilise dynamiquement node_endpoint et tenant_id de la configuration.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_get_default_tables() {
    $out = array();
    for ( $i = 1; $i <= 12; $i++ ) {
        $out[] = array(
            'number' => (string) $i,
            'label'  => 'Table ' . $i,
            'zone'   => $i <= 8 ? 'Salle' : 'Terrasse',
        );
    }
    return $out;
}

function pizza_hub_get_tables() {
    $saved = get_option( 'pizza_hub_tables', null );
    if ( ! is_array( $saved ) ) {
        $saved = pizza_hub_get_default_tables();
        update_option( 'pizza_hub_tables', $saved );
    }
    return $saved;
}

add_action( 'wp_ajax_pizza_hub_save_tables', 'pizza_hub_ajax_save_tables' );
function pizza_hub_ajax_save_tables() {
    check_ajax_referer( 'pizza_hub_ajax_nonce', 'nonce' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_send_json_error( array( 'message' => 'Accès refusé.' ), 403 );
    }
    $raw = isset( $_POST['tables'] ) ? json_decode( wp_unslash( $_POST['tables'] ), true ) : array();
    if ( ! is_array( $raw ) ) {
        wp_send_json_error( array( 'message' => 'Format tables invalide.' ), 400 );
    }
    $clean = array();
    $seen  = array();
    foreach ( $raw as $t ) {
        $num = sanitize_text_field( (string) ( $t['number'] ?? '' ) );
        $num = preg_replace( '/[^A-Za-z0-9_-]/', '', $num );
        if ( '' === $num || isset( $seen[ $num ] ) ) {
            continue;
        }
        $seen[ $num ] = true;
        $label        = sanitize_text_field( (string) ( $t['label'] ?? ( 'Table ' . $num ) ) );
        $zone         = sanitize_text_field( (string) ( $t['zone'] ?? 'Salle' ) );
        $clean[]      = array(
            'number' => $num,
            'label'  => $label ?: ( 'Table ' . $num ),
            'zone'   => $zone ?: 'Salle',
        );
    }
    update_option( 'pizza_hub_tables', $clean );
    wp_send_json_success( array( 'tables' => $clean, 'count' => count( $clean ) ) );
}

function pizza_hub_render_tables_tab( $ajax_nonce, $branding, $hardware ) {
    $tables      = pizza_hub_get_tables();
    $node_url    = rtrim( (string) ( $hardware['node_endpoint'] ?? '' ), '/' );
    $tenant_id   = sanitize_key( (string) ( $hardware['tenant_id'] ?? 'default' ) ) ?: 'default';
    $brand_name  = (string) ( $branding['brand_name'] ?? 'Mon Restaurant' );
    $logo_url    = (string) ( $branding['logo_url'] ?? '' );
    $primary     = (string) ( $branding['primary_color'] ?? '#D62828' );
    $base_app    = $node_url ?: rtrim( home_url(), '/' );
    $demo_t1_url = $base_app . '/app.html?tenant=' . rawurlencode( $tenant_id ) . '&table=1';
    $demo_pos    = $base_app . '/pos.html?tenant=' . rawurlencode( $tenant_id );
    $demo_qr_img = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=' . rawurlencode( $demo_t1_url );
    ?>
    <style>
        .ph-tables-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 16px; }
        .ph-table-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 16px; padding: 16px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.03); }
        .ph-table-zone { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; padding: 3px 10px; border-radius: 999px; background: #F3F4F6; color: #374151; }
        .ph-table-qr { width: 156px; height: 156px; border: 2px solid #111827; border-radius: 12px; padding: 6px; background: #FFFFFF; }
        #ph-print-tent-sheet { display: none; }
        @media print {
            body * { visibility: hidden !important; }
            #ph-print-tent-sheet, #ph-print-tent-sheet * { visibility: visible !important; }
            #ph-print-tent-sheet {
                display: grid !important;
                grid-template-columns: repeat(2, 1fr);
                gap: 14mm;
                position: fixed;
                inset: 0;
                padding: 10mm;
                background: #FFFFFF;
                z-index: 999999;
            }
            .ph-tent-card {
                border: 2.5px solid #111827;
                border-radius: 14px;
                padding: 16px 14px;
                text-align: center;
                page-break-inside: avoid;
                break-inside: avoid;
            }
        }
    </style>

    <!-- COIN EXEMPLE & TEST RAPIDE (10 SECONDES) -->
    <div class="ph-card" style="background:linear-gradient(135deg,#FFFFFF 0%,#FEF2F2 100%);border:2px solid <?php echo esc_attr( $primary ); ?>;margin-bottom:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap;">
            <div style="flex:1;min-width:260px;">
                <span style="display:inline-block;background:<?php echo esc_attr( $primary ); ?>;color:#FFFFFF;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;padding:4px 10px;border-radius:999px;margin-bottom:8px;">🎯 Coin Exemple &amp; Test Rapide</span>
                <h2 class="ph-card-title" style="margin:0 0 6px 0;">Testez le panier partagé Table 1 en 10 secondes</h2>
                <p style="margin:0 0 14px 0;color:#4B5563;font-size:13px;line-height:1.5;">
                    Scannez le QR Code ci-contre avec votre téléphone, ou ouvrez <strong>Client A</strong> et <strong>Client B</strong> ci-dessous pour voir les plats se synchroniser en direct dans le panier commun, puis encaissez sur la <strong>Caisse POS</strong>.
                </p>
                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                    <a href="<?php echo esc_url( $demo_t1_url ); ?>" target="ph_table1_client_a" class="ph-btn" style="background:<?php echo esc_attr( $primary ); ?>;color:#FFFFFF;">📱 Ouvrir Table 1 (Client A)</a>
                    <a href="<?php echo esc_url( $demo_t1_url ); ?>" target="ph_table1_client_b" class="ph-btn" style="background:#111827;color:#FFFFFF;">📱 Ouvrir Table 1 (Client B)</a>
                    <a href="<?php echo esc_url( $demo_pos ); ?>" target="_blank" class="ph-btn" style="background:#FFFFFF;color:#111827;border:1px solid #CBD5E1;">💳 Ouvrir la Caisse POS</a>
                </div>
            </div>
            <div style="background:#FFFFFF;border:2px solid #111827;border-radius:16px;padding:12px 16px;text-align:center;flex-shrink:0;box-shadow:0 8px 20px rgba(0,0,0,0.06);">
                <div style="font-size:11px;font-weight:900;color:<?php echo esc_attr( $primary ); ?>;text-transform:uppercase;margin-bottom:4px;">EXEMPLE • TABLE 1</div>
                <img src="<?php echo esc_url( $demo_qr_img ); ?>" alt="QR Exemple Table 1" style="width:132px;height:132px;display:block;margin:0 auto;">
                <div style="font-size:10px;font-weight:700;color:#6B7280;margin-top:4px;">Scannez avec votre mobile</div>
            </div>
        </div>
    </div>

    <div class="ph-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;margin-bottom:16px;">
            <div>
                <h2 class="ph-card-title" style="margin-bottom:4px;">Tables &amp; QR Codes — Commande à Table (Panier Partagé Live)</h2>
                <p style="margin:0;color:#6B7280;font-size:13px;">
                    Chaque convive scanne le QR Code de sa table : les commandes se synchronisent en direct dans un panier commun et remontent sur le KDS et la Caisse POS.
                </p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" onclick="phPrintAllTents()" class="ph-btn" style="background:#111827;color:#FFFFFF;">
                    🖨️ Imprimer les chevalets QR
                </button>
            </div>
        </div>

        <?php if ( empty( $node_url ) ) : ?>
            <div style="background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;border-radius:12px;padding:12px 14px;margin-bottom:16px;font-size:13px;font-weight:700;">
                Configurez d'abord l'URL de votre serveur temps réel dans l'onglet « Réglages &amp; Stripe » pour activer les liens QR.
            </div>
        <?php endif; ?>

        <!-- Ajout rapide & Générateur 1..N -->
        <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:14px;display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin-bottom:18px;">
            <div>
                <label class="ph-label">Numéro de table</label>
                <input type="text" id="ph-new-table-num" class="ph-input" style="max-width:110px;" placeholder="Ex: 13">
            </div>
            <div>
                <label class="ph-label">Zone</label>
                <select id="ph-new-table-zone" class="ph-input" style="max-width:140px;">
                    <option value="Salle">Salle</option>
                    <option value="Terrasse">Terrasse</option>
                    <option value="VIP / Étage">VIP / Étage</option>
                </select>
            </div>
            <button type="button" onclick="phAddTable()" class="ph-btn" style="background:<?php echo esc_attr( $primary ); ?>;color:#FFFFFF;">+ Ajouter la table</button>

            <div style="margin-left:auto;display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;">
                <div>
                    <label class="ph-label">Génération rapide (1 à N)</label>
                    <input type="number" id="ph-bulk-table-count" min="1" max="80" value="20" class="ph-input" style="max-width:90px;">
                </div>
                <button type="button" onclick="phBulkGenerateTables()" class="ph-btn" style="background:#FFFFFF;color:#111827;border:1px solid #CBD5E1;">Générer 1 à N</button>
            </div>
        </div>

        <div id="ph-tables-fb" style="display:none;margin-bottom:14px;padding:10px 14px;border-radius:10px;font-size:12px;font-weight:700;"></div>
        <div id="ph-tables-grid" class="ph-tables-grid"></div>
    </div>

    <!-- Zone dédiée à l'impression des chevalets QR -->
    <div id="ph-print-tent-sheet"></div>

    <script>
    (function() {
        const AJAX_URL   = "<?php echo esc_js( admin_url( 'admin-ajax.php' ) ); ?>";
        const NONCE      = "<?php echo esc_js( $ajax_nonce ); ?>";
        const NODE_URL   = "<?php echo esc_js( $node_url ); ?>";
        const TENANT_ID  = "<?php echo esc_js( $tenant_id ); ?>";
        const BRAND_NAME = "<?php echo esc_js( $brand_name ); ?>";
        const LOGO_URL   = "<?php echo esc_js( $logo_url ); ?>";
        const PRIMARY    = "<?php echo esc_js( $primary ); ?>";
        let tables       = <?php echo wp_json_encode( array_values( $tables ) ); ?>;

        function esc(s) {
            return String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
        }

        function buildTableUrl(num) {
            const base = NODE_URL || window.location.origin;
            return base + '/app.html?tenant=' + encodeURIComponent(TENANT_ID) + '&table=' + encodeURIComponent(num);
        }

        function buildQrImg(url, size) {
            return 'https://api.qrserver.com/v1/create-qr-code/?size=' + size + 'x' + size + '&margin=6&data=' + encodeURIComponent(url);
        }

        function showFb(msg, isErr) {
            const fb = document.getElementById('ph-tables-fb');
            fb.style.display = 'block';
            fb.style.background = isErr ? '#FEF2F2' : '#ECFDF5';
            fb.style.color = isErr ? '#991B1B' : '#065F46';
            fb.textContent = msg;
        }

        async function persistTables() {
            const res = await fetch(AJAX_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({ action: 'pizza_hub_save_tables', nonce: NONCE, tables: JSON.stringify(tables) })
            });
            const json = await res.json();
            if (json.success) {
                tables = json.data.tables || [];
                renderTables();
                showFb('✓ ' + tables.length + ' table(s) enregistrée(s).', false);
            } else {
                showFb(json.data?.message || 'Erreur lors de la sauvegarde.', true);
            }
        }

        function renderTables() {
            const grid = document.getElementById('ph-tables-grid');
            if (!tables.length) {
                grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:30px;color:#6B7280;font-weight:600;">Aucune table configurée. Utilisez « Générer 1 à N » ci-dessus.</div>';
                return;
            }
            grid.innerHTML = tables.map((t, idx) => {
                const url = buildTableUrl(t.number);
                const qr  = buildQrImg(url, 220);
                return `
                    <div class="ph-table-card">
                        <div style="width:100%;display:flex;justify-content:space-between;align-items:center;">
                            <span class="ph-table-zone">${esc(t.zone || 'Salle')}</span>
                            <button type="button" onclick="phRemoveTable(${idx})" style="border:none;background:#FEF2F2;color:#DC2626;border-radius:8px;padding:3px 8px;font-size:11px;font-weight:800;cursor:pointer;">Suppr.</button>
                        </div>
                        <div style="font-size:22px;font-weight:900;color:#111827;line-height:1;">TABLE ${esc(t.number)}</div>
                        <img class="ph-table-qr" src="${esc(qr)}" alt="QR Table ${esc(t.number)}" loading="lazy" />
                        <div style="display:flex;gap:6px;width:100%;">
                            <a href="${esc(url)}" target="_blank" class="ph-btn" style="flex:1;background:#F3F4F6;color:#111827;font-size:11px;padding:7px 8px;">Tester</a>
                            <button type="button" onclick="phPrintSingleTent(${idx})" class="ph-btn" style="flex:1;background:#111827;color:#FFFFFF;font-size:11px;padding:7px 8px;">🖨️ Chevalet</button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        function renderPrintSheet(subset) {
            const sheet = document.getElementById('ph-print-tent-sheet');
            sheet.innerHTML = subset.map(t => {
                const url = buildTableUrl(t.number);
                const qr  = buildQrImg(url, 320);
                return `
                    <div class="ph-tent-card">
                        ${LOGO_URL ? `<img src="${esc(LOGO_URL)}" alt="" style="height:42px;object-fit:contain;margin:0 auto 6px;display:block;">` : ''}
                        <div style="font-size:15px;font-weight:900;letter-spacing:0.04em;text-transform:uppercase;color:#111827;">${esc(BRAND_NAME)}</div>
                        <div style="display:inline-block;margin:8px 0 4px;padding:4px 16px;border-radius:999px;background:${esc(PRIMARY)};color:#FFFFFF;font-size:20px;font-weight:900;">TABLE ${esc(t.number)}</div>
                        <div style="font-size:11px;font-weight:700;color:#6B7280;text-transform:uppercase;margin-bottom:10px;">${esc(t.zone || 'Salle')}</div>
                        <img src="${esc(qr)}" alt="QR Table ${esc(t.number)}" style="width:190px;height:190px;display:block;margin:0 auto 10px;border:2px solid #111827;border-radius:10px;padding:6px;" />
                        <div style="font-size:14px;font-weight:900;color:#111827;">Scannez pour commander à table</div>
                        <div style="font-size:11px;color:#4B5563;margin-top:3px;">Panier partagé entre amis • Paiement en ligne ou au comptoir</div>
                    </div>
                `;
            }).join('');
            setTimeout(() => window.print(), 250);
        }

        window.phAddTable = function() {
            const num = (document.getElementById('ph-new-table-num').value || '').trim().replace(/[^A-Za-z0-9_-]/g, '');
            const zone = document.getElementById('ph-new-table-zone').value || 'Salle';
            if (!num) { showFb('Indiquez un numéro de table (ex: 13).', true); return; }
            if (tables.some(t => String(t.number) === num)) { showFb('La table ' + num + ' existe déjà.', true); return; }
            tables.push({ number: num, label: 'Table ' + num, zone });
            document.getElementById('ph-new-table-num').value = '';
            persistTables();
        };

        window.phRemoveTable = function(idx) {
            tables.splice(idx, 1);
            persistTables();
        };

        window.phBulkGenerateTables = function() {
            const n = Math.max(1, Math.min(80, parseInt(document.getElementById('ph-bulk-table-count').value || '20', 10)));
            const next = [];
            for (let i = 1; i <= n; i++) {
                const ex = tables.find(t => String(t.number) === String(i));
                next.push(ex || { number: String(i), label: 'Table ' + i, zone: i <= Math.ceil(n * 0.7) ? 'Salle' : 'Terrasse' });
            }
            tables = next;
            persistTables();
        };

        window.phPrintAllTents = function() {
            if (!tables.length) { showFb('Aucune table à imprimer.', true); return; }
            renderPrintSheet(tables);
        };

        window.phPrintSingleTent = function(idx) {
            if (!tables[idx]) return;
            renderPrintSheet([tables[idx]]);
        };

        renderTables();
    })();
    </script>
    <?php
}
