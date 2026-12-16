<?php
/**
 * Onglet Borne Tactile v4 — Intégré nativement dans Contrôle Total & Modules.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

$hw_k         = get_option( 'pizza_hub_hardware', array() );
$node_k_url   = rtrim( (string) ( $hw_k['node_endpoint'] ?? 'https://pizza.nodecore.dev' ), '/' ) ?: 'https://pizza.nodecore.dev';
$tenant_k_id  = sanitize_key( $hw_k['tenant_id'] ?? 'default' ) ?: 'default';
$kiosk_prev_u = $node_k_url . '/kiosk.html?tenant=' . rawurlencode( $tenant_k_id ) . '&studio_preview=1';
$kiosk_live_u = $node_k_url . '/kiosk.html?tenant=' . rawurlencode( $tenant_k_id );
$cur_preset   = (string) ( $m['kioskThemePreset'] ?? 'classic' );

$k_themes = array(
    'poke'      => array( 'New York Market', 'Rail verre dépoli haut, 2 grandes cartes, vert forêt profond & îlot obsidienne', '#14532D', '#F5F6F5', '#FFFFFF', '#111815', '#FFFFFF', 'Plus Jakarta Sans', 22, 999, 2, 'shadow', '#14532D', 'top', 'pill-slide', 'split-promo', 'cover', 220, 22, 224, 'clean', '#FFFFFF', '#111815', 'floating', '#111815', '#FFFFFF', 'plain', 'cards-2col', 700 ),
    'mcdo'      => array( 'NextGen Order Wall', '3 colonnes blanc architectural, plats détourés, or satiné & plateau à droite', '#111317', '#FFFFFF', '#FFFFFF', '#111317', '#F7F8FA', 'Plus Jakarta Sans', 18, 12, 2, 'bordered', '#C69214', 'left', 'pill-slide', 'split-promo', 'contain', 168, 16, 196, 'clean', '#FFFFFF', '#111317', 'full', '#FFFFFF', '#111317', 'pill', 'cards-2col', 800 ),
    'izakaya'   => array( 'Tokyo Shokuken Grid', 'Matrice 4 colonnes A1/B2, obsidienne mate, touches champagne & jetons ticket', '#C9A962', '#0B0C0F', '#14161B', '#F4F4F5', '#0F1115', 'DM Sans', 10, 8, 4, 'compact', '#C9A962', 'top', 'minimal', 'minimal-brand', 'cover', 144, 12, 200, 'dark', '#0B0C0F', '#F4F4F5', 'full', '#0F1115', '#F4F4F5', 'plain', 'split-vertical', 700 ),
    'bk'        => array( 'Flame Pop-Out Diner', 'Photos débordantes 2 plans, vitrine panoramique, espresso & terre cuite', '#B8321A', '#F4F3F1', '#FFFFFF', '#1F1410', '#FFFFFF', 'Rubik', 22, 999, 3, 'shadow', '#C2591A', 'left', 'blocks', 'video-fullscreen', 'cover', 184, 20, 216, 'dark', '#1F1410', '#FFFFFF', 'full', '#1F1410', '#FFFFFF', 'plain', 'cards-2col', 800 ),
    'trattoria' => array( 'Trattoria Artisan Table', 'Liste éditoriale horizontale filets 1px, travertin, Barolo & volet Ingrédients', '#8E1B1B', '#F6F6F4', '#FFFFFF', '#18181B', '#FFFFFF', 'Plus Jakarta Sans', 12, 10, 2, 'bordered', '#8E1B1B', 'left', 'minimal', 'split-promo', 'cover', 136, 10, 216, 'clean', '#FFFFFF', '#18181B', 'minimal', '#FFFFFF', '#18181B', 'plain', 'list-large', 800 ),
    'sweet'     => array( 'Seoul K-Café Gallery', 'Galerie portrait 3:4 blanc pur, curseur bois de rose & dock verre dépoli', '#111113', '#FFFFFF', '#F4F4F6', '#111113', '#FFFFFF', 'Outfit', 14, 10, 3, 'photo-top', '#9D174D', 'top', 'minimal', 'split-promo', 'cover', 240, 24, 220, 'clean', '#FFFFFF', '#111113', 'floating', '#FFFFFF', '#111113', 'plain', 'cards-2col', 600 ),
    'neon'      => array( 'Cantina Night Urban', 'Nocturne ardoise profonde, liseré supérieur tactile, ambre brûlé & jauge d\'intensité', '#D95B26', '#0D0E12', '#161820', '#F4F4F6', '#0A0B0E', 'Rubik', 8, 8, 3, 'bordered', '#E5B869', 'left', 'blocks', 'video-fullscreen', 'cover', 176, 14, 216, 'dark', '#0A0B0E', '#F4F4F6', 'full', '#0A0B0E', '#F4F4F6', 'plain', 'cards-2col', 800 ),
    'kraft'     => array( 'Atelier Boulanger', 'Grille architecturale 1px sans ombre, pierre minérale, bronze & bandeau horaire du jour', '#292524', '#F5F5F3', '#FFFFFF', '#1C1917', '#EFEFED', 'Plus Jakarta Sans', 8, 6, 3, 'bordered', '#78350F', 'left', 'minimal', 'minimal-brand', 'contain', 168, 12, 210, 'clean', '#FFFFFF', '#1C1917', 'minimal', '#FFFFFF', '#1C1917', 'plain', 'list-large', 700 ),
    'chicken'   => array( 'Grab & Go Express', 'En-tête carmin profond, grille 4 colonnes dense & filtres express nutrition / moins de 10 €', '#991B1B', '#FFFFFF', '#F8F9FA', '#111827', '#F3F4F6', 'Rubik', 10, 8, 4, 'compact', '#111827', 'left', 'blocks', 'classic', 'cover', 142, 10, 192, 'primary', '#991B1B', '#FFFFFF', 'full', '#FFFFFF', '#111827', 'plain', 'cards-2col', 800 ),
    'brasserie' => array( 'Grande Brasserie', 'Vert sapin profond, filets laiton satiné & bandeau panoramique Suggestion du Chef', '#122B22', '#F7F7F5', '#FFFFFF', '#141917', '#122B22', 'DM Sans', 8, 6, 3, 'bordered', '#B5945B', 'left', 'minimal', 'minimal-brand', 'cover', 176, 16, 224, 'primary', '#122B22', '#F7F7F5', 'minimal', '#FFFFFF', '#141917', 'plain', 'list-large', 700 ),
);
?>
<script>
window.PH_K4_CFG = <?php echo wp_json_encode( array(
    'ajaxUrl'  => admin_url( 'admin-ajax.php' ),
    'nodeUrl'  => $node_k_url,
    'tenantId' => $tenant_k_id,
) ); ?>;
</script>

<section class="ph-cc-pane <?php echo 'kiosk' === $active_sub ? 'is-active' : ''; ?>" data-cc-pane="kiosk">
<div id="ph-k4-shell">
    <div class="ph-k4-toolbar">
        <div class="ph-k4-group">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;cursor:pointer;background:#FFFFFF;border:1px solid #CBD5E1;padding:6px 10px;border-radius:8px;">
                <input type="checkbox" name="ph_mod[enableKiosk]" value="1" <?php checked( ! empty( $m['enableKiosk'] ) ); ?>>
                Borne active
            </label>
            <span id="ph-k4-conn-badge" class="ph-k4-badge">Connexion aperçu...</span>
        </div>
        <div class="ph-k4-group">
            <button type="button" id="ph-k4-undo" class="ph-k4-btn" title="Ctrl+Z">Annuler</button>
            <button type="button" id="ph-k4-redo" class="ph-k4-btn" title="Ctrl+Shift+Z">Rétablir</button>
            <button type="button" id="ph-k4-fs" class="ph-k4-btn">Plein Écran</button>
            <button type="button" id="ph-k4-save-btn" class="ph-k4-btn is-primary">Enregistrer &amp; Publier</button>
        </div>
    </div>

    <div class="ph-k4-grid">
        <div class="ph-k4-left">
            <div class="ph-k4-search-bar">
                <input type="search" id="ph-k4-setting-search" placeholder="Rechercher un réglage (ex. prix, vidéo, panier, couleur, allergène)...">
                <button type="button" id="ph-k4-setting-clear" class="ph-k4-btn" style="display:none;">Effacer</button>
            </div>
            <div id="ph-k4-inspector-card" class="ph-k4-inspector-card" style="display:none;">
                <div class="ph-k4-insp-head">
                    <div>
                        <div class="ph-k4-insp-title" id="ph-k4-insp-title">Zone sélectionnée</div>
                        <div class="ph-k4-insp-sub" id="ph-k4-insp-sub">Modifiez directement cette zone ci-dessous</div>
                    </div>
                    <button type="button" id="ph-k4-insp-close" class="ph-k4-btn">Fermer</button>
                </div>
                <div id="ph-k4-insp-fields" class="ph-k4-insp-fields"></div>
            </div>
            <nav class="ph-k4-tabs" aria-label="Sections Borne Tactile">
                <button type="button" class="ph-k4-tab is-active" data-tab="style" data-screen="menu">Designs &amp; Couleurs</button>
                <button type="button" class="ph-k4-tab" data-tab="attract" data-screen="splash">Écran d'Accueil</button>
                <button type="button" class="ph-k4-tab" data-tab="flow" data-screen="service">Parcours &amp; Paiement</button>
                <button type="button" class="ph-k4-tab" data-tab="catalog" data-screen="menu">Plats &amp; Barres</button>
                <button type="button" class="ph-k4-tab" data-tab="devices" data-screen="menu">Bornes &amp; Sauvegarde</button>
            </nav>

            <div class="ph-k4-body">
                <!-- THÈME & STYLE -->
                <div class="ph-k4-pane is-active" data-pane="style">
                    <div class="ph-k4-h">Designs Complets Prêts à l'Emploi</div>
                    <p class="ph-k4-desc">Chaque design métamorphose toute la borne (menu, cartes, panier et animations). Vous pouvez ensuite ajuster vos couleurs et textes librement.</p>
                    <input type="hidden" id="k4_preset" class="k4-live" name="ph_mod[kioskThemePreset]" value="<?php echo esc_attr( $cur_preset ); ?>">
                    <div class="ph-k4-themes">
                        <?php foreach ( $k_themes as $kt_id => $kt ) : ?>
                            <button type="button" class="ph-k4-card-btn ph-k4-tpl <?php echo $cur_preset === $kt_id ? 'is-active' : ''; ?>"
                                data-id="<?php echo esc_attr( $kt_id ); ?>"
                                data-primary="<?php echo esc_attr( $kt[2] ); ?>" data-bg="<?php echo esc_attr( $kt[3] ); ?>"
                                data-cardbg="<?php echo esc_attr( $kt[4] ); ?>" data-text="<?php echo esc_attr( $kt[5] ); ?>"
                                data-side="<?php echo esc_attr( $kt[6] ); ?>" data-font="<?php echo esc_attr( $kt[7] ); ?>"
                                data-cr="<?php echo (int) $kt[8]; ?>" data-br="<?php echo (int) $kt[9]; ?>"
                                data-cols="<?php echo (int) $kt[10]; ?>" data-cstyle="<?php echo esc_attr( $kt[11] ); ?>"
                                data-accent="<?php echo esc_attr( $kt[12] ); ?>" data-nav="<?php echo esc_attr( $kt[13] ); ?>"
                                data-catstyle="<?php echo esc_attr( $kt[14] ); ?>" data-attract="<?php echo esc_attr( $kt[15] ); ?>"
                                data-fit="<?php echo esc_attr( $kt[16] ); ?>" data-photoh="<?php echo (int) $kt[17]; ?>"
                                data-gap="<?php echo (int) $kt[18]; ?>" data-sidew="<?php echo (int) $kt[19]; ?>"
                                data-hstyle="<?php echo esc_attr( $kt[20] ); ?>" data-hbg="<?php echo esc_attr( $kt[21] ); ?>"
                                data-htxt="<?php echo esc_attr( $kt[22] ); ?>" data-dstyle="<?php echo esc_attr( $kt[23] ); ?>"
                                data-dbg="<?php echo esc_attr( $kt[24] ); ?>" data-dtxt="<?php echo esc_attr( $kt[25] ); ?>"
                                data-pbadge="<?php echo esc_attr( $kt[26] ); ?>" data-svclayout="<?php echo esc_attr( $kt[27] ); ?>"
                                data-hweight="<?php echo (int) $kt[28]; ?>">
                                <div style="display:flex;flex-direction:<?php echo 'top' === $kt[13] ? 'column' : 'row'; ?>;height:24px;border-radius:5px;overflow:hidden;border:1px solid #E2E8F0;margin-bottom:6px;">
                                    <span style="<?php echo 'top' === $kt[13] ? 'height:7px;width:100%;' : 'width:22%;height:100%;'; ?>background:<?php echo esc_attr( $kt[6] ); ?>;"></span>
                                    <span style="flex:1;background:<?php echo esc_attr( $kt[3] ); ?>;display:flex;align-items:center;justify-content:space-between;padding:0 5px;">
                                        <span style="width:16px;height:9px;border-radius:2px;background:<?php echo esc_attr( $kt[4] ); ?>;border:1px solid rgba(0,0,0,0.08);"></span>
                                        <span style="width:14px;height:7px;border-radius:<?php echo (int) $kt[9] > 20 ? '99px' : '2px'; ?>;background:<?php echo esc_attr( $kt[2] ); ?>;"></span>
                                    </span>
                                    <?php if ( 'mcdo' === $kt_id ) : ?>
                                        <span style="width:24%;height:100%;background:#F8FAFC;border-left:1px solid #E2E8F0;"></span>
                                    <?php endif; ?>
                                </div>
                                <div><?php echo esc_html( $kt[0] ); ?></div>
                                <div style="font-size:10.5px;font-weight:500;color:#64748B;margin-top:2px;"><?php echo esc_html( $kt[1] ); ?></div>
                            </button>
                        <?php endforeach; ?>
                    </div>

                    <div class="ph-k4-h">Ambiance en 1 Clic (Assistant Visuel)</div>
                    <p class="ph-k4-desc">Sélectionnez l'ambiance souhaitée : les couleurs, polices, arrondis et ombres s'ajustent ensemble tout en restant lisibles.</p>
                    <div class="ph-k4-chips-2" style="margin-bottom:14px;">
                        <button type="button" class="ph-k4-btn ph-k4-mood" data-mood="warm">Chaleureuse &amp; Gourmande</button>
                        <button type="button" class="ph-k4-btn ph-k4-mood" data-mood="modern">Moderne &amp; Épurée</button>
                        <button type="button" class="ph-k4-btn ph-k4-mood" data-mood="street">Nocturne &amp; Street</button>
                        <button type="button" class="ph-k4-mood ph-k4-btn" data-mood="fresh">Fraîche &amp; Naturelle</button>
                    </div>

                    <div class="ph-k4-h">Palettes Métier &amp; Couleurs</div>
                    <p class="ph-k4-desc">Partez d'une palette sectorielle ou choisissez votre couleur principale puis cliquez sur Harmoniser.</p>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                        <div id="ph-k4-wcag" class="ph-k4-wcag" style="flex:1;margin-bottom:0;">Contraste vérifié</div>
                        <button type="button" id="ph-k4-fix-contrast" class="ph-k4-btn" style="display:none;color:#B91C1C;border-color:#FECACA;">Corriger le contraste</button>
                    </div>
                    <div class="ph-k4-chips-2" style="margin-bottom:10px;">
                        <button type="button" id="ph-k4-harmony-light" class="ph-k4-btn">Harmoniser (Mode Clair)</button>
                        <button type="button" id="ph-k4-harmony-dark" class="ph-k4-btn">Harmoniser (Mode Sombre)</button>
                    </div>
                    <div class="ph-k4-chips-3" style="margin-bottom:12px;">
                        <button type="button" class="ph-k4-btn ph-k4-sector" data-p="#B91C1C" data-bg="#F8F7F4" data-card="#FFFFFF" data-txt="#1E293B" data-side="#FFFFFF">Pizzeria</button>
                        <button type="button" class="ph-k4-btn ph-k4-sector" data-p="#D62300" data-bg="#F5EBDC" data-card="#FFFDF9" data-txt="#29170D" data-side="#F5EBDC">Burger</button>
                        <button type="button" class="ph-k4-btn ph-k4-sector" data-p="#D4AF37" data-bg="#0F0F12" data-card="#1A1A20" data-txt="#F8FAFC" data-side="#141418">Sushi / Asie</button>
                        <button type="button" class="ph-k4-btn ph-k4-sector" data-p="#292524" data-bg="#F4F1EA" data-card="#FFFDF9" data-txt="#1C1917" data-side="#EFECE6">Boulangerie</button>
                        <button type="button" class="ph-k4-btn ph-k4-sector" data-p="#F97316" data-bg="#111827" data-card="#1F2937" data-txt="#F9FAFB" data-side="#0B1120">Tacos</button>
                        <button type="button" class="ph-k4-btn ph-k4-sector" data-p="#059669" data-bg="#F0FDF4" data-card="#FFFFFF" data-txt="#064E3B" data-side="#ECFDF5">Healthy</button>
                    </div>
                    <div class="ph-cc-grid-2">
                        <div class="ph-form-row"><label class="ph-label">Couleur principale</label><input id="k4_primary" class="ph-input k4-live" type="color" name="ph_mod[kioskPrimaryColor]" value="<?php echo esc_attr( $m['kioskPrimaryColor'] ?? '#D62828' ); ?>" style="height:38px;padding:3px;"></div>
                        <div class="ph-form-row"><label class="ph-label">Fond général</label><input id="k4_bg" class="ph-input k4-live" type="color" name="ph_mod[kioskBgColor]" value="<?php echo esc_attr( $m['kioskBgColor'] ?? '#F7F7F8' ); ?>" style="height:38px;padding:3px;"></div>
                        <div class="ph-form-row"><label class="ph-label">Fond cartes</label><input id="k4_card_bg" class="ph-input k4-live" type="color" name="ph_mod[kioskCardBgColor]" value="<?php echo esc_attr( $m['kioskCardBgColor'] ?? '#FFFFFF' ); ?>" style="height:38px;padding:3px;"></div>
                        <div class="ph-form-row"><label class="ph-label">Fond catégories</label><input id="k4_side_bg" class="ph-input k4-live" type="color" name="ph_mod[kioskSidebarBg]" value="<?php echo esc_attr( $m['kioskSidebarBg'] ?? '#FFFFFF' ); ?>" style="height:38px;padding:3px;"></div>
                        <div class="ph-form-row"><label class="ph-label">Couleur texte</label><input id="k4_text" class="ph-input k4-live" type="color" name="ph_mod[kioskTextColor]" value="<?php echo esc_attr( $m['kioskTextColor'] ?? '#0F172A' ); ?>" style="height:38px;padding:3px;"></div>
                        <div class="ph-form-row"><label class="ph-label">Couleur prix</label><input id="k4_price_col" class="ph-input k4-live" type="color" name="ph_mod[kioskPriceColor]" value="<?php echo esc_attr( ! empty( $m['kioskPriceColor'] ) ? $m['kioskPriceColor'] : ( $m['kioskPrimaryColor'] ?? '#D62828' ) ); ?>" style="height:38px;padding:3px;"></div>
                    </div>

                    <div class="ph-k4-h">Typographie</div>
                    <?php $cur_kf = (string) ( $m['kioskFontFamily'] ?? 'Plus Jakarta Sans' ); ?>
                    <input type="hidden" id="k4_font" class="k4-live" name="ph_mod[kioskFontFamily]" value="<?php echo esc_attr( $cur_kf ); ?>">
                    <div class="ph-k4-chips-2" style="margin-bottom:10px;">
                        <?php foreach ( array( 'Plus Jakarta Sans', 'Rubik', 'DM Sans', 'Fredoka', 'Outfit', 'Montserrat' ) as $ff ) : ?>
                            <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo $cur_kf === $ff ? 'is-active' : ''; ?>" data-target="k4_font" data-val="<?php echo esc_attr( $ff ); ?>" style="font-family:'<?php echo esc_attr( $ff ); ?>',sans-serif;"><?php echo esc_html( $ff ); ?></button>
                        <?php endforeach; ?>
                    </div>
                    <div class="ph-cc-grid-2">
                        <div class="ph-form-row">
                            <label class="ph-label">Graisse titres</label>
                            <select id="k4_hweight" class="ph-input k4-live" name="ph_mod[kioskHeadingWeight]">
                                <?php $cur_hw = (int) ( $m['kioskHeadingWeight'] ?? 800 ); ?>
                                <option value="600" <?php selected( $cur_hw, 600 ); ?>>Semi-Bold (600)</option>
                                <option value="700" <?php selected( $cur_hw, 700 ); ?>>Bold (700)</option>
                                <option value="800" <?php selected( $cur_hw, 800 ); ?>>Extra-Bold (800)</option>
                                <option value="900" <?php selected( $cur_hw, 900 ); ?>>Black (900)</option>
                            </select>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Taille texte</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskFontScale]">
                                <?php $cur_ks = (string) ( $m['kioskFontScale'] ?? 'standard' ); ?>
                                <option value="compact" <?php selected( $cur_ks, 'compact' ); ?>>Compact</option>
                                <option value="standard" <?php selected( $cur_ks, 'standard' ); ?>>Standard</option>
                                <option value="large" <?php selected( $cur_ks, 'large' ); ?>>Grand</option>
                            </select>
                        </div>
                    </div>

                    <div class="ph-k4-h">Matériaux, Boutons d'Ajout &amp; Finitions</div>
                    <?php $cur_mat = (string) ( $m['kioskSurfaceMaterial'] ?? 'soft-3d' ); ?>
                    <input type="hidden" id="k4_mat" class="k4-live" name="ph_mod[kioskSurfaceMaterial]" value="<?php echo esc_attr( $cur_mat ); ?>">
                    <div class="ph-k4-chips-3" style="margin-bottom:10px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'flat' === $cur_mat ? 'is-active' : ''; ?>" data-target="k4_mat" data-val="flat">Mat Uni</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'soft-3d' === $cur_mat ? 'is-active' : ''; ?>" data-target="k4_mat" data-val="soft-3d">Soft 3D Relief</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'glass' === $cur_mat ? 'is-active' : ''; ?>" data-target="k4_mat" data-val="glass">Verre Dépoli</button>
                    </div>
                    <div class="ph-cc-grid-2" style="margin-bottom:10px;">
                        <div class="ph-form-row">
                            <label class="ph-label">Couleur bouton d'ajout</label>
                            <input id="k4_add_col" class="ph-input k4-live" type="color" name="ph_mod[kioskAddBtnColor]" value="<?php echo esc_attr( ! empty( $m['kioskAddBtnColor'] ) ? $m['kioskAddBtnColor'] : ( $m['kioskPrimaryColor'] ?? '#D62828' ) ); ?>" style="height:38px;padding:3px;">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Style bouton d'ajout</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskAddBtnStyle]">
                                <?php $cur_abs = (string) ( $m['kioskAddBtnStyle'] ?? 'solid' ); ?>
                                <option value="solid" <?php selected( $cur_abs, 'solid' ); ?>>Plein couleur</option>
                                <option value="soft" <?php selected( $cur_abs, 'soft' ); ?>>Teinté doux</option>
                                <option value="outline" <?php selected( $cur_abs, 'outline' ); ?>>Contour fin</option>
                            </select>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Texte bouton d'ajout</label>
                            <input class="ph-input k4-live" type="text" name="ph_mod[kioskAddBtnLabel]" value="<?php echo esc_attr( $m['kioskAddBtnLabel'] ?? '+ AJOUTER' ); ?>">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Badge Populaire / Top</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskBadgeStyle]">
                                <?php $cur_bs = (string) ( $m['kioskBadgeStyle'] ?? 'tag' ); ?>
                                <option value="tag" <?php selected( $cur_bs, 'tag' ); ?>>Étiquette haute</option>
                                <option value="ribbon" <?php selected( $cur_bs, 'ribbon' ); ?>>Ruban latéral</option>
                                <option value="hidden" <?php selected( $cur_bs, 'hidden' ); ?>>Masqué</option>
                            </select>
                        </div>
                    </div>
                    <div class="ph-cc-grid-2">
                        <div class="ph-form-row">
                            <label class="ph-label">Arrondi photos (<span data-k4-val="k4_prad"><?php echo (int) ( $m['kioskPhotoRadius'] ?? 14 ); ?></span> px)</label>
                            <input id="k4_prad" class="k4-live" type="range" min="0" max="24" step="2" name="ph_mod[kioskPhotoRadius]" value="<?php echo (int) ( $m['kioskPhotoRadius'] ?? 14 ); ?>" style="width:100%;">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Aération des cartes</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskCardPadding]">
                                <?php $cur_cp = (string) ( $m['kioskCardPadding'] ?? 'normal' ); ?>
                                <option value="compact" <?php selected( $cur_cp, 'compact' ); ?>>Compacte</option>
                                <option value="normal" <?php selected( $cur_cp, 'normal' ); ?>>Standard</option>
                                <option value="spacious" <?php selected( $cur_cp, 'spacious' ); ?>>Spacieuse</option>
                            </select>
                        </div>
                        <div class="ph-form-row" style="grid-column:1/-1;">
                            <label class="ph-label">Style des modales produit &amp; panier</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskModalStyle]">
                                <?php $cur_ms = (string) ( $m['kioskModalStyle'] ?? 'rounded-3d' ); ?>
                                <option value="rounded-3d" <?php selected( $cur_ms, 'rounded-3d' ); ?>>Grands arrondis Soft 3D</option>
                                <option value="sharp" <?php selected( $cur_ms, 'sharp' ); ?>>Angles nets structurés</option>
                                <option value="sheet" <?php selected( $cur_ms, 'sheet' ); ?>>Panneau large plein écran</option>
                            </select>
                        </div>
                    </div>

                    <details class="ph-k4-details">
                        <summary>Réglages avancés (bordures, ombres, texture de fond, mode nuit)</summary>
                        <div class="ph-k4-details-body" style="display:grid;gap:10px;">
                        <div class="ph-form-row">
                            <label class="ph-label">Image / Texture de fond du catalogue</label>
                            <div style="display:flex;gap:6px;">
                                <input id="ph_mod_kioskBgImageUrl" class="ph-input k4-live" type="url" name="ph_mod[kioskBgImageUrl]" placeholder="https://.../texture.jpg" value="<?php echo esc_attr( $m['kioskBgImageUrl'] ?? '' ); ?>">
                                <button type="button" class="ph-k4-btn ph-cc-media-btn" data-target="ph_mod_kioskBgImageUrl" data-media-type="image">Image</button>
                            </div>
                        </div>
                        <div class="ph-cc-grid-2">
                            <div class="ph-form-row">
                                <label class="ph-label">Opacité texture fond (<span data-k4-val="k4_bgop"><?php echo (int) ( $m['kioskBgImageOpacity'] ?? 15 ); ?></span> %)</label>
                                <input id="k4_bgop" class="k4-live" type="range" min="5" max="40" step="5" name="ph_mod[kioskBgImageOpacity]" value="<?php echo (int) ( $m['kioskBgImageOpacity'] ?? 15 ); ?>" style="width:100%;">
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Arrondi onglets catégories (<span data-k4-val="k4_catrad"><?php echo (int) ( $m['kioskCatRadius'] ?? 14 ); ?></span> px)</label>
                                <input id="k4_catrad" class="k4-live" type="range" min="0" max="40" step="2" name="ph_mod[kioskCatRadius]" value="<?php echo (int) ( $m['kioskCatRadius'] ?? 14 ); ?>" style="width:100%;">
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Niveau d'ombre des cartes</label>
                                <select id="k4_shad" class="ph-input k4-live" name="ph_mod[kioskCardShadowLevel]">
                                    <?php $cur_sh = (string) ( $m['kioskCardShadowLevel'] ?? 'soft' ); ?>
                                    <option value="none" <?php selected( $cur_sh, 'none' ); ?>>Aucune</option>
                                    <option value="soft" <?php selected( $cur_sh, 'soft' ); ?>>Douce</option>
                                    <option value="medium" <?php selected( $cur_sh, 'medium' ); ?>>Moyenne</option>
                                    <option value="strong" <?php selected( $cur_sh, 'strong' ); ?>>Marquée</option>
                                </select>
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Épaisseur bordure cartes</label>
                                <select id="k4_bw" class="ph-input k4-live" name="ph_mod[kioskCardBorderWidth]">
                                    <?php $cur_bw = (int) ( $m['kioskCardBorderWidth'] ?? 1 ); ?>
                                    <option value="0" <?php selected( $cur_bw, 0 ); ?>>0 px (Sans bordure)</option>
                                    <option value="1" <?php selected( $cur_bw, 1 ); ?>>1 px (Fine)</option>
                                    <option value="2" <?php selected( $cur_bw, 2 ); ?>>2 px (Appuyée)</option>
                                </select>
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Couleur bordure cartes</label>
                                <input class="ph-input k4-live" type="color" name="ph_mod[kioskCardBorderColor]" value="<?php echo esc_attr( ! empty( $m['kioskCardBorderColor'] ) ? $m['kioskCardBorderColor'] : '#E2E8F0' ); ?>" style="height:38px;padding:3px;">
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Mode Nuit Auto (Début / Fin)</label>
                                <div style="display:flex;gap:4px;">
                                    <input class="ph-input k4-live" type="time" name="ph_mod[kioskAutoDarkStart]" value="<?php echo esc_attr( $m['kioskAutoDarkStart'] ?? '' ); ?>">
                                    <input class="ph-input k4-live" type="time" name="ph_mod[kioskAutoDarkEnd]" value="<?php echo esc_attr( $m['kioskAutoDarkEnd'] ?? '' ); ?>">
                                </div>
                            </div>
                        </div>
                        </div>
                    </details>
                </div>

                <!-- 2. ACCUEIL & VEILLE -->
                <div class="ph-k4-pane" data-pane="attract">
                    <div class="ph-k4-h">Mise en page Scène d'Attente</div>
                    <?php $cur_tpl = (string) ( $m['kioskAttractTemplate'] ?? 'split-promo' ); ?>
                    <input type="hidden" id="k4_attract" class="k4-live" name="ph_mod[kioskAttractTemplate]" value="<?php echo esc_attr( $cur_tpl ); ?>">
                    <div class="ph-k4-chips-2" style="margin-bottom:12px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'split-promo' === $cur_tpl ? 'is-active' : ''; ?>" data-target="k4_attract" data-val="split-promo">Vitrine 50/50</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'video-fullscreen' === $cur_tpl ? 'is-active' : ''; ?>" data-target="k4_attract" data-val="video-fullscreen">Vidéo Plein Écran</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'minimal-brand' === $cur_tpl ? 'is-active' : ''; ?>" data-target="k4_attract" data-val="minimal-brand">Minimaliste Logo</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'classic' === $cur_tpl ? 'is-active' : ''; ?>" data-target="k4_attract" data-val="classic">Classique Cinéma</button>
                    </div>

                    <div class="ph-k4-h">Textes, Bouton d'Entrée &amp; Bandeau</div>
                    <div style="display:grid;gap:10px;">
                        <div class="ph-form-row"><label class="ph-label">Grand titre d'accueil</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskWelcomeHeadline]" value="<?php echo esc_attr( $m['kioskWelcomeHeadline'] ?? '' ); ?>"></div>
                        <div class="ph-form-row"><label class="ph-label">Phrase sous le titre</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskAttractSubheadline]" value="<?php echo esc_attr( $m['kioskAttractSubheadline'] ?? '' ); ?>"></div>
                        <div class="ph-form-row"><label class="ph-label">Texte du bouton pour démarrer</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskCtaLabel]" value="<?php echo esc_attr( $m['kioskCtaLabel'] ?? 'TOUCHER POUR COMMANDER' ); ?>"></div>
                        <div class="ph-cc-grid-2">
                            <div class="ph-form-row">
                                <label class="ph-label">Apparence du bouton</label>
                                <select class="ph-input k4-live" name="ph_mod[kioskCtaStyle]">
                                    <?php $cur_cs = (string) ( $m['kioskCtaStyle'] ?? 'solid' ); ?>
                                    <option value="solid" <?php selected( $cur_cs, 'solid' ); ?>>Plein couleur</option>
                                    <option value="outline" <?php selected( $cur_cs, 'outline' ); ?>>Contour</option>
                                    <option value="glass" <?php selected( $cur_cs, 'glass' ); ?>>Verre flouté</option>
                                </select>
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Animation du bouton</label>
                                <select class="ph-input k4-live" name="ph_mod[kioskCtaAnim]">
                                    <?php $cur_ca = (string) ( $m['kioskCtaAnim'] ?? 'pulse' ); ?>
                                    <option value="pulse" <?php selected( $cur_ca, 'pulse' ); ?>>Battement doux</option>
                                    <option value="none" <?php selected( $cur_ca, 'none' ); ?>>Immobile</option>
                                </select>
                            </div>
                            <div class="ph-form-row"><label class="ph-label">Étiquette d'offre en haut</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskAttractPromoTag]" value="<?php echo esc_attr( $m['kioskAttractPromoTag'] ?? 'Offre du jour en salle' ); ?>"></div>
                            <div class="ph-form-row"><label class="ph-label">Couleur de l'étiquette</label><input id="k4_accent" class="ph-input k4-live" type="color" name="ph_mod[kioskAttractAccentColor]" value="<?php echo esc_attr( $m['kioskAttractAccentColor'] ?? '#D62828' ); ?>" style="height:38px;padding:3px;"></div>
                        </div>
                    </div>

                    <div class="ph-k4-h">Photos, Vidéo d'Accueil &amp; Lisibilité</div>
                    <div style="display:grid;gap:10px;">
                        <div class="ph-form-row">
                            <label class="ph-label">Vidéo d'ambiance MP4 (bascule sur la photo si absente)</label>
                            <div style="display:flex;gap:6px;">
                                <input id="ph_mod_kioskAttractVideoUrl" class="ph-input k4-live" type="url" name="ph_mod[kioskAttractVideoUrl]" placeholder="https://.../promo.mp4" value="<?php echo esc_attr( $m['kioskAttractVideoUrl'] ?? '' ); ?>">
                                <button type="button" class="ph-k4-btn ph-cc-media-btn" data-target="ph_mod_kioskAttractVideoUrl" data-media-type="video">Vidéo</button>
                            </div>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Photo principale d'accueil</label>
                            <div style="display:flex;gap:6px;">
                                <input id="ph_mod_kioskAttractImageUrl" class="ph-input k4-live" type="url" name="ph_mod[kioskAttractImageUrl]" placeholder="https://.../fond.jpg" value="<?php echo esc_attr( $m['kioskAttractImageUrl'] ?? '' ); ?>">
                                <button type="button" class="ph-k4-btn ph-cc-media-btn" data-target="ph_mod_kioskAttractImageUrl" data-media-type="image">Image</button>
                            </div>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Diaporama d'accueil (jusqu'à 4 photos)</label>
                            <input type="hidden" id="k4_gallery_json" class="k4-live" name="ph_mod[kioskAttractGalleryJson]" value="<?php echo esc_attr( $m['kioskAttractGalleryJson'] ?? '[]' ); ?>">
                            <div id="ph-k4-gallery" style="display:grid;gap:6px;"></div>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Assombrir la photo pour lire le texte (<span data-k4-val="k4_ov_op"><?php echo (int) ( $m['kioskAttractOverlayOpacity'] ?? 55 ); ?></span> %)</label>
                            <input id="k4_ov_op" class="k4-live" type="range" min="0" max="90" step="5" name="ph_mod[kioskAttractOverlayOpacity]" value="<?php echo (int) ( $m['kioskAttractOverlayOpacity'] ?? 55 ); ?>" style="width:100%;">
                        </div>
                        <div class="ph-cc-grid-2">
                            <div class="ph-form-row">
                                <label class="ph-label">Zone assombrie sur la photo</label>
                                <select class="ph-input k4-live" name="ph_mod[kioskAttractOverlayDir]">
                                    <?php $cur_od = (string) ( $m['kioskAttractOverlayDir'] ?? 'bottom' ); ?>
                                    <option value="bottom" <?php selected( $cur_od, 'bottom' ); ?>>En bas sous le texte</option>
                                    <option value="uniform" <?php selected( $cur_od, 'uniform' ); ?>>Sur toute la photo</option>
                                    <option value="none" <?php selected( $cur_od, 'none' ); ?>>Aucun assombrissement</option>
                                </select>
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Mouvement lent sur la photo</label>
                                <select class="ph-input k4-live" name="ph_mod[kioskAttractKenBurnsSpeed]">
                                    <?php $cur_kb = (string) ( $m['kioskAttractKenBurnsSpeed'] ?? 'normal' ); ?>
                                    <option value="normal" <?php selected( $cur_kb, 'normal' ); ?>>Zoom fluide</option>
                                    <option value="slow" <?php selected( $cur_kb, 'slow' ); ?>>Très discret</option>
                                    <option value="off" <?php selected( $cur_kb, 'off' ); ?>>Image fixe</option>
                                </select>
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Alignement accueil</label>
                                <select class="ph-input k4-live" name="ph_mod[kioskAttractAlign]">
                                    <?php $cur_aa = (string) ( $m['kioskAttractAlign'] ?? 'center' ); ?>
                                    <option value="center" <?php selected( $cur_aa, 'center' ); ?>>Centré</option>
                                    <option value="bottom-left" <?php selected( $cur_aa, 'bottom-left' ); ?>>Bas gauche éditorial</option>
                                    <option value="top-center" <?php selected( $cur_aa, 'top-center' ); ?>>Haut centré</option>
                                </select>
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Style bandeau promo</label>
                                <select class="ph-input k4-live" name="ph_mod[kioskPromoBannerStyle]">
                                    <?php $cur_pbs = (string) ( $m['kioskPromoBannerStyle'] ?? 'bar' ); ?>
                                    <option value="bar" <?php selected( $cur_pbs, 'bar' ); ?>>Bandeau plein</option>
                                    <option value="card" <?php selected( $cur_pbs, 'card' ); ?>>Cartouche encadré</option>
                                    <option value="minimal" <?php selected( $cur_pbs, 'minimal' ); ?>>Texte souligné</option>
                                </select>
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Transition carrousel</label>
                                <select class="ph-input k4-live" name="ph_mod[kioskAttractTransition]">
                                    <?php $cur_tr = (string) ( $m['kioskAttractTransition'] ?? 'fade' ); ?>
                                    <option value="fade" <?php selected( $cur_tr, 'fade' ); ?>>Fondu doux</option>
                                    <option value="slide" <?php selected( $cur_tr, 'slide' ); ?>>Glissement</option>
                                    <option value="zoom" <?php selected( $cur_tr, 'zoom' ); ?>>Zoom cinéma</option>
                                </select>
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Taille titre accueil</label>
                                <select class="ph-input k4-live" name="ph_mod[kioskAttractTitleSize]">
                                    <?php $cur_ats = (string) ( $m['kioskAttractTitleSize'] ?? 'large' ); ?>
                                    <option value="normal" <?php selected( $cur_ats, 'normal' ); ?>>Standard</option>
                                    <option value="large" <?php selected( $cur_ats, 'large' ); ?>>Grand</option>
                                    <option value="xl" <?php selected( $cur_ats, 'xl' ); ?>>Très grand</option>
                                </select>
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Couleur texte veille</label>
                                <input class="ph-input k4-live" type="color" name="ph_mod[kioskAttractTextColor]" value="<?php echo esc_attr( ! empty( $m['kioskAttractTextColor'] ) ? $m['kioskAttractTextColor'] : '#FFFFFF' ); ?>" style="height:38px;padding:3px;">
                            </div>
                            <div class="ph-form-row">
                                <label class="ph-label">Badge statut veille</label>
                                <input class="ph-input k4-live" type="text" name="ph_mod[kioskAttractStatusBadge]" placeholder="Ex. Service continu" value="<?php echo esc_attr( $m['kioskAttractStatusBadge'] ?? '' ); ?>">
                            </div>
                            <div class="ph-form-row" style="grid-column:1/-1;">
                                <label class="ph-label">Bandeau défilant d'annonce (haut de veille)</label>
                                <input class="ph-input k4-live" type="text" name="ph_mod[kioskAttractTickerText]" placeholder="Ex. Nouveau : Pizza Truffe disponible ce week-end !" value="<?php echo esc_attr( $m['kioskAttractTickerText'] ?? '' ); ?>">
                            </div>
                            <div class="ph-form-row" style="grid-column:1/-1;">
                                <label class="ph-label">Bouton secondaire veille (laisser vide = masqué)</label>
                                <input class="ph-input k4-live" type="text" name="ph_mod[kioskAttractSecondaryLabel]" placeholder="Ex. Consulter les allergènes" value="<?php echo esc_attr( $m['kioskAttractSecondaryLabel'] ?? '' ); ?>">
                            </div>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Vitesse carrousel veille (<span data-k4-val="k4_ssec"><?php echo (int) ( $m['kioskAttractSlideSec'] ?? 6 ); ?></span> s)</label>
                            <input id="k4_ssec" class="k4-live" type="range" min="3" max="15" step="1" name="ph_mod[kioskAttractSlideSec]" value="<?php echo (int) ( $m['kioskAttractSlideSec'] ?? 6 ); ?>" style="width:100%;">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Libellé QR Code mobile sur veille</label>
                            <input class="ph-input k4-live" type="text" name="ph_mod[kioskAttractQrLabel]" value="<?php echo esc_attr( $m['kioskAttractQrLabel'] ?? 'Scannez pour commander sur mobile' ); ?>">
                        </div>
                    </div>

                    <div class="ph-k4-h">Horaires, Formule Midi &amp; Veille</div>
                    <div class="ph-cc-grid-2" style="margin-bottom:8px;">
                        <div class="ph-form-row"><label class="ph-label">Formule Midi</label><div style="display:flex;gap:4px;"><input class="ph-input k4-live" type="time" name="ph_mod[kioskLunchStart]" value="<?php echo esc_attr( $m['kioskLunchStart'] ?? '11:30' ); ?>"><input class="ph-input k4-live" type="time" name="ph_mod[kioskLunchEnd]" value="<?php echo esc_attr( $m['kioskLunchEnd'] ?? '14:30' ); ?>"></div></div>
                        <div class="ph-form-row"><label class="ph-label">Horaires borne</label><div style="display:flex;gap:4px;"><input class="ph-input k4-live" type="time" name="ph_mod[kioskOpenTime]" value="<?php echo esc_attr( $m['kioskOpenTime'] ?? '11:00' ); ?>"><input class="ph-input k4-live" type="time" name="ph_mod[kioskCloseTime]" value="<?php echo esc_attr( $m['kioskCloseTime'] ?? '23:00' ); ?>"></div></div>
                        <div class="ph-form-row" style="grid-column:1/-1;"><label class="ph-label">Message fermeture nuit (laisser vide = désactivé)</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskNightClosedMsg]" value="<?php echo esc_attr( $m['kioskNightClosedMsg'] ?? '' ); ?>"></div>
                        <div class="ph-form-row" style="grid-column:1/-1;"><label class="ph-label">Retour veille automatique (<span data-k4-val="k4_idle"><?php echo (int) ( $m['kioskIdleTimeoutSec'] ?? 90 ); ?></span> s)</label><input id="k4_idle" class="k4-live" type="range" min="20" max="300" step="10" name="ph_mod[kioskIdleTimeoutSec]" value="<?php echo (int) ( $m['kioskIdleTimeoutSec'] ?? 90 ); ?>" style="width:100%;"></div>
                    </div>
                    <div style="display:flex;gap:14px;margin-bottom:10px;font-size:12px;font-weight:700;">
                        <label><input type="checkbox" id="ph-k4-force-lunch"> Simuler Formule Midi</label>
                        <label><input type="checkbox" id="ph-k4-force-closed"> Simuler Écran Fermé</label>
                    </div>
                    <?php
                    pizza_hub_cc_render_toggle( 'kioskShowAttractScreen', ! isset( $m['kioskShowAttractScreen'] ) || $m['kioskShowAttractScreen'], 'Écran de veille actif', 'Affiche la scène d\'accueil entre deux clients.' );
                    pizza_hub_cc_render_toggle( 'kioskShowAttractLogo', ! isset( $m['kioskShowAttractLogo'] ) || $m['kioskShowAttractLogo'], 'Afficher le logo sur la veille', 'Visible en haut à gauche de la veille.' );
                    pizza_hub_cc_render_toggle( 'kioskShowAttractDots', ! isset( $m['kioskShowAttractDots'] ) || $m['kioskShowAttractDots'], 'Indicateurs de slides', 'Affiche la pagination sous l\'accroche.' );
                    pizza_hub_cc_render_toggle( 'kioskShowLunchPromoBtn', ! empty( $m['kioskShowLunchPromoBtn'] ), 'Badge Formule du Midi', 'Visible pendant la plage horaire Midi.' );
                    pizza_hub_cc_render_toggle( 'kioskShowAttractBestSellers', ! isset( $m['kioskShowAttractBestSellers'] ) || $m['kioskShowAttractBestSellers'], 'Top 3 Best-Sellers sur veille', 'Met en avant vos plats phares.' );
                    pizza_hub_cc_render_toggle( 'kioskShowAttractQr', ! empty( $m['kioskShowAttractQr'] ), 'QR Code « Commander sur mobile »', 'Affiche un QR Code vers la commande web sur la veille.' );
                    pizza_hub_cc_render_toggle( 'kioskShowAttractHours', ! empty( $m['kioskShowAttractHours'] ), 'Afficher les horaires sur la veille', 'Indique vos heures d\'ouverture en bas de l\'écran d\'accueil.' );
                    pizza_hub_cc_render_toggle( 'kioskHideLangOnSplash', ! empty( $m['kioskHideLangOnSplash'] ), 'Masquer les langues sur la veille', 'Garde la scène d\'accueil épurée (langues visibles ensuite).' );
                    ?>
                </div>

                <!-- 3. PARCOURS & PAIEMENT -->
                <div class="ph-k4-pane" data-pane="flow">
                    <div class="ph-k4-h">Écran Choix du Service</div>
                    <?php $cur_sl = (string) ( $m['kioskServiceLayout'] ?? 'cards-2col' ); ?>
                    <input type="hidden" id="k4_svclayout" class="k4-live" name="ph_mod[kioskServiceLayout]" value="<?php echo esc_attr( $cur_sl ); ?>">
                    <div class="ph-k4-chips-3" style="margin-bottom:10px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'cards-2col' === $cur_sl ? 'is-active' : ''; ?>" data-target="k4_svclayout" data-val="cards-2col">2 Cartes</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'split-vertical' === $cur_sl ? 'is-active' : ''; ?>" data-target="k4_svclayout" data-val="split-vertical">Plein Split</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'list-large' === $cur_sl ? 'is-active' : ''; ?>" data-target="k4_svclayout" data-val="list-large">Bandeaux</button>
                    </div>
                    <div style="display:grid;gap:8px;margin-bottom:12px;">
                        <div class="ph-form-row"><label class="ph-label">Question de l'écran</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskServiceHeadline]" value="<?php echo esc_attr( $m['kioskServiceHeadline'] ?? 'Où souhaitez-vous déguster ?' ); ?>"></div>
                        <div class="ph-cc-grid-2">
                            <div class="ph-form-row"><label class="ph-label">Libellé Sur Place</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskDineInLabel]" value="<?php echo esc_attr( $m['kioskDineInLabel'] ?? 'SUR PLACE' ); ?>"></div>
                            <div class="ph-form-row"><label class="ph-label">Libellé À Emporter</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskTakeawayLabel]" value="<?php echo esc_attr( $m['kioskTakeawayLabel'] ?? 'À EMPORTER' ); ?>"></div>
                            <div class="ph-form-row"><label class="ph-label">Sous-titre Sur Place</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskDineInSub]" value="<?php echo esc_attr( $m['kioskDineInSub'] ?? 'Servi chaud sur plateau en salle' ); ?>"></div>
                            <div class="ph-form-row"><label class="ph-label">Sous-titre À Emporter</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskTakeawaySub]" value="<?php echo esc_attr( $m['kioskTakeawaySub'] ?? 'Sac kraft & boîte isotherme express' ); ?>"></div>
                        </div>
                    </div>

                    <div class="ph-k4-h">Chevalets, Paiement &amp; Flux Cuisine</div>
                    <div class="ph-cc-grid-2" style="margin-bottom:10px;">
                        <div class="ph-form-row">
                            <label class="ph-label">Mode « Sur place »</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskDineInMode]">
                                <?php $cur_dm = (string) ( $m['kioskDineInMode'] ?? 'ticket_caisse' ); ?>
                                <option value="ticket_caisse" <?php selected( $cur_dm, 'ticket_caisse' ); ?>>Ticket + bipeur attribué en caisse</option>
                                <option value="chevalet_client" <?php selected( $cur_dm, 'chevalet_client' ); ?>>Chevalet numéroté choisi sur borne</option>
                            </select>
                        </div>
                        <div class="ph-form-row"><label class="ph-label">Nombre max chevalets</label><input class="ph-input k4-live" type="number" min="6" max="99" name="ph_mod[kioskChevaletMax]" value="<?php echo (int) ( $m['kioskChevaletMax'] ?? 30 ); ?>"></div>
                        <div class="ph-form-row"><label class="ph-label">Expiration impayés comptoir (min)</label><input class="ph-input k4-live" type="number" min="5" max="120" name="ph_mod[kioskUnpaidExpireMin]" value="<?php echo (int) ( $m['kioskUnpaidExpireMin'] ?? 30 ); ?>"></div>
                        <div class="ph-form-row">
                            <label class="ph-label">Langue par défaut</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskDefaultLang]">
                                <?php $cur_dl = (string) ( $m['kioskDefaultLang'] ?? 'fr' ); ?>
                                <option value="fr" <?php selected( $cur_dl, 'fr' ); ?>>Français (FR)</option>
                                <option value="en" <?php selected( $cur_dl, 'en' ); ?>>English (EN)</option>
                                <option value="es" <?php selected( $cur_dl, 'es' ); ?>>Español (ES)</option>
                                <option value="it" <?php selected( $cur_dl, 'it' ); ?>>Italiano (IT)</option>
                            </select>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Max articles par commande</label>
                            <input class="ph-input k4-live" type="number" min="10" max="99" name="ph_mod[kioskMaxCartItems]" value="<?php echo (int) ( $m['kioskMaxCartItems'] ?? 40 ); ?>">
                        </div>
                        <div class="ph-form-row" style="grid-column:1/-1;">
                            <label class="ph-label">Moyens de paiement affichés (bandeau bas)</label>
                            <input class="ph-input k4-live" type="text" name="ph_mod[kioskPaymentBadgesLabel]" value="<?php echo esc_attr( $m['kioskPaymentBadgesLabel'] ?? 'Carte Bancaire • Apple Pay • Tickets Restaurant' ); ?>">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Titre écran Merci</label>
                            <input class="ph-input k4-live" type="text" name="ph_mod[kioskThankYouHeadline]" value="<?php echo esc_attr( $m['kioskThankYouHeadline'] ?? 'Merci pour votre commande !' ); ?>">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Sous-titre écran Merci</label>
                            <input class="ph-input k4-live" type="text" name="ph_mod[kioskThankYouSub]" value="<?php echo esc_attr( $m['kioskThankYouSub'] ?? 'Surveillez votre numéro sur l\'écran de suivi en salle' ); ?>">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Titre du tiroir panier</label>
                            <input class="ph-input k4-live" type="text" name="ph_mod[kioskCartTitle]" value="<?php echo esc_attr( $m['kioskCartTitle'] ?? 'Votre commande' ); ?>">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Message promo dans le panier</label>
                            <input class="ph-input k4-live" type="text" name="ph_mod[kioskCartPromoBanner]" placeholder="Ex. Ajoutez une boisson fraîche pour 2 €" value="<?php echo esc_attr( $m['kioskCartPromoBanner'] ?? '' ); ?>">
                        </div>
                    </div>
                    <?php
                    pizza_hub_cc_render_toggle( 'kioskEnableServiceChoice', ! isset( $m['kioskEnableServiceChoice'] ) || $m['kioskEnableServiceChoice'], 'Proposer Sur place / À emporter', 'Désactivez si vente à emporter uniquement.' );
                    pizza_hub_cc_render_toggle( 'kioskShowServiceIcons', ! isset( $m['kioskShowServiceIcons'] ) || $m['kioskShowServiceIcons'], 'Illustrations Plateau & Sac', 'Affiche les icônes sur les choix.' );
                    pizza_hub_cc_render_toggle( 'kioskAllowCounterPayment', ! isset( $m['kioskAllowCounterPayment'] ) || $m['kioskAllowCounterPayment'], 'Paiement au Comptoir / Espèces', 'Permet de payer en caisse.' );
                    pizza_hub_cc_render_toggle( 'kioskSendUnpaidToKitchen', ! empty( $m['kioskSendUnpaidToKitchen'] ), 'Envoyer en cuisine AVANT paiement', 'OFF recommandé : attend l\'encaissement en caisse.', 'Flux sécurisé' );
                    pizza_hub_cc_render_toggle( 'kioskEnableUpsell', ! isset( $m['kioskEnableUpsell'] ) || $m['kioskEnableUpsell'], 'Upsell / Suggestions borne', 'Propose boissons et desserts avant paiement.' );
                    pizza_hub_cc_render_toggle( 'kioskAskBipperOrName', ! isset( $m['kioskAskBipperOrName'] ) || $m['kioskAskBipperOrName'], 'Demander Prénom ou n° Bipper', 'Facilite l\'appel client.' );
                    pizza_hub_cc_render_toggle( 'kioskEnableStaffHelpBtn', ! isset( $m['kioskEnableStaffHelpBtn'] ) || $m['kioskEnableStaffHelpBtn'], 'Bouton Besoin d\'aide', 'Alerte sonore et bannière sur la Caisse POS.' );
                    pizza_hub_cc_render_toggle( 'kioskEnablePmr', ! isset( $m['kioskEnablePmr'] ) || $m['kioskEnablePmr'], 'Mode Accessibilité PMR', 'Abaisse l\'interface dans les 60 % inférieurs.' );
                    pizza_hub_cc_render_toggle( 'kioskEnableLangs', ! isset( $m['kioskEnableLangs'] ) || $m['kioskEnableLangs'], 'Sélecteur de langues (FR/EN/ES/IT)', 'Boutons de traduction instantanée.' );
                    pizza_hub_cc_render_toggle( 'kioskShowPaymentLogos', ! isset( $m['kioskShowPaymentLogos'] ) || $m['kioskShowPaymentLogos'], 'Bandeau moyens de paiement', 'Affiche CB, Apple Pay et Tickets Restaurant.' );
                    pizza_hub_cc_render_toggle( 'kioskShowCartTaxBreakdown', ! isset( $m['kioskShowCartTaxBreakdown'] ) || $m['kioskShowCartTaxBreakdown'], 'Détail TVA dans le récapitulatif panier', 'Affiche le sous-total HT et la TVA.' );
                    pizza_hub_cc_render_toggle( 'kioskShowAllergens', ! isset( $m['kioskShowAllergens'] ) || $m['kioskShowAllergens'], 'Afficher les allergènes produits', 'Indique les allergènes dans la fiche produit.' );
                    ?>
                    <div class="ph-k4-h" style="margin-top:12px;">Identification Compte Fidélité sur la Borne (façon McDonald's / Burger King)</div>
                    <?php
                    pizza_hub_cc_render_toggle( 'kioskEnableWelcomeLoyaltyPrompt', ! isset( $m['kioskEnableWelcomeLoyaltyPrompt'] ) || $m['kioskEnableWelcomeLoyaltyPrompt'], 'Afficher le module fidélité flottant sur la borne', 'Apparaît dans un coin sans interrompre la commande. Le client peut s\'identifier à tout moment.' );
                    pizza_hub_cc_render_toggle( 'kioskLoyaltyAuthPhone', ! isset( $m['kioskLoyaltyAuthPhone'] ) || $m['kioskLoyaltyAuthPhone'], 'Option 1 : Identification par Numéro de téléphone', 'Saisie rapide sur pavé numérique tactile intégré.' );
                    pizza_hub_cc_render_toggle( 'kioskLoyaltyAuthCode', ! isset( $m['kioskLoyaltyAuthCode'] ) || $m['kioskLoyaltyAuthCode'], 'Option 2 : Identification par Code court (4 à 6 chiffres)', 'Comme chez McDonald\'s : le client tape le code membre de son compte.' );
                    pizza_hub_cc_render_toggle( 'kioskLoyaltyAuthEmail', ! isset( $m['kioskLoyaltyAuthEmail'] ) || $m['kioskLoyaltyAuthEmail'], 'Option 3 : Identification par Adresse Email', 'Relie le compte créé sur le site du restaurant avec raccourcis @gmail, @icloud, @orange.' );
                    pizza_hub_cc_render_toggle( 'kioskLoyaltyAuthQr', ! isset( $m['kioskLoyaltyAuthQr'] ) || $m['kioskLoyaltyAuthQr'], 'Option 4 : Identification par QR Code smartphone', 'Comme chez Burger King : affiche un QR code à scanner depuis son téléphone.' );
                    pizza_hub_cc_render_toggle( 'kioskEnableLoyaltyInput', ! isset( $m['kioskEnableLoyaltyInput'] ) || $m['kioskEnableLoyaltyInput'], 'Rappel Fidélité dans le panier', 'Conserve aussi le champ fidélité dans le récapitulatif panier.' );
                    pizza_hub_cc_render_toggle( 'kioskEnablePromoCode', ! empty( $m['kioskEnablePromoCode'] ), 'Champ Code Promo sur borne (désactivé par défaut)', 'Affiche un champ code promo dans le panier de la borne.' );
                    pizza_hub_cc_render_toggle( 'kioskEnableSlotPicker', ! empty( $m['kioskEnableSlotPicker'] ), 'Sélecteur de créneau « Dès que possible » (désactivé par défaut)', 'Affiche le choix d\'heure de retrait sur la borne.' );
                    pizza_hub_cc_render_toggle( 'kioskShowMobilePayOption', ! isset( $m['kioskShowMobilePayOption'] ) || $m['kioskShowMobilePayOption'], 'Option QR Mobile / Apple Pay', 'Affiche le paiement sans contact mobile à l\'étape règlement.' );
                    pizza_hub_cc_render_toggle( 'kioskEnableTicketPrinter', ! isset( $m['kioskEnableTicketPrinter'] ) || $m['kioskEnableTicketPrinter'], 'Imprimante ticket papier sur la borne', 'Si désactivé, aucun ticket ne s\'imprime et seul le QR code de suivi est affiché au client.' );
                    ?>
                    <div class="ph-k4-h">Messages Paiement &amp; Panier</div>
                    <div class="ph-cc-grid-2" style="margin-top:8px;">
                        <div class="ph-form-row">
                            <label class="ph-label">Message terminal carte (TPE)</label>
                            <input class="ph-input k4-live" type="text" name="ph_mod[kioskTpeWaitHeadline]" value="<?php echo esc_attr( $m['kioskTpeWaitHeadline'] ?? 'Suivez les instructions sur le terminal de paiement' ); ?>">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Vignettes photos dans le panier</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskCartThumbRadius]">
                                <?php $cur_ctr = (string) ( $m['kioskCartThumbRadius'] ?? 'rounded' ); ?>
                                <option value="rounded" <?php selected( $cur_ctr, 'rounded' ); ?>>Carré arrondi</option>
                                <option value="circle" <?php selected( $cur_ctr, 'circle' ); ?>>Rond</option>
                                <option value="square" <?php selected( $cur_ctr, 'square' ); ?>>Angles droits</option>
                            </select>
                        </div>
                    </div>
                    <details class="ph-k4-details">
                        <summary>Personnalisation avancée (Service, Upsell, Modales, Paiement)</summary>
                        <div class="ph-k4-details-body" style="display:grid;gap:10px;">
                            <div class="ph-cc-grid-2">
                                <div class="ph-form-row"><label class="ph-label">Fond cartes Service</label><input class="ph-input k4-live" type="color" name="ph_mod[kioskServiceCardBg]" value="<?php echo esc_attr( ! empty( $m['kioskServiceCardBg'] ) ? $m['kioskServiceCardBg'] : ( $m['kioskCardBgColor'] ?? '#FFFFFF' ) ); ?>" style="height:36px;padding:2px;"></div>
                                <div class="ph-form-row"><label class="ph-label">Accent cartes Service</label><input class="ph-input k4-live" type="color" name="ph_mod[kioskServiceAccentColor]" value="<?php echo esc_attr( ! empty( $m['kioskServiceAccentColor'] ) ? $m['kioskServiceAccentColor'] : ( $m['kioskPrimaryColor'] ?? '#D62828' ) ); ?>" style="height:36px;padding:2px;"></div>
                                <div class="ph-form-row"><label class="ph-label">Arrondi cartes Service (<span data-k4-val="k4_svcrad"><?php echo (int) ( $m['kioskServiceCardRadius'] ?? 24 ); ?></span> px)</label><input id="k4_svcrad" class="k4-live" type="range" min="8" max="36" step="2" name="ph_mod[kioskServiceCardRadius]" value="<?php echo (int) ( $m['kioskServiceCardRadius'] ?? 24 ); ?>" style="width:100%;"></div>
                                <div class="ph-form-row"><label class="ph-label">Couleur bouton Valider panier</label><input class="ph-input k4-live" type="color" name="ph_mod[kioskCheckoutBtnColor]" value="<?php echo esc_attr( ! empty( $m['kioskCheckoutBtnColor'] ) ? $m['kioskCheckoutBtnColor'] : ( $m['kioskPrimaryColor'] ?? '#D62828' ) ); ?>" style="height:36px;padding:2px;"></div>
                                <div class="ph-form-row"><label class="ph-label">Couleur bouton Modale produit</label><input class="ph-input k4-live" type="color" name="ph_mod[kioskWizardBtnColor]" value="<?php echo esc_attr( ! empty( $m['kioskWizardBtnColor'] ) ? $m['kioskWizardBtnColor'] : ( $m['kioskPrimaryColor'] ?? '#D62828' ) ); ?>" style="height:36px;padding:2px;"></div>
                                <div class="ph-form-row"><label class="ph-label">Placeholder barre recherche</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskSearchPlaceholder]" value="<?php echo esc_attr( $m['kioskSearchPlaceholder'] ?? 'Rechercher un plat...' ); ?>"></div>
                                <div class="ph-form-row"><label class="ph-label">Titre fenêtre Upsell</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskUpsellTitle]" value="<?php echo esc_attr( $m['kioskUpsellTitle'] ?? 'Un petit extra pour accompagner ?' ); ?>"></div>
                                <div class="ph-form-row"><label class="ph-label">Sous-titre Upsell</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskUpsellSubtitle]" value="<?php echo esc_attr( $m['kioskUpsellSubtitle'] ?? 'Complétez votre commande en 1 geste' ); ?>"></div>
                                <div class="ph-form-row"><label class="ph-label">Bouton Passer l'Upsell</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskUpsellSkipLabel]" value="<?php echo esc_attr( $m['kioskUpsellSkipLabel'] ?? 'Non merci, passer au paiement' ); ?>"></div>
                                <div class="ph-form-row"><label class="ph-label">Libellé Carte Bancaire</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskCardPayLabel]" value="<?php echo esc_attr( $m['kioskCardPayLabel'] ?? 'Carte Bancaire' ); ?>"></div>
                                <div class="ph-form-row"><label class="ph-label">Libellé Paiement Comptoir</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskCounterPayLabel]" value="<?php echo esc_attr( $m['kioskCounterPayLabel'] ?? 'Paiement au Comptoir' ); ?>"></div>
                            </div>
                            <?php
                            pizza_hub_cc_render_toggle( 'kioskShowWizardProgress', ! isset( $m['kioskShowWizardProgress'] ) || $m['kioskShowWizardProgress'], 'Barre d\'étapes dans les modales', 'Affiche la progression pendant la composition d\'un menu.' );
                            pizza_hub_cc_render_toggle( 'kioskShowWizardImage', ! isset( $m['kioskShowWizardImage'] ) || $m['kioskShowWizardImage'], 'Photo du plat dans la modale', 'Affiche ou masque la photo en haut de la fiche.' );
                            pizza_hub_cc_render_toggle( 'kioskShowCartClearBtn', ! isset( $m['kioskShowCartClearBtn'] ) || $m['kioskShowCartClearBtn'], 'Bouton Vider dans le panier', 'Autorise le client à vider son panier en un clic.' );
                            pizza_hub_cc_render_toggle( 'kioskShowTrackQrOnConfirm', ! isset( $m['kioskShowTrackQrOnConfirm'] ) || $m['kioskShowTrackQrOnConfirm'], 'QR Code suivi mobile sur l\'écran Merci', 'Permet de suivre l\'avancement depuis son téléphone.' );
                            ?>
                        </div>
                    </details>
                </div>

                <!-- 4. CATALOGUE & BARRES -->
                <div class="ph-k4-pane" data-pane="catalog">
                    <div class="ph-k4-h">En-tête du Haut &amp; Barre Panier du Bas</div>
                    <p class="ph-k4-desc">Personnalisez la barre supérieure de votre enseigne ainsi que la barre panier affichée en bas de l'écran.</p>
                    <?php $cur_hs = (string) ( $m['kioskHeaderStyle'] ?? 'clean' ); ?>
                    <input type="hidden" id="k4_hstyle" class="k4-live" name="ph_mod[kioskHeaderStyle]" value="<?php echo esc_attr( $cur_hs ); ?>">
                    <div class="ph-k4-chips-2" style="margin-bottom:10px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'clean' === $cur_hs ? 'is-active' : ''; ?>" data-target="k4_hstyle" data-val="clean">En-tête clair</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'primary' === $cur_hs ? 'is-active' : ''; ?>" data-target="k4_hstyle" data-val="primary">En-tête couleur marque</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'dark' === $cur_hs ? 'is-active' : ''; ?>" data-target="k4_hstyle" data-val="dark">En-tête sombre</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'compact' === $cur_hs ? 'is-active' : ''; ?>" data-target="k4_hstyle" data-val="compact">En-tête fin</button>
                    </div>
                    <div class="ph-cc-grid-2" style="margin-bottom:10px;">
                        <div class="ph-form-row"><label class="ph-label">Couleur fond en-tête</label><input id="k4_hbg" class="ph-input k4-live" type="color" name="ph_mod[kioskHeaderBg]" value="<?php echo esc_attr( $m['kioskHeaderBg'] ?? '#FFFFFF' ); ?>" style="height:36px;padding:2px;"></div>
                        <div class="ph-form-row"><label class="ph-label">Couleur texte en-tête</label><input id="k4_htxt" class="ph-input k4-live" type="color" name="ph_mod[kioskHeaderTextColor]" value="<?php echo esc_attr( $m['kioskHeaderTextColor'] ?? '#0F172A' ); ?>" style="height:36px;padding:2px;"></div>
                    </div>
                    <div class="ph-form-row" style="margin-bottom:10px;">
                        <label class="ph-label">Hauteur en-tête (<span data-k4-val="k4_headh"><?php echo (int) ( $m['kioskHeaderHeight'] ?? 68 ); ?></span> px)</label>
                        <input id="k4_headh" class="k4-live" type="range" min="52" max="110" step="2" name="ph_mod[kioskHeaderHeight]" value="<?php echo (int) ( $m['kioskHeaderHeight'] ?? 68 ); ?>" style="width:100%;">
                    </div>
                    <div class="ph-form-row" style="margin-bottom:10px;">
                        <label class="ph-label">Sous-titre sous le nom dans l'en-tête</label>
                        <input class="ph-input k4-live" type="text" name="ph_mod[kioskHeaderTagline]" placeholder="Ex. Fait minute sur commande" value="<?php echo esc_attr( $m['kioskHeaderTagline'] ?? '' ); ?>">
                    </div>

                    <?php $cur_ds = (string) ( $m['kioskDockStyle'] ?? 'full' ); ?>
                    <input type="hidden" id="k4_dstyle" class="k4-live" name="ph_mod[kioskDockStyle]" value="<?php echo esc_attr( $cur_ds ); ?>">
                    <div class="ph-k4-chips-2" style="margin-bottom:10px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'full' === $cur_ds ? 'is-active' : ''; ?>" data-target="k4_dstyle" data-val="full">Barre panier pleine largeur</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'floating' === $cur_ds ? 'is-active' : ''; ?>" data-target="k4_dstyle" data-val="floating">Îlot panier flottant</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'pill' === $cur_ds ? 'is-active' : ''; ?>" data-target="k4_dstyle" data-val="pill">Barre panier arrondie</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'minimal' === $cur_ds ? 'is-active' : ''; ?>" data-target="k4_dstyle" data-val="minimal">Barre panier fine</button>
                    </div>
                    <div class="ph-cc-grid-2" style="margin-bottom:10px;">
                        <div class="ph-form-row"><label class="ph-label">Couleur fond barre panier</label><input id="k4_dbg" class="ph-input k4-live" type="color" name="ph_mod[kioskDockBg]" value="<?php echo esc_attr( $m['kioskDockBg'] ?? '#FFFFFF' ); ?>" style="height:36px;padding:2px;"></div>
                        <div class="ph-form-row"><label class="ph-label">Couleur texte barre panier</label><input id="k4_dtxt" class="ph-input k4-live" type="color" name="ph_mod[kioskDockTextColor]" value="<?php echo esc_attr( $m['kioskDockTextColor'] ?? '#0F172A' ); ?>" style="height:36px;padding:2px;"></div>
                    </div>
                    <div class="ph-form-row" style="margin-bottom:12px;"><label class="ph-label">Texte bouton commande</label><input class="ph-input k4-live" type="text" name="ph_mod[kioskCheckoutLabel]" value="<?php echo esc_attr( $m['kioskCheckoutLabel'] ?? 'TERMINER MA COMMANDE' ); ?>"></div>

                    <div class="ph-k4-h">Navigation &amp; Ordre des Catégories</div>
                    <p class="ph-k4-desc">Choisissez où s'affichent vos catégories (à gauche ou en barre haute) et glissez-les dans l'ordre souhaité.</p>
                    <?php $cur_np = (string) ( $m['kioskNavPosition'] ?? 'left' ); ?>
                    <input type="hidden" id="k4_nav" class="k4-live" name="ph_mod[kioskNavPosition]" value="<?php echo esc_attr( $cur_np ); ?>">
                    <div class="ph-k4-chips-2" style="margin-bottom:8px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'left' === $cur_np ? 'is-active' : ''; ?>" data-target="k4_nav" data-val="left">
                            <div class="ph-k4-mini-schema"><span class="is-accent" style="width:24%;"></span><span style="flex:1;"></span></div>
                            Colonne Gauche
                        </button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'top' === $cur_np ? 'is-active' : ''; ?>" data-target="k4_nav" data-val="top">
                            <div class="ph-k4-mini-schema" style="flex-direction:column;"><span class="is-accent" style="height:5px;width:100%;"></span><span style="flex:1;"></span></div>
                            Barre Horizontale Haut
                        </button>
                    </div>
                    <?php $cur_cat_s = (string) ( $m['kioskCatStyle'] ?? 'pill-slide' ); ?>
                    <input type="hidden" id="k4_catstyle" class="k4-live" name="ph_mod[kioskCatStyle]" value="<?php echo esc_attr( $cur_cat_s ); ?>">
                    <div class="ph-k4-chips-3" style="margin-bottom:10px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'pill-slide' === $cur_cat_s ? 'is-active' : ''; ?>" data-target="k4_catstyle" data-val="pill-slide">Pilule</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'blocks' === $cur_cat_s ? 'is-active' : ''; ?>" data-target="k4_catstyle" data-val="blocks">Blocs</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'minimal' === $cur_cat_s ? 'is-active' : ''; ?>" data-target="k4_catstyle" data-val="minimal">Filet</button>
                    </div>
                    <div class="ph-form-row" style="margin-bottom:10px;"><label class="ph-label">Largeur colonne (<span data-k4-val="k4_sidew"><?php echo (int) ( $m['kioskSidebarWidth'] ?? 224 ); ?></span> px)</label><input id="k4_sidew" class="k4-live" type="range" min="150" max="320" step="4" name="ph_mod[kioskSidebarWidth]" value="<?php echo (int) ( $m['kioskSidebarWidth'] ?? 224 ); ?>" style="width:100%;"></div>
                    <input type="hidden" id="k4_cat_order" class="k4-live" name="ph_mod[kioskCategoryOrder]" value="<?php echo esc_attr( $m['kioskCategoryOrder'] ?? '' ); ?>">
                    <input type="hidden" id="k4_cat_hidden" class="k4-live" name="ph_mod[kioskHiddenCategories]" value="<?php echo esc_attr( $m['kioskHiddenCategories'] ?? '' ); ?>">
                    <div id="ph-k4-cat-list" style="margin-bottom:12px;"></div>

                    <div class="ph-k4-h">Grille &amp; Cartes Produits</div>
                    <?php $cur_gc = (int) ( $m['kioskGridCols'] ?? 3 ); ?>
                    <input type="hidden" id="k4_cols" class="k4-live" name="ph_mod[kioskGridCols]" value="<?php echo $cur_gc; ?>">
                    <div class="ph-k4-chips-3" style="margin-bottom:8px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 2 === $cur_gc ? 'is-active' : ''; ?>" data-target="k4_cols" data-val="2">2 Colonnes</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 3 === $cur_gc ? 'is-active' : ''; ?>" data-target="k4_cols" data-val="3">3 Colonnes</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 4 === $cur_gc ? 'is-active' : ''; ?>" data-target="k4_cols" data-val="4">4 Colonnes</button>
                    </div>
                    <?php $cur_cstyle = (string) ( $m['kioskCardStyle'] ?? 'photo-top' ); ?>
                    <input type="hidden" id="k4_cstyle" class="k4-live" name="ph_mod[kioskCardStyle]" value="<?php echo esc_attr( $cur_cstyle ); ?>">
                    <div class="ph-k4-chips-2" style="margin-bottom:8px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'photo-top' === $cur_cstyle ? 'is-active' : ''; ?>" data-target="k4_cstyle" data-val="photo-top">Photo + Description</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'compact' === $cur_cstyle ? 'is-active' : ''; ?>" data-target="k4_cstyle" data-val="compact">Compact</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'bordered' === $cur_cstyle ? 'is-active' : ''; ?>" data-target="k4_cstyle" data-val="bordered">Bordure 2px</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'shadow' === $cur_cstyle ? 'is-active' : ''; ?>" data-target="k4_cstyle" data-val="shadow">Ombre 3D Soft</button>
                    </div>
                    <?php $cur_pb = (string) ( $m['kioskPriceBadgeStyle'] ?? 'plain' ); ?>
                    <input type="hidden" id="k4_pbadge" class="k4-live" name="ph_mod[kioskPriceBadgeStyle]" value="<?php echo esc_attr( $cur_pb ); ?>">
                    <div class="ph-k4-chips-3" style="margin-bottom:8px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'plain' === $cur_pb ? 'is-active' : ''; ?>" data-target="k4_pbadge" data-val="plain">Prix direct</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'pill' === $cur_pb ? 'is-active' : ''; ?>" data-target="k4_pbadge" data-val="pill">Étiquette prix</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'corner' === $cur_pb ? 'is-active' : ''; ?>" data-target="k4_pbadge" data-val="corner">Prix sur photo</button>
                    </div>
                    <?php $cur_fit = (string) ( $m['kioskImgFit'] ?? 'cover' ); ?>
                    <input type="hidden" id="k4_fit" class="k4-live" name="ph_mod[kioskImgFit]" value="<?php echo esc_attr( $cur_fit ); ?>">
                    <div class="ph-k4-chips-2" style="margin-bottom:10px;">
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'cover' === $cur_fit ? 'is-active' : ''; ?>" data-target="k4_fit" data-val="cover">Photo plein cadre</button>
                        <button type="button" class="ph-k4-card-btn ph-k4-bind <?php echo 'contain' === $cur_fit ? 'is-active' : ''; ?>" data-target="k4_fit" data-val="contain">Plat entier détouré</button>
                    </div>
                    <div style="display:grid;gap:8px;margin-bottom:10px;">
                        <div class="ph-form-row"><label class="ph-label">Hauteur photos (<span data-k4-val="k4_photoh"><?php echo (int) ( $m['kioskPhotoHeight'] ?? 176 ); ?></span> px)</label><input id="k4_photoh" class="k4-live" type="range" min="110" max="280" step="4" name="ph_mod[kioskPhotoHeight]" value="<?php echo (int) ( $m['kioskPhotoHeight'] ?? 176 ); ?>" style="width:100%;"></div>
                        <div class="ph-form-row"><label class="ph-label">Espacement (<span data-k4-val="k4_gap"><?php echo (int) ( $m['kioskGridGap'] ?? 16 ); ?></span> px)</label><input id="k4_gap" class="k4-live" type="range" min="8" max="28" step="2" name="ph_mod[kioskGridGap]" value="<?php echo (int) ( $m['kioskGridGap'] ?? 16 ); ?>" style="width:100%;"></div>
                        <div class="ph-form-row"><label class="ph-label">Arrondi cartes (<span data-k4-val="k4_cr"><?php echo (int) ( $m['kioskCardRadius'] ?? 20 ); ?></span> px)</label><input id="k4_cr" class="k4-live" type="range" min="0" max="36" step="2" name="ph_mod[kioskCardRadius]" value="<?php echo (int) ( $m['kioskCardRadius'] ?? 20 ); ?>" style="width:100%;"></div>
                        <div class="ph-form-row"><label class="ph-label">Arrondi boutons (<span data-k4-val="k4_br"><?php echo (int) ( $m['kioskBtnRadius'] ?? 14 ); ?></span> px)</label><input id="k4_br" class="k4-live" type="range" min="0" max="40" step="2" name="ph_mod[kioskBtnRadius]" value="<?php echo (int) ( $m['kioskBtnRadius'] ?? 14 ); ?>" style="width:100%;"></div>
                    </div>
                    <div class="ph-cc-grid-2" style="margin-bottom:8px;">
                        <div class="ph-form-row">
                            <label class="ph-label">Alignement du prix</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskPriceAlign]">
                                <?php $cur_pa = (string) ( $m['kioskPriceAlign'] ?? 'left' ); ?>
                                <option value="left" <?php selected( $cur_pa, 'left' ); ?>>Sous le titre</option>
                                <option value="right" <?php selected( $cur_pa, 'right' ); ?>>Aligné à droite</option>
                                <option value="inline-btn" <?php selected( $cur_pa, 'inline-btn' ); ?>>À côté du bouton</option>
                            </select>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Nombre de Best-Sellers</label>
                            <input class="ph-input k4-live" type="number" min="3" max="8" name="ph_mod[kioskBestSellersLimit]" value="<?php echo (int) ( $m['kioskBestSellersLimit'] ?? 5 ); ?>">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Orientation des cartes</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskCardOrientation]">
                                <?php $cur_co = (string) ( $m['kioskCardOrientation'] ?? 'vertical' ); ?>
                                <option value="vertical" <?php selected( $cur_co, 'vertical' ); ?>>Verticale (photo en haut)</option>
                                <option value="horizontal" <?php selected( $cur_co, 'horizontal' ); ?>>Horizontale (photo à gauche)</option>
                            </select>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Effet au toucher / survol</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskCardHoverEffect]">
                                <?php $cur_che = (string) ( $m['kioskCardHoverEffect'] ?? 'lift' ); ?>
                                <option value="lift" <?php selected( $cur_che, 'lift' ); ?>>Élévation douce</option>
                                <option value="scale" <?php selected( $cur_che, 'scale' ); ?>>Zoom léger</option>
                                <option value="border" <?php selected( $cur_che, 'border' ); ?>>Bordure couleur marque</option>
                                <option value="none" <?php selected( $cur_che, 'none' ); ?>>Statique</option>
                            </select>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Forme vignettes catégories</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskCatThumbStyle]">
                                <?php $cur_cts = (string) ( $m['kioskCatThumbStyle'] ?? 'rounded' ); ?>
                                <option value="rounded" <?php selected( $cur_cts, 'rounded' ); ?>>Carré arrondi</option>
                                <option value="circle" <?php selected( $cur_cts, 'circle' ); ?>>Cercle</option>
                                <option value="clean" <?php selected( $cur_cts, 'clean' ); ?>>Sans cadre</option>
                            </select>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Style barre filtres &amp; recherche</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskFilterBarStyle]">
                                <?php $cur_fbs = (string) ( $m['kioskFilterBarStyle'] ?? 'card' ); ?>
                                <option value="card" <?php selected( $cur_fbs, 'card' ); ?>>Assortie aux cartes</option>
                                <option value="transparent" <?php selected( $cur_fbs, 'transparent' ); ?>>Transparente sur le fond</option>
                                <option value="tinted" <?php selected( $cur_fbs, 'tinted' ); ?>>Teintée couleur marque</option>
                            </select>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Taille vignettes catégories</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskCatThumbSize]">
                                <?php $cur_cts2 = (string) ( $m['kioskCatThumbSize'] ?? 'medium' ); ?>
                                <option value="small" <?php selected( $cur_cts2, 'small' ); ?>>Petite (28 px)</option>
                                <option value="medium" <?php selected( $cur_cts2, 'medium' ); ?>>Moyenne (38 px)</option>
                                <option value="large" <?php selected( $cur_cts2, 'large' ); ?>>Grande (48 px)</option>
                            </select>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Espacement catégories (<span data-k4-val="k4_catgap"><?php echo (int) ( $m['kioskCatGap'] ?? 8 ); ?></span> px)</label>
                            <input id="k4_catgap" class="k4-live" type="range" min="4" max="16" step="2" name="ph_mod[kioskCatGap]" value="<?php echo (int) ( $m['kioskCatGap'] ?? 8 ); ?>" style="width:100%;">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Format des prix</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskPriceFormat]">
                                <?php $cur_pf = (string) ( $m['kioskPriceFormat'] ?? 'euro_after' ); ?>
                                <option value="euro_after" <?php selected( $cur_pf, 'euro_after' ); ?>>12,50 €</option>
                                <option value="euro_before" <?php selected( $cur_pf, 'euro_before' ); ?>>€12.50</option>
                                <option value="compact" <?php selected( $cur_pf, 'compact' ); ?>>12.5€</option>
                            </select>
                        </div>
                        <div class="ph-form-row" style="grid-column:1/-1;">
                            <label class="ph-label">Mots-clés ruban « Coup de Cœur Chef » (séparés par virgule)</label>
                            <input class="ph-input k4-live" type="text" name="ph_mod[kioskChefPickKeyword]" placeholder="Ex. Truffe,Signature,Maison" value="<?php echo esc_attr( $m['kioskChefPickKeyword'] ?? '' ); ?>">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Taille noms des plats</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskProductTitleSize]">
                                <?php $cur_pts = (string) ( $m['kioskProductTitleSize'] ?? 'normal' ); ?>
                                <option value="normal" <?php selected( $cur_pts, 'normal' ); ?>>Standard</option>
                                <option value="large" <?php selected( $cur_pts, 'large' ); ?>>Grand (Lisible à distance)</option>
                                <option value="xl" <?php selected( $cur_pts, 'xl' ); ?>>Très grand</option>
                            </select>
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Couleur badges Populaire / Chef</label>
                            <input class="ph-input k4-live" type="color" name="ph_mod[kioskBadgeColor]" value="<?php echo esc_attr( ! empty( $m['kioskBadgeColor'] ) ? $m['kioskBadgeColor'] : ( $m['kioskPrimaryColor'] ?? '#D62828' ) ); ?>" style="height:38px;padding:3px;">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Bannière annonce haut du catalogue</label>
                            <input class="ph-input k4-live" type="text" name="ph_mod[kioskCatalogTopBannerText]" placeholder="Ex. Formule Midi : Boisson offerte jusqu'à 14h" value="<?php echo esc_attr( $m['kioskCatalogTopBannerText'] ?? '' ); ?>">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Couleur bannière catalogue</label>
                            <input class="ph-input k4-live" type="color" name="ph_mod[kioskCatalogTopBannerBg]" value="<?php echo esc_attr( ! empty( $m['kioskCatalogTopBannerBg'] ) ? $m['kioskCatalogTopBannerBg'] : '#0F172A' ); ?>" style="height:38px;padding:3px;">
                        </div>
                        <div class="ph-form-row">
                            <label class="ph-label">Style bouton Retour</label>
                            <select class="ph-input k4-live" name="ph_mod[kioskBackBtnStyle]">
                                <?php $cur_bbs = (string) ( $m['kioskBackBtnStyle'] ?? 'pill' ); ?>
                                <option value="pill" <?php selected( $cur_bbs, 'pill' ); ?>>Pilule arrondie</option>
                                <option value="square" <?php selected( $cur_bbs, 'square' ); ?>>Bouton carré</option>
                                <option value="text" <?php selected( $cur_bbs, 'text' ); ?>>Lien discret</option>
                            </select>
                        </div>
                    </div>
                    <?php
                    pizza_hub_cc_render_toggle( 'kioskShowHeaderLogo', ! isset( $m['kioskShowHeaderLogo'] ) || $m['kioskShowHeaderLogo'], 'Logo dans l\'en-tête', 'Affiche ou masque le logo en haut.' );
                    pizza_hub_cc_render_toggle( 'kioskShowHeaderWaitTime', ! isset( $m['kioskShowHeaderWaitTime'] ) || $m['kioskShowHeaderWaitTime'], 'Temps d\'attente estimé en haut', 'Affiche le délai cuisine en direct dans l\'en-tête.' );
                    pizza_hub_cc_render_toggle( 'kioskShowStarRating', ! isset( $m['kioskShowStarRating'] ) || $m['kioskShowStarRating'], 'Étoiles sur les Best-Sellers', 'Met en valeur les plats les plus commandés.' );
                    pizza_hub_cc_render_toggle( 'kioskAddFlashEffect', ! isset( $m['kioskAddFlashEffect'] ) || $m['kioskAddFlashEffect'], 'Flash visuel lors de l\'ajout', 'Confirme visuellement chaque ajout au panier.' );
                    pizza_hub_cc_render_toggle( 'kioskShowHeaderBrandName', ! isset( $m['kioskShowHeaderBrandName'] ) || $m['kioskShowHeaderBrandName'], 'Nom du restaurant dans l\'en-tête', 'Masquez-le si votre logo contient déjà le nom.' );
                    pizza_hub_cc_render_toggle( 'kioskShowHeaderHomeBtn', ! isset( $m['kioskShowHeaderHomeBtn'] ) || $m['kioskShowHeaderHomeBtn'], 'Bouton Accueil dans l\'en-tête', 'Permet de revenir à l\'écran d\'accueil.' );
                    pizza_hub_cc_render_toggle( 'kioskShowHeaderResetBtn', ! isset( $m['kioskShowHeaderResetBtn'] ) || $m['kioskShowHeaderResetBtn'], 'Bouton Recommencer dans l\'en-tête', 'Réinitialise la commande en cours.' );
                    pizza_hub_cc_render_toggle( 'kioskShowHeaderServiceSwitch', ! isset( $m['kioskShowHeaderServiceSwitch'] ) || $m['kioskShowHeaderServiceSwitch'], 'Boutons Sur place / À emporter en haut', 'Bascule rapide dans le header.' );
                    pizza_hub_cc_render_toggle( 'kioskShowCatThumbs', ! isset( $m['kioskShowCatThumbs'] ) || $m['kioskShowCatThumbs'], 'Vignettes / Émojis catégories', 'Icônes à côté des noms.' );
                    pizza_hub_cc_render_toggle( 'kioskShowCatCount', ! empty( $m['kioskShowCatCount'] ), 'Nombre de plats par catégorie', 'Affiche le compteur sur chaque onglet catégorie.' );
                    pizza_hub_cc_render_toggle( 'kioskShowCardDesc', ! isset( $m['kioskShowCardDesc'] ) || $m['kioskShowCardDesc'], 'Descriptions sur les cartes', 'Sous-titre sous le nom du plat.' );
                    pizza_hub_cc_render_toggle( 'kioskShowCalories', ! isset( $m['kioskShowCalories'] ) || $m['kioskShowCalories'], 'Calories (kcal) sur les fiches', 'Affiche l\'apport calorique si renseigné.' );
                    pizza_hub_cc_render_toggle( 'kioskShowPrepTime', ! isset( $m['kioskShowPrepTime'] ) || $m['kioskShowPrepTime'], 'Temps de préparation estimé', 'Affiche le délai moyen sur les cartes.' );
                    pizza_hub_cc_render_toggle( 'kioskFeatureFirstItem', ! empty( $m['kioskFeatureFirstItem'] ), 'Mettre le 1er plat en vedette pleine largeur', 'Le premier article de la grille occupe 2 colonnes.' );
                    pizza_hub_cc_render_toggle( 'kioskAddBtnFullWidth', ! isset( $m['kioskAddBtnFullWidth'] ) || $m['kioskAddBtnFullWidth'], 'Bouton d\'ajout pleine largeur', 'Sinon compact aligné à droite.' );
                    pizza_hub_cc_render_toggle( 'kioskInlineQtyControls', ! isset( $m['kioskInlineQtyControls'] ) || $m['kioskInlineQtyControls'], 'Contrôles quantité - / + sur la carte', 'Permet d\'ajuster la quantité sans ouvrir le panier.' );
                    pizza_hub_cc_render_toggle( 'kioskShowCardTags', ! isset( $m['kioskShowCardTags'] ) || $m['kioskShowCardTags'], 'Badges diététiques sur les cartes', 'Affiche Veggie, Halal ou Épicé sur chaque plat.' );
                    pizza_hub_cc_render_toggle( 'kioskShowCardQtyBadge', ! isset( $m['kioskShowCardQtyBadge'] ) || $m['kioskShowCardQtyBadge'], 'Compteur quantité sur les cartes', 'Indique combien d\'exemplaires sont déjà au panier.' );
                    pizza_hub_cc_render_toggle( 'kioskEnableSearch', ! isset( $m['kioskEnableSearch'] ) || $m['kioskEnableSearch'], 'Barre de recherche instantanée', 'Champ de recherche tactile dans la barre catalogue.' );
                    pizza_hub_cc_render_toggle( 'kioskShowBestSellersRail', ! isset( $m['kioskShowBestSellersRail'] ) || $m['kioskShowBestSellersRail'], 'Bandeau Top Ventes', 'Carrousel des best-sellers.' );
                    pizza_hub_cc_render_toggle( 'kioskShowTagFilters', ! isset( $m['kioskShowTagFilters'] ) || $m['kioskShowTagFilters'], 'Filtres rapides', 'Pilules Veggie, Épicé, Prêt.' );
                    pizza_hub_cc_render_toggle( 'kioskShowDietBar', ! isset( $m['kioskShowDietBar'] ) || $m['kioskShowDietBar'], 'Barre Régimes & Aide', 'Barre supérieure régimes, Chevalet, Aide.' );
                    pizza_hub_cc_render_toggle( 'kioskCartBumpAnim', ! isset( $m['kioskCartBumpAnim'] ) || $m['kioskCartBumpAnim'], 'Animation visuelle ajout au panier', 'Effet rebond sur le badge panier lors d\'un ajout.' );
                    ?>
                </div>

                <!-- 5. MULTI-BORNES & OUTILS -->
                <div class="ph-k4-pane" data-pane="devices">
                    <div class="ph-k4-h">Identification &amp; Lien Borne</div>
                    <div class="ph-form-row" style="margin-bottom:12px;">
                        <label class="ph-label">Nom affiché de cette borne sur le POS (appel d'aide)</label>
                        <input id="k4_dev_label" class="ph-input k4-live" type="text" name="ph_mod[kioskDeviceLabel]" value="<?php echo esc_attr( $m['kioskDeviceLabel'] ?? 'Borne Salle' ); ?>">
                    </div>
                    <div class="ph-cc-info-box" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                        <span>URL directe : <a id="ph-k4-live-link" href="<?php echo esc_url( $kiosk_live_u ); ?>" target="_blank" rel="noopener"><strong><?php echo esc_html( $kiosk_live_u ); ?></strong></a></span>
                        <button type="button" id="ph-k4-copy-url" class="ph-k4-btn">Copier le lien</button>
                    </div>

                    <div class="ph-k4-h">Actions Temps Réel</div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
                        <button type="button" id="ph-k4-test-pos" class="ph-k4-btn">Tester alerte POS</button>
                        <button type="button" id="ph-k4-force-reload-kiosks" class="ph-k4-btn">Recharger toutes les bornes</button>
                    </div>

                    <div class="ph-k4-h">Comportement Matériel &amp; Sécurité Kiosque</div>
                    <div style="margin-bottom:14px;">
                        <?php
                        pizza_hub_cc_render_toggle( 'kioskKioskLockMode', ! empty( $m['kioskKioskLockMode'] ), 'Verrouillage Kiosque strict', 'Désactive le menu contextuel et masque les liens externes.' );
                        pizza_hub_cc_render_toggle( 'kioskEnableTouchSound', ! empty( $m['kioskEnableTouchSound'] ), 'Retour sonore tactile', 'Bip discret à chaque pression sur les boutons de la borne.' );
                        ?>
                    </div>

                    <div class="ph-k4-h">Export / Import &amp; Réinitialisation</div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
                        <button type="button" id="ph-k4-export" class="ph-k4-btn">Exporter config (.json)</button>
                        <label class="ph-k4-btn" style="cursor:pointer;">
                            Importer config (.json)
                            <input type="file" id="ph-k4-import" accept=".json,application/json" style="display:none;">
                        </label>
                        <button type="button" id="ph-k4-reset-defaults" class="ph-k4-btn" style="color:#B91C1C;border-color:#FECACA;">Réinitialiser par défaut</button>
                    </div>

                    <details class="ph-k4-details">
                        <summary>CSS personnalisé libre (utilisateurs avancés)</summary>
                        <div class="ph-k4-details-body">
                            <label class="ph-label">Règles CSS appliquées en direct sur la borne</label>
                            <textarea class="ph-input k4-live" name="ph_mod[kioskCustomCss]" rows="5" placeholder="#catalog-container > div { ... }" style="font-family:monospace;font-size:12px;resize:vertical;"><?php echo esc_textarea( $m['kioskCustomCss'] ?? '' ); ?></textarea>
                        </div>
                    </details>
                </div>
            </div>
        </div>

        <!-- COLONNE DROITE : APERÇU RÉEL TOUJOURS VISIBLE -->
        <div class="ph-k4-right">
            <div class="ph-k4-device-strip" role="group" aria-label="Supports de visuel">
                <div class="ph-k4-group">
                    <button type="button" class="ph-k4-btn ph-k4-orient is-active" data-orient="totem27">Totem 27"</button>
                    <button type="button" class="ph-k4-btn ph-k4-orient" data-orient="totem32">Totem 32" XL</button>
                    <button type="button" class="ph-k4-btn ph-k4-orient" data-orient="landscape22">Comptoir 22"</button>
                    <button type="button" class="ph-k4-btn ph-k4-orient" data-orient="ipad13">iPad Pro 12.9"</button>
                    <button type="button" class="ph-k4-btn ph-k4-orient" data-orient="tablet10">Tablette 10"</button>
                </div>
                <span id="ph-k4-device-meta" class="ph-k4-device-meta">1080 × 1920 px</span>
            </div>
            <div class="ph-k4-preview-bar">
                <div class="ph-k4-group">
                    <button type="button" class="ph-k4-btn ph-k4-screen is-active" data-screen="splash">Accueil</button>
                    <button type="button" class="ph-k4-btn ph-k4-screen" data-screen="service">Service</button>
                    <button type="button" class="ph-k4-btn ph-k4-screen" data-screen="menu">Plats</button>
                    <button type="button" class="ph-k4-btn ph-k4-screen" data-screen="cart">Panier</button>
                </div>
                <div class="ph-k4-group">
                    <select id="ph-k4-lang-sim" class="ph-k4-btn" aria-label="Langue aperçu">
                        <option value="fr">FR</option>
                        <option value="en">EN</option>
                        <option value="es">ES</option>
                        <option value="it">IT</option>
                    </select>
                    <button type="button" id="ph-k4-pmr-sim" class="ph-k4-btn" title="Tester le mode fauteuil roulant">PMR</button>
                    <button type="button" id="ph-k4-inspect-btn" class="ph-k4-btn is-active" title="Survolez et cliquez sur une zone de l'aperçu pour la modifier">Édition directe : ON</button>
                    <button type="button" id="ph-k4-reload-prev" class="ph-k4-btn" title="Rafraîchir l'aperçu">Rafraîchir</button>
                    <a href="<?php echo esc_url( $kiosk_live_u ); ?>" target="_blank" rel="noopener" class="ph-k4-btn">Plein onglet</a>
                </div>
            </div>
            <div id="ph-k4-frame-wrap" class="ph-k4-frame-wrap" data-device="totem27">
                <div id="ph-k4-stage" class="ph-k4-stage">
                    <iframe id="ph-k4-iframe" src="<?php echo esc_url( $kiosk_prev_u ); ?>" title="Aperçu réel de la borne"></iframe>
                </div>
            </div>
        </div>
    </div>
</div>
</section>
