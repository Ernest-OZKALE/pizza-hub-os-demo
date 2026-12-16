<?php
/**
 * Composants UI réutilisables pour Contrôle Total & Modules (zéro émoji, lignes claires).
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function pizza_hub_cc_render_toggle( $name, $checked, $title, $desc, $badge = '', $extra_attr = '' ) {
    $id = 'ph_mod_' . sanitize_key( $name );
    ?>
    <label class="ph-cc-toggle-row" for="<?php echo esc_attr( $id ); ?>" <?php echo $extra_attr; ?>>
        <div>
            <div class="ph-cc-toggle-title">
                <span><?php echo esc_html( $title ); ?></span>
                <?php if ( '' !== $badge ) : ?>
                    <span class="ph-cc-pill"><?php echo esc_html( $badge ); ?></span>
                <?php endif; ?>
            </div>
            <div class="ph-cc-toggle-desc"><?php echo esc_html( $desc ); ?></div>
        </div>
        <span class="ph-switch">
            <input type="checkbox" id="<?php echo esc_attr( $id ); ?>" name="ph_mod[<?php echo esc_attr( $name ); ?>]" value="1" <?php checked( (bool) $checked ); ?>>
            <span class="ph-switch-slider"></span>
        </span>
    </label>
    <?php
}

function pizza_hub_cc_render_media_field( $id, $name, $value, $title, $desc ) {
    ?>
    <div class="ph-cc-field-row">
        <div class="ph-cc-field-meta">
            <div class="ph-cc-toggle-title"><?php echo esc_html( $title ); ?></div>
            <div class="ph-cc-toggle-desc"><?php echo esc_html( $desc ); ?></div>
        </div>
        <div class="ph-cc-field-ctrl">
            <div class="ph-cc-media-row">
                <img id="<?php echo esc_attr( $id ); ?>_thumb" class="ph-cc-media-thumb" src="<?php echo esc_url( $value ); ?>" alt="" style="display:<?php echo '' !== $value ? 'block' : 'none'; ?>;">
                <input class="ph-input" id="<?php echo esc_attr( $id ); ?>" type="url" name="<?php echo esc_attr( $name ); ?>" value="<?php echo esc_attr( $value ); ?>" placeholder="https://...">
                <button type="button" class="ph-cc-btn-ghost ph-cc-media-btn" data-target="<?php echo esc_attr( $id ); ?>">Choisir</button>
            </div>
        </div>
    </div>
    <?php
}
