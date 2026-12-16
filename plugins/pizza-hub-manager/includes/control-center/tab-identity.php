<?php
/**
 * Onglet 1 : Identité, Thème & Typographie.
 * Variables attendues : $d, $presets, $disp_fonts, $body_fonts, $active_sub.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
?>
<section class="ph-cc-pane <?php echo 'identity' === $active_sub ? 'is-active' : ''; ?>" data-cc-pane="identity">
    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div>
                <h2 class="ph-cc-section-h">Identité, Thème &amp; Typographie</h2>
                <p class="ph-cc-section-p">Ces réglages s'appliquent sur le Site Web, la Borne, l'App Table, la Caisse POS et le TV Menu Board.</p>
            </div>
            <button type="button" id="ph-cc-copy-id-to-kiosk" class="ph-cc-btn-ghost">Copier la couleur vers Borne</button>
        </div>

        <div id="ph-cc-live-preview" class="ph-cc-preview" style="background:<?php echo esc_attr( $d['bgColorOverride'] ?: '#F8FAFC' ); ?>;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                <span style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#64748B;">Aperçu en direct</span>
                <span id="ph-prev-contrast" style="font-size:11px;font-weight:700;color:#475569;"></span>
            </div>
            <div id="ph-prev-brand" style="font-family:'<?php echo esc_attr( $d['fontDisplay'] ); ?>',sans-serif;font-weight:<?php echo (int) $d['fontDisplayWeight']; ?>;font-size:30px;line-height:1.1;color:#0F172A;"><?php echo esc_html( $d['brandName'] ); ?></div>
            <p id="ph-prev-tagline" style="font-family:'<?php echo esc_attr( $d['fontBody'] ); ?>',sans-serif;font-size:14.5px;margin:6px 0 14px;color:#475569;"><?php echo esc_html( $d['tagline'] ); ?></p>
            <span id="ph-prev-cta" style="display:inline-block;padding:10px 18px;border-radius:8px;background:<?php echo esc_attr( $d['primaryColorOverride'] ?: '#D61C1C' ); ?>;color:#FFFFFF;font-family:'<?php echo esc_attr( $d['fontDisplay'] ); ?>',sans-serif;font-weight:<?php echo (int) $d['fontDisplayWeight']; ?>;font-size:13.5px;">Commander maintenant — 14,90 €</span>
        </div>

        <div style="margin-bottom:22px;">
            <label class="ph-label" style="display:block;margin-bottom:8px;">Thème principal (10 palettes Marque Blanche)</label>
            <div class="ph-cc-themes">
                <?php foreach ( $presets as $slug => $pr ) :
                    $sel = ( $d['themeId'] === $slug );
                ?>
                    <label class="ph-cc-theme-card <?php echo $sel ? 'is-selected' : ''; ?>" data-theme-primary="<?php echo esc_attr( $pr['primary_color'] ?? '#D61C1C' ); ?>" data-theme-bg="<?php echo esc_attr( $pr['bg_color'] ?? '#FFFFFF' ); ?>">
                        <input type="radio" name="ph_des[themeId]" value="<?php echo esc_attr( $slug ); ?>" <?php checked( $sel ); ?> style="display:none;">
                        <div style="font-weight:800;font-size:12.5px;color:#0F172A;"><?php echo esc_html( $pr['name'] ?? $slug ); ?></div>
                        <div class="ph-cc-swatches">
                            <span class="ph-cc-swatch" style="background:<?php echo esc_attr( $pr['bg_color'] ?? '#FFF' ); ?>;"></span>
                            <span class="ph-cc-swatch" style="background:<?php echo esc_attr( $pr['primary_color'] ?? '#D61C1C' ); ?>;"></span>
                            <span class="ph-cc-swatch" style="background:<?php echo esc_attr( $pr['secondary_color'] ?? '#111' ); ?>;"></span>
                        </div>
                        <div style="font-size:11px;color:#64748B;"><?php echo esc_html( $pr['badge'] ?? '' ); ?></div>
                    </label>
                <?php endforeach; ?>
            </div>
        </div>
    </div>

    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div>
                <h3 class="ph-cc-section-h">Typographie &amp; Lisibilité</h3>
                <p class="ph-cc-section-p">Association des polices titres et corps de texte.</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="ph-cc-btn-ghost" data-typo-combo="1" data-disp="Plus Jakarta Sans" data-weight="700" data-body="Plus Jakarta Sans">Classique Épuré</button>
                <button type="button" class="ph-cc-btn-ghost" data-typo-combo="1" data-disp="Rubik" data-weight="800" data-body="DM Sans">Street Bold</button>
                <button type="button" class="ph-cc-btn-ghost" data-typo-combo="1" data-disp="Playfair Display" data-weight="700" data-body="Work Sans">Bistro Artisanal</button>
            </div>
        </div>
        <div class="ph-cc-grid-2">
            <div class="ph-cc-field-row">
                <div class="ph-cc-field-meta"><label class="ph-label" for="ph_des_fontDisplay">Police des Titres</label></div>
                <div class="ph-cc-field-ctrl">
                    <select class="ph-select" id="ph_des_fontDisplay" name="ph_des[fontDisplay]">
                        <?php foreach ( $disp_fonts as $fk => $fl ) : ?>
                            <option value="<?php echo esc_attr( $fk ); ?>" <?php selected( $d['fontDisplay'], $fk ); ?>><?php echo esc_html( $fl ); ?></option>
                        <?php endforeach; ?>
                    </select>
                </div>
            </div>
            <div class="ph-cc-field-row">
                <div class="ph-cc-field-meta"><label class="ph-label" for="ph_des_fontDisplayWeight">Graisse des Titres</label></div>
                <div class="ph-cc-field-ctrl">
                    <select class="ph-select" id="ph_des_fontDisplayWeight" name="ph_des[fontDisplayWeight]">
                        <option value="600" <?php selected( (int) $d['fontDisplayWeight'], 600 ); ?>>600 — Semi-Gras</option>
                        <option value="700" <?php selected( (int) $d['fontDisplayWeight'], 700 ); ?>>700 — Gras Équilibré</option>
                        <option value="800" <?php selected( (int) $d['fontDisplayWeight'], 800 ); ?>>800 — Extra-Gras</option>
                        <option value="900" <?php selected( (int) $d['fontDisplayWeight'], 900 ); ?>>900 — Ultra-Gras</option>
                    </select>
                </div>
            </div>
            <div class="ph-cc-field-row">
                <div class="ph-cc-field-meta"><label class="ph-label" for="ph_des_fontBody">Police du Texte</label></div>
                <div class="ph-cc-field-ctrl">
                    <select class="ph-select" id="ph_des_fontBody" name="ph_des[fontBody]">
                        <?php foreach ( $body_fonts as $fk => $fl ) : ?>
                            <option value="<?php echo esc_attr( $fk ); ?>" <?php selected( $d['fontBody'], $fk ); ?>><?php echo esc_html( $fl ); ?></option>
                        <?php endforeach; ?>
                    </select>
                </div>
            </div>
            <div class="ph-cc-field-row">
                <div class="ph-cc-field-meta"><label class="ph-label" for="ph_des_fontScale">Échelle typographique</label></div>
                <div class="ph-cc-field-ctrl">
                    <select class="ph-select" id="ph_des_fontScale" name="ph_des[fontScale]">
                        <option value="compact" <?php selected( $d['fontScale'], 'compact' ); ?>>Compacte (95 %)</option>
                        <option value="standard" <?php selected( $d['fontScale'], 'standard' ); ?>>Standard (100 %)</option>
                        <option value="large" <?php selected( $d['fontScale'], 'large' ); ?>>Grande (110 %)</option>
                    </select>
                </div>
            </div>
        </div>
    </div>

    <div class="ph-cc-block">
        <div class="ph-cc-block-head">
            <div><h3 class="ph-cc-section-h">Marque, Couleurs &amp; Médias</h3></div>
        </div>
        <div class="ph-cc-field-row">
            <div class="ph-cc-field-meta"><label class="ph-label" for="ph_des_brandName">Nom du restaurant</label></div>
            <div class="ph-cc-field-ctrl"><input class="ph-input" id="ph_des_brandName" type="text" name="ph_des[brandName]" value="<?php echo esc_attr( $d['brandName'] ); ?>"></div>
        </div>
        <div class="ph-cc-field-row">
            <div class="ph-cc-field-meta"><label class="ph-label" for="ph_des_tagline">Slogan / Accroche</label></div>
            <div class="ph-cc-field-ctrl"><input class="ph-input" id="ph_des_tagline" type="text" name="ph_des[tagline]" value="<?php echo esc_attr( $d['tagline'] ); ?>"></div>
        </div>
        <div class="ph-cc-field-row">
            <div class="ph-cc-field-meta"><label class="ph-label" for="ph_des_primary">Couleur primaire (surcharge optionnelle)</label></div>
            <div class="ph-cc-field-ctrl" style="display:flex;align-items:center;gap:10px;">
                <input type="color" id="ph_des_primary" name="ph_des[primaryColorOverride]" value="<?php echo esc_attr( $d['primaryColorOverride'] ?: '#D61C1C' ); ?>" style="width:44px;height:36px;border:1px solid #CBD5E1;border-radius:6px;cursor:pointer;">
                <label style="font-size:12px;font-weight:600;"><input type="checkbox" name="ph_des[clearPrimary]" value="1" <?php checked( '' === $d['primaryColorOverride'] ); ?>> Couleur du thème</label>
            </div>
        </div>
        <div class="ph-cc-field-row">
            <div class="ph-cc-field-meta"><label class="ph-label" for="ph_des_bg">Couleur de fond (surcharge optionnelle)</label></div>
            <div class="ph-cc-field-ctrl" style="display:flex;align-items:center;gap:10px;">
                <input type="color" id="ph_des_bg" name="ph_des[bgColorOverride]" value="<?php echo esc_attr( $d['bgColorOverride'] ?: '#FFFFFF' ); ?>" style="width:44px;height:36px;border:1px solid #CBD5E1;border-radius:6px;cursor:pointer;">
                <label style="font-size:12px;font-weight:600;"><input type="checkbox" name="ph_des[clearBg]" value="1" <?php checked( '' === $d['bgColorOverride'] ); ?>> Fond du thème</label>
            </div>
        </div>
        <?php
        pizza_hub_cc_render_media_field( 'ph_des_logoUrl', 'ph_des[logoUrl]', $d['logoUrl'], 'Logo du restaurant', 'Affiché dans l\'en-tête web, la borne et les tickets.' );
        pizza_hub_cc_render_media_field( 'ph_des_heroImageUrl', 'ph_des[heroImageUrl]', $d['heroImageUrl'], 'Image Hero Accueil', 'Visuel principal de la page d\'accueil.' );
        pizza_hub_cc_render_media_field( 'ph_des_storyImageUrl', 'ph_des[storyImageUrl]', $d['storyImageUrl'], 'Image Bloc Savoir-Faire', 'Photo cuisine ou préparation sur la page d\'accueil.' );
        ?>
    </div>
</section>
